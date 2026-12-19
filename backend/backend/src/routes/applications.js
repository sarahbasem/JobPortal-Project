const router = require('express').Router();
const { pool, query } = require('../db');
const { authenticate, requireSeeker } = require('../middleware/auth');
const { forbidden, notFound, need, toId, badRequest, HttpError } = require('../utils/http');
const { withPanel } = require('./hiring');

/**
 * POST /api/applications  { job_id, resume_id?, cover_letter?, answers?: [{ question_id, answer }] }
 * Calls sp_submit_application, which checks C11/C12/C16, writes the answers and the first
 * history row (C13) in one transaction. Duplicate applications are rejected by UNIQUE(seeker, job).
 */
router.post('/', authenticate, requireSeeker, async (req, res) => {
  const b = req.body || {};
  need(b, ['job_id']);
  const jobId = toId(b.job_id, 'job_id');
  const answers = Array.isArray(b.answers) && b.answers.length
    ? JSON.stringify(b.answers.map((a) => ({ question_id: toId(a.question_id, 'question_id'), answer: String(a.answer ?? '') })))
    : null;

  const conn = await pool.getConnection(); // OUT parameter needs the same connection
  try {
    await conn.query('CALL sp_submit_application(?, ?, ?, ?, ?, @new_app)',
      [req.user.seekerId, jobId, b.resume_id || null, b.cover_letter || null, answers]);
    const [[row]] = await conn.query('SELECT @new_app AS application_id');
    res.status(201).json({ application_id: row.application_id });
  } finally {
    conn.release();
  }
});

/** GET /api/applications/mine - the signed-in seeker's applications. */
router.get('/mine', authenticate, requireSeeker, async (req, res) => {
  const rows = await query(
    `SELECT a.application_id, a.applied_at, a.last_updated_at, s.status_name AS status, s.is_terminal,
            j.job_id, j.job_title, c.company_name,
            (SELECT COUNT(*) FROM Offers o WHERE o.application_id = a.application_id AND o.offer_status = 'PENDING') AS pending_offers,
            (SELECT COUNT(*) FROM Interviews i WHERE i.application_id = a.application_id AND i.interview_status = 'SCHEDULED' AND i.scheduled_start > NOW()) AS upcoming_interviews
       FROM Applications a
       JOIN Application_Statuses s ON s.status_id = a.current_status_id
       JOIN Job_Postings j ON j.job_id = a.job_id
       JOIN Companies c ON c.company_id = j.company_id
      WHERE a.seeker_id = ? ORDER BY a.applied_at DESC`, [req.user.seekerId]);
  res.json(rows);
});

/** Load an application and check that the caller is the applicant or acts for the job's company. */
async function loadForCaller(req) {
  const id = toId(req.params.id, 'application id');
  const [app] = await query(
    `SELECT a.*, s.status_name AS status, j.company_id, j.job_title, js.user_id AS seeker_user_id
       FROM Applications a
       JOIN Application_Statuses s ON s.status_id = a.current_status_id
       JOIN Job_Postings j ON j.job_id = a.job_id
       JOIN Job_Seekers js ON js.seeker_id = a.seeker_id
      WHERE a.application_id = ?`, [id]);
  if (!app) throw notFound('Application not found');
  const isApplicant = req.user.seekerId === app.seeker_id;
  const isEmployer = req.user.companyIds.includes(app.company_id);
  if (!isApplicant && !isEmployer) throw forbidden();
  return { app, isApplicant, isEmployer };
}

/** GET /api/applications/:id - details, status timeline, answers, interviews, offers. */
router.get('/:id', authenticate, async (req, res) => {
  const { app, isEmployer } = await loadForCaller(req);
  const id = app.application_id;
  const [history, answers, interviews, offers, documents] = await Promise.all([
    query(`SELECT h.changed_at, s.status_name AS status, h.change_note, u.first_name, u.last_name
             FROM Application_Status_History h
             JOIN Application_Statuses s ON s.status_id = h.status_id
             JOIN Users u ON u.user_id = h.changed_by_user_id
            WHERE h.application_id = ? ORDER BY h.history_id`, [id]),
    query(`SELECT q.question_text, a.answer_text FROM Application_Answers a
             JOIN Job_Questions q ON q.question_id = a.question_id
            WHERE a.application_id = ? ORDER BY q.display_order`, [id]),
    query(`SELECT i.interview_id, t.type_name, i.scheduled_start, i.scheduled_end, i.interview_mode,
                  i.location_text, i.meeting_url, i.interview_status
             FROM Interviews i JOIN Interview_Types t ON t.interview_type_id = i.interview_type_id
            WHERE i.application_id = ? ORDER BY i.scheduled_start`, [id]),
    query(`SELECT o.offer_id, o.offered_salary, cur.currency_code, o.employment_type, o.offer_date,
                  o.expiry_date, o.offer_status, o.terms_summary
             FROM Offers o LEFT JOIN Currencies cur ON cur.currency_id = o.currency_id
            WHERE o.application_id = ? ORDER BY o.offer_id`, [id]),
    query('SELECT application_document_id, document_type, file_name, file_url, uploaded_at FROM Application_Documents WHERE application_id = ?', [id]),
  ]);
  const [resume] = app.resume_id
    ? await query('SELECT resume_id, file_name, file_url FROM Resumes WHERE resume_id = ?', [app.resume_id]) : [];
  // employers also see each interview's panel and the feedback that was submitted
  const interviewsOut = isEmployer ? (await withPanel(interviews)).map((i) => ({ ...i, mine: i.panelists.find((p) => p.user_id === req.user.id) || null })) : interviews;
  const out = { application: { ...app, seeker_user_id: undefined }, resume: resume || null, history, answers, interviews: interviewsOut, offers, documents };
  if (isEmployer) {
    const [candidate] = await query(
      `SELECT js.seeker_id, u.first_name, u.last_name, u.email, js.current_job_title, js.years_of_experience, js.professional_summary
         FROM Job_Seekers js JOIN Users u ON u.user_id = js.user_id WHERE js.seeker_id = ?`, [app.seeker_id]);
    out.candidate = candidate;
  }
  res.json(out);
});

/**
 * PATCH /api/applications/:id/status  { status, note? }
 * Employers move the application forward; the applicant may only withdraw. Authorisation and the
 * Appendix D lifecycle are enforced inside sp_change_application_status / its triggers.
 */
router.patch('/:id/status', authenticate, async (req, res) => {
  need(req.body, ['status']);
  const { app, isEmployer } = await loadForCaller(req);
  await query('CALL sp_change_application_status(?, ?, ?, ?)',
    [app.application_id, req.body.status, req.user.id, req.body.note || null]);

  if (isEmployer && req.body.status === 'Shortlisted') {
    await query('INSERT IGNORE INTO Shortlists (application_id, created_by_user_id, shortlist_note) VALUES (?, ?, ?)',
      [app.application_id, req.user.id, req.body.note || null]);
  }
  if (isEmployer) { // tell the candidate (in-app notification)
    await query(
      `INSERT INTO Notifications (user_id, notification_title, notification_body, notification_type, delivery_status)
       VALUES (?, 'Application update', ?, 'APPLICATION', 'SENT')`,
      [app.seeker_user_id, `Your application for "${app.job_title}" is now: ${req.body.status}.`]);
  }
  res.json({ ok: true, status: req.body.status });
});

/** POST /api/applications/:id/withdraw - shortcut for the applicant. */
router.post('/:id/withdraw', authenticate, requireSeeker, async (req, res) => {
  const { app, isApplicant } = await loadForCaller(req);
  if (!isApplicant) throw badRequest('Only the applicant can withdraw');
  await query('CALL sp_change_application_status(?, ?, ?, ?)',
    [app.application_id, 'Withdrawn', req.user.id, req.body?.note || 'Withdrawn by candidate']);
  res.json({ ok: true });
});

/**
 * POST /api/applications/:id/documents { document_type, file_name, file_url } - the candidate adds a supporting document (link).
 * The main CV is Applications.resume_id and is not added here.
 */
router.post('/:id/documents', authenticate, requireSeeker, async (req, res) => {
  const id = toId(req.params.id, 'application id');
  const b = req.body || {};
  need(b, ['document_type', 'file_name', 'file_url']);
  const [a] = await query(
    `SELECT a.seeker_id, s.is_terminal FROM Applications a JOIN Application_Statuses s ON s.status_id = a.current_status_id WHERE a.application_id = ?`, [id]);
  if (!a || a.seeker_id !== req.user.seekerId) throw notFound('Application not found');
  if (a.is_terminal) throw new HttpError(422, 'This application is closed');
  const r = await query('INSERT INTO Application_Documents (application_id, document_type, file_name, file_url) VALUES (?,?,?,?)',
    [id, b.document_type, String(b.file_name).trim(), String(b.file_url).trim()]);
  res.status(201).json({ application_document_id: r.insertId });
});
router.delete('/:id/documents/:docId', authenticate, requireSeeker, async (req, res) => {
  const r = await query(
    `DELETE d FROM Application_Documents d JOIN Applications a ON a.application_id = d.application_id
      WHERE d.application_document_id = ? AND d.application_id = ? AND a.seeker_id = ?`, [toId(req.params.docId), toId(req.params.id), req.user.seekerId]);
  if (!r.affectedRows) throw notFound('Document not found');
  res.json({ ok: true });
});

module.exports = router;

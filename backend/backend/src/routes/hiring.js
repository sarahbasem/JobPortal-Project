// Interviews, interview feedback and offers.
// The database already enforces C17 (no interview on a closed application), C18 (panelists must act for the
// company), C19 (offers issued by company people), the interview/offer lifecycles and "one PENDING offer per
// application". This file adds the authorisation checks and the notifications around them.
const router = require('express').Router();
const { query, withTransaction } = require('../db');
const { authenticate } = require('../middleware/auth');
const { need, toId, badRequest, forbidden, notFound, HttpError } = require('../utils/http');

router.use(['/applications', '/interviews', '/offers'], authenticate);

const unprocessable = (m) => new HttpError(422, m);
const sqlDate = (v) => String(v).replace('T', ' ').slice(0, 19);

async function notify(userId, title, body, type, conn) {
  await query(
    `INSERT INTO Notifications (user_id, notification_title, notification_body, notification_type, delivery_status)
     VALUES (?, ?, ?, ?, 'SENT')`, [userId, title, body, type], conn);
}

/** Load an application with its company/seeker context. */
async function loadApp(id) {
  const [a] = await query(
    `SELECT a.application_id, a.seeker_id, a.job_id, s.status_name AS status, s.is_terminal,
            j.company_id, j.job_title, j.job_type_id, js.user_id AS seeker_user_id
       FROM Applications a
       JOIN Application_Statuses s ON s.status_id = a.current_status_id
       JOIN Job_Postings j ON j.job_id = a.job_id
       JOIN Job_Seekers js ON js.seeker_id = a.seeker_id
      WHERE a.application_id = ?`, [id]);
  if (!a) throw notFound('Application not found');
  return a;
}
function requireCompany(req, a) {
  if (!req.user.companyIds.includes(a.company_id)) throw forbidden('This application belongs to another company');
}

/** GET /api/applications/:id/colleagues - people who may be added as interview panelists. */
router.get('/applications/:id/colleagues', async (req, res) => {
  const a = await loadApp(toId(req.params.id, 'application id'));
  requireCompany(req, a);
  const rows = await query(
    `SELECT u.user_id, u.first_name, u.last_name, COALESCE(cm.job_title, 'Recruiter') AS job_title
       FROM Users u
       LEFT JOIN Company_Members cm ON cm.user_id = u.user_id AND cm.company_id = ? AND cm.membership_status = 'ACTIVE'
      WHERE cm.company_member_id IS NOT NULL
         OR u.user_id IN (SELECT r.user_id FROM Recruiters r JOIN Recruiter_Clients rc ON rc.recruiter_id = r.recruiter_id
                           WHERE rc.company_id = ? AND rc.relationship_status = 'ACTIVE'
                             AND rc.start_date <= CURDATE() AND (rc.end_date IS NULL OR rc.end_date >= CURDATE()))
      ORDER BY u.first_name, u.last_name`, [a.company_id, a.company_id]);
  res.json(rows);
});

/**
 * POST /api/applications/:id/interviews
 * { interview_type_id, scheduled_start, scheduled_end, interview_mode, location_text?, meeting_url?, panelist_user_ids?: [] }
 * The creator is added as LEAD panelist. A Shortlisted application moves to Interview automatically.
 */
router.post('/applications/:id/interviews', async (req, res) => {
  const a = await loadApp(toId(req.params.id, 'application id'));
  requireCompany(req, a);
  const b = req.body || {};
  need(b, ['interview_type_id', 'scheduled_start', 'scheduled_end', 'interview_mode']);
  if (!['Shortlisted', 'Interview'].includes(a.status)) {
    throw unprocessable('Interviews can only be scheduled for Shortlisted or Interview applications');
  }
  const start = sqlDate(b.scheduled_start);
  const end = sqlDate(b.scheduled_end);
  if (new Date(start.replace(' ', 'T')) <= new Date()) throw badRequest('The interview must start in the future');
  if (new Date(end.replace(' ', 'T')) <= new Date(start.replace(' ', 'T'))) throw badRequest('The end time must be after the start time');
  if (b.interview_mode === 'IN_PERSON' && !b.location_text) throw badRequest('An in-person interview needs a location');
  if (b.interview_mode === 'VIDEO' && !b.meeting_url) throw badRequest('A video interview needs a meeting link');

  const others = [...new Set((b.panelist_user_ids || []).map((x) => toId(x, 'panelist user id')))].filter((x) => x !== req.user.id);
  const interviewId = await withTransaction(async (conn) => {
    const r = await query(
      `INSERT INTO Interviews (application_id, interview_type_id, scheduled_start, scheduled_end, interview_mode, location_text, meeting_url)
       VALUES (?,?,?,?,?,?,?)`,
      [a.application_id, toId(b.interview_type_id, 'interview_type_id'), start, end, b.interview_mode, b.location_text || null, b.meeting_url || null], conn);
    await query(`INSERT INTO Interview_Panelists (interview_id, user_id, panelist_role, invitation_status) VALUES (?, ?, 'LEAD', 'ACCEPTED')`,
      [r.insertId, req.user.id], conn);
    for (const uid of others) {
      await query(`INSERT INTO Interview_Panelists (interview_id, user_id, panelist_role) VALUES (?, ?, 'PANELIST')`, [r.insertId, uid], conn);
      await notify(uid, 'Interview panel invitation', `You were added to the panel for "${a.job_title}" on ${start.slice(0, 16)}.`, 'INTERVIEW', conn);
    }
    await notify(a.seeker_user_id, 'Interview scheduled', `An interview for "${a.job_title}" is scheduled on ${start.slice(0, 16)}.`, 'INTERVIEW', conn);
    return r.insertId;
  });
  if (a.status === 'Shortlisted') {
    await query('CALL sp_change_application_status(?, ?, ?, ?)', [a.application_id, 'Interview', req.user.id, 'Interview scheduled']);
  }
  res.status(201).json({ interview_id: interviewId });
});

/** Attach panelists (and feedback) to interviews; used by the application detail and the interviews list. */
async function withPanel(interviews) {
  if (!interviews.length) return interviews;
  const ids = interviews.map((i) => i.interview_id);
  const rows = await query(
    `SELECT p.interview_id, p.interview_panelist_id, p.user_id, p.panelist_role, p.invitation_status, u.first_name, u.last_name,
            f.feedback_id, f.technical_score, f.communication_score, f.overall_score, f.recommendation, f.comments, f.submitted_at
       FROM Interview_Panelists p JOIN Users u ON u.user_id = p.user_id
       LEFT JOIN Interview_Feedback f ON f.interview_panelist_id = p.interview_panelist_id
      WHERE p.interview_id IN (?) ORDER BY p.interview_panelist_id`, [ids]);
  return interviews.map((i) => ({ ...i, panelists: rows.filter((r) => r.interview_id === i.interview_id) }));
}

/** GET /api/interviews - as a candidate (own interviews) and as an employer (interviews of the company's jobs). */
router.get('/interviews', async (req, res) => {
  const base = `SELECT i.interview_id, i.application_id, t.type_name, i.scheduled_start, i.scheduled_end, i.interview_mode,
                       i.location_text, i.meeting_url, i.interview_status, j.job_title, c.company_name,
                       cu.first_name AS candidate_first_name, cu.last_name AS candidate_last_name
                  FROM Interviews i
                  JOIN Interview_Types t ON t.interview_type_id = i.interview_type_id
                  JOIN Applications a ON a.application_id = i.application_id
                  JOIN Job_Postings j ON j.job_id = a.job_id
                  JOIN Companies c ON c.company_id = j.company_id
                  JOIN Job_Seekers js ON js.seeker_id = a.seeker_id
                  JOIN Users cu ON cu.user_id = js.user_id`;
  const out = { asCandidate: [], asEmployer: [] };
  if (req.user.seekerId) {
    out.asCandidate = await query(`${base} WHERE a.seeker_id = ? ORDER BY i.scheduled_start DESC`, [req.user.seekerId]);
  }
  if (req.user.companyIds.length) {
    const list = await query(`${base} WHERE j.company_id IN (?) ORDER BY i.scheduled_start DESC`, [req.user.companyIds]);
    out.asEmployer = (await withPanel(list)).map((i) => ({ ...i, mine: i.panelists.find((p) => p.user_id === req.user.id) || null }));
  }
  res.json(out);
});

async function loadInterview(req) {
  const id = toId(req.params.id, 'interview id');
  const [i] = await query(
    `SELECT i.*, a.seeker_id, j.company_id, j.job_title FROM Interviews i
       JOIN Applications a ON a.application_id = i.application_id
       JOIN Job_Postings j ON j.job_id = a.job_id WHERE i.interview_id = ?`, [id]);
  if (!i) throw notFound('Interview not found');
  return i;
}

/** PATCH /api/interviews/:id/status { status: COMPLETED | CANCELLED | NO_SHOW } (company people only). */
router.patch('/interviews/:id/status', async (req, res) => {
  const i = await loadInterview(req);
  if (!req.user.companyIds.includes(i.company_id)) throw forbidden();
  need(req.body, ['status']);
  await query('UPDATE Interviews SET interview_status = ? WHERE interview_id = ?', [req.body.status, i.interview_id]);
  if (req.body.status === 'CANCELLED') {
    const [s] = await query('SELECT user_id FROM Job_Seekers WHERE seeker_id = ?', [i.seeker_id]);
    await notify(s.user_id, 'Interview cancelled', `Your interview for "${i.job_title}" was cancelled.`, 'INTERVIEW');
  }
  res.json({ ok: true });
});

/** PATCH /api/interviews/:id/response { status: ACCEPTED | DECLINED } - a panelist answers the invitation. */
router.patch('/interviews/:id/response', async (req, res) => {
  const i = await loadInterview(req);
  need(req.body, ['status']);
  if (!['ACCEPTED', 'DECLINED'].includes(req.body.status)) throw badRequest('status must be ACCEPTED or DECLINED');
  const r = await query('UPDATE Interview_Panelists SET invitation_status = ? WHERE interview_id = ? AND user_id = ?',
    [req.body.status, i.interview_id, req.user.id]);
  if (!r.affectedRows) throw forbidden('You are not on this interview panel');
  res.json({ ok: true });
});

/** POST /api/interviews/:id/feedback - a panelist submits one evaluation, after the interview is COMPLETED. */
router.post('/interviews/:id/feedback', async (req, res) => {
  const i = await loadInterview(req);
  const [p] = await query('SELECT interview_panelist_id FROM Interview_Panelists WHERE interview_id = ? AND user_id = ?', [i.interview_id, req.user.id]);
  if (!p) throw forbidden('Only panelists of this interview can submit feedback');
  if (i.interview_status !== 'COMPLETED') throw unprocessable('Feedback can be submitted once the interview is marked as completed');
  const b = req.body || {};
  need(b, ['overall_score', 'recommendation']);
  const r = await query(
    `INSERT INTO Interview_Feedback (interview_panelist_id, technical_score, communication_score, overall_score, recommendation, comments)
     VALUES (?,?,?,?,?,?)`,
    [p.interview_panelist_id, b.technical_score || null, b.communication_score || null, b.overall_score, b.recommendation, b.comments || null]);
  res.status(201).json({ feedback_id: r.insertId });
});

// ------------------------------------------------------------------ offers

/**
 * POST /api/applications/:id/offers
 * { employment_type, offered_salary?, currency_id?, expiry_date?, terms_summary? }
 * Only one PENDING offer per application (database rule). An Interview-stage application moves to Offered.
 */
router.post('/applications/:id/offers', async (req, res) => {
  const a = await loadApp(toId(req.params.id, 'application id'));
  requireCompany(req, a);
  const b = req.body || {};
  need(b, ['employment_type']);
  if (!['Interview', 'Offered'].includes(a.status)) throw unprocessable('Offers can be issued for applications at the Interview or Offered stage');
  const salary = b.offered_salary === '' || b.offered_salary == null ? null : Number(b.offered_salary);
  if (salary !== null && !(salary > 0)) throw badRequest('The salary must be greater than zero');
  if (salary !== null && !b.currency_id) throw badRequest('Choose a currency for the salary');
  const [pending] = await query("SELECT offer_id FROM Offers WHERE application_id = ? AND offer_status = 'PENDING'", [a.application_id]);
  if (pending) throw new HttpError(409, 'This application already has a pending offer. Withdraw it before issuing a new one');

  const r = await query(
    `INSERT INTO Offers (application_id, issued_by_user_id, offered_salary, currency_id, employment_type, offer_date, expiry_date, terms_summary)
     VALUES (?,?,?,?,?,CURDATE(),?,?)`,
    [a.application_id, req.user.id, salary, salary === null ? null : toId(b.currency_id, 'currency_id'), b.employment_type,
     b.expiry_date || null, b.terms_summary || null]);
  if (a.status === 'Interview') {
    await query('CALL sp_change_application_status(?, ?, ?, ?)', [a.application_id, 'Offered', req.user.id, 'Offer issued']);
  }
  await notify(a.seeker_user_id, 'You received an offer', `You have a job offer for "${a.job_title}". Open your applications to respond.`, 'OFFER');
  res.status(201).json({ offer_id: r.insertId });
});

/**
 * PATCH /api/offers/:id { status }
 * Candidate: ACCEPTED or DECLINED (not after the expiry date). Company: WITHDRAWN.
 * Accepting does not hire by itself; the employer then moves the application to Hired.
 */
router.patch('/offers/:id', async (req, res) => {
  const id = toId(req.params.id, 'offer id');
  need(req.body, ['status']);
  const status = req.body.status;
  const [o] = await query(
    `SELECT o.*, a.seeker_id, j.company_id, j.job_title, js.user_id AS seeker_user_id
       FROM Offers o JOIN Applications a ON a.application_id = o.application_id
       JOIN Job_Postings j ON j.job_id = a.job_id JOIN Job_Seekers js ON js.seeker_id = a.seeker_id
      WHERE o.offer_id = ?`, [id]);
  if (!o) throw notFound('Offer not found');
  const isCandidate = req.user.seekerId === o.seeker_id;
  const isCompany = req.user.companyIds.includes(o.company_id);

  if (isCandidate && ['ACCEPTED', 'DECLINED'].includes(status)) {
    if (o.offer_status === 'PENDING' && o.expiry_date && new Date(o.expiry_date) < new Date(new Date().toDateString())) {
      await query("UPDATE Offers SET offer_status = 'EXPIRED' WHERE offer_id = ?", [id]);
      throw unprocessable('This offer has expired');
    }
    await query('UPDATE Offers SET offer_status = ? WHERE offer_id = ?', [status, id]);
    await notify(o.issued_by_user_id, `Offer ${status.toLowerCase()}`, `The candidate ${status.toLowerCase()} your offer for "${o.job_title}".`, 'OFFER');
  } else if (isCompany && status === 'WITHDRAWN') {
    await query("UPDATE Offers SET offer_status = 'WITHDRAWN' WHERE offer_id = ?", [id]);
    await notify(o.seeker_user_id, 'Offer withdrawn', `The offer for "${o.job_title}" was withdrawn.`, 'OFFER');
  } else {
    throw forbidden('You cannot make this change to the offer');
  }
  res.json({ ok: true });
});

module.exports = router;
module.exports.withPanel = withPanel;

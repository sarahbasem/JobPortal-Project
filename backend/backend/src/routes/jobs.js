const router = require('express').Router();
const { query, withTransaction } = require('../db');
const { authenticate, optionalAuth, requireEmployer } = require('../middleware/auth');
const { badRequest, forbidden, notFound, need, toId } = require('../utils/http');

const OPEN = `j.publication_status = 'PUBLISHED' AND (j.application_deadline IS NULL OR j.application_deadline >= NOW())`;

/**
 * GET /api/jobs  - search open jobs
 * Query: q, category_id, job_type_id, experience_level_id, work_mode, city_id, skill_id,
 *        min_salary, page (1), limit (20, max 50)
 */
router.get('/', async (req, res) => {
  const q = req.query;
  const where = [OPEN];
  const params = [];
  if (q.q) {
    where.push('(j.job_title LIKE ? OR j.job_description LIKE ? OR c.company_name LIKE ?)');
    const like = `%${String(q.q).trim()}%`;
    params.push(like, like, like);
  }
  for (const [param, col] of [['category_id', 'j.category_id'], ['job_type_id', 'j.job_type_id'], ['experience_level_id', 'j.experience_level_id']]) {
    if (q[param]) { where.push(`${col} = ?`); params.push(toId(q[param], param)); }
  }
  if (q.work_mode) {
    if (!['ONSITE', 'REMOTE', 'HYBRID'].includes(q.work_mode)) throw badRequest('work_mode must be ONSITE, REMOTE or HYBRID');
    where.push('j.work_mode = ?'); params.push(q.work_mode);
  }
  if (q.city_id) { where.push('EXISTS (SELECT 1 FROM Job_Locations jl WHERE jl.job_id = j.job_id AND jl.city_id = ?)'); params.push(toId(q.city_id, 'city_id')); }
  if (q.skill_id) { where.push('EXISTS (SELECT 1 FROM Job_Skills js WHERE js.job_id = j.job_id AND js.skill_id = ?)'); params.push(toId(q.skill_id, 'skill_id')); }
  if (q.min_salary) { where.push('j.maximum_salary >= ?'); params.push(Number(q.min_salary)); }

  const page = Math.max(1, parseInt(q.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(q.limit, 10) || 20));
  const from = `FROM Job_Postings j
      JOIN Companies c ON c.company_id = j.company_id
      JOIN Job_Categories jc ON jc.category_id = j.category_id
      JOIN Job_Types jt ON jt.job_type_id = j.job_type_id
      LEFT JOIN Experience_Levels el ON el.experience_level_id = j.experience_level_id
      LEFT JOIN Currencies cur ON cur.currency_id = j.currency_id
      WHERE ${where.join(' AND ')}`;

  const [{ total }] = await query(`SELECT COUNT(*) AS total ${from}`, params);
  const jobs = await query(
    `SELECT j.job_id, j.job_title, c.company_id, c.company_name, jc.category_name, jt.type_name AS job_type,
            el.level_name AS experience_level, j.work_mode, j.minimum_salary, j.maximum_salary,
            cur.currency_code, j.number_of_openings, j.posted_at, j.application_deadline,
            (SELECT GROUP_CONCAT(DISTINCT ci.city_name ORDER BY ci.city_name SEPARATOR ', ')
               FROM Job_Locations jl JOIN Cities ci ON ci.city_id = jl.city_id WHERE jl.job_id = j.job_id) AS locations
     ${from} ORDER BY j.posted_at DESC, j.job_id DESC LIMIT ? OFFSET ?`,
    [...params, limit, (page - 1) * limit]);
  res.json({ page, limit, total, pages: Math.ceil(total / limit), jobs });
});

/** GET /api/jobs/:id - full detail. Non-published jobs are visible only to the owning company. */
router.get('/:id', optionalAuth, async (req, res) => {
  const id = toId(req.params.id, 'job id');
  const [job] = await query(
    `SELECT j.*, c.company_name, c.description AS company_description, c.website_url, c.company_size,
            jc.category_name, jt.type_name AS job_type, el.level_name AS experience_level, cur.currency_code
       FROM Job_Postings j
       JOIN Companies c ON c.company_id = j.company_id
       JOIN Job_Categories jc ON jc.category_id = j.category_id
       JOIN Job_Types jt ON jt.job_type_id = j.job_type_id
       LEFT JOIN Experience_Levels el ON el.experience_level_id = j.experience_level_id
       LEFT JOIN Currencies cur ON cur.currency_id = j.currency_id
      WHERE j.job_id = ?`, [id]);
  const isOwner = req.user?.companyIds.includes(job?.company_id);
  if (!job || (job.publication_status !== 'PUBLISHED' && !isOwner)) throw notFound('Job not found');

  const [skills, requirements, benefits, locations, questions, [internship], [volunteer]] = await Promise.all([
    query(`SELECT s.skill_id, s.skill_name, js.is_required, js.minimum_proficiency, js.importance_weight
             FROM Job_Skills js JOIN Skills s ON s.skill_id = js.skill_id WHERE js.job_id = ?
            ORDER BY js.importance_weight DESC`, [id]),
    query('SELECT requirement_text, requirement_type, is_mandatory FROM Job_Requirements WHERE job_id = ?', [id]),
    query(`SELECT b.benefit_name, jb.benefit_details FROM Job_Benefits jb JOIN Benefits b ON b.benefit_id = jb.benefit_id WHERE jb.job_id = ?`, [id]),
    query(`SELECT ci.city_name, co.country_name, jl.location_type, jl.address_text
             FROM Job_Locations jl JOIN Cities ci ON ci.city_id = jl.city_id JOIN Countries co ON co.country_id = ci.country_id
            WHERE jl.job_id = ?`, [id]),
    query('SELECT question_id, question_text, question_type, is_required, display_order FROM Job_Questions WHERE job_id = ? ORDER BY display_order', [id]),
    query(`SELECT i.*, cur.currency_code AS stipend_currency FROM Internship_Details i
             LEFT JOIN Currencies cur ON cur.currency_id = i.stipend_currency_id WHERE i.job_id = ?`, [id]),
    query('SELECT * FROM Volunteer_Details WHERE job_id = ?', [id]),
  ]);

  const out = { ...job, skills, requirements, benefits, locations, questions, internship: internship || null, volunteer: volunteer || null };
  if (req.user?.seekerId) {
    const [app] = await query(
      `SELECT a.application_id, s.status_name FROM Applications a JOIN Application_Statuses s ON s.status_id = a.current_status_id
        WHERE a.seeker_id = ? AND a.job_id = ?`, [req.user.seekerId, id]);
    const [saved] = await query('SELECT 1 AS x FROM Saved_Jobs WHERE seeker_id = ? AND job_id = ?', [req.user.seekerId, id]);
    out.myApplication = app || null;
    out.saved = !!saved;
    // record the view (anonymous views are logged with a NULL user)
    await query('INSERT INTO Job_Views (job_id, user_id) VALUES (?, ?)', [id, req.user.id]);
  } else {
    await query('INSERT INTO Job_Views (job_id, user_id) VALUES (?, NULL)', [id]);
  }
  res.json(out);
});

/**
 * POST /api/jobs - create a posting (employer or linked recruiter).
 * Body: company_id, category_id, job_type_id, job_title, job_description, work_mode, publish?,
 *       experience_level_id?, minimum_salary?, maximum_salary?, currency_id?, number_of_openings?,
 *       minimum_experience_years?, maximum_experience_years?, application_deadline?,
 *       skills?: [{ skill_id, is_required?, minimum_proficiency?, importance_weight? }],
 *       requirements?: [{ requirement_text, requirement_type?, is_mandatory? }],
 *       locations?: [{ city_id, location_type, address_text? }], benefit_ids?: [], questions?: [{ question_text, question_type, is_required? }],
 *       internship?: { duration_weeks, is_paid, monthly_stipend?, stipend_currency_id?, academic_credit_available?, requires_university_enrollment?, may_convert_to_full_time? }  (job type Internship only)
 *       volunteer?: { cause_area, hours_per_week, duration_weeks, expenses_covered?, provides_certificate? }  (job type Volunteering only)
 * Rules C6/C7/C23 are enforced by the database triggers.
 */
router.post('/', authenticate, requireEmployer, async (req, res) => {
  const b = req.body || {};
  need(b, ['company_id', 'category_id', 'job_type_id', 'job_title', 'job_description', 'work_mode']);
  const companyId = toId(b.company_id, 'company_id');
  if (!req.user.companyIds.includes(companyId)) throw forbidden('You cannot post jobs for this company');

  const jobId = await withTransaction(async (conn) => {
    const r = await query(
      `INSERT INTO Job_Postings
         (company_id, posted_by_user_id, category_id, job_type_id, experience_level_id, job_title, job_description,
          minimum_salary, maximum_salary, currency_id, work_mode, minimum_experience_years, maximum_experience_years,
          number_of_openings, publication_status, application_deadline)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [companyId, req.user.id, b.category_id, b.job_type_id, b.experience_level_id || null, b.job_title, b.job_description,
       b.minimum_salary ?? null, b.maximum_salary ?? null, b.currency_id ?? null, b.work_mode,
       b.minimum_experience_years ?? null, b.maximum_experience_years ?? null,
       b.number_of_openings ?? 1, b.publish ? 'PUBLISHED' : 'DRAFT', b.application_deadline || null], conn);
    const id = r.insertId;
    for (const s of b.skills || []) {
      await query('INSERT INTO Job_Skills (job_id, skill_id, is_required, minimum_proficiency, importance_weight) VALUES (?,?,?,?,?)',
        [id, s.skill_id, s.is_required ?? true, s.minimum_proficiency || null, s.importance_weight ?? 1], conn);
    }
    for (const rq of b.requirements || []) {
      if (!String(rq.requirement_text || '').trim()) continue;
      await query('INSERT INTO Job_Requirements (job_id, requirement_text, requirement_type, is_mandatory) VALUES (?,?,?,?)',
        [id, String(rq.requirement_text).trim(), rq.requirement_type || 'OTHER', rq.is_mandatory ?? true], conn);
    }
    for (const l of b.locations || []) {
      await query('INSERT INTO Job_Locations (job_id, city_id, location_type, address_text) VALUES (?,?,?,?)',
        [id, l.city_id, l.location_type || b.work_mode, l.address_text || null], conn);
    }
    for (const benefitId of b.benefit_ids || []) {
      await query('INSERT INTO Job_Benefits (job_id, benefit_id) VALUES (?,?)', [id, benefitId], conn);
    }
    // Type-specific terms (rules C20/C21 are checked by triggers; the pay CHECK is on the table)
    if (b.internship) {
      const i = b.internship;
      need(i, ['duration_weeks']);
      await query(
        `INSERT INTO Internship_Details (job_id, duration_weeks, is_paid, monthly_stipend, stipend_currency_id,
           academic_credit_available, requires_university_enrollment, may_convert_to_full_time) VALUES (?,?,?,?,?,?,?,?)`,
        [id, i.duration_weeks, i.is_paid ? 1 : 0, i.is_paid ? i.monthly_stipend : null, i.is_paid ? i.stipend_currency_id : null,
         i.academic_credit_available ? 1 : 0, i.requires_university_enrollment ? 1 : 0, i.may_convert_to_full_time ? 1 : 0], conn);
    }
    if (b.volunteer) {
      const v = b.volunteer;
      need(v, ['cause_area', 'hours_per_week', 'duration_weeks']);
      await query(
        `INSERT INTO Volunteer_Details (job_id, cause_area, hours_per_week, duration_weeks, expenses_covered, provides_certificate)
         VALUES (?,?,?,?,?,?)`,
        [id, v.cause_area, v.hours_per_week, v.duration_weeks, v.expenses_covered ? 1 : 0, v.provides_certificate ? 1 : 0], conn);
    }
    let order = 1;
    for (const qn of b.questions || []) {
      await query('INSERT INTO Job_Questions (job_id, question_text, question_type, is_required, display_order) VALUES (?,?,?,?,?)',
        [id, qn.question_text, qn.question_type || 'TEXT', qn.is_required ?? true, order++], conn);
    }
    return id;
  });
  res.status(201).json({ job_id: jobId });
});

/** PATCH /api/jobs/:id/status  { publication_status } - publish, close, archive (lifecycle checked by trigger). */
router.patch('/:id/status', authenticate, requireEmployer, async (req, res) => {
  const id = toId(req.params.id, 'job id');
  need(req.body, ['publication_status']);
  const [job] = await query('SELECT company_id FROM Job_Postings WHERE job_id = ?', [id]);
  if (!job) throw notFound('Job not found');
  if (!req.user.companyIds.includes(job.company_id)) throw forbidden('This job belongs to another company');
  await query('UPDATE Job_Postings SET publication_status = ? WHERE job_id = ?', [req.body.publication_status, id]);
  res.json({ ok: true });
});

module.exports = router;

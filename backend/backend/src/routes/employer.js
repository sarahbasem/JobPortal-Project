const router = require('express').Router();
const { query } = require('../db');
const { authenticate, requireEmployer } = require('../middleware/auth');
const { forbidden, notFound, toId } = require('../utils/http');

router.use(authenticate, requireEmployer);

/** GET /api/employer/companies - companies the user can act for. */
router.get('/companies', async (req, res) => {
  const rows = await query(
    'SELECT company_id, company_name, verification_status FROM Companies WHERE company_id IN (?) ORDER BY company_name',
    [req.user.companyIds]);
  res.json(rows);
});

/** GET /api/employer/jobs - all jobs (any status) of those companies, with views & application counts (v_job_conversion). */
router.get('/jobs', async (req, res) => {
  const rows = await query(
    `SELECT j.job_id, j.job_title, j.company_id, c.company_name, j.publication_status, j.posted_at,
            j.application_deadline, j.number_of_openings,
            COALESCE(vc.views, 0) AS views,
            COALESCE(vc.applications, 0) AS applications
       FROM Job_Postings j
       JOIN Companies c ON c.company_id = j.company_id
       LEFT JOIN v_job_conversion vc ON vc.job_id = j.job_id
      WHERE j.company_id IN (?) ORDER BY j.created_at DESC`, [req.user.companyIds]);
  res.json(rows);
});

/** GET /api/employer/jobs/:id/applications?status=  - the pipeline for one job (summary backed by v_application_pipeline). */
router.get('/jobs/:id/applications', async (req, res) => {
  const jobId = toId(req.params.id, 'job id');
  const [job] = await query('SELECT company_id, job_title FROM Job_Postings WHERE job_id = ?', [jobId]);
  if (!job) throw notFound('Job not found');
  if (!req.user.companyIds.includes(job.company_id)) throw forbidden('This job belongs to another company');

  const params = [jobId];
  let statusFilter = '';
  if (req.query.status) { statusFilter = 'AND s.status_name = ?'; params.push(req.query.status); }
  const applications = await query(
    `SELECT a.application_id, a.applied_at, s.status_name AS status, js.seeker_id,
            u.first_name, u.last_name, u.email, js.current_job_title, js.years_of_experience, ms.overall_score AS match_score
       FROM Applications a
       JOIN Application_Statuses s ON s.status_id = a.current_status_id
       JOIN Job_Seekers js ON js.seeker_id = a.seeker_id
       JOIN Users u ON u.user_id = js.user_id
       LEFT JOIN Match_Scores ms ON ms.seeker_id = a.seeker_id AND ms.job_id = a.job_id
      WHERE a.job_id = ? ${statusFilter} ORDER BY a.applied_at DESC`, params);
  const summary = await query(
    `SELECT status_name AS status, applications AS count FROM v_application_pipeline WHERE job_id = ?`, [jobId]);
  res.json({ job: { job_id: jobId, job_title: job.job_title }, summary, applications });
});

module.exports = router;

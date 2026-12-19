const router = require('express').Router();
const { query } = require('../db');
const { authenticate, requireSeeker } = require('../middleware/auth');
const { toId, notFound } = require('../utils/http');

router.use(authenticate, requireSeeker);

/** GET /api/saved - bookmarked jobs. */
router.get('/', async (req, res) => {
  res.json(await query(
    `SELECT sj.saved_at, j.job_id, j.job_title, c.company_name, j.publication_status, j.application_deadline
       FROM Saved_Jobs sj JOIN Job_Postings j ON j.job_id = sj.job_id JOIN Companies c ON c.company_id = j.company_id
      WHERE sj.seeker_id = ? ORDER BY sj.saved_at DESC`, [req.user.seekerId]));
});

/** POST /api/saved/:jobId */
router.post('/:jobId', async (req, res) => {
  const jobId = toId(req.params.jobId, 'job id');
  const [job] = await query('SELECT 1 AS x FROM Job_Postings WHERE job_id = ?', [jobId]);
  if (!job) throw notFound('Job not found');
  await query('INSERT IGNORE INTO Saved_Jobs (seeker_id, job_id) VALUES (?, ?)', [req.user.seekerId, jobId]);
  res.status(201).json({ ok: true });
});

/** DELETE /api/saved/:jobId */
router.delete('/:jobId', async (req, res) => {
  await query('DELETE FROM Saved_Jobs WHERE seeker_id = ? AND job_id = ?', [req.user.seekerId, toId(req.params.jobId, 'job id')]);
  res.json({ ok: true });
});

module.exports = router;

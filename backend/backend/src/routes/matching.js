// Job matching (Module 7): rule-based fit between a seeker's profile and published jobs, stored in Match_Scores.
// algorithm 'rules-v1', all scores 0-100:
//   skills     weighted share of the job's skills the seeker has (weight = importance_weight, x2 if required); a skill held below the
//              minimum proficiency counts for half; a job without skills scores 50
//   experience years of experience against the job's min/max years (or its experience level); no requirement scores 80
//   location   remote job 100; seeker's preferred work mode equals the job's 80; willing to relocate 60; otherwise 40
//   overall    0.60 skills + 0.25 experience + 0.15 location
const router = require('express').Router();
const { query, withTransaction } = require('../db');
const { authenticate, requireSeeker } = require('../middleware/auth');

router.use(authenticate, requireSeeker);
const VERSION = 'rules-v1';
const RANK = { BEGINNER: 1, INTERMEDIATE: 2, ADVANCED: 3, EXPERT: 4 };
const round = (n) => Math.round(n * 100) / 100;

function scoreJob(job, jobSkills, seeker, mySkills, pref) {
  let skills = 50;
  if (jobSkills.length) {
    let got = 0; let total = 0;
    for (const s of jobSkills) {
      const w = s.importance_weight * (s.is_required ? 2 : 1);
      total += w;
      const mine = mySkills.get(s.skill_id);
      if (mine !== undefined) got += w * (s.minimum_proficiency && RANK[mine || 'BEGINNER'] < RANK[s.minimum_proficiency] ? 0.5 : 1);
    }
    skills = (got / total) * 100;
  }
  const years = Number(seeker.years_of_experience || 0);
  const min = job.minimum_experience_years ?? job.level_min;
  const max = job.maximum_experience_years ?? job.level_max;
  let experience = 80;
  if (min !== null && min !== undefined) experience = years >= min ? (max !== null && max !== undefined && years > max + 3 ? 85 : 100) : (min > 0 ? (years / min) * 100 : 100);
  let location = 40;
  if (job.work_mode === 'REMOTE') location = 100;
  else if (pref?.work_mode && pref.work_mode === job.work_mode) location = 80;
  else if (pref?.willing_to_relocate) location = 60;
  const overall = skills * 0.6 + experience * 0.25 + location * 0.15;
  return { skills: round(skills), experience: round(experience), location: round(location), overall: round(overall) };
}

/** POST /api/matching/refresh - recomputes the seeker's scores for every published job. */
router.post('/refresh', async (req, res) => {
  const seekerId = req.user.seekerId;
  const [[seeker], pref, mine, jobs, jskills] = await Promise.all([
    query('SELECT years_of_experience FROM Job_Seekers WHERE seeker_id = ?', [seekerId]).then((r) => [r[0]]),
    query('SELECT work_mode, willing_to_relocate FROM Job_Preferences WHERE seeker_id = ?', [seekerId]).then((r) => r[0]),
    query('SELECT skill_id, proficiency_level FROM Seeker_Skills WHERE seeker_id = ?', [seekerId]),
    query(`SELECT j.job_id, j.work_mode, j.minimum_experience_years, j.maximum_experience_years, el.minimum_years AS level_min, el.maximum_years AS level_max
             FROM Job_Postings j LEFT JOIN Experience_Levels el ON el.experience_level_id = j.experience_level_id WHERE j.publication_status = 'PUBLISHED'`),
    query("SELECT js.job_id, js.skill_id, js.is_required, js.minimum_proficiency, js.importance_weight FROM Job_Skills js JOIN Job_Postings j ON j.job_id = js.job_id WHERE j.publication_status = 'PUBLISHED'"),
  ]);
  const mySkills = new Map(mine.map((s) => [s.skill_id, s.proficiency_level]));
  await withTransaction(async (conn) => {
    for (const j of jobs) {
      const sc = scoreJob(j, jskills.filter((s) => s.job_id === j.job_id), seeker, mySkills, pref);
      await query(
        `INSERT INTO Match_Scores (seeker_id, job_id, skills_score, experience_score, location_score, overall_score, algorithm_version)
         VALUES (?,?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE skills_score = VALUES(skills_score), experience_score = VALUES(experience_score), location_score = VALUES(location_score),
           overall_score = VALUES(overall_score), algorithm_version = VALUES(algorithm_version), calculated_at = NOW()`,
        [seekerId, j.job_id, sc.skills, sc.experience, sc.location, sc.overall, VERSION], conn);
    }
  });
  res.json({ ok: true, jobs: jobs.length, algorithm: VERSION });
});

/** GET /api/matching/mine - best matches among jobs that are still open, with the skills the seeker is missing. */
router.get('/mine', async (req, res) => {
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const rows = await query(
    `SELECT ms.job_id, ms.skills_score, ms.experience_score, ms.location_score, ms.overall_score, ms.calculated_at, ms.algorithm_version,
            j.job_title, j.work_mode, c.company_name,
            EXISTS (SELECT 1 FROM Applications a WHERE a.seeker_id = ms.seeker_id AND a.job_id = ms.job_id) AS applied
       FROM Match_Scores ms JOIN Job_Postings j ON j.job_id = ms.job_id JOIN Companies c ON c.company_id = j.company_id
      WHERE ms.seeker_id = ? AND j.publication_status = 'PUBLISHED' AND (j.application_deadline IS NULL OR j.application_deadline > NOW())
      ORDER BY ms.overall_score DESC, ms.job_id LIMIT ${limit}`, [req.user.seekerId]);
  const ids = rows.map((r) => r.job_id);
  const missing = ids.length ? await query(
    `SELECT js.job_id, s.skill_name FROM Job_Skills js JOIN Skills s ON s.skill_id = js.skill_id
      WHERE js.job_id IN (?) AND js.is_required = 1 AND js.skill_id NOT IN (SELECT skill_id FROM Seeker_Skills WHERE seeker_id = ?)`, [ids, req.user.seekerId]) : [];
  res.json(rows.map((r) => ({ ...r, missing_skills: missing.filter((m) => m.job_id === r.job_id).map((m) => m.skill_name) })));
});

module.exports = router;
module.exports.scoreJob = scoreJob;

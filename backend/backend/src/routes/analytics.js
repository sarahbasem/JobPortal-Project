const router = require('express').Router();
const { query } = require('../db');
const { authenticate, requireEmployer, requireSeeker } = require('../middleware/auth');
const { forbidden, notFound, toId } = require('../utils/http');

/**
 * GET /api/analytics/overview - public platform snapshot + top categories & skills
 * Backed by: v_gold_platform_overview, v_gold_category_demand, v_gold_skill_demand
 */
router.get('/overview', async (req, res) => {
  const limit = Math.min(25, Math.max(1, parseInt(req.query.limit, 10) || 6));
  const [[platform], topCategories, topSkills] = await Promise.all([
    query('SELECT * FROM v_gold_platform_overview'),
    query(
      `SELECT category_id, category_name, parent_category_name, open_jobs, open_positions,
              total_applications, avg_min_salary, avg_max_salary
         FROM v_gold_category_demand
        WHERE open_jobs > 0
        ORDER BY open_jobs DESC, total_applications DESC
        LIMIT ?`,
      [limit],
    ),
    query(
      `SELECT skill_id, skill_name, skill_category, open_job_count, required_job_count,
              seeker_count, supply_to_demand_ratio
         FROM v_gold_skill_demand
        WHERE open_job_count > 0
        ORDER BY open_job_count DESC, required_job_count DESC, skill_name ASC
        LIMIT ?`,
      [limit],
    ),
  ]);
  res.json({ platform: platform || null, topCategories, topSkills });
});

/** GET /api/analytics/categories - full market demand & salary benchmarks by category */
router.get('/categories', async (_req, res) => {
  const rows = await query(
    `SELECT * FROM v_gold_category_demand
      WHERE total_jobs > 0
      ORDER BY open_jobs DESC, total_applications DESC, category_name ASC`,
  );
  res.json(rows);
});

/** GET /api/analytics/skills?limit=20 - skill demand vs. seeker supply */
router.get('/skills', async (req, res) => {
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const rows = await query(
    `SELECT * FROM v_gold_skill_demand
      ORDER BY open_job_count DESC, seeker_count DESC, skill_name ASC
      LIMIT ?`,
    [limit],
  );
  res.json(rows);
});

/**
 * GET /api/analytics/employer - company summaries + per-job funnel performance
 * Backed by: v_gold_company_hiring_summary, v_gold_employer_job_performance
 */
router.get('/employer', authenticate, requireEmployer, async (req, res) => {
  const [companies, jobs] = await Promise.all([
    query(
      `SELECT * FROM v_gold_company_hiring_summary
        WHERE company_id IN (?)
        ORDER BY company_name`,
      [req.user.companyIds],
    ),
    query(
      `SELECT * FROM v_gold_employer_job_performance
        WHERE company_id IN (?)
        ORDER BY posted_at DESC, job_id DESC`,
      [req.user.companyIds],
    ),
  ]);
  res.json({ companies, jobs });
});

/**
 * GET /api/analytics/employer/jobs/:id - detailed performance + status pipeline for one job
 * Backed by: v_gold_employer_job_performance, v_application_pipeline, v_job_conversion
 */
router.get('/employer/jobs/:id', authenticate, requireEmployer, async (req, res) => {
  const jobId = toId(req.params.id, 'job id');
  const [job] = await query('SELECT * FROM v_gold_employer_job_performance WHERE job_id = ?', [jobId]);
  if (!job) throw notFound('Job not found');
  if (!req.user.companyIds.includes(job.company_id)) throw forbidden('This job belongs to another company');

  const [pipeline, [conversion]] = await Promise.all([
    query('SELECT status_name AS status, applications AS count FROM v_application_pipeline WHERE job_id = ?', [jobId]),
    query('SELECT views, applications FROM v_job_conversion WHERE job_id = ?', [jobId]),
  ]);
  res.json({ job, conversion: conversion || { views: 0, applications: 0 }, pipeline });
});

/**
 * GET /api/analytics/seeker - signed-in job seeker's funnel & engagement summary
 * Backed by: v_gold_seeker_activity
 */
router.get('/seeker', authenticate, requireSeeker, async (req, res) => {
  const [activity] = await query('SELECT * FROM v_gold_seeker_activity WHERE seeker_id = ?', [req.user.seekerId]);
  if (!activity) throw notFound('Seeker activity not found');
  res.json(activity);
});

module.exports = router;

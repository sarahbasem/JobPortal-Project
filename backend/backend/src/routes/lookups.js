const router = require('express').Router();
const { query } = require('../db');

/** GET /api/lookups - every reference list the frontend needs for forms and filters. */
router.get('/', async (_req, res) => {
  const [categories, jobTypes, levels, industries, skills, benefits, cities, currencies, languages, interviewTypes, statuses] =
    await Promise.all([
      query('SELECT category_id, category_name, parent_category_id FROM Job_Categories ORDER BY category_name'),
      query('SELECT job_type_id, type_name FROM Job_Types ORDER BY job_type_id'),
      query('SELECT experience_level_id, level_name, minimum_years, maximum_years FROM Experience_Levels ORDER BY minimum_years'),
      query('SELECT industry_id, industry_name FROM Industries ORDER BY industry_name'),
      query('SELECT s.skill_id, s.skill_name, sc.category_name FROM Skills s LEFT JOIN Skill_Categories sc ON sc.skill_category_id = s.skill_category_id ORDER BY s.skill_name'),
      query('SELECT benefit_id, benefit_name FROM Benefits ORDER BY benefit_name'),
      query('SELECT ci.city_id, ci.city_name, ci.region_name, co.country_name FROM Cities ci JOIN Countries co ON co.country_id = ci.country_id ORDER BY co.country_name, ci.city_name'),
      query('SELECT currency_id, currency_code, currency_symbol FROM Currencies ORDER BY currency_code'),
      query('SELECT language_id, language_name FROM Languages ORDER BY language_name'),
      query('SELECT interview_type_id, type_name FROM Interview_Types ORDER BY interview_type_id'),
      query('SELECT status_id, status_name, is_terminal FROM Application_Statuses ORDER BY status_id'),
    ]);
  res.json({ categories, jobTypes, experienceLevels: levels, industries, skills, benefits, cities, currencies, languages, interviewTypes, applicationStatuses: statuses });
});

module.exports = router;

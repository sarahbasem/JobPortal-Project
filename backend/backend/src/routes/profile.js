const router = require('express').Router();
const { query, withTransaction } = require('../db');
const { authenticate, requireSeeker } = require('../middleware/auth');
const { need, toId, buildUpdate, badRequest, notFound } = require('../utils/http');

router.use(authenticate, requireSeeker);

/** GET /api/profile - the seeker's complete profile. */
router.get('/', async (req, res) => {
  const sid = req.user.seekerId;
  const [profile, educations, experiences, resumes, skills, languages, certifications, [preferences]] = await Promise.all([
    query(`SELECT js.seeker_id, u.first_name, u.last_name, u.email, u.phone, js.date_of_birth, js.current_job_title,
                  js.years_of_experience, js.professional_summary, js.profile_visibility
             FROM Job_Seekers js JOIN Users u ON u.user_id = js.user_id WHERE js.seeker_id = ?`, [sid]).then((r) => r[0]),
    query('SELECT * FROM Educations WHERE seeker_id = ? ORDER BY start_date DESC', [sid]),
    query('SELECT * FROM Work_Experiences WHERE seeker_id = ? ORDER BY start_date DESC', [sid]),
    query('SELECT resume_id, file_name, file_url, file_type, is_default, version_number, uploaded_at FROM Resumes WHERE seeker_id = ? ORDER BY uploaded_at DESC', [sid]),
    query(`SELECT s.skill_id, s.skill_name, ss.proficiency_level, ss.years_used FROM Seeker_Skills ss
             JOIN Skills s ON s.skill_id = ss.skill_id WHERE ss.seeker_id = ? ORDER BY s.skill_name`, [sid]),
    query(`SELECT l.language_id, l.language_name, sl.proficiency_level, sl.is_native FROM Seeker_Languages sl
             JOIN Languages l ON l.language_id = sl.language_id WHERE sl.seeker_id = ?`, [sid]),
    query('SELECT * FROM Certifications WHERE seeker_id = ? ORDER BY issue_date DESC', [sid]),
    query('SELECT * FROM Job_Preferences WHERE seeker_id = ?', [sid]),
  ]);
  res.json({ ...profile, educations, experiences, resumes, skills, languages, certifications, preferences: preferences || null });
});

/** PUT /api/profile - update basic fields (send only what changes). */
router.put('/', async (req, res) => {
  const b = req.body || {};
  const u = buildUpdate(b, ['first_name', 'last_name', 'phone']);
  const s = buildUpdate(b, ['date_of_birth', 'current_job_title', 'years_of_experience', 'professional_summary', 'profile_visibility']);
  if (!u.cols.length && !s.cols.length) throw badRequest('Nothing to update');
  await withTransaction(async (conn) => {
    if (u.cols.length) await query(`UPDATE Users SET ${u.sql} WHERE user_id = ?`, [...u.values, req.user.id], conn);
    if (s.cols.length) await query(`UPDATE Job_Seekers SET ${s.sql} WHERE seeker_id = ?`, [...s.values, req.user.seekerId], conn);
  });
  res.json({ ok: true });
});

// ----- Skills (upsert / remove) -----
router.put('/skills/:skillId', async (req, res) => {
  const skillId = toId(req.params.skillId, 'skill id');
  await query(
    `INSERT INTO Seeker_Skills (seeker_id, skill_id, proficiency_level, years_used) VALUES (?,?,?,?)
     ON DUPLICATE KEY UPDATE proficiency_level = VALUES(proficiency_level), years_used = VALUES(years_used)`,
    [req.user.seekerId, skillId, req.body?.proficiency_level || null, req.body?.years_used ?? null]);
  res.json({ ok: true });
});
router.delete('/skills/:skillId', async (req, res) => {
  await query('DELETE FROM Seeker_Skills WHERE seeker_id = ? AND skill_id = ?', [req.user.seekerId, toId(req.params.skillId, 'skill id')]);
  res.json({ ok: true });
});

// ----- Education -----
router.post('/educations', async (req, res) => {
  const b = req.body || {};
  need(b, ['institution_name', 'degree', 'start_date']);
  const r = await query(
    `INSERT INTO Educations (seeker_id, institution_name, degree, field_of_study, start_date, end_date, grade, description)
     VALUES (?,?,?,?,?,?,?,?)`,
    [req.user.seekerId, b.institution_name, b.degree, b.field_of_study || null, b.start_date, b.end_date || null, b.grade || null, b.description || null]);
  res.status(201).json({ education_id: r.insertId });
});
router.delete('/educations/:id', async (req, res) => {
  await query('DELETE FROM Educations WHERE education_id = ? AND seeker_id = ?', [toId(req.params.id), req.user.seekerId]);
  res.json({ ok: true });
});

// ----- Work experience (is_current is derived from end_date) -----
router.post('/experiences', async (req, res) => {
  const b = req.body || {};
  need(b, ['employer_name', 'job_title', 'employment_type', 'start_date']);
  const r = await query(
    `INSERT INTO Work_Experiences (seeker_id, employer_name, job_title, employment_type, start_date, end_date, is_current, responsibilities, achievements)
     VALUES (?,?,?,?,?,?,?,?,?)`,
    [req.user.seekerId, b.employer_name, b.job_title, b.employment_type, b.start_date, b.end_date || null,
     b.end_date ? 0 : 1, b.responsibilities || null, b.achievements || null]);
  res.status(201).json({ experience_id: r.insertId });
});
router.delete('/experiences/:id', async (req, res) => {
  await query('DELETE FROM Work_Experiences WHERE experience_id = ? AND seeker_id = ?', [toId(req.params.id), req.user.seekerId]);
  res.json({ ok: true });
});

// ----- Resumes (metadata only; files themselves would live in file storage) -----
router.post('/resumes', async (req, res) => {
  const b = req.body || {};
  need(b, ['file_name', 'file_url', 'file_type']);
  const id = await withTransaction(async (conn) => {
    if (b.is_default) await query('UPDATE Resumes SET is_default = 0 WHERE seeker_id = ?', [req.user.seekerId], conn);
    const [{ next }] = await query('SELECT COALESCE(MAX(version_number), 0) + 1 AS next FROM Resumes WHERE seeker_id = ?', [req.user.seekerId], conn);
    const r = await query(
      'INSERT INTO Resumes (seeker_id, file_name, file_url, file_type, is_default, version_number) VALUES (?,?,?,?,?,?)',
      [req.user.seekerId, b.file_name, b.file_url, b.file_type, b.is_default ? 1 : 0, next], conn);
    return r.insertId;
  });
  res.status(201).json({ resume_id: id });
});

router.patch('/resumes/:id/default', async (req, res) => {
  const id = toId(req.params.id);
  await withTransaction(async (conn) => {
    const [own] = await query('SELECT resume_id FROM Resumes WHERE resume_id = ? AND seeker_id = ?', [id, req.user.seekerId], conn);
    if (!own) throw notFound('Resume not found');
    await query('UPDATE Resumes SET is_default = 0 WHERE seeker_id = ?', [req.user.seekerId], conn);
    await query('UPDATE Resumes SET is_default = 1 WHERE resume_id = ?', [id], conn);
  });
  res.json({ ok: true });
});
// A resume used by an application cannot be deleted (FK RESTRICT -> 409 from the error handler).
router.delete('/resumes/:id', async (req, res) => {
  await query('DELETE FROM Resumes WHERE resume_id = ? AND seeker_id = ?', [toId(req.params.id), req.user.seekerId]);
  res.json({ ok: true });
});

// ----- Certifications -----
router.post('/certifications', async (req, res) => {
  const b = req.body || {};
  need(b, ['certification_name', 'issuing_organization', 'issue_date']);
  const r = await query(
    `INSERT INTO Certifications (seeker_id, certification_name, issuing_organization, issue_date, expiry_date, credential_id, credential_url)
     VALUES (?,?,?,?,?,?,?)`,
    [req.user.seekerId, b.certification_name, b.issuing_organization, b.issue_date, b.expiry_date || null, b.credential_id || null, b.credential_url || null]);
  res.status(201).json({ certification_id: r.insertId });
});
router.delete('/certifications/:id', async (req, res) => {
  await query('DELETE FROM Certifications WHERE certification_id = ? AND seeker_id = ?', [toId(req.params.id), req.user.seekerId]);
  res.json({ ok: true });
});

// ----- Languages (upsert / remove). Spec rule: is_native only with FLUENT proficiency. -----
router.put('/languages/:languageId', async (req, res) => {
  const b = req.body || {};
  need(b, ['proficiency_level']);
  await query(
    `INSERT INTO Seeker_Languages (seeker_id, language_id, proficiency_level, is_native) VALUES (?,?,?,?)
     ON DUPLICATE KEY UPDATE proficiency_level = VALUES(proficiency_level), is_native = VALUES(is_native)`,
    [req.user.seekerId, toId(req.params.languageId, 'language id'), b.proficiency_level, b.is_native ? 1 : 0]);
  res.json({ ok: true });
});
router.delete('/languages/:languageId', async (req, res) => {
  await query('DELETE FROM Seeker_Languages WHERE seeker_id = ? AND language_id = ?', [req.user.seekerId, toId(req.params.languageId, 'language id')]);
  res.json({ ok: true });
});

// ----- Job preferences (one row per seeker; upsert) -----
router.put('/preferences', async (req, res) => {
  const b = req.body || {};
  const v = (k) => (b[k] === '' || b[k] === undefined ? null : b[k]);
  await query(
    `INSERT INTO Job_Preferences (seeker_id, preferred_job_type_id, preferred_category_id, preferred_min_salary, preferred_max_salary, currency_id, work_mode, willing_to_relocate)
     VALUES (?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE preferred_job_type_id = VALUES(preferred_job_type_id), preferred_category_id = VALUES(preferred_category_id),
       preferred_min_salary = VALUES(preferred_min_salary), preferred_max_salary = VALUES(preferred_max_salary),
       currency_id = VALUES(currency_id), work_mode = VALUES(work_mode), willing_to_relocate = VALUES(willing_to_relocate)`,
    [req.user.seekerId, v('preferred_job_type_id'), v('preferred_category_id'), v('preferred_min_salary'), v('preferred_max_salary'),
     v('currency_id'), v('work_mode'), b.willing_to_relocate ? 1 : 0]);
  res.json({ ok: true });
});

module.exports = router;

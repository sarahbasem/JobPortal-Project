// End-to-end smoke test against the real database. Run: npm test
// It creates a few rows (applications, a company, a job) but no cleanup is needed for demo data.
require('dotenv').config();
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const { pool, query } = require('../src/db');

let base;
let passed = 0;
const PW = 'Password123!';

async function call(method, path, { token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* empty body */ }
  return { status: res.status, data };
}
function check(name, cond, extra = '') {
  assert.ok(cond, `FAILED: ${name} ${extra}`);
  passed++;
  console.log(`  ok  ${name}`);
}
async function login(email) {
  const r = await call('POST', '/api/auth/login', { body: { email, password: PW } });
  assert.equal(r.status, 200, `login ${email}: ${JSON.stringify(r.data)}`);
  return r.data.token;
}

(async () => {
  const server = app.listen(0);
  base = `http://localhost:${server.address().port}`;

  console.log('Public endpoints');
  let r = await call('GET', '/api/health');
  check('health is up', r.status === 200 && r.data.database === 'connected');
  r = await call('GET', '/api/lookups');
  check('lookups return reference lists', r.data.categories.length > 0 && r.data.jobTypes.length >= 5 && r.data.applicationStatuses.length === 8);
  r = await call('GET', '/api/jobs?limit=5');
  check('job search returns open jobs', r.status === 200 && r.data.total > 0 && r.data.jobs.length > 0);
  const total = r.data.total;
  r = await call('GET', '/api/jobs?work_mode=REMOTE&limit=50');
  check('work_mode filter works', r.data.jobs.every((j) => j.work_mode === 'REMOTE') && r.data.total <= total);
  r = await call('GET', '/api/jobs?work_mode=BOGUS');
  check('bad filter value -> 400', r.status === 400);

  console.log('Public analytics endpoints (Gold Views)');
  r = await call('GET', '/api/analytics/overview?limit=5');
  check('analytics overview returns platform KPIs, categories, and skills',
    r.status === 200 && r.data.platform && r.data.platform.open_jobs > 0
    && Array.isArray(r.data.topCategories) && Array.isArray(r.data.topSkills));
  r = await call('GET', '/api/analytics/categories');
  check('analytics categories returns category demand rows', r.status === 200 && Array.isArray(r.data) && r.data.length > 0);
  r = await call('GET', '/api/analytics/skills?limit=10');
  check('analytics skills returns skill demand vs supply rows', r.status === 200 && Array.isArray(r.data) && r.data.length > 0);

  console.log('Pick a seeker and an open job they have not applied to');
  const [pick] = await query(
    `SELECT js.seeker_id, u.email AS seeker_email, j.job_id, j.company_id
       FROM Job_Seekers js JOIN Users u ON u.user_id = js.user_id
       JOIN Job_Postings j ON j.publication_status = 'PUBLISHED' AND (j.application_deadline IS NULL OR j.application_deadline >= NOW())
      WHERE NOT EXISTS (SELECT 1 FROM Applications a WHERE a.seeker_id = js.seeker_id AND a.job_id = j.job_id)
      ORDER BY js.seeker_id, j.job_id LIMIT 1`);
  const [hr] = await query(
    `SELECT u.email FROM Company_Members cm JOIN Users u ON u.user_id = cm.user_id
      WHERE cm.company_id = ? AND cm.membership_status = 'ACTIVE' LIMIT 1`, [pick.company_id]);
  const [outsider] = await query(
    `SELECT u.email FROM Company_Members cm JOIN Users u ON u.user_id = cm.user_id
      WHERE cm.company_id <> ? AND cm.membership_status = 'ACTIVE'
        AND NOT EXISTS (SELECT 1 FROM Company_Members c2 WHERE c2.user_id = cm.user_id AND c2.company_id = ?) LIMIT 1`,
    [pick.company_id, pick.company_id]);
  // The generated data has unknown passwords: give the accounts used here a known one.
  const hash = await bcrypt.hash(PW, 10);
  await query('UPDATE Users SET password_hash = ? WHERE email IN (?, ?, ?)', [hash, pick.seeker_email, hr.email, outsider.email]);

  console.log('Seeker flow');
  r = await call('POST', '/api/auth/login', { body: { email: pick.seeker_email, password: 'wrong-password' } });
  check('wrong password -> 401', r.status === 401);
  r = await call('GET', '/api/applications/mine');
  check('no token -> 401', r.status === 401);
  const seekerToken = await login(pick.seeker_email);
  r = await call('GET', '/api/auth/me', { token: seekerToken });
  check('/me returns seeker context', r.data.seekerId === pick.seeker_id && r.data.roles.includes('Job Seeker'));
  r = await call('GET', `/api/jobs/${pick.job_id}`, { token: seekerToken });
  check('job detail loads with skills/locations/questions', r.status === 200 && Array.isArray(r.data.skills) && r.data.myApplication === null);
  const answers = r.data.questions.map((q) => ({
    question_id: q.question_id,
    answer: q.question_type === 'YES_NO' ? 'Yes' : q.question_type === 'NUMBER' ? '3' : 'Test answer',
  }));

  // required questions unanswered -> rule C16 raised by the procedure
  if (r.data.questions.some((q) => q.is_required)) {
    const bad = await call('POST', '/api/applications', { token: seekerToken, body: { job_id: pick.job_id } });
    check('missing required answers -> 422 (C16)', bad.status === 422, JSON.stringify(bad.data));
  }
  r = await call('POST', '/api/applications', { token: seekerToken, body: { job_id: pick.job_id, cover_letter: 'Smoke test', answers } });
  check('apply -> 201', r.status === 201 && r.data.application_id > 0, JSON.stringify(r.data));
  const appId = r.data.application_id;
  r = await call('POST', '/api/applications', { token: seekerToken, body: { job_id: pick.job_id, answers } });
  check('duplicate application -> 409', r.status === 409);
  r = await call('GET', '/api/applications/mine', { token: seekerToken });
  check('my applications include the new one as Submitted', r.data.some((a) => a.application_id === appId && a.status === 'Submitted'));
  r = await call('PUT', '/api/saved/' + pick.job_id, { token: seekerToken });
  r = await call('POST', '/api/saved/' + pick.job_id, { token: seekerToken });
  check('save job', r.status === 201);
  r = await call('GET', '/api/profile', { token: seekerToken });
  check('profile loads', r.status === 200 && Array.isArray(r.data.skills) && r.data.seeker_id === pick.seeker_id);
  const eduDate = new Date(Date.now() - (1000 + Math.floor(Math.random() * 5000)) * 864e5).toISOString().slice(0, 10);
  r = await call('POST', '/api/profile/educations', { token: seekerToken, body: { institution_name: 'Test Uni', degree: 'MSc', start_date: eduDate } });
  check('add education', r.status === 201);
  r = await call('POST', '/api/profile/educations', { token: seekerToken, body: { institution_name: 'Test Uni', degree: 'MSc', start_date: eduDate } });
  check('duplicate education -> 409', r.status === 409);
  r = await call('GET', '/api/employer/jobs', { token: seekerToken });
  check('seeker cannot use employer area -> 403', r.status === 403);
  r = await call('GET', '/api/analytics/seeker', { token: seekerToken });
  check('seeker analytics returns funnel & saved jobs counts',
    r.status === 200 && r.data.seeker_id === pick.seeker_id && r.data.total_applications >= 1);
  r = await call('GET', '/api/analytics/employer', { token: seekerToken });
  check('seeker cannot access employer analytics -> 403', r.status === 403);

  console.log('Employer flow');
  const hrToken = await login(hr.email);
  r = await call('GET', '/api/employer/jobs', { token: hrToken });
  check('employer sees own jobs with views & application counts',
    r.status === 200 && r.data.some((j) => j.job_id === pick.job_id && typeof j.views === 'number'));
  r = await call('GET', `/api/employer/jobs/${pick.job_id}/applications`, { token: hrToken });
  check('pipeline contains the new application', r.data.applications.some((a) => a.application_id === appId));
  r = await call('GET', '/api/analytics/employer', { token: hrToken });
  check('employer analytics returns company summaries & job performance',
    r.status === 200 && r.data.companies.length > 0 && r.data.jobs.some((j) => j.job_id === pick.job_id));
  r = await call('GET', `/api/analytics/employer/jobs/${pick.job_id}`, { token: hrToken });
  check('employer single-job analytics returns job, conversion, and pipeline',
    r.status === 200 && r.data.job.job_id === pick.job_id && Array.isArray(r.data.pipeline));
  const outsiderToken = await login(outsider.email);
  r = await call('GET', `/api/employer/jobs/${pick.job_id}/applications`, { token: outsiderToken });
  check("other company cannot view this job's pipeline -> 403", r.status === 403);
  r = await call('GET', `/api/analytics/employer/jobs/${pick.job_id}`, { token: outsiderToken });
  check("other company cannot view this job's analytics -> 403", r.status === 403);
  r = await call('GET', `/api/applications/${appId}`, { token: outsiderToken });
  check('other company cannot open the application -> 403', r.status === 403);
  r = await call('PATCH', `/api/applications/${appId}/status`, { token: hrToken, body: { status: 'Hired' } });
  check('invalid transition Submitted -> Hired -> 422', r.status === 422, JSON.stringify(r.data));
  r = await call('PATCH', `/api/applications/${appId}/status`, { token: hrToken, body: { status: 'Under Review', note: 'Looks good' } });
  check('Submitted -> Under Review', r.status === 200, JSON.stringify(r.data));
  r = await call('PATCH', `/api/applications/${appId}/status`, { token: hrToken, body: { status: 'Shortlisted' } });
  check('Under Review -> Shortlisted (adds Shortlists row)', r.status === 200);
  const [sl] = await query('SELECT 1 AS x FROM Shortlists WHERE application_id = ?', [appId]);
  check('shortlist row exists', !!sl);
  r = await call('GET', `/api/applications/${appId}`, { token: hrToken });
  check('application detail has candidate + 3-step history', r.data.candidate && r.data.history.length === 3);

  console.log('Back to the seeker');
  r = await call('GET', '/api/notifications?unread=1', { token: seekerToken });
  check('seeker was notified of status changes', r.data.unread_count >= 2);
  r = await call('PATCH', `/api/applications/${appId}/status`, { token: seekerToken, body: { status: 'Interview' } });
  check('seeker cannot move application forward -> 403', r.status === 403, JSON.stringify(r.data));
  r = await call('POST', `/api/applications/${appId}/withdraw`, { token: seekerToken, body: {} });
  check('seeker can withdraw', r.status === 200);
  r = await call('PATCH', `/api/applications/${appId}/status`, { token: hrToken, body: { status: 'Interview' } });
  check('terminal status cannot change -> 422', r.status === 422);

  console.log('Registration + posting a job');
  const stamp = Date.now();
  r = await call('POST', '/api/auth/register', { body: { first_name: 'New', last_name: 'Seeker', email: `new.seeker.${stamp}@test.example.com`, password: 'Short' , role: 'seeker' } });
  check('weak password -> 400', r.status === 400);
  r = await call('POST', '/api/auth/register', { body: { first_name: 'New', last_name: 'Seeker', email: `new.seeker.${stamp}@test.example.com`, password: PW, role: 'seeker' } });
  check('register seeker -> 201 + token', r.status === 201 && !!r.data.token);
  const newSeekerToken = r.data.token;
  r = await call('POST', '/api/auth/register', { body: { first_name: 'New', last_name: 'Seeker', email: `NEW.seeker.${stamp}@test.example.com`, password: PW, role: 'seeker' } });
  check('duplicate e-mail (case-insensitive) -> 409', r.status === 409);
  r = await call('GET', '/api/auth/me', { token: newSeekerToken });
  check('new seeker has the Job Seeker role (trigger C1)', r.data.roles.includes('Job Seeker'));

  const lookups = (await call('GET', '/api/lookups')).data;
  r = await call('POST', '/api/auth/register', { body: {
    first_name: 'New', last_name: 'Employer', email: `new.employer.${stamp}@test.example.com`, password: PW, role: 'employer',
    company: { company_name: `Test Company ${stamp}`, industry_id: lookups.industries[0].industry_id } } });
  check('register employer + company -> 201', r.status === 201);
  const empToken = r.data.token;
  r = await call('GET', '/api/auth/me', { token: empToken });
  const companyId = r.data.companyIds[0];
  check('employer is an active member of the new company', !!companyId);
  const fullTime = lookups.jobTypes.find((t) => t.type_name === 'Full-time').job_type_id;
  const internship = lookups.jobTypes.find((t) => t.type_name === 'Internship').job_type_id;
  const egp = lookups.currencies.find((c) => c.currency_code === 'EGP').currency_id;
  r = await call('POST', '/api/jobs', { token: empToken, body: {
    company_id: companyId, category_id: lookups.categories[0].category_id, job_type_id: fullTime,
    job_title: `Smoke Test Engineer ${stamp}`, job_description: 'Created by the smoke test.', work_mode: 'REMOTE',
    minimum_salary: 20000, maximum_salary: 30000, currency_id: egp, publish: true,
    application_deadline: new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 19).replace('T', ' '),
    skills: [{ skill_id: lookups.skills[0].skill_id, is_required: true, importance_weight: 5 }],
    locations: [{ city_id: lookups.cities[0].city_id, location_type: 'REMOTE' }],
    benefit_ids: [lookups.benefits[0].benefit_id],
    questions: [{ question_text: 'Why us?', question_type: 'TEXT', is_required: true }] } });
  check('publish job -> 201', r.status === 201, JSON.stringify(r.data));
  const newJob = r.data.job_id;
  r = await call('GET', `/api/jobs?q=Smoke Test Engineer ${stamp}`);
  check('new job is searchable', r.data.jobs.some((j) => j.job_id === newJob));
  r = await call('POST', '/api/jobs', { token: empToken, body: {
    company_id: companyId, category_id: lookups.categories[0].category_id, job_type_id: internship,
    job_title: 'Bad internship', job_description: 'x', work_mode: 'REMOTE', minimum_salary: 1000, maximum_salary: 2000, currency_id: egp } });
  check('internship with salary -> 422 (C7)', r.status === 422, JSON.stringify(r.data));
  const volunteering = lookups.jobTypes.find((t) => t.type_name === 'Volunteering').job_type_id;
  const jobBase = { company_id: companyId, category_id: lookups.categories[0].category_id, job_description: 'x', work_mode: 'ONSITE', publish: true };
  r = await call('POST', '/api/jobs', { token: empToken, body: { ...jobBase, job_type_id: internship, job_title: `Intern ${stamp}`,
    internship: { duration_weeks: 12, is_paid: true, monthly_stipend: 5000, stipend_currency_id: egp, may_convert_to_full_time: true } } });
  check('paid internship with details -> 201', r.status === 201, JSON.stringify(r.data));
  r = await call('GET', `/api/jobs/${r.data.job_id}`);
  check('internship details are returned', r.data.internship?.monthly_stipend === 5000 && r.data.internship.stipend_currency === 'EGP');
  r = await call('POST', '/api/jobs', { token: empToken, body: { ...jobBase, job_type_id: volunteering, job_title: `Volunteer ${stamp}`,
    volunteer: { cause_area: 'Environment', hours_per_week: 5, duration_weeks: 8, provides_certificate: true } } });
  check('volunteering with details -> 201', r.status === 201, JSON.stringify(r.data));
  r = await call('POST', '/api/jobs', { token: empToken, body: { ...jobBase, job_type_id: fullTime, job_title: 'Wrong type', internship: { duration_weeks: 4, is_paid: false } } });
  check('internship details on a full-time job -> 422 (C20)', r.status === 422, JSON.stringify(r.data));
  r = await call('POST', '/api/jobs', { token: newSeekerToken, body: { company_id: companyId } });
  check('seeker cannot post jobs -> 403', r.status === 403);
  r = await call('PATCH', `/api/jobs/${newJob}/status`, { token: empToken, body: { publication_status: 'CLOSED' } });
  check('close job', r.status === 200);
  r = await call('PATCH', `/api/jobs/${newJob}/status`, { token: empToken, body: { publication_status: 'DRAFT' } });
  check('invalid job transition CLOSED -> DRAFT -> 422', r.status === 422);
  r = await call('GET', `/api/jobs/${newJob}`);
  check('closed job still visible? (public sees 200 only if published) -> 404', r.status === 404);

  console.log('Logout');
  r = await call('POST', '/api/auth/logout', { token: seekerToken });
  check('logout ok', r.status === 200);
  r = await call('GET', '/api/auth/me', { token: seekerToken });
  check('token no longer works after logout', r.status === 401);

  console.log(`\nAll ${passed} checks passed.`);
  server.close();
  await pool.end();
})().catch(async (e) => {
  console.error('\n' + e.message);
  process.exitCode = 1;
  await pool.end().catch(() => {});
  process.exit(1);
});

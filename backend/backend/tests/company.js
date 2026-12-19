// Company self-service end-to-end. Run: npm run test:company
require('dotenv').config();
const assert = require('node:assert/strict');
const app = require('../src/app');
const { pool, query } = require('../src/db');
const PW = 'Password123!';
(async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const call = async (m, p, token, body) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); let d = null; try { d = await r.json(); } catch {} return { s: r.status, d }; };
  const ok = (n, c, x = '') => { assert.ok(c, 'FAILED ' + n + ' ' + x); console.log('  ok ', n); };
  const login = async (email) => (await call('POST', '/api/auth/login', null, { email, password: PW })).d.token;
  const D = await login('dina.mansour@nilestack.example.com'), R = await login('rana.tewfik@paybridge.example.com'), S = await login('aya.mahmoud@mail.example.com');

  let r = await call('GET', '/api/company/mine', S); ok('seeker cannot open the company page -> 403', r.s === 403);
  r = await call('GET', '/api/company/mine', D); const c = r.d[0];
  ok('company overview', r.s === 200 && c.company_name.startsWith('NileStack') && c.can_manage && Array.isArray(c.members) && c.members.length >= 1 && c.industry_name);
  const cid = c.company_id;
  r = await call('PATCH', `/api/company/${cid}`, R, { description: 'x' }); ok("another company's employer cannot edit -> 403", r.s === 403);
  r = await call('PATCH', `/api/company/${cid}`, D, { description: 'We build cloud software.', company_size: '51-200', founded_year: 2015 }); ok('edit company profile', r.s === 200);
  r = await call('PATCH', `/api/company/${cid}`, D, { company_size: '12 people' }); ok('invalid size -> 400', r.s === 400, r.s);
  r = await call('PATCH', `/api/company/${cid}`, D, {}); ok('nothing to change -> 400', r.s === 400);

  // locations
  const [city] = await query('SELECT city_id FROM Cities ORDER BY city_id LIMIT 1');
  r = await call('POST', `/api/company/${cid}/locations`, D, { city_id: city.city_id, address_line: 'Test Street 1', is_headquarters: true }); ok('add headquarters', r.s === 201, JSON.stringify(r.d)); const l1 = r.d.company_location_id;
  r = await call('POST', `/api/company/${cid}/locations`, D, { city_id: city.city_id, address_line: 'Test Street 1' }); ok('same address twice -> 409', r.s === 409);
  r = await call('POST', `/api/company/${cid}/locations`, D, { city_id: city.city_id, address_line: 'Test Street 2', is_headquarters: true }); ok('a new headquarters replaces the old one', r.s === 201); const l2 = r.d.company_location_id;
  r = await call('GET', '/api/company/mine', D); const hq = r.d[0].locations.filter((l) => l.is_headquarters);
  ok('only one headquarters', hq.length === 1 && hq[0].company_location_id === l2);
  r = await call('PATCH', `/api/company/${cid}/locations/${l1}/headquarters`, D); ok('make another office the headquarters', r.s === 200);
  r = await call('DELETE', `/api/company/${cid}/locations/${l1}`, D); ok('delete a location', r.s === 200);
  await call('DELETE', `/api/company/${cid}/locations/${l2}`, D);

  // departments
  r = await call('POST', `/api/company/${cid}/departments`, D, { department_name: 'Test Dept XYZ' }); ok('add department', r.s === 201); const dep = r.d.department_id;
  r = await call('POST', `/api/company/${cid}/departments`, D, { department_name: 'Test Dept XYZ' }); ok('duplicate department -> 409', r.s === 409);
  const [otherDep] = await query('SELECT d.department_id FROM Departments d WHERE d.company_id <> ? LIMIT 1', [cid]);

  // team
  r = await call('POST', `/api/company/${cid}/members`, D, { email: 'nobody@nowhere.example.com' }); ok('unknown e-mail -> 404', r.s === 404);
  r = await call('POST', `/api/company/${cid}/members`, D, { email: 'dina.mansour@nilestack.example.com' }); ok('already a member -> 409', r.s === 409);
  r = await call('POST', `/api/company/${cid}/members`, D, { email: 'mostafa.ahmed@mail.example.com', department_id: otherDep.department_id }); ok("department of another company -> 422 (C2)", r.s === 422, r.s);
  r = await call('POST', `/api/company/${cid}/members`, D, { email: 'mostafa.ahmed@mail.example.com', job_title: 'Recruiter', department_id: dep }); ok('add a team member', r.s === 201, JSON.stringify(r.d)); const mid = r.d.company_member_id;
  const MT = await login('mostafa.ahmed@mail.example.com');
  r = await call('GET', '/api/company/mine', MT); ok('the new member now sees the company', r.s === 200 && r.d.some((x) => x.company_id === cid));
  r = await call('GET', '/api/notifications', MT); ok('the new member is notified', JSON.stringify(r.d).includes('Added to a company'));
  r = await call('PATCH', `/api/company/${cid}/members/${mid}`, D, { job_title: 'Senior Recruiter', department_id: null }); ok('change title and department', r.s === 200);
  r = await call('DELETE', `/api/company/${cid}/departments/${dep}`, D); ok('delete department (members keep their seat)', r.s === 200);
  r = await call('DELETE', `/api/company/${cid}/members/${mid}`, D); ok('remove a member', r.s === 200);
  r = await call('POST', `/api/company/${cid}/members`, D, { email: 'mostafa.ahmed@mail.example.com' }); ok('removed member cannot be added again -> 422', r.s === 422);
  r = await call('GET', '/api/company/mine', MT); ok('removed member loses access', r.s === 403);

  // last member
  const email = `solo${Date.now()}@example.com`;
  const reg = await call('POST', '/api/auth/register', null, { first_name: 'Solo', last_name: 'Owner', email, password: 'Password123!', role: 'employer', company: { company_name: 'Solo Test Co', industry_id: 1 } });
  ok('register a new employer with a company', reg.s === 201, JSON.stringify(reg.d));
  const SO = reg.d.token; const mine = (await call('GET', '/api/company/mine', SO)).d[0];
  r = await call('DELETE', `/api/company/${mine.company_id}/members/${mine.members[0].company_member_id}`, SO); ok('the last active member cannot be removed -> 422', r.s === 422);
  console.log('ALL PASSED'); server.close(); await pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });

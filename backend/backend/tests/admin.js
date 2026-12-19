// Admin area end-to-end. Run: npm run test:admin (needs the seeded DB and reset passwords)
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
  const AD = await login('karim.elsayed@jobportal.example.com'), SK = await login('aya.mahmoud@mail.example.com'), EM = await login('dina.mansour@nilestack.example.com');

  let r = await call('GET', '/api/admin/overview'); ok('admin needs login -> 401', r.s === 401);
  r = await call('GET', '/api/admin/overview', SK); ok('seeker -> 403', r.s === 403);
  r = await call('GET', '/api/admin/users', EM); ok('employer -> 403', r.s === 403);
  r = await call('GET', '/api/admin/overview', AD);
  ok('overview statistics', r.s === 200 && r.d.users.ACTIVE > 0 && r.d.jobs.PUBLISHED > 0 && Array.isArray(r.d.revenue) && r.d.revenue[0].collected > 0 && r.d.roles.length >= 5, JSON.stringify(r.d).slice(0, 200));

  // users
  r = await call('GET', '/api/admin/users?q=aya', AD); ok('search users', r.d.length >= 1 && r.d.every((u) => /aya/i.test(u.email + u.first_name + u.last_name)));
  r = await call('GET', '/api/admin/users?role=Support%20Agent', AD); ok('filter users by role', r.d.length >= 3 && r.d.every((u) => /Support Agent/.test(u.roles)));
  const [victim] = await query("SELECT user_id, email FROM Users WHERE email = 'mostafa.ahmed@mail.example.com'");
  const VT = await login(victim.email);
  r = await call('PATCH', `/api/admin/users/${victim.user_id}/status`, AD, { account_status: 'BOGUS' }); ok('invalid status -> 400', r.s === 400);
  r = await call('PATCH', `/api/admin/users/${(await call('GET', '/api/auth/me', AD)).d.id}/status`, AD, { account_status: 'SUSPENDED' }); ok('cannot suspend yourself -> 403', r.s === 403);
  r = await call('PATCH', `/api/admin/users/${victim.user_id}/status`, AD, { account_status: 'SUSPENDED' }); ok('suspend a user', r.s === 200);
  r = await call('GET', '/api/auth/me', VT); ok('suspended user is logged out at once', r.s === 401);
  r = await call('POST', '/api/auth/login', null, { email: victim.email, password: PW }); ok('suspended user cannot log in', r.s === 401);
  r = await call('PATCH', `/api/admin/users/${victim.user_id}/status`, AD, { account_status: 'ACTIVE' }); ok('reactivate', r.s === 200);
  ok('reactivated user can log in', (await call('POST', '/api/auth/login', null, { email: victim.email, password: PW })).s === 200);

  // roles on users
  const roles = (await call('GET', '/api/admin/roles', AD)).d;
  const hrRole = roles.roles.find((x) => x.role_name === 'HR Manager');
  r = await call('POST', `/api/admin/users/${victim.user_id}/roles`, AD, { role_id: hrRole.role_id }); ok('assign a role', r.s === 201);
  r = await call('POST', `/api/admin/users/${victim.user_id}/roles`, AD, { role_id: hrRole.role_id }); ok('same role twice -> 409', r.s === 409);
  r = await call('DELETE', `/api/admin/users/${victim.user_id}/roles/${hrRole.role_id}`, AD); ok('remove the role', r.s === 200);
  const adminRole = roles.roles.find((x) => x.role_name === 'Admin'); const meId = (await call('GET', '/api/auth/me', AD)).d.id;
  r = await call('DELETE', `/api/admin/users/${meId}/roles/${adminRole.role_id}`, AD); ok('cannot remove your own admin role -> 403', r.s === 403);

  // role permissions
  const sup = roles.roles.find((x) => x.role_name === 'Support Agent'); const before = sup.permission_ids.slice();
  r = await call('PUT', `/api/admin/roles/${sup.role_id}/permissions`, AD, { permission_ids: before.slice(1) }); ok('replace role permissions', r.s === 200 && r.d.count === before.length - 1);
  r = await call('PUT', `/api/admin/roles/${sup.role_id}/permissions`, AD, { permission_ids: before }); ok('restore role permissions', r.s === 200);
  r = await call('GET', '/api/admin/roles', AD); ok('permission matrix loads', r.d.permissions.length >= 13 && r.d.roles.find((x) => x.role_id === sup.role_id).permission_ids.length === before.length);

  // companies
  r = await call('GET', '/api/admin/companies', AD); ok('companies list', r.d.length >= 10 && r.d[0].industry_name);
  const co = r.d.find((c) => c.company_name.startsWith('NileStack'));
  r = await call('PATCH', `/api/admin/companies/${co.company_id}/verification`, AD, { verification_status: 'REJECTED' }); ok('reject verification', r.s === 200);
  r = await call('GET', '/api/notifications', EM); ok('company members are notified', JSON.stringify(r.d).includes('Company verification'));
  r = await call('PATCH', `/api/admin/companies/${co.company_id}/verification`, AD, { verification_status: 'VERIFIED' }); ok('verify again', r.s === 200);
  r = await call('PATCH', `/api/admin/companies/${co.company_id}/verification`, AD, { verification_status: 'MAYBE' }); ok('invalid verification -> 400', r.s === 400);

  // jobs & payments
  r = await call('GET', '/api/admin/jobs?status=PUBLISHED', AD); ok('jobs moderation list', r.d.length >= 10 && r.d.every((j) => j.publication_status === 'PUBLISHED'));
  const job = r.d[0];
  r = await call('PATCH', `/api/admin/jobs/${job.job_id}/status`, AD, { publication_status: 'CLOSED' }); ok('admin closes a job', r.s === 200);
  r = await call('PATCH', `/api/admin/jobs/${job.job_id}/status`, AD, { publication_status: 'DRAFT' }); ok('invalid job transition -> 422', r.s === 422);
  await call('PATCH', `/api/admin/jobs/${job.job_id}/status`, AD, { publication_status: 'PUBLISHED' });
  r = await call('GET', '/api/admin/payments?status=SUCCEEDED', AD); ok('payments overview', r.d.length > 0 && r.d.every((p) => p.payment_status === 'SUCCEEDED'));
  r = await call('GET', '/api/admin/subscriptions?status=ACTIVE', AD); ok('subscriptions overview', r.d.length > 0);
  const pay = (await call('GET', '/api/admin/payments?status=SUCCEEDED', AD)).d.find((p) => !p.plan_name) || null; // admin may refund through billing API
  r = await call('POST', '/api/billing/payments/999999/refund', AD); ok('admin may use the refund endpoint (404 for unknown payment)', r.s === 404);

  // reference data
  r = await call('GET', '/api/admin/reference/meta', AD); ok('reference meta lists 18 editable tables', r.d.length === 18 && r.d.find((t) => t.key === 'plans').noDelete);
  r = await call('GET', '/api/admin/reference/nonsense', AD); ok('unknown table -> 404', r.s === 404);
  r = await call('POST', '/api/admin/reference/benefits', AD, {}); ok('required field -> 400', r.s === 400);
  r = await call('POST', '/api/admin/reference/benefits', AD, { benefit_name: 'Test benefit XYZ', description: 'x' }); ok('create reference row', r.s === 201); const bid = r.d.id;
  r = await call('POST', '/api/admin/reference/benefits', AD, { benefit_name: 'Test benefit XYZ' }); ok('duplicate -> 409', r.s === 409);
  r = await call('PATCH', `/api/admin/reference/benefits/${bid}`, AD, { description: 'changed' }); ok('update reference row', r.s === 200);
  r = await call('GET', '/api/admin/reference/benefits', AD); ok('row visible with new value', r.d.rows.find((x) => x.benefit_id === bid).description === 'changed');
  r = await call('DELETE', `/api/admin/reference/benefits/${bid}`, AD); ok('delete reference row', r.s === 200);
  r = await call('POST', '/api/admin/reference/skill_synonyms', AD, { skill_id: 1, synonym_name: (await query('SELECT skill_name FROM Skills WHERE skill_id=1'))[0].skill_name }); ok('synonym equal to a skill name -> 422 (C9)', r.s === 422, r.s);
  r = await call('POST', '/api/admin/reference/skill_synonyms', AD, { skill_id: 1, synonym_name: 'Synonym Test XYZ' }); ok('create synonym', r.s === 201);
  r = await call('DELETE', `/api/admin/reference/skill_synonyms/${r.d.id}`, AD); ok('delete synonym', r.s === 200);
  r = await call('GET', '/api/admin/reference/skills', AD); ok('fk options are provided', r.d.options.skill_category_id.length > 3);
  r = await call('DELETE', '/api/admin/reference/industries/1', AD); ok('industry in use cannot be deleted -> 409', r.s === 409, r.s);
  const plans = (await call('GET', '/api/admin/reference/plans', AD)).d.rows;
  r = await call('DELETE', `/api/admin/reference/plans/${plans[0].plan_id}`, AD); ok('plans cannot be deleted -> 422', r.s === 422);
  r = await call('PATCH', `/api/admin/reference/plans/${plans[0].plan_id}`, AD, { is_active: false }); ok('deactivate a plan', r.s === 200);
  r = await call('GET', '/api/billing/plans'); ok('deactivated plan disappears from the public price list', !r.d.some((p) => p.plan_id === plans[0].plan_id));
  await call('PATCH', `/api/admin/reference/plans/${plans[0].plan_id}`, AD, { is_active: true });
  r = await call('PATCH', `/api/admin/reference/plans/${plans[0].plan_id}`, AD, { billing_cycle: 'DAILY' }); ok('invalid select value -> 400', r.s === 400);
  r = await call('POST', '/api/admin/reference/currencies', AD, { currency_code: 'TOOLONG', currency_name: 'x' }); ok('too long code -> 400', r.s === 400);

  // recruiters
  r = await call('GET', '/api/admin/recruiters', AD); ok('recruiters with their client links', r.d.length >= 6 && r.d.some((x) => x.clients.length));
  const internal = r.d.find((x) => x.recruiter_type === 'INTERNAL'); const agencyRec = r.d.find((x) => x.recruiter_type === 'AGENCY');
  const [ag] = await query('SELECT agency_id FROM Agencies LIMIT 1'); const [com] = await query('SELECT company_id FROM Companies ORDER BY company_id DESC LIMIT 1');
  r = await call('POST', '/api/admin/recruiter-clients', AD, { recruiter_id: internal.recruiter_id, company_id: com.company_id, agency_id: ag.agency_id, start_date: '2026-12-01' }); ok('internal recruiter with agency -> 422 (C4)', r.s === 422, r.s);
  r = await call('POST', '/api/admin/recruiter-clients', AD, { recruiter_id: agencyRec.recruiter_id, company_id: com.company_id, start_date: '2026-12-01' }); ok('agency recruiter without agency -> 422 (C4)', r.s === 422, r.s);
  r = await call('POST', '/api/admin/recruiter-clients', AD, { recruiter_id: agencyRec.recruiter_id, company_id: com.company_id, agency_id: ag.agency_id, start_date: '2026-12-01' }); ok('link an agency recruiter to a client', r.s === 201, JSON.stringify(r.d));
  r = await call('PATCH', `/api/admin/recruiter-clients/${r.d.recruiter_client_id}`, AD, { relationship_status: 'ENDED', end_date: '2026-12-10' }); ok('end the link', r.s === 200);
  console.log('ALL PASSED'); server.close(); await pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });

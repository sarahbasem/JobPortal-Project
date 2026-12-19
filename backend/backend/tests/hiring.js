// Interviews + offers end-to-end test. Run: npm run test:hiring (needs the seeded database and reset passwords)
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

  // fresh scenario: seeker applies to an open job of a company that has an active member; employer shortlists
  const [pick] = await query(
    `SELECT js.seeker_id, u.email AS seeker_email, j.job_id, j.company_id, mu.email AS employer_email, mu2.email AS colleague_email
       FROM Job_Seekers js JOIN Users u ON u.user_id = js.user_id
       JOIN Job_Postings j ON j.publication_status='PUBLISHED' AND (j.application_deadline IS NULL OR j.application_deadline >= NOW())
       JOIN Company_Members cm ON cm.company_id=j.company_id AND cm.membership_status='ACTIVE'
       JOIN Users mu ON mu.user_id=cm.user_id
       LEFT JOIN Company_Members cm2 ON cm2.company_id=j.company_id AND cm2.membership_status='ACTIVE' AND cm2.user_id<>cm.user_id
       LEFT JOIN Users mu2 ON mu2.user_id=cm2.user_id
      WHERE u.account_status='ACTIVE' AND mu.account_status='ACTIVE'
        AND NOT EXISTS (SELECT 1 FROM Applications a WHERE a.seeker_id=js.seeker_id AND a.job_id=j.job_id)
        AND NOT EXISTS (SELECT 1 FROM Job_Questions q WHERE q.job_id=j.job_id AND q.is_required=1)
        AND NOT EXISTS (SELECT 1 FROM Users x JOIN Job_Postings jj ON jj.posted_by_user_id=x.user_id WHERE 0)
      ORDER BY (mu2.email IS NULL), js.seeker_id DESC, j.job_id LIMIT 1`);
  const sT = await login(pick.seeker_email); const eT = await login(pick.employer_email);
  let r = await call('POST', '/api/applications', sT, { job_id: pick.job_id });
  ok('seeker applies', r.s === 201, JSON.stringify(r.d));
  const appId = r.d.application_id;

  r = await call('POST', `/api/applications/${appId}/interviews`, eT, { interview_type_id: 1, scheduled_start: '2030-01-10T10:00', scheduled_end: '2030-01-10T11:00', interview_mode: 'PHONE' });
  ok('cannot interview before shortlist -> 422', r.s === 422, r.s);
  r = await call('POST', `/api/applications/${appId}/offers`, eT, { employment_type: 'FULL_TIME' });
  ok('cannot offer before interview -> 422', r.s === 422, r.s);
  for (const st of ['Under Review', 'Shortlisted']) { r = await call('PATCH', `/api/applications/${appId}/status`, eT, { status: st }); ok('move to ' + st, r.s === 200, JSON.stringify(r.d)); }

  r = await call('POST', `/api/applications/${appId}/interviews`, sT, { interview_type_id: 1, scheduled_start: '2030-01-10T10:00', scheduled_end: '2030-01-10T11:00', interview_mode: 'PHONE' });
  ok('seeker cannot schedule -> 403', r.s === 403, r.s);
  r = await call('POST', `/api/applications/${appId}/interviews`, eT, { interview_type_id: 1, scheduled_start: '2030-01-10T10:00', scheduled_end: '2030-01-10T09:00', interview_mode: 'PHONE' });
  ok('end before start -> 400', r.s === 400, r.s);
  r = await call('POST', `/api/applications/${appId}/interviews`, eT, { interview_type_id: 1, scheduled_start: '2030-01-10T10:00', scheduled_end: '2030-01-10T11:00', interview_mode: 'VIDEO' });
  ok('video without link -> 400', r.s === 400, r.s);
  r = await call('POST', `/api/applications/${appId}/interviews`, eT, { interview_type_id: 1, scheduled_start: '2030-01-10T10:00', scheduled_end: '2030-01-10T11:00', interview_mode: 'PHONE', panelist_user_ids: [1000000] });
  ok('outsider as panelist -> rejected', r.s >= 400 && r.s < 500, r.s + JSON.stringify(r.d));
  const col = (await call('GET', `/api/applications/${appId}/colleagues`, eT)).d;
  ok('colleagues list', col.length >= 1);
  const me = (await call('GET', '/api/auth/me', eT)).d;
  const extra = col.find((c) => c.user_id !== me.id);
  r = await call('POST', `/api/applications/${appId}/interviews`, eT, { interview_type_id: 1, scheduled_start: '2030-01-10T10:00', scheduled_end: '2030-01-10T11:00', interview_mode: 'VIDEO', meeting_url: 'https://meet.example/x', panelist_user_ids: extra ? [extra.user_id] : [] });
  ok('schedule interview', r.s === 201, JSON.stringify(r.d));
  const iid = r.d.interview_id;
  r = await call('GET', `/api/applications/${appId}`, eT);
  ok('application moved to Interview', r.d.application.status === 'Interview');
  ok('panel returned to employer', r.d.interviews[0].panelists.length >= 1 && r.d.interviews[0].mine.panelist_role === 'LEAD');
  r = await call('GET', '/api/interviews', sT); ok('seeker sees interview', r.d.asCandidate.some((i) => i.interview_id === iid));
  r = await call('GET', '/api/interviews', eT); ok('employer sees interview', r.d.asEmployer.some((i) => i.interview_id === iid));

  r = await call('POST', `/api/interviews/${iid}/feedback`, eT, { overall_score: 4, recommendation: 'HIRE' });
  ok('feedback before completion -> 422', r.s === 422, r.s);
  r = await call('PATCH', `/api/interviews/${iid}/status`, sT, { status: 'COMPLETED' }); ok('seeker cannot complete -> 403', r.s === 403);
  r = await call('PATCH', `/api/interviews/${iid}/status`, eT, { status: 'COMPLETED' }); ok('complete interview', r.s === 200, JSON.stringify(r.d));
  r = await call('PATCH', `/api/interviews/${iid}/status`, eT, { status: 'CANCELLED' }); ok('completed is terminal -> 422', r.s === 422, r.s);
  r = await call('POST', `/api/interviews/${iid}/feedback`, sT, { overall_score: 4, recommendation: 'HIRE' }); ok('seeker feedback -> 403', r.s === 403);
  r = await call('POST', `/api/interviews/${iid}/feedback`, eT, { overall_score: 9, recommendation: 'HIRE' }); ok('score 9 -> 400', r.s === 400, r.s);
  r = await call('POST', `/api/interviews/${iid}/feedback`, eT, { overall_score: 4, technical_score: 5, recommendation: 'HIRE', comments: 'Good' }); ok('submit feedback', r.s === 201, JSON.stringify(r.d));
  r = await call('POST', `/api/interviews/${iid}/feedback`, eT, { overall_score: 4, recommendation: 'HIRE' }); ok('second feedback -> 409', r.s === 409, r.s);

  r = await call('POST', `/api/applications/${appId}/offers`, eT, { employment_type: 'FULL_TIME', offered_salary: 20000 }); ok('salary without currency -> 400', r.s === 400);
  r = await call('POST', `/api/applications/${appId}/offers`, eT, { employment_type: 'FULL_TIME', offered_salary: 20000, currency_id: 1, expiry_date: '2030-02-01', terms_summary: 'Start in March' });
  ok('issue offer', r.s === 201, JSON.stringify(r.d)); const oid = r.d.offer_id;
  r = await call('POST', `/api/applications/${appId}/offers`, eT, { employment_type: 'FULL_TIME' }); ok('second pending offer -> 409', r.s === 409, r.s);
  r = await call('GET', `/api/applications/${appId}`, sT); ok('seeker sees Offered + offer', r.d.application.status === 'Offered' && r.d.offers.length === 1);
  r = await call('PATCH', `/api/offers/${oid}`, eT, { status: 'ACCEPTED' }); ok('company cannot accept -> 403', r.s === 403);
  r = await call('PATCH', `/api/offers/${oid}`, eT, { status: 'WITHDRAWN' }); ok('withdraw offer', r.s === 200);
  r = await call('PATCH', `/api/offers/${oid}`, sT, { status: 'ACCEPTED' }); ok('accept withdrawn -> 422', r.s === 422, r.s);
  r = await call('POST', `/api/applications/${appId}/offers`, eT, { employment_type: 'FULL_TIME', expiry_date: '2020-01-01' }); ok('expiry before today -> 400', r.s === 400, r.s);
  r = await call('POST', `/api/applications/${appId}/offers`, eT, { employment_type: 'FULL_TIME', offered_salary: 22000, currency_id: 1 }); ok('revised offer', r.s === 201); const oid2 = r.d.offer_id;
  r = await call('PATCH', `/api/offers/${oid2}`, sT, { status: 'ACCEPTED' }); ok('seeker accepts', r.s === 200, JSON.stringify(r.d));
  const [row] = await query('SELECT offer_status, accepted_at FROM Offers WHERE offer_id = ?', [oid2]); ok('accepted_at set', row.offer_status === 'ACCEPTED' && row.accepted_at);
  r = await call('PATCH', `/api/applications/${appId}/status`, eT, { status: 'Hired' }); ok('employer hires', r.s === 200, JSON.stringify(r.d));
  r = await call('GET', '/api/notifications', sT); ok('seeker was notified', JSON.stringify(r.d).includes('offer'));
  console.log('ALL PASSED'); server.close(); await pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });

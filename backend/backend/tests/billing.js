// Subscriptions + payments end-to-end. Run: npm run test:billing (needs the seeded DB and reset passwords)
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
  const planId = async (code) => (await query('SELECT plan_id FROM Subscription_Plans WHERE plan_code = ?', [code]))[0].plan_id;

  const [seeker] = await query(`SELECT u.user_id, u.email FROM Users u JOIN Job_Seekers js ON js.user_id=u.user_id WHERE u.account_status='ACTIVE'
      AND NOT EXISTS (SELECT 1 FROM Company_Members cm WHERE cm.user_id=u.user_id) AND NOT EXISTS (SELECT 1 FROM Recruiters r WHERE r.user_id=u.user_id)
      AND NOT EXISTS (SELECT 1 FROM User_Roles ur JOIN Roles r ON r.role_id=ur.role_id WHERE ur.user_id=u.user_id AND r.role_name IN ('Support Agent','Admin')) ORDER BY u.user_id DESC LIMIT 1`);
  const [agent] = await query(`SELECT u.email FROM Users u JOIN User_Roles ur ON ur.user_id=u.user_id JOIN Roles r ON r.role_id=ur.role_id WHERE r.role_name='Support Agent' AND u.account_status='ACTIVE' LIMIT 1`);
  const E = 'dina.mansour@nilestack.example.com';
  // start the seeker from a clean state (no active plan)
  await query("UPDATE User_Subscriptions SET status='CANCELLED' WHERE user_id=? AND status IN ('ACTIVE','PAST_DUE','PENDING')", [seeker.user_id]);
  await query("UPDATE User_Subscriptions SET status='CANCELLED' WHERE user_id=(SELECT user_id FROM Users WHERE email=?) AND status IN ('ACTIVE','PAST_DUE','PENDING')", [E]);
  const S = await login(seeker.email), A = await login(agent.email), ET = await login(E);
  const FREE = await planId('SEEKER_FREE'), PRO = await planId('SEEKER_PRO_M'), EMP = await planId('EMP_BASIC_M');

  let r = await call('GET', '/api/billing/plans'); ok('plans are public', r.s === 200 && r.d.length >= 8 && r.d.every((p) => p.currency_code));
  r = await call('GET', '/api/billing/plans?audience=EMPLOYER'); ok('plans filter by audience', r.d.length >= 3 && r.d.every((p) => p.target_audience === 'EMPLOYER'));
  r = await call('GET', '/api/billing/me'); ok('billing/me needs login -> 401', r.s === 401);
  r = await call('GET', '/api/billing/me', S); ok('seeker is eligible only for seeker plans', r.s === 200 && JSON.stringify(r.d.eligible) === '["JOB_SEEKER"]' && r.d.current.JOB_SEEKER === null, JSON.stringify(r.d.eligible));

  r = await call('POST', '/api/billing/subscribe', S, { plan_id: EMP, payment_method: 'CARD' }); ok('seeker cannot buy an employer plan -> 403', r.s === 403, r.s);
  r = await call('POST', '/api/billing/subscribe', S, { plan_id: PRO }); ok('paid plan needs a payment method -> 400', r.s === 400);
  r = await call('POST', '/api/billing/subscribe', S, { plan_id: PRO, payment_method: 'BITCOIN' }); ok('unknown payment method -> 400', r.s === 400);
  r = await call('POST', '/api/billing/subscribe', S, { plan_id: 999999, payment_method: 'CARD' }); ok('unknown plan -> 404', r.s === 404);

  r = await call('POST', '/api/billing/subscribe', S, { plan_id: FREE }); ok('free plan: no payment row', r.s === 201 && r.d.payment_id === null, JSON.stringify(r.d));
  r = await call('POST', '/api/billing/subscribe', S, { plan_id: FREE }); ok('same plan again -> 409', r.s === 409);
  const before = (await call('GET', '/api/billing/me', S)).d.payments.length;
  r = await call('POST', '/api/billing/subscribe', S, { plan_id: PRO, payment_method: 'CARD', simulate_failure: true }); ok('failed payment -> 402', r.s === 402, r.s);
  r = await call('GET', '/api/billing/me', S); ok('failed payment recorded, plan unchanged', r.d.payments.length === before + 1 && r.d.payments[0].payment_status === 'FAILED' && r.d.current.JOB_SEEKER.plan_id === FREE);

  r = await call('POST', '/api/billing/subscribe', S, { plan_id: PRO, payment_method: 'WALLET', auto_renew: true }); ok('change plan to Pro (paid)', r.s === 201 && r.d.payment_id && r.d.changed_from, JSON.stringify(r.d));
  const subId = r.d.subscription_id, payId = r.d.payment_id;
  r = await call('GET', '/api/billing/me', S);
  ok('new plan active, old cancelled', r.d.current.JOB_SEEKER.plan_id === PRO && r.d.subscriptions.some((s) => s.plan_id === FREE && s.status === 'CANCELLED'));
  const pay = r.d.payments.find((p) => p.payment_id === payId);
  ok('payment succeeded, linked to the billing period', pay.payment_status === 'SUCCEEDED' && pay.paid_at && pay.billing_period_start && pay.plan_name === 'Seeker Pro Monthly');
  const [dt] = await query('SELECT DATEDIFF(end_date, start_date) AS d, auto_renew FROM User_Subscriptions WHERE subscription_id=?', [subId]);
  ok('monthly period is about one month, auto-renew saved', dt.d >= 28 && dt.d <= 31 && dt.auto_renew === 1);
  r = await call('GET', '/api/notifications', S); ok('seeker notified', JSON.stringify(r.d).includes('Subscription activated'));

  const [e0] = await query('SELECT end_date FROM User_Subscriptions WHERE subscription_id=?', [subId]);
  r = await call('POST', `/api/billing/subscriptions/${subId}/renew`, S, { payment_method: 'CARD', simulate_failure: true }); ok('failed renewal -> 402', r.s === 402);
  const [e1] = await query('SELECT end_date FROM User_Subscriptions WHERE subscription_id=?', [subId]); ok('failed renewal keeps the end date', String(e1.end_date) === String(e0.end_date));
  r = await call('POST', `/api/billing/subscriptions/${subId}/renew`, S, { payment_method: 'CARD' }); ok('renew extends the plan', r.s === 200, JSON.stringify(r.d));
  const [e2] = await query('SELECT DATEDIFF(end_date, ?) AS d FROM User_Subscriptions WHERE subscription_id=?', [e0.end_date, subId]); ok('end date moved by one month', e2.d >= 28 && e2.d <= 31);
  r = await call('POST', `/api/billing/subscriptions/${(await query("SELECT subscription_id FROM User_Subscriptions WHERE plan_id=? AND status='ACTIVE' LIMIT 1", [FREE]))[0]?.subscription_id || 1}/renew`, S, { payment_method: 'CARD' }); ok("someone else's subscription -> 404", r.s === 404, r.s);
  r = await call('POST', `/api/billing/subscriptions/${subId}/cancel`, ET); ok('another user cannot cancel -> 404', r.s === 404);
  r = await call('PATCH', `/api/billing/subscriptions/${subId}`, S, { auto_renew: false }); ok('toggle auto-renew', r.s === 200 && (await query('SELECT auto_renew FROM User_Subscriptions WHERE subscription_id=?', [subId]))[0].auto_renew === 0);

  r = await call('POST', `/api/billing/payments/${payId}/refund`, S); ok('customer cannot refund -> 403', r.s === 403);
  r = await call('POST', `/api/billing/payments/${payId}/refund`, A); ok('agent refunds the payment', r.s === 200, JSON.stringify(r.d));
  r = await call('GET', '/api/billing/me', S); ok('payment REFUNDED and the plan it paid for is cancelled', r.d.payments.find((p) => p.payment_id === payId).payment_status === 'REFUNDED' && r.d.current.JOB_SEEKER === null);
  r = await call('POST', `/api/billing/payments/${payId}/refund`, A); ok('second refund -> 422', r.s === 422);
  r = await call('POST', `/api/billing/subscriptions/${subId}/cancel`, S); ok('cancelling twice -> 422', r.s === 422, r.s);
  r = await call('POST', `/api/billing/subscriptions/${subId}/renew`, S, { payment_method: 'CARD' }); ok('cancelled plan cannot be renewed -> 422', r.s === 422);
  r = await call('GET', '/api/support/my-payments', S); ok('payments are available for billing tickets', r.d.some((p) => p.payment_id === payId));

  // employer plan + job quota (C23)
  r = await call('GET', '/api/billing/me', ET); ok('employer eligible for employer plans', r.d.eligible.includes('EMPLOYER'));
  r = await call('POST', '/api/billing/subscribe', ET, { plan_id: EMP, payment_method: 'CARD' }); ok('employer subscribes to Basic (max 5 jobs)', r.s === 201, JSON.stringify(r.d));
  r = await call('GET', '/api/billing/me', ET);
  const [{ n }] = await query("SELECT COUNT(*) n FROM Job_Postings WHERE posted_by_user_id=(SELECT user_id FROM Users WHERE email=?) AND publication_status='PUBLISHED'", [E]);
  ok('usage shows published jobs and the plan limit', r.d.usage.published_jobs === n && r.d.current.EMPLOYER.max_active_jobs === 5);
  const [u] = await query('SELECT user_id FROM Users WHERE email=?', [E]);
  const [co] = await query("SELECT company_id FROM Company_Members WHERE user_id=? AND membership_status='ACTIVE' LIMIT 1", [u.user_id]);
  const ins = () => query(`INSERT INTO Job_Postings (company_id, posted_by_user_id, category_id, job_type_id, job_title, job_description, work_mode, publication_status, posted_at)
      VALUES (?,?,1,1,'Quota test job','x','REMOTE','PUBLISHED', NOW())`, [co.company_id, u.user_id]);
  const created = []; let blocked = null;
  for (let i = 0; i < 8 && !blocked; i++) { try { created.push((await ins()).insertId); } catch (e) { blocked = e.sqlMessage || e.message; } }
  ok('publishing beyond the plan limit is blocked (C23)', blocked && /C23/.test(blocked) && n + created.length === 5, `${blocked} created=${created.length} n=${n}`);
  for (const id of created) await query('DELETE FROM Job_Postings WHERE job_id=?', [id]);
  console.log('ALL PASSED'); server.close(); await pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });

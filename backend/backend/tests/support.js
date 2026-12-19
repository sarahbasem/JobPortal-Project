// Support tickets end-to-end. Run: npm run test:support (needs the seeded DB and reset passwords)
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

  const [agent] = await query(`SELECT u.email FROM Users u JOIN User_Roles ur ON ur.user_id=u.user_id JOIN Roles r ON r.role_id=ur.role_id WHERE r.role_name='Support Agent' AND u.account_status='ACTIVE' ORDER BY u.user_id LIMIT 1`);
  const [other] = await query(`SELECT email FROM Users WHERE account_status='ACTIVE' AND email LIKE 'youssef%' LIMIT 1`);
  const [pay] = await query(`SELECT p.payment_id, u.email FROM Payments p JOIN Users u ON u.user_id=p.user_id WHERE u.account_status='ACTIVE' AND NOT EXISTS (SELECT 1 FROM User_Roles ur JOIN Roles r ON r.role_id=ur.role_id WHERE ur.user_id=u.user_id AND r.role_name='Support Agent') LIMIT 1`);
  const A = await login(agent.email), O = await login(pay.email), X = await login(other.email === pay.email ? 'mostafa.ahmed@mail.example.com' : other.email);

  let r = await call('GET', '/api/support/tickets', null); ok('login required -> 401', r.s === 401);
  r = await call('POST', '/api/support/tickets', O, { category: 'TECHNICAL', subject: 'x' }); ok('missing message -> 400', r.s === 400);
  r = await call('POST', '/api/support/tickets', O, { category: 'TECHNICAL', subject: 'Urgent please', message: 'm', priority: 'URGENT' }); ok('customer cannot set URGENT -> 400', r.s === 400);
  r = await call('POST', '/api/support/tickets', O, { category: 'TECHNICAL', subject: 'x', message: 'm', payment_id: pay.payment_id }); ok('payment on non-billing ticket -> 400', r.s === 400);
  r = await call('POST', '/api/support/tickets', X, { category: 'BILLING', subject: 'x', message: 'm', payment_id: pay.payment_id }); ok("someone else's payment -> 422", r.s === 422, r.s + JSON.stringify(r.d));
  r = await call('POST', '/api/support/tickets', O, { category: 'BILLING', subject: 'Charged twice', message: 'I was charged twice this month.', payment_id: pay.payment_id, priority: 'HIGH' });
  ok('create billing ticket with payment', r.s === 201, JSON.stringify(r.d)); const tid = r.d.ticket_id;

  r = await call('GET', '/api/support/tickets', O); ok('owner lists own ticket', r.d.some((t) => t.ticket_id === tid && t.ticket_status === 'OPEN' && t.message_count === 1));
  r = await call('GET', '/api/support/tickets?scope=queue', O); ok('customer cannot open queue -> 403', r.s === 403);
  r = await call('GET', `/api/support/tickets/${tid}`, X); ok('other user cannot read -> 403', r.s === 403);
  r = await call('GET', '/api/support/tickets?scope=queue&unassigned=1', A); ok('agent queue lists it', r.s === 200 && r.d.some((t) => t.ticket_id === tid));
  r = await call('GET', `/api/support/tickets/${tid}`, A); ok('agent reads ticket + payment', r.s === 200 && r.d.viewer === 'agent' && r.d.payment && r.d.messages.length === 1);

  r = await call('POST', `/api/support/tickets/${tid}/messages`, O, { message_body: 'note', is_internal_note: true }); ok('customer internal note -> 403', r.s === 403);
  r = await call('POST', `/api/support/tickets/${tid}/messages`, A, { message_body: 'Checking with billing team.', is_internal_note: true }); ok('agent internal note', r.s === 201);
  r = await call('GET', `/api/support/tickets/${tid}`, O); ok('owner does not see internal note', r.d.messages.length === 1 && r.d.viewer === 'owner');
  r = await call('GET', `/api/support/tickets/${tid}`, A); ok('agent sees internal note', r.d.messages.length === 2 && r.d.ticket.assigned_to_user_id && r.d.ticket.ticket_status === 'OPEN');
  r = await call('POST', `/api/support/tickets/${tid}/messages`, A, { message_body: 'We found the duplicate and are refunding it.' }); ok('agent public reply', r.s === 201);
  r = await call('GET', `/api/support/tickets/${tid}`, O); ok('reply moved ticket to IN_PROGRESS', r.d.ticket.ticket_status === 'IN_PROGRESS' && r.d.messages.length === 2 && r.d.messages[1].sender_is_agent === 1);
  r = await call('GET', '/api/notifications', O); ok('owner notified', JSON.stringify(r.d).includes('Support replied'));

  r = await call('PATCH', `/api/support/tickets/${tid}`, O, { priority: 'LOW' }); ok('customer cannot change priority -> 403', r.s === 403);
  r = await call('PATCH', `/api/support/tickets/${tid}`, A, { ticket_status: 'WAITING_USER' }); ok('agent -> WAITING_USER', r.s === 200, JSON.stringify(r.d));
  r = await call('POST', `/api/support/tickets/${tid}/messages`, O, { message_body: 'Thanks, my invoice number is 4411.' }); ok('customer reply', r.s === 201);
  r = await call('GET', `/api/support/tickets/${tid}`, O); ok('customer reply -> IN_PROGRESS', r.d.ticket.ticket_status === 'IN_PROGRESS');
  r = await call('PATCH', `/api/support/tickets/${tid}`, A, { ticket_status: 'OPEN' }); ok('invalid transition -> 422', r.s === 422, r.s);
  r = await call('PATCH', `/api/support/tickets/${tid}`, A, { ticket_status: 'RESOLVED' }); ok('agent resolves', r.s === 200);
  r = await call('GET', `/api/support/tickets/${tid}`, O); ok('resolved_at set', !!r.d.ticket.resolved_at && r.d.ticket.ticket_status === 'RESOLVED');
  r = await call('PATCH', `/api/support/tickets/${tid}`, O, { ticket_status: 'IN_PROGRESS' }); ok('owner reopens', r.s === 200);
  r = await call('GET', `/api/support/tickets/${tid}`, O); ok('resolved_at cleared on reopen', r.d.ticket.resolved_at === null);
  r = await call('PATCH', `/api/support/tickets/${tid}`, O, { ticket_status: 'RESOLVED' }); ok('owner cannot resolve -> 403', r.s === 403);
  r = await call('PATCH', `/api/support/tickets/${tid}`, A, { ticket_status: 'RESOLVED' }); r = await call('PATCH', `/api/support/tickets/${tid}`, O, { ticket_status: 'CLOSED' }); ok('owner closes', r.s === 200);
  r = await call('POST', `/api/support/tickets/${tid}/messages`, O, { message_body: 'one more' }); ok('closed ticket rejects messages -> 422', r.s === 422);
  r = await call('PATCH', `/api/support/tickets/${tid}`, A, { ticket_status: 'IN_PROGRESS' }); ok('closed is terminal -> 422', r.s === 422);
  console.log('ALL PASSED'); server.close(); await pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });

// Subscriptions and payments (Module 13).
// There is no real payment gateway in this project: a payment is simulated by "DemoPay" and succeeds immediately,
// unless the request asks for a simulated failure (development only). No card data is ever received or stored.
// The database enforces: the user must have a profile matching the plan audience (C22), one ACTIVE subscription per
// user and audience, the payment/subscription lifecycles, payment owner = subscription owner (C24) and, when an
// employer publishes a job, the plan's max_active_jobs (C23).
const router = require('express').Router();
const { query, withTransaction } = require('../db');
const { authenticate } = require('../middleware/auth');
const { need, toId, badRequest, forbidden, notFound, HttpError } = require('../utils/http');

const METHODS = ['CARD', 'BANK_TRANSFER', 'WALLET', 'OTHER'];
const CYCLE_MONTHS = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 };
const PROVIDER = 'DemoPay';

const unprocessable = (m) => new HttpError(422, m);
const paymentRequired = (m) => new HttpError(402, m);

async function notify(userId, title, body, conn) {
  await query(
    `INSERT INTO Notifications (user_id, notification_title, notification_body, notification_type, delivery_status)
     VALUES (?, ?, ?, 'SUBSCRIPTION', 'SENT')`, [userId, title, body], conn);
}

const SUB_SELECT = `
  SELECT s.subscription_id, s.plan_id, s.target_audience, s.status, s.start_date, s.end_date, s.auto_renew, s.cancelled_at, s.created_at,
         p.plan_code, p.plan_name, p.price, p.billing_cycle, p.max_active_jobs, c.currency_code
    FROM User_Subscriptions s
    JOIN Subscription_Plans p ON p.plan_id = s.plan_id
    JOIN Currencies c ON c.currency_id = p.currency_id`;

/** GET /api/billing/plans[?audience=JOB_SEEKER|EMPLOYER] - public price list (active plans only). */
router.get('/plans', async (req, res) => {
  const where = ['p.is_active = 1']; const params = [];
  if (req.query.audience) { where.push('p.target_audience = ?'); params.push(String(req.query.audience)); }
  res.json(await query(
    `SELECT p.plan_id, p.plan_code, p.plan_name, p.target_audience, p.price, p.billing_cycle, p.max_active_jobs, p.description, c.currency_code
       FROM Subscription_Plans p JOIN Currencies c ON c.currency_id = p.currency_id
      WHERE ${where.join(' AND ')} ORDER BY p.target_audience, p.price`, params));
});

router.use(authenticate);

/** GET /api/billing/me - my plans, usage and payment history. */
router.get('/me', async (req, res) => {
  const [elig] = await query("SELECT fn_user_matches_audience(?, 'JOB_SEEKER') AS seeker, fn_user_matches_audience(?, 'EMPLOYER') AS employer", [req.user.id, req.user.id]);
  const eligible = [elig.seeker ? 'JOB_SEEKER' : null, elig.employer ? 'EMPLOYER' : null].filter(Boolean);
  const subscriptions = await query(`${SUB_SELECT} WHERE s.user_id = ? ORDER BY s.created_at DESC, s.subscription_id DESC`, [req.user.id]);
  const current = {};
  for (const a of ['JOB_SEEKER', 'EMPLOYER']) current[a] = subscriptions.find((s) => s.target_audience === a && s.status === 'ACTIVE')
    || subscriptions.find((s) => s.target_audience === a && ['PAST_DUE', 'PENDING'].includes(s.status)) || null;
  const [{ published }] = await query("SELECT COUNT(*) AS published FROM Job_Postings WHERE posted_by_user_id = ? AND publication_status = 'PUBLISHED'", [req.user.id]);
  const payments = await query(
    `SELECT pay.payment_id, pay.amount, c.currency_code, pay.payment_method, pay.payment_status, pay.provider_name, pay.provider_reference,
            pay.paid_at, pay.created_at, sp.billing_period_start, sp.billing_period_end, p.plan_name
       FROM Payments pay
       JOIN Currencies c ON c.currency_id = pay.currency_id
       LEFT JOIN Subscription_Payments sp ON sp.payment_id = pay.payment_id
       LEFT JOIN User_Subscriptions s ON s.subscription_id = sp.subscription_id
       LEFT JOIN Subscription_Plans p ON p.plan_id = s.plan_id
      WHERE pay.user_id = ? ORDER BY pay.created_at DESC, pay.payment_id DESC`, [req.user.id]);
  res.json({ eligible, current, subscriptions, payments, usage: { published_jobs: published } });
});

/** Create a payment for a plan, simulating the gateway. Returns { paymentId, failed }. */
async function chargePlan(conn, userId, plan, method, simulateFailure) {
  const reference = `DEMO-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const r = await query(
    `INSERT INTO Payments (user_id, amount, currency_id, payment_method, payment_status, provider_name, provider_reference)
     VALUES (?,?,?,?,'PENDING',?,?)`, [userId, plan.price, plan.currency_id, method, PROVIDER, reference], conn);
  const status = simulateFailure ? 'FAILED' : 'SUCCEEDED';
  await query('UPDATE Payments SET payment_status = ? WHERE payment_id = ?', [status, r.insertId], conn);
  return { paymentId: r.insertId, failed: simulateFailure };
}
const allowFailureSwitch = () => process.env.NODE_ENV !== 'production';

/**
 * POST /api/billing/subscribe { plan_id, payment_method?, auto_renew?, simulate_failure? }
 * Starts a plan. An existing ACTIVE plan for the same audience is cancelled (plan change). Free plans create no payment.
 */
router.post('/subscribe', async (req, res) => {
  const b = req.body || {};
  need(b, ['plan_id']);
  const [plan] = await query('SELECT * FROM Subscription_Plans WHERE plan_id = ?', [toId(b.plan_id, 'plan_id')]);
  if (!plan) throw notFound('Plan not found');
  if (!plan.is_active) throw unprocessable('This plan is no longer available');
  const [elig] = await query('SELECT fn_user_matches_audience(?, ?) AS ok', [req.user.id, plan.target_audience]);
  if (!elig.ok) throw forbidden(plan.target_audience === 'EMPLOYER' ? 'Employer plans are for company members and recruiters' : 'Job seeker plans need a job seeker profile');
  const paid = Number(plan.price) > 0;
  if (paid) {
    need(b, ['payment_method']);
    if (!METHODS.includes(b.payment_method)) throw badRequest(`payment_method must be one of ${METHODS.join(', ')}`);
  }

  const out = await withTransaction(async (conn) => {
    const [active] = await query("SELECT subscription_id, plan_id FROM User_Subscriptions WHERE user_id = ? AND target_audience = ? AND status = 'ACTIVE' FOR UPDATE",
      [req.user.id, plan.target_audience], conn);
    if (active && active.plan_id === plan.plan_id) throw new HttpError(409, 'You are already on this plan');

    let charge = null;
    if (paid) {
      charge = await chargePlan(conn, req.user.id, plan, b.payment_method, !!b.simulate_failure && allowFailureSwitch());
      if (charge.failed) return { failed: true };
    }
    if (active) await query("UPDATE User_Subscriptions SET status = 'CANCELLED' WHERE subscription_id = ?", [active.subscription_id], conn);
    const months = CYCLE_MONTHS[plan.billing_cycle];
    const sub = await query(
      `INSERT INTO User_Subscriptions (user_id, plan_id, target_audience, status, start_date, end_date, auto_renew)
       VALUES (?, ?, ?, 'ACTIVE', CURDATE(), DATE_ADD(CURDATE(), INTERVAL ? MONTH), ?)`,
      [req.user.id, plan.plan_id, plan.target_audience, months, b.auto_renew ? 1 : 0], conn);
    if (charge) {
      await query(
        `INSERT INTO Subscription_Payments (subscription_id, payment_id, billing_period_start, billing_period_end)
         SELECT subscription_id, ?, start_date, end_date FROM User_Subscriptions WHERE subscription_id = ?`, [charge.paymentId, sub.insertId], conn);
    }
    await notify(req.user.id, 'Subscription activated', `You are now on "${plan.plan_name}".`, conn);
    return { subscription_id: sub.insertId, payment_id: charge?.paymentId ?? null, changed_from: active?.subscription_id ?? null };
  });
  if (out.failed) throw paymentRequired('The payment failed. Your plan was not changed. Try again or use another payment method');
  res.status(201).json(out);
});

async function loadOwnSub(req) {
  const [s] = await query(`${SUB_SELECT} WHERE s.subscription_id = ?`, [toId(req.params.id, 'subscription id')]);
  if (!s) throw notFound('Subscription not found');
  const [owner] = await query('SELECT user_id FROM User_Subscriptions WHERE subscription_id = ?', [s.subscription_id]);
  if (owner.user_id !== req.user.id) throw notFound('Subscription not found'); // do not reveal other users' subscriptions
  return s;
}

/** POST /api/billing/subscriptions/:id/renew { payment_method, simulate_failure? } - pay the next period; PAST_DUE becomes ACTIVE. */
router.post('/subscriptions/:id/renew', async (req, res) => {
  const s = await loadOwnSub(req);
  const b = req.body || {};
  if (!['ACTIVE', 'PAST_DUE'].includes(s.status)) throw unprocessable('Only active or past-due subscriptions can be renewed. Choose the plan again instead');
  if (!(Number(s.price) > 0)) throw badRequest('Free plans do not need renewal');
  need(b, ['payment_method']);
  if (!METHODS.includes(b.payment_method)) throw badRequest(`payment_method must be one of ${METHODS.join(', ')}`);
  const [plan] = await query('SELECT * FROM Subscription_Plans WHERE plan_id = ?', [s.plan_id]);

  const out = await withTransaction(async (conn) => {
    const charge = await chargePlan(conn, req.user.id, plan, b.payment_method, !!b.simulate_failure && allowFailureSwitch());
    if (charge.failed) return { failed: true };
    // the new period starts when the old one ends, or today if it already ended
    const [per] = await query(
      `SELECT GREATEST(end_date, CURDATE()) AS new_start, DATE_ADD(GREATEST(end_date, CURDATE()), INTERVAL ? MONTH) AS new_end
         FROM User_Subscriptions WHERE subscription_id = ?`, [CYCLE_MONTHS[plan.billing_cycle], s.subscription_id], conn);
    await query('INSERT INTO Subscription_Payments (subscription_id, payment_id, billing_period_start, billing_period_end) VALUES (?,?,?,?)',
      [s.subscription_id, charge.paymentId, per.new_start, per.new_end], conn);
    await query("UPDATE User_Subscriptions SET end_date = ?, status = 'ACTIVE' WHERE subscription_id = ?", [per.new_end, s.subscription_id], conn);
    await notify(req.user.id, 'Subscription renewed', `"${plan.plan_name}" was renewed.`, conn);
    return { payment_id: charge.paymentId };
  });
  if (out.failed) throw paymentRequired('The payment failed. Your subscription was not renewed');
  res.json(out);
});

/** POST /api/billing/subscriptions/:id/cancel */
router.post('/subscriptions/:id/cancel', async (req, res) => {
  const s = await loadOwnSub(req);
  if (!['ACTIVE', 'PAST_DUE', 'PENDING'].includes(s.status)) throw unprocessable('This subscription has already ended');
  await query("UPDATE User_Subscriptions SET status = 'CANCELLED' WHERE subscription_id = ?", [s.subscription_id]); // trigger checks the lifecycle
  await notify(req.user.id, 'Subscription cancelled', `"${s.plan_name}" was cancelled.`);
  res.json({ ok: true });
});

/** PATCH /api/billing/subscriptions/:id { auto_renew } */
router.patch('/subscriptions/:id', async (req, res) => {
  const s = await loadOwnSub(req);
  need(req.body, ['auto_renew']);
  if (!['ACTIVE', 'PAST_DUE', 'PENDING'].includes(s.status)) throw unprocessable('This subscription has ended');
  await query('UPDATE User_Subscriptions SET auto_renew = ? WHERE subscription_id = ?', [req.body.auto_renew ? 1 : 0, s.subscription_id]);
  res.json({ ok: true });
});

/**
 * POST /api/billing/payments/:id/refund - Support Agents and Admins. Refunds are all-or-nothing.
 * If the refunded payment covers the current period of an ACTIVE subscription, that subscription is cancelled.
 */
router.post('/payments/:id/refund', async (req, res) => {
  if (!req.user.roles.some((r) => ['Support Agent', 'Admin'].includes(r))) throw forbidden('Only support agents and admins can refund payments');
  const id = toId(req.params.id, 'payment id');
  const [p] = await query('SELECT payment_id, user_id, payment_status, amount FROM Payments WHERE payment_id = ?', [id]);
  if (!p) throw notFound('Payment not found');
  if (p.payment_status !== 'SUCCEEDED') throw unprocessable('Only successful payments can be refunded');
  await withTransaction(async (conn) => {
    await query("UPDATE Payments SET payment_status = 'REFUNDED' WHERE payment_id = ?", [id], conn); // trigger: only SUCCEEDED can be refunded
    await query(
      `UPDATE User_Subscriptions s JOIN Subscription_Payments sp ON sp.subscription_id = s.subscription_id
          SET s.status = 'CANCELLED'
        WHERE sp.payment_id = ? AND s.status = 'ACTIVE' AND sp.billing_period_start <= CURDATE() AND sp.billing_period_end >= CURDATE()`, [id], conn);
    await notify(p.user_id, 'Payment refunded', `Payment #${id} was refunded.`, conn);
  });
  res.json({ ok: true });
});

module.exports = router;

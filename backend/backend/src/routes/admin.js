// Administrator area. Every route requires the Admin role. Deletes and updates go through the same triggers and
// constraints as everything else, so the admin cannot break database rules either.
const router = require('express').Router();
const { query, withTransaction } = require('../db');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { need, toId, badRequest, forbidden, notFound, HttpError, buildUpdate } = require('../utils/http');
const { REFERENCE, byKey } = require('./adminReference');

router.use(authenticate, requireAdmin);

async function notify(userId, title, body, type, conn) {
  await query(`INSERT INTO Notifications (user_id, notification_title, notification_body, notification_type, delivery_status) VALUES (?,?,?,?, 'SENT')`, [userId, title, body, type], conn);
}
const like = (q) => `%${String(q).replace(/[%_\\]/g, '\\$&')}%`;

/** GET /api/admin/overview - platform statistics. */
router.get('/overview', async (_req, res) => {
  const counts = async (sql) => Object.fromEntries((await query(sql)).map((r) => [r.k, Number(r.n)]));
  const [users, companies, jobs, applications, offers, subscriptions, tickets, interviews] = await Promise.all([
    counts('SELECT account_status k, COUNT(*) n FROM Users GROUP BY 1'),
    counts('SELECT verification_status k, COUNT(*) n FROM Companies GROUP BY 1'),
    counts('SELECT publication_status k, COUNT(*) n FROM Job_Postings GROUP BY 1'),
    counts('SELECT s.status_name k, COUNT(*) n FROM Applications a JOIN Application_Statuses s ON s.status_id = a.current_status_id GROUP BY 1'),
    counts('SELECT offer_status k, COUNT(*) n FROM Offers GROUP BY 1'),
    counts('SELECT status k, COUNT(*) n FROM User_Subscriptions GROUP BY 1'),
    counts('SELECT ticket_status k, COUNT(*) n FROM Support_Tickets GROUP BY 1'),
    counts('SELECT interview_status k, COUNT(*) n FROM Interviews GROUP BY 1'),
  ]);
  const revenue = await query(
    `SELECT c.currency_code, SUM(CASE WHEN p.payment_status = 'SUCCEEDED' THEN p.amount ELSE 0 END) AS collected,
            SUM(CASE WHEN p.payment_status = 'REFUNDED' THEN p.amount ELSE 0 END) AS refunded
       FROM Payments p JOIN Currencies c ON c.currency_id = p.currency_id GROUP BY c.currency_code ORDER BY c.currency_code`);
  const [roleCounts, [seekers], [recruiters], recent] = await Promise.all([
    query('SELECT r.role_name, COUNT(*) n FROM User_Roles ur JOIN Roles r ON r.role_id = ur.role_id GROUP BY r.role_name ORDER BY r.role_name'),
    query('SELECT COUNT(*) n FROM Job_Seekers'), query('SELECT COUNT(*) n FROM Recruiters'),
    query('SELECT user_id, first_name, last_name, email, account_status, created_at FROM Users ORDER BY created_at DESC, user_id DESC LIMIT 5'),
  ]);
  res.json({ users, companies, jobs, applications, offers, subscriptions, tickets, interviews, revenue, roles: roleCounts, seekers: seekers.n, recruiters: recruiters.n, recentUsers: recent });
});

// ------------------------------------------------------------------ users
const ACCOUNT_STATUSES = ['PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'DEACTIVATED'];

/** GET /api/admin/users?q=&status=&role=  (max 200) */
router.get('/users', async (req, res) => {
  const where = []; const params = [];
  if (req.query.q) { where.push('(u.email LIKE ? OR u.first_name LIKE ? OR u.last_name LIKE ?)'); params.push(like(req.query.q), like(req.query.q), like(req.query.q)); }
  if (req.query.status) { where.push('u.account_status = ?'); params.push(String(req.query.status)); }
  if (req.query.role) { where.push('EXISTS (SELECT 1 FROM User_Roles x JOIN Roles r ON r.role_id = x.role_id WHERE x.user_id = u.user_id AND r.role_name = ?)'); params.push(String(req.query.role)); }
  const users = await query(
    `SELECT u.user_id, u.first_name, u.last_name, u.email, u.phone, u.account_status, u.created_at, u.last_login_at,
            (SELECT GROUP_CONCAT(r.role_name ORDER BY r.role_name SEPARATOR ', ') FROM User_Roles ur JOIN Roles r ON r.role_id = ur.role_id WHERE ur.user_id = u.user_id) AS roles,
            EXISTS (SELECT 1 FROM Job_Seekers js WHERE js.user_id = u.user_id) AS is_seeker,
            EXISTS (SELECT 1 FROM Company_Members cm WHERE cm.user_id = u.user_id AND cm.membership_status = 'ACTIVE') AS is_member
       FROM Users u ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY u.user_id DESC LIMIT 200`, params);
  res.json(users);
});

/** PATCH /api/admin/users/:id/status { account_status } - suspending or deactivating also ends the user's sessions. */
router.patch('/users/:id/status', async (req, res) => {
  const id = toId(req.params.id, 'user id');
  need(req.body, ['account_status']);
  const status = req.body.account_status;
  if (!ACCOUNT_STATUSES.includes(status)) throw badRequest(`account_status must be one of ${ACCOUNT_STATUSES.join(', ')}`);
  if (id === req.user.id && status !== 'ACTIVE') throw forbidden('You cannot suspend or deactivate your own account');
  await withTransaction(async (conn) => {
    const upd = await query('UPDATE Users SET account_status = ? WHERE user_id = ?', [status, id], conn);
    if (!upd.affectedRows) throw notFound('User not found');
    if (status !== 'ACTIVE') await query("UPDATE User_Sessions SET session_status = 'REVOKED', logout_time = NOW() WHERE user_id = ? AND session_status = 'ACTIVE'", [id], conn);
  });
  res.json({ ok: true });
});

/** POST /api/admin/users/:id/roles { role_id } and DELETE /api/admin/users/:id/roles/:roleId */
router.post('/users/:id/roles', async (req, res) => {
  need(req.body, ['role_id']);
  await query('INSERT INTO User_Roles (user_id, role_id) VALUES (?, ?)', [toId(req.params.id, 'user id'), toId(req.body.role_id, 'role_id')]);
  res.status(201).json({ ok: true });
});
router.delete('/users/:id/roles/:roleId', async (req, res) => {
  const uid = toId(req.params.id, 'user id'); const rid = toId(req.params.roleId, 'role id');
  const [role] = await query('SELECT role_name FROM Roles WHERE role_id = ?', [rid]);
  if (role?.role_name === 'Admin' && uid === req.user.id) throw forbidden('You cannot remove your own Admin role');
  await query('DELETE FROM User_Roles WHERE user_id = ? AND role_id = ?', [uid, rid]);
  res.json({ ok: true });
});

// ------------------------------------------------------------------ roles & permissions
router.get('/roles', async (_req, res) => {
  const roles = await query('SELECT r.role_id, r.role_name, r.description, (SELECT COUNT(*) FROM User_Roles ur WHERE ur.role_id = r.role_id) AS user_count FROM Roles r ORDER BY r.role_id');
  const permissions = await query('SELECT permission_id, permission_code, permission_name, description FROM Permissions ORDER BY permission_code');
  const grants = await query('SELECT role_id, permission_id FROM Role_Permissions');
  res.json({ roles: roles.map((r) => ({ ...r, permission_ids: grants.filter((g) => g.role_id === r.role_id).map((g) => g.permission_id) })), permissions });
});
/** PUT /api/admin/roles/:id/permissions { permission_ids: [] } - replaces the role's permission set. */
router.put('/roles/:id/permissions', async (req, res) => {
  const id = toId(req.params.id, 'role id');
  const ids = [...new Set((req.body?.permission_ids || []).map((x) => toId(x, 'permission id')))];
  const [role] = await query('SELECT role_id FROM Roles WHERE role_id = ?', [id]);
  if (!role) throw notFound('Role not found');
  await withTransaction(async (conn) => {
    await query('DELETE FROM Role_Permissions WHERE role_id = ?', [id], conn);
    for (const pid of ids) await query('INSERT INTO Role_Permissions (role_id, permission_id) VALUES (?, ?)', [id, pid], conn);
  });
  res.json({ ok: true, count: ids.length });
});

// ------------------------------------------------------------------ companies
router.get('/companies', async (req, res) => {
  const where = []; const params = [];
  if (req.query.status) { where.push('c.verification_status = ?'); params.push(String(req.query.status)); }
  if (req.query.q) { where.push('c.company_name LIKE ?'); params.push(like(req.query.q)); }
  res.json(await query(
    `SELECT c.company_id, c.company_name, c.registration_number, c.website_url, c.company_size, c.verification_status, c.created_at, i.industry_name,
            (SELECT COUNT(*) FROM Company_Members m WHERE m.company_id = c.company_id AND m.membership_status = 'ACTIVE') AS members,
            (SELECT COUNT(*) FROM Job_Postings j WHERE j.company_id = c.company_id AND j.publication_status = 'PUBLISHED') AS active_jobs
       FROM Companies c JOIN Industries i ON i.industry_id = c.industry_id ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY FIELD(c.verification_status,'PENDING','UNVERIFIED','VERIFIED','REJECTED'), c.company_name LIMIT 200`, params));
});
router.patch('/companies/:id/verification', async (req, res) => {
  const id = toId(req.params.id, 'company id');
  need(req.body, ['verification_status']);
  const st = req.body.verification_status;
  if (!['UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED'].includes(st)) throw badRequest('Invalid verification_status');
  const [c] = await query('SELECT company_name FROM Companies WHERE company_id = ?', [id]);
  if (!c) throw notFound('Company not found');
  await withTransaction(async (conn) => {
    await query('UPDATE Companies SET verification_status = ? WHERE company_id = ?', [st, id], conn);
    const members = await query("SELECT user_id FROM Company_Members WHERE company_id = ? AND membership_status = 'ACTIVE'", [id], conn);
    for (const m of members) await notify(m.user_id, 'Company verification', `${c.company_name} is now ${st.toLowerCase()}.`, 'SYSTEM', conn);
  });
  res.json({ ok: true });
});

// ------------------------------------------------------------------ jobs (moderation)
router.get('/jobs', async (req, res) => {
  const where = []; const params = [];
  if (req.query.status) { where.push('j.publication_status = ?'); params.push(String(req.query.status)); }
  if (req.query.q) { where.push('(j.job_title LIKE ? OR c.company_name LIKE ?)'); params.push(like(req.query.q), like(req.query.q)); }
  res.json(await query(
    `SELECT j.job_id, j.job_title, j.publication_status, j.posted_at, j.application_deadline, c.company_name, t.type_name,
            (SELECT COUNT(*) FROM Applications a WHERE a.job_id = j.job_id) AS applications
       FROM Job_Postings j JOIN Companies c ON c.company_id = j.company_id JOIN Job_Types t ON t.job_type_id = j.job_type_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY j.job_id DESC LIMIT 200`, params));
});
router.patch('/jobs/:id/status', async (req, res) => {
  const id = toId(req.params.id, 'job id');
  need(req.body, ['publication_status']);
  const r = await query('UPDATE Job_Postings SET publication_status = ? WHERE job_id = ?', [req.body.publication_status, id]); // lifecycle trigger checks the move
  if (!r.affectedRows) throw notFound('Job not found');
  res.json({ ok: true });
});

// ------------------------------------------------------------------ payments & subscriptions (read-only; refunds use /api/billing)
router.get('/payments', async (req, res) => {
  const where = []; const params = [];
  if (req.query.status) { where.push('p.payment_status = ?'); params.push(String(req.query.status)); }
  res.json(await query(
    `SELECT p.payment_id, p.amount, c.currency_code, p.payment_method, p.payment_status, p.provider_reference, p.paid_at, p.created_at,
            u.user_id, u.email, pl.plan_name
       FROM Payments p JOIN Currencies c ON c.currency_id = p.currency_id JOIN Users u ON u.user_id = p.user_id
       LEFT JOIN Subscription_Payments sp ON sp.payment_id = p.payment_id
       LEFT JOIN User_Subscriptions s ON s.subscription_id = sp.subscription_id LEFT JOIN Subscription_Plans pl ON pl.plan_id = s.plan_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY p.created_at DESC, p.payment_id DESC LIMIT 200`, params));
});
router.get('/subscriptions', async (req, res) => {
  const where = []; const params = [];
  if (req.query.status) { where.push('s.status = ?'); params.push(String(req.query.status)); }
  res.json(await query(
    `SELECT s.subscription_id, s.status, s.target_audience, s.start_date, s.end_date, s.auto_renew, u.email, p.plan_name, p.price, c.currency_code
       FROM User_Subscriptions s JOIN Users u ON u.user_id = s.user_id JOIN Subscription_Plans p ON p.plan_id = s.plan_id JOIN Currencies c ON c.currency_id = p.currency_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY s.created_at DESC, s.subscription_id DESC LIMIT 200`, params));
});

// ------------------------------------------------------------------ recruiters, agencies and client links
router.get('/recruiters', async (_req, res) => {
  const recruiters = await query(
    `SELECT r.recruiter_id, r.recruiter_type, r.professional_title, u.user_id, u.first_name, u.last_name, u.email
       FROM Recruiters r JOIN Users u ON u.user_id = r.user_id ORDER BY r.recruiter_id`);
  const links = await query(
    `SELECT rc.recruiter_client_id, rc.recruiter_id, rc.company_id, rc.agency_id, rc.start_date, rc.end_date, rc.relationship_status, c.company_name, a.agency_name
       FROM Recruiter_Clients rc JOIN Companies c ON c.company_id = rc.company_id LEFT JOIN Agencies a ON a.agency_id = rc.agency_id ORDER BY rc.start_date DESC`);
  res.json(recruiters.map((r) => ({ ...r, clients: links.filter((l) => l.recruiter_id === r.recruiter_id) })));
});
/** POST /api/admin/recruiters { user_id, recruiter_type, professional_title? } - gives a user a recruiter profile (and the Recruiter role). */
router.post('/recruiters', async (req, res) => {
  need(req.body, ['user_id', 'recruiter_type']);
  const r = await query('INSERT INTO Recruiters (user_id, recruiter_type, professional_title) VALUES (?,?,?)',
    [toId(req.body.user_id, 'user_id'), req.body.recruiter_type, req.body.professional_title || null]);
  res.status(201).json({ recruiter_id: r.insertId });
});
/** POST /api/admin/recruiter-clients { recruiter_id, company_id, agency_id?, start_date, end_date? } (AGENCY recruiters need an agency: rule C4) */
router.post('/recruiter-clients', async (req, res) => {
  const b = req.body || {};
  need(b, ['recruiter_id', 'company_id', 'start_date']);
  const r = await query('INSERT INTO Recruiter_Clients (recruiter_id, company_id, agency_id, start_date, end_date) VALUES (?,?,?,?,?)',
    [toId(b.recruiter_id, 'recruiter_id'), toId(b.company_id, 'company_id'), b.agency_id ? toId(b.agency_id, 'agency_id') : null, b.start_date, b.end_date || null]);
  res.status(201).json({ recruiter_client_id: r.insertId });
});
router.patch('/recruiter-clients/:id', async (req, res) => {
  const { cols, sql, values } = buildUpdate(req.body || {}, ['relationship_status', 'end_date']);
  if (!cols.length) throw badRequest('Nothing to change');
  const r = await query(`UPDATE Recruiter_Clients SET ${sql} WHERE recruiter_client_id = ?`, [...values, toId(req.params.id, 'id')]);
  if (!r.affectedRows) throw notFound('Link not found');
  res.json({ ok: true });
});

// ------------------------------------------------------------------ reference data (generic, whitelisted)
router.get('/reference/meta', (_req, res) => res.json(REFERENCE.map(({ key, label, columns, pk, noDelete, note }) => ({ key, label, pk, columns, noDelete, note }))));

function cleanValue(c, v) {
  if (v === '' || v === undefined || v === null) {
    if (c.required) throw badRequest(`${c.label} is required`);
    return c.type === 'bool' ? 0 : null;
  }
  switch (c.type) {
    case 'int': case 'fk': { const n = Number(v); if (!Number.isInteger(n)) throw badRequest(`${c.label} must be a whole number`); return n; }
    case 'decimal': { const n = Number(v); if (Number.isNaN(n)) throw badRequest(`${c.label} must be a number`); return n; }
    case 'bool': return v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0;
    case 'select': if (!c.options.includes(v)) throw badRequest(`${c.label} must be one of ${c.options.join(', ')}`); return v;
    default: { const s = String(v).trim(); if (c.max && s.length > c.max) throw badRequest(`${c.label} is too long (max ${c.max})`); return s; }
  }
}
function refOrThrow(req) { const r = byKey(req.params.key); if (!r) throw notFound('Unknown reference table'); return r; }

router.get('/reference/:key', async (req, res) => {
  const r = refOrThrow(req);
  const rows = await query(`SELECT * FROM \`${r.table}\` ORDER BY \`${r.orderBy}\` LIMIT 1000`);
  const options = {};
  for (const c of r.columns.filter((x) => x.type === 'fk')) {
    options[c.name] = (await query(`SELECT \`${c.ref.id}\` AS value, \`${c.ref.label}\` AS label FROM \`${c.ref.table}\` ORDER BY \`${c.ref.label}\``));
  }
  res.json({ rows, options });
});
router.post('/reference/:key', async (req, res) => {
  const r = refOrThrow(req); const b = req.body || {};
  const cols = r.columns.filter((c) => b[c.name] !== undefined || c.required);
  const values = cols.map((c) => cleanValue(c, b[c.name]));
  const out = await query(`INSERT INTO \`${r.table}\` (${cols.map((c) => `\`${c.name}\``).join(',')}) VALUES (${cols.map(() => '?').join(',')})`, values);
  res.status(201).json({ id: out.insertId });
});
router.patch('/reference/:key/:id', async (req, res) => {
  const r = refOrThrow(req); const b = req.body || {};
  const cols = r.columns.filter((c) => b[c.name] !== undefined);
  if (!cols.length) throw badRequest('Nothing to change');
  const values = cols.map((c) => cleanValue(c, b[c.name]));
  const out = await query(`UPDATE \`${r.table}\` SET ${cols.map((c) => `\`${c.name}\` = ?`).join(', ')} WHERE \`${r.pk}\` = ?`, [...values, toId(req.params.id)]);
  if (!out.affectedRows) throw notFound('Row not found');
  res.json({ ok: true });
});
router.delete('/reference/:key/:id', async (req, res) => {
  const r = refOrThrow(req);
  if (r.noDelete) throw new HttpError(422, `${r.label} cannot be deleted. Deactivate them instead`);
  const out = await query(`DELETE FROM \`${r.table}\` WHERE \`${r.pk}\` = ?`, [toId(req.params.id)]);
  if (!out.affectedRows) throw notFound('Row not found');
  res.json({ ok: true });
});

module.exports = router;

const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { query, withTransaction } = require('../db');
const { createSession, authenticate } = require('../middleware/auth');
const { badRequest, unauthorized, need, toId } = require('../utils/http');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * POST /api/auth/register
 * Seeker:   { first_name, last_name, email, password, phone?, role: "seeker" }
 * Employer: { ..., role: "employer", company: { company_name, industry_id } }
 * There is no e-mail verification step in this project, so accounts start ACTIVE.
 */
router.post('/register', async (req, res) => {
  const b = req.body || {};
  need(b, ['first_name', 'last_name', 'email', 'password', 'role']);
  if (!EMAIL_RE.test(b.email)) throw badRequest('Invalid e-mail address');
  if (String(b.password).length < 8) throw badRequest('Password must be at least 8 characters');
  if (!['seeker', 'employer'].includes(b.role)) throw badRequest('role must be "seeker" or "employer"');
  if (b.role === 'employer') {
    need(b.company, ['company_name', 'industry_id']);
    toId(b.company.industry_id, 'company.industry_id');
  }
  const hash = await bcrypt.hash(String(b.password), 10);

  const userId = await withTransaction(async (conn) => {
    const r = await query(
      `INSERT INTO Users (first_name, last_name, email, password_hash, phone, account_status)
       VALUES (?, ?, ?, ?, ?, 'ACTIVE')`,
      [b.first_name, b.last_name, b.email, hash, b.phone || null], conn);
    const id = r.insertId;
    if (b.role === 'seeker') {
      // trigger trg_Job_Seekers_ai assigns the "Job Seeker" role (C1)
      await query('INSERT INTO Job_Seekers (user_id) VALUES (?)', [id], conn);
    } else {
      const c = await query(
        'INSERT INTO Companies (industry_id, company_name, description, website_url) VALUES (?, ?, ?, ?)',
        [b.company.industry_id, b.company.company_name, b.company.description || null, b.company.website_url || null], conn);
      await query(
        `INSERT INTO Company_Members (company_id, user_id, job_title, membership_status, joined_at)
         VALUES (?, ?, 'HR Manager', 'ACTIVE', NOW())`, [c.insertId, id], conn);
      await query(
        `INSERT IGNORE INTO User_Roles (user_id, role_id)
         SELECT ?, role_id FROM Roles WHERE role_name = 'HR Manager'`, [id], conn);
    }
    return id;
  });

  const token = await createSession(userId, req);
  res.status(201).json({ token, user: { id: userId, email: b.email.toLowerCase(), role: b.role } });
});

/** POST /api/auth/login  { email, password } */
router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  need(req.body, ['email', 'password']);
  const [user] = await query(
    'SELECT user_id, password_hash, account_status FROM Users WHERE email = ?',
    [String(email).trim().toLowerCase()]);
  // Same message for unknown e-mail and wrong password (no account enumeration)
  const ok = user && (await bcrypt.compare(String(password), user.password_hash));
  if (!ok) throw unauthorized('Incorrect e-mail or password');
  if (user.account_status !== 'ACTIVE') throw unauthorized(`Account is ${user.account_status.toLowerCase()}`);
  await query('UPDATE Users SET last_login_at = NOW() WHERE user_id = ?', [user.user_id]);
  const token = await createSession(user.user_id, req);
  res.json({ token });
});

/** POST /api/auth/logout */
router.post('/logout', authenticate, async (req, res) => {
  await query(
    `UPDATE User_Sessions SET session_status = 'LOGGED_OUT', logout_time = NOW() WHERE session_id = ?`,
    [req.sessionId]);
  res.json({ ok: true });
});

/** GET /api/auth/me */
router.get('/me', authenticate, (req, res) => res.json(req.user));

module.exports = router;

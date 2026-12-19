const crypto = require('crypto');
const { query } = require('../db');
const { unauthorized, forbidden } = require('../utils/http');

const SESSION_DAYS = Number(process.env.SESSION_DAYS || 7);
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

/**
 * Sessions use random opaque tokens. Only the SHA-256 hash is stored in
 * User_Sessions.session_token_hash (spec: "never the reusable raw token").
 */
async function createSession(userId, req, conn) {
  const token = crypto.randomBytes(32).toString('hex');
  await query(
    `INSERT INTO User_Sessions (user_id, session_token_hash, ip_address, device_info)
     VALUES (?, ?, ?, ?)`,
    [userId, sha256(token), (req.ip || '').slice(0, 45), (req.get('user-agent') || '').slice(0, 255)],
    conn,
  );
  return token;
}

async function loadContext(userId) {
  const [user] = await query(
    'SELECT user_id, first_name, last_name, email, phone FROM Users WHERE user_id = ?', [userId]);
  const roles = (await query(
    `SELECT r.role_name FROM User_Roles ur JOIN Roles r ON r.role_id = ur.role_id WHERE ur.user_id = ?`,
    [userId])).map((r) => r.role_name);
  const [seeker] = await query('SELECT seeker_id FROM Job_Seekers WHERE user_id = ?', [userId]);
  // Companies this user may act for: active member, or recruiter with an active client row (rule C6)
  const companyIds = (await query(
    `SELECT company_id FROM Company_Members WHERE user_id = ? AND membership_status = 'ACTIVE'
     UNION
     SELECT rc.company_id FROM Recruiters r
       JOIN Recruiter_Clients rc ON rc.recruiter_id = r.recruiter_id
      WHERE r.user_id = ? AND rc.relationship_status = 'ACTIVE'
        AND rc.start_date <= CURDATE() AND (rc.end_date IS NULL OR rc.end_date >= CURDATE())`,
    [userId, userId])).map((r) => r.company_id);
  return {
    id: user.user_id,
    firstName: user.first_name,
    lastName: user.last_name,
    email: user.email,
    phone: user.phone,
    roles,
    seekerId: seeker ? seeker.seeker_id : null,
    companyIds,
  };
}

async function resolve(req) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) return null;
  const [session] = await query(
    `SELECT s.session_id, s.user_id
       FROM User_Sessions s JOIN Users u ON u.user_id = s.user_id
      WHERE s.session_token_hash = ? AND s.session_status = 'ACTIVE'
        AND s.login_time > NOW() - INTERVAL ? DAY AND u.account_status = 'ACTIVE'`,
    [sha256(token), SESSION_DAYS]);
  if (!session) return null;
  req.sessionId = session.session_id;
  return loadContext(session.user_id);
}

/** Require a valid session. */
async function authenticate(req, _res, next) {
  const ctx = await resolve(req);
  if (!ctx) throw unauthorized('Invalid or expired session');
  req.user = ctx;
  next();
}

/** Attach req.user when a valid session is present, but allow anonymous access. */
async function optionalAuth(req, _res, next) {
  req.user = (await resolve(req)) || null;
  next();
}

const requireSeeker = (req, _res, next) => {
  if (!req.user?.seekerId) throw forbidden('A job seeker profile is required');
  next();
};
const requireEmployer = (req, _res, next) => {
  if (!req.user?.companyIds.length) throw forbidden('You must belong to a company or be a linked recruiter');
  next();
};

const requireAdmin = (req, _res, next) => {
  if (!req.user?.roles.includes('Admin')) throw forbidden('Administrator access is required');
  next();
};

module.exports = { createSession, authenticate, optionalAuth, requireSeeker, requireEmployer, requireAdmin, sha256 };

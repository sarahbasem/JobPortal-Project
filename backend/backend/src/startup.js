const { query } = require('./db');

/**
 * Development convenience: every time the API starts, all ACTIVE sessions are ended (status REVOKED), so browsers that
 * still hold an old token are sent back to the login page. Disable with REVOKE_SESSIONS_ON_START=false (for example in production,
 * where a restart should not log everybody out).
 */
async function revokeActiveSessions() {
  if (String(process.env.REVOKE_SESSIONS_ON_START ?? 'true').toLowerCase() === 'false') return null;
  const r = await query("UPDATE User_Sessions SET session_status = 'REVOKED', logout_time = NOW() WHERE session_status = 'ACTIVE'");
  return r.affectedRows;
}
module.exports = { revokeActiveSessions };

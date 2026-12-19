// Checks the startup session clean-up. Run: npm run test:startup
require('dotenv').config();
const assert = require('node:assert/strict');
const app = require('../src/app');
const { pool } = require('../src/db');
const { revokeActiveSessions } = require('../src/startup');
(async () => {
  const server = app.listen(0); const base = `http://localhost:${server.address().port}`;
  const call = async (m, p, token, body) => { const r = await fetch(base + p, { method: m, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }); let d = null; try { d = await r.json(); } catch {} return { s: r.status, d }; };
  const ok = (n, c, x = '') => { assert.ok(c, 'FAILED ' + n + ' ' + x); console.log('  ok ', n); };
  const token = (await call('POST', '/api/auth/login', null, { email: 'aya.mahmoud@mail.example.com', password: 'Password123!' })).d.token;
  ok('session works before restart', (await call('GET', '/api/auth/me', token)).s === 200);
  const n = await revokeActiveSessions();
  ok('sessions revoked', n >= 1, String(n));
  ok('old token rejected after restart -> 401', (await call('GET', '/api/auth/me', token)).s === 401);
  ok('notifications also 401', (await call('GET', '/api/notifications', token)).s === 401);
  const t2 = (await call('POST', '/api/auth/login', null, { email: 'aya.mahmoud@mail.example.com', password: 'Password123!' })).d.token;
  ok('new login works', (await call('GET', '/api/auth/me', t2)).s === 200);
  const [[row]] = await pool.query("SELECT COUNT(*) c FROM User_Sessions WHERE session_status='REVOKED' AND logout_time IS NOT NULL");
  ok('revoked rows have logout_time', row.c >= 1);
  process.env.REVOKE_SESSIONS_ON_START = 'false';
  ok('can be switched off', (await revokeActiveSessions()) === null && (await call('GET', '/api/auth/me', t2)).s === 200);
  console.log('ALL PASSED'); server.close(); await pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });

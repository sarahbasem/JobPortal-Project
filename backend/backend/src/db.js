require('dotenv').config();
const mysql = require('mysql2/promise');

const host = process.env.DB_HOST || 'localhost';
const isLocal = ['localhost', '127.0.0.1', '::1'].includes(host);

const pool = mysql.createPool({
  host,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'job_portal',
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4',
  // MySQL 8 users created with caching_sha2_password need this on a non-TLS connection.
  // Only allowed for localhost; set DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true to force it elsewhere.
  allowPublicKeyRetrieval: isLocal || process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true',
  decimalNumbers: true, // DECIMAL columns come back as numbers, not strings
});

/** Run one statement; returns the rows (or the OkPacket for writes). */
async function query(sql, params = [], conn = pool) {
  const [rows] = await conn.query(sql, params);
  return rows;
}

/** Run fn(conn) inside a transaction; commits on success, rolls back on error. */
async function withTransaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { pool, query, withTransaction };

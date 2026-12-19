// DEV ONLY: give every demo account the same known password so you can log in.
// The generated data contains random bcrypt hashes whose passwords nobody knows.
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { pool } = require('../src/db');

(async () => {
  if (process.env.NODE_ENV === 'production') throw new Error('Refusing to run in production');
  const password = process.argv[2] || 'Password123!';
  const hash = await bcrypt.hash(password, 10);
  const [r] = await pool.query('UPDATE Users SET password_hash = ?', [hash]);
  console.log(`Updated ${r.affectedRows} users. Every account now has the password: ${password}`);
  await pool.end();
})().catch((e) => { console.error(e.message); process.exit(1); });

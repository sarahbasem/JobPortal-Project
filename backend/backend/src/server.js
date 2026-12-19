const app = require('./app');
const { revokeActiveSessions } = require('./startup');
const port = Number(process.env.PORT || 3000);

revokeActiveSessions()
  .then((n) => { if (n !== null) console.log(`Ended ${n} active session(s) from the previous run (REVOKE_SESSIONS_ON_START).`); })
  .catch((e) => console.error('Could not end old sessions:', e.message))
  .finally(() => app.listen(port, () => console.log(`Job Portal API listening on http://localhost:${port}`)));

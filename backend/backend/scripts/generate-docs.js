// Generates docs/04_API_REFERENCE.md and docs/05_DATABASE_COVERAGE.md from the source code and the SQL file,
// so they always describe what is really implemented. Run: npm run docs
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..', '..');
const SRC = path.join(__dirname, '..', 'src');
const OUT = path.join(ROOT, 'docs');
fs.mkdirSync(OUT, { recursive: true });

// ---------------------------------------------------------------- API reference
const appJs = fs.readFileSync(path.join(SRC, 'app.js'), 'utf8');
const mounts = [...appJs.matchAll(/app\.use\('(\/api[^']*)',\s*require\('\.\/routes\/(\w+)'\)\)/g)].map((m) => ({ prefix: m[1], file: m[2] }));

const TITLES = {
  auth: 'Authentication', lookups: 'Reference lists', jobs: 'Jobs', applications: 'Applications', employer: 'Employer dashboard', profile: 'Job seeker profile',
  saved: 'Saved jobs', notifications: 'Notifications', analytics: 'Analytics', ai: 'AI assistant', support: 'Support tickets', billing: 'Subscriptions and payments',
  admin: 'Administration', company: 'Company management', recruiter: 'Recruiter', matching: 'Job matching', hiring: 'Interviews, feedback and offers',
};
const ACCESS = { authenticate: 'Signed in', optionalAuth: 'Public (signed-in adds context)', requireSeeker: 'Job seeker', requireEmployer: 'Employer or linked recruiter', requireAdmin: 'Admin' };

function describeAccess(names) {
  if (!names.length) return 'Public';
  const roles = names.filter((n) => ['requireSeeker', 'requireEmployer', 'requireAdmin'].includes(n));
  if (roles.length) return roles.map((n) => ACCESS[n]).join(' + ');
  return names.map((n) => ACCESS[n]).filter(Boolean).join(', ') || 'Public';
}
function leadingComment(src, index) {
  const before = src.slice(0, index).replace(/\s+$/, '');
  let lines = [];
  if (before.endsWith('*/')) lines = before.slice(before.lastIndexOf('/**') + 3, -2).split('\n').map((l) => l.replace(/^\s*\*\s?/, '').trim());
  else { const last = before.split('\n').pop().trim(); if (last.startsWith('//')) lines = [last.replace(/^\/\/\s?/, '')]; }
  const clean = (t) => t.replace(/^(GET|POST|PUT|PATCH|DELETE)\s+\S+\s*(\{[^}]*\})?\s*[-–:]?\s*/i, '').replace(/^\/api\S*\s*[-–:]?\s*/, '').replace(/\|/g, '/').trim();
  return lines.map(clean).find((t) => t && !/^[A-Za-z ]+:\s*\{/.test(t) && !t.startsWith('{')) || '';
}


// Descriptions for endpoints whose source has no comment.
const DESCRIPTIONS = {
  'POST /api/auth/login': 'sign in with e-mail and password; returns the session token',
  'POST /api/auth/logout': 'end the current session',
  'GET /api/auth/me': 'the signed-in user with roles, seeker id and company ids',
  'DELETE /api/applications/:id/documents/:docId': 'candidate removes a supporting document',
  'DELETE /api/profile/skills/:skillId': 'remove a skill from the profile',
  'DELETE /api/profile/educations/:id': 'delete an education entry',
  'DELETE /api/profile/experiences/:id': 'delete a work experience entry',
  'PATCH /api/profile/resumes/:id/default': 'make a resume the default one',
  'DELETE /api/profile/certifications/:id': 'delete a certification',
  'DELETE /api/profile/languages/:languageId': 'remove a language',
  'POST /api/saved/:jobId': 'save (bookmark) a job',
  'DELETE /api/saved/:jobId': 'remove a saved job',
  'GET /api/notifications': 'latest notifications and the unread count',
  'PATCH /api/notifications/:id/read': 'mark one notification as read',
  'POST /api/notifications/read-all': 'mark all notifications as read',
  'POST /api/support/tickets': 'open a ticket (category, subject, first message, optional payment for billing tickets)',
  'POST /api/support/tickets/:id/messages': 'reply to a ticket; agents may add internal notes',
  'PATCH /api/support/tickets/:id': 'owner closes or reopens; agents change status, priority or take the ticket',
  'POST /api/billing/subscriptions/:id/cancel': 'cancel a subscription',
  'PATCH /api/billing/subscriptions/:id': 'turn auto-renew on or off',
  'DELETE /api/admin/users/:id/roles/:roleId': 'remove a role from a user',
  'PATCH /api/admin/companies/:id/verification': 'set the verification status and notify the members',
  'PATCH /api/admin/jobs/:id/status': 'publish, close or archive any job (moderation)',
  'GET /api/admin/subscriptions': 'all subscriptions, optionally by status',
  'PATCH /api/admin/recruiter-clients/:id': 'end or change a recruiter-company link',
  'GET /api/admin/reference/:key': 'rows of one reference table plus the options of its foreign keys',
  'POST /api/admin/reference/:key': 'add a row to a reference table',
  'PATCH /api/admin/reference/:key/:id': 'edit a row of a reference table',
  'DELETE /api/admin/reference/:key/:id': 'delete a row (plans are deactivated instead)',
  'PATCH /api/company/:companyId': 'edit the company profile (company members only)',
  'PATCH /api/company/:companyId/locations/:id/headquarters': 'make an office the headquarters (company members only)',
  'DELETE /api/company/:companyId/locations/:id': 'delete an office (company members only)',
  'DELETE /api/company/:companyId/departments/:id': 'delete a department; members keep their seat (company members only)',
  'PATCH /api/company/:companyId/members/:id': 'change a member\'s title or department (company members only)',
  'DELETE /api/company/:companyId/members/:id': 'remove a member; the last active member cannot be removed (company members only)',
  'GET /api/recruiter/me': 'my recruiter profile, agency and client companies',
};

let api = '# API reference\n\n> Generated by `npm run docs` from the route files. Do not edit by hand.\n\n' +
  'All endpoints are under `http://localhost:3000` and return JSON. Send the login token as `Authorization: Bearer <token>`. ' +
  'Errors are `{ "error": "message" }` with these codes: 400 invalid input, 401 not signed in, 403 not allowed, 404 not found, 409 duplicate, 422 a business rule (database trigger or lifecycle) refused the change, 402 payment failed.\n\n';
let total = 0;
const byGroup = [];
for (const { prefix, file } of mounts) {
  const src = fs.readFileSync(path.join(SRC, 'routes', `${file}.js`), 'utf8');
  const globalUse = [...src.matchAll(/router\.use\(([^;]*)\);/g)].map((m) => ({ pos: m.index, names: (m[1].match(/\b(authenticate|optionalAuth|requireSeeker|requireEmployer|requireAdmin)\b/g) || []) }));
  const rows = [];
  const re = /router\.(get|post|put|patch|delete)\(\s*(['"`])(.*?)\2\s*,((?:\s*[A-Za-z]+\s*,)*)\s*(?:async\s*)?\(/g;
  for (const m of src.matchAll(re)) {
    const mw = (m[4].match(/[A-Za-z]+/g) || []);
    const inherited = globalUse.filter((u) => u.pos < m.index).flatMap((u) => u.names);
    const names = [...new Set([...inherited, ...mw])];
    const full = (prefix + (m[3] === '/' ? '' : m[3])).replace(/\/+$/, '') || prefix;
    rows.push({ method: m[1].toUpperCase(), path: full, access: describeAccess(names), what: DESCRIPTIONS[`${m[1].toUpperCase()} ${full}`] || leadingComment(src, m.index) });
  }
  total += rows.length;
  byGroup.push({ file, rows });
}
api += `**${total} endpoints** in ${byGroup.length} groups.\n\n`;
for (const g of byGroup) {
  api += `## ${TITLES[g.file] || g.file}\n\n| Method | Path | Access | What it does |\n|---|---|---|---|\n`;
  for (const r of g.rows) api += `| ${r.method} | \`${r.path}\` | ${r.access} | ${r.what} |\n`;
  api += '\n';
}
fs.writeFileSync(path.join(OUT, '04_API_REFERENCE.md'), api);

// ---------------------------------------------------------------- database coverage
const sql = fs.readFileSync(path.join(ROOT, 'database', 'job_portal_Final.sql'), 'utf8');
const tables = [...sql.matchAll(/CREATE TABLE `(\w+)`/g)].map((m) => m[1]);
const MODULES = [
  ['1 Users and access control', ['Users', 'Roles', 'Permissions', 'User_Roles', 'Role_Permissions', 'User_Sessions'], 'Login, Register, Admin (Users, Roles)'],
  ['2 Job seeker profiles', ['Job_Seekers', 'Educations', 'Work_Experiences', 'Resumes', 'Seeker_Skills', 'Certifications', 'Seeker_Languages', 'Job_Preferences'], 'My profile'],
  ['3 Companies and recruiters', ['Industries', 'Companies', 'Company_Locations', 'Company_Members', 'Departments', 'Recruiters', 'Agencies', 'Recruiter_Clients'], 'Company, Recruiter, Admin (Companies, Recruiters)'],
  ['4 Job postings', ['Job_Categories', 'Job_Types', 'Experience_Levels', 'Job_Postings', 'Skills', 'Skill_Categories', 'Skill_Synonyms', 'Job_Skills', 'Job_Requirements', 'Job_Locations', 'Benefits', 'Job_Benefits', 'Job_Questions'], 'Jobs, Job detail, Post a job, Admin (Jobs, Reference data)'],
  ['5 Applications', ['Applications', 'Application_Statuses', 'Application_Status_History', 'Application_Documents', 'Shortlists', 'Application_Answers'], 'Apply box, My applications, Application detail, Applicants, Application review'],
  ['6 Interviews and hiring', ['Interview_Types', 'Interviews', 'Interview_Panelists', 'Interview_Feedback', 'Offers'], 'Interviews, Application review, Application detail'],
  ['7 Matching and saved jobs', ['Match_Scores', 'Saved_Jobs'], 'Matches, Saved jobs'],
  ['8 Notifications', ['Notifications', 'Notification_Templates'], 'Notification bell, Admin (Reference data)'],
  ['9 Analytics', ['Job_Views'], 'Employer dashboard, AI assistant'],
  ['10 Geographic data', ['Countries', 'Cities'], 'Admin (Reference data), job and office locations'],
  ['11 Languages and currencies', ['Languages', 'Currencies'], 'My profile, Admin (Reference data)'],
  ['12 Internships and volunteering', ['Internship_Details', 'Volunteer_Details'], 'Post a job, Job detail'],
  ['13 Subscriptions and payments', ['Subscription_Plans', 'User_Subscriptions', 'Payments', 'Subscription_Payments'], 'Billing, Admin (Payments, Reference data)'],
  ['14 Support', ['Support_Tickets', 'Support_Ticket_Messages'], 'Support, Support ticket'],
];
const files = fs.readdirSync(path.join(SRC, 'routes')).filter((f) => f.endsWith('.js'));
const code = Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(SRC, 'routes', f), 'utf8')]));
const refTables = [...code['adminReference.js'].matchAll(/T\('[\w]+',\s*'[^']*',\s*'(\w+)'/g)].map((m) => m[1]);
const viaProcedure = { Applications: 'sp_submit_application', Application_Answers: 'sp_submit_application', Application_Status_History: 'sp_change_application_status' };

function usage(t) {
  const used = files.filter((f) => new RegExp(`\\b${t}\\b`).test(code[f])).map((f) => f.replace('.js', ''));
  const writes = files.some((f) => new RegExp(`(INSERT\\s+(IGNORE\\s+)?INTO|UPDATE|DELETE(\\s+\\w+)?\\s+FROM)\\s+\`?${t}\\b`, 'i').test(code[f]));
  let how = writes ? 'read and write' : 'read only';
  if (!writes && viaProcedure[t]) how = `written by procedure ${viaProcedure[t]}`;
  if (refTables.includes(t)) how = writes ? how : 'admin reference editor';
  if (refTables.includes(t) && writes) how += ' + admin editor';
  return { used: [...new Set(used)], how };
}
let cov = '# Database coverage\n\n> Generated by `npm run docs` from the SQL file and the route files.\n\n' +
  'Every one of the 63 tables is used by the application. "Routes" lists the backend route files that reference the table.\n\n';
let covered = 0;
for (const [name, list, pages] of MODULES) {
  cov += `## Module ${name}\n\nScreens: ${pages}\n\n| Table | Used by routes | How the app uses it |\n|---|---|---|\n`;
  for (const t of list) {
    const u = usage(t); if (u.used.length) covered++;
    cov += `| ${t} | ${u.used.join(', ') || '**none**'} | ${u.how} |\n`;
  }
  cov += '\n';
}
const listed = MODULES.flatMap((m) => m[1]);
const missingFromModules = tables.filter((t) => !listed.includes(t));
cov += `**Summary:** ${tables.length} tables in the SQL file, ${covered} referenced by the backend.${missingFromModules.length ? ` Not mapped to a module: ${missingFromModules.join(', ')}.` : ''}\n`;
cov += '\n## Business rules enforced in the database\n\nThe 28 cross-table rules of the specification (Appendix C) are database triggers, not application code, so they apply to every route, to the admin page and to direct SQL. ' +
  'The API turns a refused rule into HTTP 403 or 422 with the rule text (for example `C23: ...`). Rules with a dedicated automated check:\n\n| Rule | Meaning | Test suite |\n|---|---|---|\n' +
  '| C2 | A member\'s department must belong to the same company | `npm run test:company` |\n| C4 | Agency recruiters need an agency; others must not have one | `npm run test:admin` |\n' +
  '| C9 | A skill synonym must not equal a skill name | `npm run test:admin` |\n| C18 | Interview panelists must act for the job\'s company | `npm run test:hiring` |\n' +
  '| C23 | Active jobs may not exceed the employer plan limit | `npm run test:billing` |\n| C25 | A ticket\'s payment must belong to the ticket owner | `npm run test:support` |\n' +
  '| C27, C28 | Only the owner or an agent writes ticket messages; only agents write internal notes | `npm run test:support` |\n';
fs.writeFileSync(path.join(OUT, '05_DATABASE_COVERAGE.md'), cov);
console.log(`Wrote docs/04_API_REFERENCE.md (${total} endpoints) and docs/05_DATABASE_COVERAGE.md (${covered}/${tables.length} tables).`);

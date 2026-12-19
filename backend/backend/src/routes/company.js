// Company self-service for employers: profile, office locations, departments and team.
// Managing the company needs an ACTIVE Company_Members row (linked recruiters can view the company but not change it).
const router = require('express').Router();
const { query, withTransaction } = require('../db');
const { authenticate, requireEmployer } = require('../middleware/auth');
const { need, toId, badRequest, forbidden, notFound, HttpError, buildUpdate } = require('../utils/http');

router.use(authenticate, requireEmployer);

async function memberOf(userId, companyId) {
  const [m] = await query("SELECT company_member_id FROM Company_Members WHERE user_id = ? AND company_id = ? AND membership_status = 'ACTIVE'", [userId, companyId]);
  return !!m;
}
/** The company in the URL must be one the caller can act for; changing it needs real membership. */
async function company(req, { manage }) {
  const id = toId(req.params.companyId, 'company id');
  if (!req.user.companyIds.includes(id)) throw forbidden('This company is not yours');
  if (manage && !(await memberOf(req.user.id, id))) throw forbidden('Only company members can change company data');
  return id;
}

/** GET /api/company/mine - every company the user acts for, with locations, departments and members. */
router.get('/mine', async (req, res) => {
  const out = [];
  for (const id of req.user.companyIds) {
    const [c] = await query(
      `SELECT c.company_id, c.company_name, c.description, c.website_url, c.company_size, c.founded_year, c.verification_status, c.registration_number, i.industry_name
         FROM Companies c JOIN Industries i ON i.industry_id = c.industry_id WHERE c.company_id = ?`, [id]);
    const [locations, departments, members] = await Promise.all([
      query(`SELECT cl.company_location_id, cl.address_line, cl.postal_code, cl.is_headquarters, ci.city_name, co.country_name
               FROM Company_Locations cl JOIN Cities ci ON ci.city_id = cl.city_id JOIN Countries co ON co.country_id = ci.country_id
              WHERE cl.company_id = ? ORDER BY cl.is_headquarters DESC, ci.city_name`, [id]),
      query('SELECT department_id, department_name, description FROM Departments WHERE company_id = ? ORDER BY department_name', [id]),
      query(`SELECT m.company_member_id, m.user_id, m.job_title, m.membership_status, m.joined_at, m.department_id, d.department_name, u.first_name, u.last_name, u.email
               FROM Company_Members m JOIN Users u ON u.user_id = m.user_id LEFT JOIN Departments d ON d.department_id = m.department_id
              WHERE m.company_id = ? AND m.membership_status <> 'REMOVED' ORDER BY m.membership_status, u.first_name`, [id]),
    ]);
    out.push({ ...c, can_manage: await memberOf(req.user.id, id), locations, departments, members });
  }
  res.json(out);
});

router.patch('/:companyId', async (req, res) => {
  const id = await company(req, { manage: true });
  const { cols, sql, values } = buildUpdate(req.body || {}, ['company_name', 'description', 'website_url', 'company_size', 'founded_year']);
  if (!cols.length) throw badRequest('Nothing to change');
  await query(`UPDATE Companies SET ${sql} WHERE company_id = ?`, [...values.map((v) => (v === '' ? null : v)), id]);
  res.json({ ok: true });
});

// ---- locations
router.post('/:companyId/locations', async (req, res) => {
  const id = await company(req, { manage: true });
  need(req.body, ['city_id', 'address_line']);
  const b = req.body;
  const out = await withTransaction(async (conn) => {
    if (b.is_headquarters) await query('UPDATE Company_Locations SET is_headquarters = 0 WHERE company_id = ?', [id], conn); // at most one headquarters
    return query('INSERT INTO Company_Locations (company_id, city_id, address_line, postal_code, is_headquarters) VALUES (?,?,?,?,?)',
      [id, toId(b.city_id, 'city_id'), String(b.address_line).trim(), b.postal_code || null, b.is_headquarters ? 1 : 0], conn);
  });
  res.status(201).json({ company_location_id: out.insertId });
});
router.patch('/:companyId/locations/:id/headquarters', async (req, res) => {
  const id = await company(req, { manage: true });
  await withTransaction(async (conn) => {
    await query('UPDATE Company_Locations SET is_headquarters = 0 WHERE company_id = ?', [id], conn);
    const r = await query('UPDATE Company_Locations SET is_headquarters = 1 WHERE company_location_id = ? AND company_id = ?', [toId(req.params.id), id], conn);
    if (!r.affectedRows) throw notFound('Location not found');
  });
  res.json({ ok: true });
});
router.delete('/:companyId/locations/:id', async (req, res) => {
  const id = await company(req, { manage: true });
  await query('DELETE FROM Company_Locations WHERE company_location_id = ? AND company_id = ?', [toId(req.params.id), id]); // job locations keep the city (SET NULL)
  res.json({ ok: true });
});

// ---- departments
router.post('/:companyId/departments', async (req, res) => {
  const id = await company(req, { manage: true });
  need(req.body, ['department_name']);
  const out = await query('INSERT INTO Departments (company_id, department_name, description) VALUES (?,?,?)', [id, String(req.body.department_name).trim(), req.body.description || null]);
  res.status(201).json({ department_id: out.insertId });
});
router.delete('/:companyId/departments/:id', async (req, res) => {
  const id = await company(req, { manage: true });
  await query('DELETE FROM Departments WHERE department_id = ? AND company_id = ?', [toId(req.params.id), id]); // members keep their seat (SET NULL)
  res.json({ ok: true });
});

// ---- team
/** POST /api/company/:companyId/members { email, job_title?, department_id? } - adds an existing user as an active member. */
router.post('/:companyId/members', async (req, res) => {
  const id = await company(req, { manage: true });
  need(req.body, ['email']);
  const [u] = await query('SELECT user_id, first_name, account_status FROM Users WHERE email = ?', [String(req.body.email).trim().toLowerCase()]);
  if (!u) throw notFound('No account with this e-mail. Ask the person to register first');
  if (u.account_status !== 'ACTIVE') throw new HttpError(422, 'This account is not active');
  const [existing] = await query('SELECT company_member_id, membership_status FROM Company_Members WHERE company_id = ? AND user_id = ?', [id, u.user_id]);
  if (existing) {
    if (existing.membership_status === 'REMOVED') throw new HttpError(422, 'This person was removed earlier and cannot be added again (one membership per person and company)');
    throw new HttpError(409, 'This person is already a member of the company');
  }
  const dep = req.body.department_id ? toId(req.body.department_id, 'department_id') : null;
  const out = await query("INSERT INTO Company_Members (company_id, user_id, department_id, job_title, membership_status, joined_at) VALUES (?,?,?,?, 'ACTIVE', NOW())",
    [id, u.user_id, dep, req.body.job_title || null]); // trigger C2: the department must belong to this company
  await query(`INSERT INTO Notifications (user_id, notification_title, notification_body, notification_type, delivery_status)
               VALUES (?, 'Added to a company', 'You were added to a company team. Open the employer dashboard.', 'SYSTEM', 'SENT')`, [u.user_id]);
  res.status(201).json({ company_member_id: out.insertId });
});
router.patch('/:companyId/members/:id', async (req, res) => {
  const id = await company(req, { manage: true });
  const b = req.body || {};
  const sets = []; const vals = [];
  if (b.job_title !== undefined) { sets.push('job_title = ?'); vals.push(b.job_title || null); }
  if (b.department_id !== undefined) { sets.push('department_id = ?'); vals.push(b.department_id ? toId(b.department_id, 'department_id') : null); }
  if (!sets.length) throw badRequest('Nothing to change');
  const r = await query(`UPDATE Company_Members SET ${sets.join(', ')} WHERE company_member_id = ? AND company_id = ?`, [...vals, toId(req.params.id), id]);
  if (!r.affectedRows) throw notFound('Member not found');
  res.json({ ok: true });
});
router.delete('/:companyId/members/:id', async (req, res) => {
  const id = await company(req, { manage: true });
  const mid = toId(req.params.id);
  const [m] = await query('SELECT user_id, membership_status FROM Company_Members WHERE company_member_id = ? AND company_id = ?', [mid, id]);
  if (!m) throw notFound('Member not found');
  const [{ active }] = await query("SELECT COUNT(*) AS active FROM Company_Members WHERE company_id = ? AND membership_status = 'ACTIVE'", [id]);
  if (m.membership_status === 'ACTIVE' && active <= 1) throw new HttpError(422, 'The last active member cannot be removed');
  await query("UPDATE Company_Members SET membership_status = 'REMOVED' WHERE company_member_id = ?", [mid]);
  res.json({ ok: true });
});

module.exports = router;

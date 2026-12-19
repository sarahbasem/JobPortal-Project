// Support tickets (Module 14). The database enforces: the ticket payment must belong to the ticket owner (C25),
// the assignee must be a Support Agent (C26), only the owner or an agent can write messages (C27), only agents can
// write internal notes (C28), and the ticket status lifecycle. This file adds who-may-see-what and notifications.
const router = require('express').Router();
const { query, withTransaction } = require('../db');
const { authenticate } = require('../middleware/auth');
const { need, toId, badRequest, forbidden, notFound, HttpError } = require('../utils/http');

router.use(authenticate);

const isAgent = (req) => req.user.roles.includes('Support Agent');
const unprocessable = (m) => new HttpError(422, m);

async function notify(userId, title, body, conn) {
  await query(
    `INSERT INTO Notifications (user_id, notification_title, notification_body, notification_type, delivery_status)
     VALUES (?, ?, ?, 'SUPPORT', 'SENT')`, [userId, title, body], conn);
}

const TICKET_SELECT = `
  SELECT t.ticket_id, t.user_id, t.assigned_to_user_id, t.payment_id, t.category, t.subject, t.priority, t.ticket_status,
         t.created_at, t.resolved_at,
         CONCAT(o.first_name, ' ', o.last_name) AS owner_name,
         CONCAT(ag.first_name, ' ', ag.last_name) AS agent_name,
         (SELECT MAX(m.sent_at) FROM Support_Ticket_Messages m WHERE m.ticket_id = t.ticket_id AND m.is_internal_note = 0) AS last_message_at,
         (SELECT COUNT(*) FROM Support_Ticket_Messages m WHERE m.ticket_id = t.ticket_id AND m.is_internal_note = 0) AS message_count
    FROM Support_Tickets t
    JOIN Users o ON o.user_id = t.user_id
    LEFT JOIN Users ag ON ag.user_id = t.assigned_to_user_id`;

/** Load a ticket and decide the caller's relationship to it. */
async function loadTicket(req) {
  const id = toId(req.params.id, 'ticket id');
  const [t] = await query(`${TICKET_SELECT} WHERE t.ticket_id = ?`, [id]);
  if (!t) throw notFound('Ticket not found');
  const isOwner = t.user_id === req.user.id;
  const asAgent = isAgent(req) && !isOwner; // an agent looking at their own ticket is treated as the customer
  if (!isOwner && !asAgent) throw forbidden('This ticket belongs to another user');
  return { t, isOwner, asAgent };
}

/** GET /api/support/my-payments - payments the user can attach to a BILLING ticket. */
router.get('/my-payments', async (req, res) => {
  res.json(await query(
    `SELECT p.payment_id, p.amount, c.currency_code, p.payment_status, p.created_at
       FROM Payments p JOIN Currencies c ON c.currency_id = p.currency_id
      WHERE p.user_id = ? ORDER BY p.created_at DESC LIMIT 30`, [req.user.id]));
});

/**
 * GET /api/support/tickets            - my own tickets
 * GET /api/support/tickets?scope=queue&status=&mine=1&unassigned=1 - the agent queue (Support Agents only)
 */
router.get('/tickets', async (req, res) => {
  if (req.query.scope === 'queue') {
    if (!isAgent(req)) throw forbidden('Only support agents can see the queue');
    const where = []; const params = [];
    if (req.query.status) { where.push('t.ticket_status = ?'); params.push(String(req.query.status)); }
    if (req.query.mine === '1') { where.push('t.assigned_to_user_id = ?'); params.push(req.user.id); }
    if (req.query.unassigned === '1') where.push('t.assigned_to_user_id IS NULL');
    return res.json(await query(
      `${TICKET_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
       ORDER BY (t.ticket_status IN ('RESOLVED','CLOSED')), FIELD(t.priority,'URGENT','HIGH','MEDIUM','LOW'), t.created_at DESC
       LIMIT 200`, params));
  }
  res.json(await query(`${TICKET_SELECT} WHERE t.user_id = ? ORDER BY t.created_at DESC`, [req.user.id]));
});

/** POST /api/support/tickets { category, subject, message, priority?, payment_id? } */
router.post('/tickets', async (req, res) => {
  const b = req.body || {};
  need(b, ['category', 'subject', 'message']);
  if (String(b.subject).length > 200) throw badRequest('The subject is too long (max 200 characters)');
  if (String(b.message).length > 5000) throw badRequest('The message is too long (max 5000 characters)');
  const priority = b.priority || 'MEDIUM';
  if (!['LOW', 'MEDIUM', 'HIGH'].includes(priority)) throw badRequest('Choose a priority of LOW, MEDIUM or HIGH (urgent is set by support)');
  if (b.payment_id && b.category !== 'BILLING') throw badRequest('A payment can only be attached to a BILLING ticket');
  const id = await withTransaction(async (conn) => {
    const r = await query(
      `INSERT INTO Support_Tickets (user_id, payment_id, category, subject, priority) VALUES (?,?,?,?,?)`,
      [req.user.id, b.payment_id ? toId(b.payment_id, 'payment_id') : null, b.category, String(b.subject).trim(), priority], conn);
    await query('INSERT INTO Support_Ticket_Messages (ticket_id, sender_user_id, message_body) VALUES (?,?,?)',
      [r.insertId, req.user.id, String(b.message).trim()], conn);
    return r.insertId;
  });
  res.status(201).json({ ticket_id: id });
});

/** GET /api/support/tickets/:id - the ticket and its conversation (internal notes only for agents). */
router.get('/tickets/:id', async (req, res) => {
  const { t, asAgent } = await loadTicket(req);
  const messages = await query(
    `SELECT m.message_id, m.sender_user_id, CONCAT(u.first_name, ' ', u.last_name) AS sender_name,
            m.message_body, m.is_internal_note, m.sent_at,
            EXISTS (SELECT 1 FROM User_Roles ur JOIN Roles r ON r.role_id = ur.role_id
                     WHERE ur.user_id = m.sender_user_id AND r.role_name = 'Support Agent') AS sender_is_agent
       FROM Support_Ticket_Messages m JOIN Users u ON u.user_id = m.sender_user_id
      WHERE m.ticket_id = ? ${asAgent ? '' : 'AND m.is_internal_note = 0'}
      ORDER BY m.sent_at, m.message_id`, [t.ticket_id]);
  let payment = null;
  if (t.payment_id) {
    [payment] = await query(
      `SELECT p.payment_id, p.amount, c.currency_code, p.payment_status, p.created_at
         FROM Payments p JOIN Currencies c ON c.currency_id = p.currency_id WHERE p.payment_id = ?`, [t.payment_id]);
  }
  res.json({ ticket: t, messages, payment, viewer: asAgent ? 'agent' : 'owner' });
});

/** POST /api/support/tickets/:id/messages { message_body, is_internal_note? } */
router.post('/tickets/:id/messages', async (req, res) => {
  const { t, asAgent } = await loadTicket(req);
  const b = req.body || {};
  need(b, ['message_body']);
  if (String(b.message_body).length > 5000) throw badRequest('The message is too long (max 5000 characters)');
  if (t.ticket_status === 'CLOSED') throw unprocessable('This ticket is closed. Open a new ticket if you still need help');
  const internal = !!b.is_internal_note;
  if (internal && !asAgent) throw forbidden('Only support agents can write internal notes');

  await withTransaction(async (conn) => {
    await query('INSERT INTO Support_Ticket_Messages (ticket_id, sender_user_id, message_body, is_internal_note) VALUES (?,?,?,?)',
      [t.ticket_id, req.user.id, String(b.message_body).trim(), internal ? 1 : 0], conn);
    if (asAgent) {
      // the first agent to answer takes the ticket; a public reply starts work on an OPEN ticket
      if (!t.assigned_to_user_id) await query('UPDATE Support_Tickets SET assigned_to_user_id = ? WHERE ticket_id = ?', [req.user.id, t.ticket_id], conn);
      if (!internal && t.ticket_status === 'OPEN') await query("UPDATE Support_Tickets SET ticket_status = 'IN_PROGRESS' WHERE ticket_id = ?", [t.ticket_id], conn);
      if (!internal) await notify(t.user_id, 'Support replied to your ticket', `New reply on "${t.subject}".`, conn);
    } else {
      // a customer reply wakes up a ticket that was waiting for them or already resolved
      if (['WAITING_USER', 'RESOLVED'].includes(t.ticket_status)) await query("UPDATE Support_Tickets SET ticket_status = 'IN_PROGRESS' WHERE ticket_id = ?", [t.ticket_id], conn);
      if (t.assigned_to_user_id) await notify(t.assigned_to_user_id, 'Customer replied', `New reply on ticket #${t.ticket_id}: "${t.subject}".`, conn);
    }
  });
  res.status(201).json({ ok: true });
});

/**
 * PATCH /api/support/tickets/:id
 * Agent: { ticket_status?, priority?, assign_to_me? }.  Owner: { ticket_status: 'CLOSED' | 'IN_PROGRESS' (reopen) }.
 */
router.patch('/tickets/:id', async (req, res) => {
  const { t, asAgent } = await loadTicket(req);
  const b = req.body || {};
  const sets = []; const vals = [];
  if (b.ticket_status !== undefined) {
    if (!asAgent && !['CLOSED', 'IN_PROGRESS'].includes(b.ticket_status)) throw forbidden('You can only close or reopen your ticket');
    sets.push('ticket_status = ?'); vals.push(b.ticket_status);
  }
  if (b.priority !== undefined) {
    if (!asAgent) throw forbidden('Only support agents can change the priority');
    sets.push('priority = ?'); vals.push(b.priority);
  }
  if (b.assign_to_me) {
    if (!asAgent) throw forbidden('Only support agents can take a ticket');
    sets.push('assigned_to_user_id = ?'); vals.push(req.user.id);
  }
  if (!sets.length) throw badRequest('Nothing to change');
  await query(`UPDATE Support_Tickets SET ${sets.join(', ')} WHERE ticket_id = ?`, [...vals, t.ticket_id]); // triggers validate the transition
  if (asAgent && b.ticket_status && b.ticket_status !== t.ticket_status) {
    await notify(t.user_id, 'Ticket status updated', `Your ticket "${t.subject}" is now ${b.ticket_status.replace('_', ' ').toLowerCase()}.`);
  }
  res.json({ ok: true });
});

module.exports = router;

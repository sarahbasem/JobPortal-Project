const router = require('express').Router();
const { query } = require('../db');
const { authenticate } = require('../middleware/auth');
const { toId } = require('../utils/http');

router.use(authenticate);

/** GET /api/notifications?unread=1 */
router.get('/', async (req, res) => {
  const unread = req.query.unread ? 'AND read_at IS NULL' : '';
  const items = await query(
    `SELECT notification_id, notification_title, notification_body, notification_type, created_at, read_at
       FROM Notifications WHERE user_id = ? ${unread} ORDER BY created_at DESC LIMIT 100`, [req.user.id]);
  const [{ unread_count }] = await query('SELECT COUNT(*) AS unread_count FROM Notifications WHERE user_id = ? AND read_at IS NULL', [req.user.id]);
  res.json({ unread_count, items });
});

router.patch('/:id/read', async (req, res) => {
  await query('UPDATE Notifications SET read_at = NOW() WHERE notification_id = ? AND user_id = ? AND read_at IS NULL', [toId(req.params.id), req.user.id]);
  res.json({ ok: true });
});

router.post('/read-all', async (req, res) => {
  await query('UPDATE Notifications SET read_at = NOW() WHERE user_id = ? AND read_at IS NULL', [req.user.id]);
  res.json({ ok: true });
});

module.exports = router;

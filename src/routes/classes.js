const express = require('express');
const { db } = require('../db');
const { requireAuth, optionalAuth } = require('../middleware/auth');
const { today, addDays, hasPassOn } = require('../services/passes');

const router = express.Router();

const CANCEL_LIMIT_HOURS = 2;

function nowStr() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function hoursUntil(startsAt) {
  const [date, time] = startsAt.split(' ');
  const [y, m, d] = date.split('-').map(Number);
  const [h, min] = time.split(':').map(Number);
  return (new Date(y, m - 1, d, h, min) - new Date()) / 36e5;
}

const CLASS_SELECT = `
  SELECT c.*, (SELECT COUNT(*) FROM class_bookings b WHERE b.class_id = c.id) AS booked
  FROM classes c`;

// orarend: ?from=YYYY-MM-DD&days=7
router.get('/', optionalAuth, (req, res) => {
  const from = /^\d{4}-\d{2}-\d{2}$/.test(req.query.from || '') ? req.query.from : today();
  const days = Math.min(Math.max(Number(req.query.days) || 7, 1), 31);
  const to = addDays(from, days);

  const list = db
    .prepare(`${CLASS_SELECT} WHERE c.starts_at >= ? AND c.starts_at < ? ORDER BY c.starts_at`)
    .all(from, to);

  let mine = new Set();
  if (req.user) {
    mine = new Set(
      db.prepare('SELECT class_id FROM class_bookings WHERE user_id = ?').all(req.user.id).map((r) => r.class_id)
    );
  }
  const now = nowStr();
  res.json(list.map((c) => ({ ...c, mine: mine.has(c.id), past: c.starts_at < now })));
});

router.get('/my', requireAuth, (req, res) => {
  res.json(
    db.prepare(
      `${CLASS_SELECT} JOIN class_bookings mb ON mb.class_id = c.id AND mb.user_id = ?
       WHERE c.starts_at >= ? ORDER BY c.starts_at`
    ).all(req.user.id, nowStr())
  );
});

router.post('/:id/book', requireAuth, (req, res) => {
  const c = db.prepare(`${CLASS_SELECT} WHERE c.id = ?`).get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Nincs ilyen óra.' });
  if (c.cancelled) return res.status(400).json({ error: 'Ez az óra elmarad.' });
  if (c.starts_at < nowStr()) return res.status(400).json({ error: 'Ez az óra már elkezdődött.' });

  if (db.prepare('SELECT 1 FROM class_bookings WHERE class_id = ? AND user_id = ?').get(c.id, req.user.id))
    return res.status(409).json({ error: 'Erre az órára már foglaltál.' });
  if (c.booked >= c.capacity) return res.status(409).json({ error: 'Az óra betelt.' });
  if (!hasPassOn(req.user.id, c.starts_at.slice(0, 10)))
    return res.status(402).json({ error: 'Az óra napjára nincs érvényes bérleted.' });

  db.prepare('INSERT INTO class_bookings (class_id, user_id) VALUES (?,?)').run(c.id, req.user.id);
  res.status(201).json({ ok: true });
});

router.delete('/:id/book', requireAuth, (req, res) => {
  const c = db.prepare('SELECT * FROM classes WHERE id = ?').get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Nincs ilyen óra.' });
  if (!c.cancelled && hoursUntil(c.starts_at) < CANCEL_LIMIT_HOURS)
    return res.status(400).json({ error: `Lemondani csak ${CANCEL_LIMIT_HOURS} órával kezdés előtt lehet.` });

  const info = db.prepare('DELETE FROM class_bookings WHERE class_id = ? AND user_id = ?').run(c.id, req.user.id);
  if (!info.changes) return res.status(404).json({ error: 'Erre az órára nem foglaltál.' });
  res.json({ ok: true });
});

module.exports = router;
module.exports.nowStr = nowStr;

const express = require('express');
const { db } = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { getUserPasses, issuePass, findUsablePass, withStatus, today, addDays } = require('../services/passes');

const router = express.Router();
router.use(requireAuth, requireAdmin);

const USER_COLS = 'id, name, email, phone, role, member_code, active, created_at';
const PAID = "('paid','ready','completed')";

/* ---------- statisztika ---------- */

router.get('/stats', (req, res) => {
  const now = today();

  res.json({
    members: db.prepare("SELECT COUNT(*) c FROM users WHERE role = 'user'").get().c,
    activePasses: withStatus(db.prepare('SELECT * FROM user_passes WHERE revoked = 0 AND end_date >= ?').all(now))
      .filter((p) => p.status === 'active').length,
    checkinsToday: db.prepare('SELECT COUNT(*) c FROM checkins WHERE date(created_at) = ?').get(now).c,
    revenueMonth: db
      .prepare(`SELECT COALESCE(SUM(total),0) s FROM orders WHERE status IN ${PAID} AND substr(created_at,1,7) = ?`)
      .get(now.slice(0, 7)).s,
    openOrders: db.prepare("SELECT COUNT(*) c FROM orders WHERE status IN ('pending','paid','ready')").get().c,
    lowStock: db.prepare('SELECT id, name, stock FROM products WHERE active = 1 AND stock <= 5 ORDER BY stock').all(),
    todayClasses: db.prepare(
      `SELECT c.id, c.title, c.trainer, c.starts_at, c.capacity, c.cancelled,
              (SELECT COUNT(*) FROM class_bookings b WHERE b.class_id = c.id) AS booked
       FROM classes c WHERE substr(c.starts_at,1,10) = ? ORDER BY c.starts_at`
    ).all(now),
    revenueByDay: db.prepare(
      `SELECT date(created_at) day, SUM(total) total FROM orders
       WHERE status IN ${PAID} AND date(created_at) >= date(?, '-13 days')
       GROUP BY day ORDER BY day`
    ).all(now),
    checkinsByDay: db.prepare(
      `SELECT date(created_at) day, COUNT(*) count FROM checkins
       WHERE date(created_at) >= date(?, '-13 days') GROUP BY day ORDER BY day`
    ).all(now),
  });
});

/* ---------- beleptetes ---------- */

router.post('/checkin', (req, res) => {
  let code = String(req.body?.code || '').trim();
  if (!code) return res.status(400).json({ error: 'Add meg a tagkódot vagy az e-mail címet.' });

  // a QR kodban "FORGEGYM:FG-XXXXXXXX" van, a prefixet levagjuk
  code = code.replace(/^FORGEGYM:/i, '');

  const user = db
    .prepare(`SELECT ${USER_COLS} FROM users WHERE member_code = ? OR email = ?`)
    .get(code.toUpperCase(), code.toLowerCase());
  if (!user) return res.status(404).json({ error: 'Nincs ilyen tag.' });
  if (!user.active) return res.status(403).json({ error: 'A tag fiókja le van tiltva.', user });

  const pass = findUsablePass(user.id);
  if (!pass) return res.status(402).json({ error: 'Nincs érvényes bérlete.', user });

  // egy napon belul ugyanazzal a berlettel csak egyszer vonunk le alkalmat
  const already = db
    .prepare('SELECT 1 FROM checkins WHERE user_pass_id = ? AND date(created_at) = ?')
    .get(pass.id, today());

  db.transaction(() => {
    if (pass.kind === 'occasion' && !already) {
      db.prepare('UPDATE user_passes SET remaining = remaining - 1 WHERE id = ?').run(pass.id);
    }
    db.prepare('INSERT INTO checkins (user_id, user_pass_id) VALUES (?,?)').run(user.id, pass.id);
  })();

  // mai orai, hogy a recepcio szolni tudjon
  const classesToday = db.prepare(
    `SELECT c.title, c.starts_at FROM classes c JOIN class_bookings b ON b.class_id = c.id
     WHERE b.user_id = ? AND substr(c.starts_at,1,10) = ? AND c.cancelled = 0 ORDER BY c.starts_at`
  ).all(user.id, today());

  res.json({
    ok: true,
    user,
    pass: db.prepare('SELECT * FROM user_passes WHERE id = ?').get(pass.id),
    classesToday,
    note: already ? 'Ma már belépett ezzel a bérlettel, most nem vontunk le alkalmat.' : null,
  });
});

router.get('/checkins', (req, res) => {
  res.json(
    db.prepare(
      `SELECT c.id, c.created_at, u.name, u.member_code, up.name AS pass_name, up.kind, up.remaining
       FROM checkins c
       JOIN users u ON u.id = c.user_id
       JOIN user_passes up ON up.id = c.user_pass_id
       ORDER BY c.id DESC LIMIT 100`
    ).all()
  );
});

/* ---------- tagok ---------- */

router.get('/users', (req, res) => {
  const q = `%${req.query.q || ''}%`;
  const users = db
    .prepare(`SELECT ${USER_COLS} FROM users WHERE name LIKE ? OR email LIKE ? OR member_code LIKE ? ORDER BY id DESC`)
    .all(q, q, q);

  const now = today();
  const passStmt = db.prepare('SELECT * FROM user_passes WHERE user_id = ? AND revoked = 0 AND end_date >= ?');
  res.json(users.map((u) => ({
    ...u,
    hasValidPass: withStatus(passStmt.all(u.id, now)).some((p) => p.status === 'active'),
  })));
});

router.get('/users/:id', (req, res) => {
  const user = db.prepare(`SELECT ${USER_COLS} FROM users WHERE id = ?`).get(req.params.id);
  if (!user) return res.status(404).json({ error: 'Nincs ilyen felhasználó.' });

  const orders = db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC').all(user.id);
  const checkins = db.prepare(
    `SELECT c.created_at, up.name AS pass_name FROM checkins c JOIN user_passes up ON up.id = c.user_pass_id
     WHERE c.user_id = ? ORDER BY c.id DESC LIMIT 20`
  ).all(user.id);
  res.json({ ...user, passes: getUserPasses(user.id), orders, checkins });
});

router.put('/users/:id', (req, res) => {
  const id = Number(req.params.id);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) return res.status(404).json({ error: 'Nincs ilyen felhasználó.' });

  const { name, phone, role, active } = req.body || {};
  if (id === req.user.id && (role === 'user' || active === false || active === 0))
    return res.status(400).json({ error: 'Saját magadat nem tudod lefokozni vagy letiltani.' });
  if (role && !['user', 'admin'].includes(role)) return res.status(400).json({ error: 'Érvénytelen szerepkör.' });

  db.prepare('UPDATE users SET name = ?, phone = ?, role = ?, active = ? WHERE id = ?').run(
    name?.trim() || user.name,
    phone !== undefined ? phone || null : user.phone,
    role || user.role,
    active !== undefined ? (active ? 1 : 0) : user.active,
    id
  );
  res.json(db.prepare(`SELECT ${USER_COLS} FROM users WHERE id = ?`).get(id));
});

// recepcion kiadott berlet (keszpenzes fizetes), rendelest is rogzitunk rola
router.post('/users/:id/passes', (req, res) => {
  const user = db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id);
  const pt = db.prepare('SELECT * FROM pass_types WHERE id = ?').get(req.body?.passTypeId);
  if (!user || !pt) return res.status(400).json({ error: 'Hibás felhasználó vagy bérlettípus.' });

  db.transaction(() => {
    const orderId = db
      .prepare("INSERT INTO orders (user_id, total, status, payment_method) VALUES (?,?,'completed','reception')")
      .run(user.id, pt.price).lastInsertRowid;
    db.prepare(
      "INSERT INTO order_items (order_id, item_type, pass_type_id, name, unit_price, quantity) VALUES (?,'pass',?,?,?,1)"
    ).run(orderId, pt.id, pt.name, pt.price);
    issuePass(user.id, pt, orderId);
  })();
  res.status(201).json(getUserPasses(user.id));
});

router.delete('/passes/:id', (req, res) => {
  const info = db.prepare('UPDATE user_passes SET revoked = 1 WHERE id = ?').run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Nincs ilyen bérlet.' });
  res.json({ ok: true });
});

/* ---------- berlettipusok ---------- */

function passTypeError(b) {
  if (!b.name?.trim()) return 'A név kötelező.';
  if (!['time', 'occasion'].includes(b.kind)) return 'Érvénytelen típus.';
  if (!(Number(b.duration_days) >= 1)) return 'Az érvényesség legalább 1 nap.';
  if (b.kind === 'occasion' && !(Number(b.occasions) >= 1)) return 'Add meg, hány alkalmas a bérlet.';
  if (!(Number(b.price) >= 0)) return 'Érvénytelen ár.';
  return null;
}

const passTypeValues = (b) => [
  b.name.trim(), b.description || '', b.kind, Number(b.duration_days),
  b.kind === 'occasion' ? Number(b.occasions) : null, Number(b.price),
  b.highlighted ? 1 : 0, b.active === false ? 0 : 1,
];

router.get('/pass-types', (req, res) => {
  res.json(db.prepare('SELECT * FROM pass_types ORDER BY active DESC, price').all());
});

router.post('/pass-types', (req, res) => {
  const err = passTypeError(req.body || {});
  if (err) return res.status(400).json({ error: err });
  const id = db.prepare(
    `INSERT INTO pass_types (name, description, kind, duration_days, occasions, price, highlighted, active)
     VALUES (?,?,?,?,?,?,?,?)`
  ).run(...passTypeValues(req.body)).lastInsertRowid;
  res.status(201).json(db.prepare('SELECT * FROM pass_types WHERE id = ?').get(id));
});

router.put('/pass-types/:id', (req, res) => {
  const err = passTypeError(req.body || {});
  if (err) return res.status(400).json({ error: err });
  const info = db.prepare(
    `UPDATE pass_types SET name=?, description=?, kind=?, duration_days=?, occasions=?, price=?, highlighted=?, active=?
     WHERE id=?`
  ).run(...passTypeValues(req.body), req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Nincs ilyen bérlettípus.' });
  res.json(db.prepare('SELECT * FROM pass_types WHERE id = ?').get(req.params.id));
});

// nem toroljuk, csak archivaljuk, kulonben a regi rendelesek hivatkozasai elszallnanak
router.delete('/pass-types/:id', (req, res) => {
  db.prepare('UPDATE pass_types SET active = 0 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

/* ---------- termekek ---------- */

function productError(b) {
  if (!b.name?.trim()) return 'A név kötelező.';
  if (!b.category?.trim()) return 'A kategória kötelező.';
  if (!(Number(b.price) >= 0)) return 'Érvénytelen ár.';
  if (!(Number(b.stock) >= 0)) return 'Érvénytelen készlet.';
  return null;
}

const productValues = (b) => [
  b.name.trim(), b.description || '', b.category.trim(), Number(b.price), Number(b.stock), b.active === false ? 0 : 1,
];

router.get('/products', (req, res) => {
  res.json(db.prepare('SELECT * FROM products ORDER BY active DESC, category, name').all());
});

router.post('/products', (req, res) => {
  const err = productError(req.body || {});
  if (err) return res.status(400).json({ error: err });
  const id = db.prepare(
    'INSERT INTO products (name, description, category, price, stock, active) VALUES (?,?,?,?,?,?)'
  ).run(...productValues(req.body)).lastInsertRowid;
  res.status(201).json(db.prepare('SELECT * FROM products WHERE id = ?').get(id));
});

router.put('/products/:id', (req, res) => {
  const err = productError(req.body || {});
  if (err) return res.status(400).json({ error: err });
  const info = db.prepare(
    'UPDATE products SET name=?, description=?, category=?, price=?, stock=?, active=? WHERE id=?'
  ).run(...productValues(req.body), req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Nincs ilyen termék.' });
  res.json(db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id));
});

router.delete('/products/:id', (req, res) => {
  db.prepare('UPDATE products SET active = 0 WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

/* ---------- csoportos orak ---------- */

function classError(b) {
  if (!b.title?.trim()) return 'Az óra neve kötelező.';
  if (!b.trainer?.trim()) return 'Az edző neve kötelező.';
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(b.starts_at || '')) return 'Hibás időpont.';
  if (!(Number(b.duration_min) >= 10)) return 'Az óra legalább 10 perc.';
  if (!(Number(b.capacity) >= 1)) return 'A létszám legalább 1.';
  return null;
}

router.get('/classes', (req, res) => {
  const from = req.query.from || today();
  const to = addDays(from, Number(req.query.days) || 14);
  res.json(
    db.prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM class_bookings b WHERE b.class_id = c.id) AS booked
       FROM classes c WHERE c.starts_at >= ? AND c.starts_at < ? ORDER BY c.starts_at`
    ).all(from, to)
  );
});

// repeatWeeks > 0 eseten a kovetkezo hetekre is letrehozza ugyanabban az idopontban
router.post('/classes', (req, res) => {
  const b = req.body || {};
  const err = classError(b);
  if (err) return res.status(400).json({ error: err });

  const repeat = Math.min(Math.max(Number(b.repeatWeeks) || 0, 0), 12);
  const [date, time] = b.starts_at.split(' ');
  const ins = db.prepare(
    'INSERT INTO classes (title, trainer, room, starts_at, duration_min, capacity) VALUES (?,?,?,?,?,?)'
  );
  db.transaction(() => {
    for (let w = 0; w <= repeat; w++) {
      ins.run(b.title.trim(), b.trainer.trim(), b.room || null, `${addDays(date, w * 7)} ${time}`,
              Number(b.duration_min), Number(b.capacity));
    }
  })();
  res.status(201).json({ ok: true, created: repeat + 1 });
});

router.put('/classes/:id', (req, res) => {
  const b = req.body || {};
  const err = classError(b);
  if (err) return res.status(400).json({ error: err });

  const booked = db.prepare('SELECT COUNT(*) c FROM class_bookings WHERE class_id = ?').get(req.params.id).c;
  if (Number(b.capacity) < booked)
    return res.status(400).json({ error: `Már ${booked} foglalás van, ennél kisebbre nem állítható a létszám.` });

  const info = db.prepare(
    'UPDATE classes SET title=?, trainer=?, room=?, starts_at=?, duration_min=?, capacity=?, cancelled=? WHERE id=?'
  ).run(b.title.trim(), b.trainer.trim(), b.room || null, b.starts_at, Number(b.duration_min), Number(b.capacity),
        b.cancelled ? 1 : 0, req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Nincs ilyen óra.' });
  res.json({ ok: true });
});

router.get('/classes/:id/bookings', (req, res) => {
  res.json(
    db.prepare(
      `SELECT u.id, u.name, u.email, u.member_code, b.created_at FROM class_bookings b
       JOIN users u ON u.id = b.user_id WHERE b.class_id = ? ORDER BY b.id`
    ).all(req.params.id)
  );
});

/* ---------- rendelesek ---------- */

router.get('/orders', (req, res) => {
  const params = [];
  let sql = 'SELECT o.*, u.name AS user_name, u.email AS user_email FROM orders o JOIN users u ON u.id = o.user_id';
  if (req.query.status) {
    sql += ' WHERE o.status = ?';
    params.push(req.query.status);
  }
  sql += ' ORDER BY o.id DESC LIMIT 200';

  const items = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
  res.json(db.prepare(sql).all(...params).map((o) => ({ ...o, items: items.all(o.id) })));
});

router.put('/orders/:id/status', (req, res) => {
  const { status } = req.body || {};
  if (!['pending', 'paid', 'ready', 'completed', 'cancelled'].includes(status))
    return res.status(400).json({ error: 'Érvénytelen státusz.' });

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id);
  if (!order) return res.status(404).json({ error: 'Nincs ilyen rendelés.' });
  if (order.status === 'cancelled') return res.status(400).json({ error: 'Lemondott rendelést már nem lehet módosítani.' });

  db.transaction(() => {
    if (status === 'cancelled') {
      // keszlet vissza + a rendelesbol kiadott berletek visszavonasa
      const lines = db.prepare("SELECT * FROM order_items WHERE order_id = ? AND item_type = 'product'").all(order.id);
      for (const it of lines) {
        db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(it.quantity, it.product_id);
      }
      db.prepare('UPDATE user_passes SET revoked = 1 WHERE order_id = ?').run(order.id);
    }
    db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, order.id);
  })();
  res.json({ ok: true });
});

module.exports = router;

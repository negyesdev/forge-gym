const express = require('express');
const { db } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { issuePass, getUserPasses } = require('../services/passes');

const router = express.Router();
router.use(requireAuth);

// ezt dobjuk, ha a rendeles adataival van baj -> 400, minden mas 500
class OrderError extends Error {}

// kartyaszam ellenorzes (Luhn), a fizetes amugy szimulalt
function luhnValid(num) {
  let sum = 0, dbl = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let d = Number(num[i]);
    if (dbl) { d *= 2; if (d > 9) d -= 9; }
    sum += d; dbl = !dbl;
  }
  return sum % 10 === 0;
}

function validatePayment(payment) {
  if (!payment || !['card', 'onsite'].includes(payment.method))
    return 'Válassz fizetési módot.';
  if (payment.method === 'card') {
    const num = String(payment.cardNumber || '').replace(/\s+/g, '');
    if (!/^\d{13,19}$/.test(num) || !luhnValid(num)) return 'Érvénytelen kártyaszám.';
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(payment.expiry || '')) return 'A lejárat formátuma HH/ÉÉ.';
    const [mm, yy] = payment.expiry.split('/').map(Number);
    const now = new Date();
    if (2000 + yy < now.getFullYear() || (2000 + yy === now.getFullYear() && mm < now.getMonth() + 1))
      return 'A kártya lejárt.';
    if (!/^\d{3,4}$/.test(payment.cvc || '')) return 'Érvénytelen CVC.';
  }
  return null;
}

// body: { items: [{ type: 'product' | 'pass', id, quantity }], payment: { method, cardNumber, expiry, cvc } }
router.post('/', (req, res) => {
  const { items, payment } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) return res.status(400).json({ error: 'A kosár üres.' });

  const payErr = validatePayment(payment);
  if (payErr) return res.status(400).json({ error: payErr });

  const hasPass = items.some((i) => i.type === 'pass');
  if (hasPass && payment.method !== 'card')
    return res.status(400).json({ error: 'Bérletet csak online kártyás fizetéssel lehet vásárolni.' });

  try {
    const result = db.transaction(() => {
      const lines = [];
      for (const raw of items) {
        const qty = Math.floor(Number(raw.quantity) || 0);
        if (qty < 1 || qty > 99) throw new OrderError('Érvénytelen mennyiség.');

        if (raw.type === 'product') {
          const p = db.prepare('SELECT * FROM products WHERE id = ? AND active = 1').get(raw.id);
          if (!p) throw new OrderError('Egy termék már nem elérhető.');
          if (p.stock < qty) throw new OrderError(`Nincs elég készlet: ${p.name} (készleten: ${p.stock}).`);
          lines.push({ type: 'product', ref: p, qty, price: p.price });
        } else if (raw.type === 'pass') {
          const pt = db.prepare('SELECT * FROM pass_types WHERE id = ? AND active = 1').get(raw.id);
          if (!pt) throw new OrderError('Egy bérlettípus már nem elérhető.');
          lines.push({ type: 'pass', ref: pt, qty, price: pt.price });
        } else throw new OrderError('Ismeretlen tétel.');
      }

      const total = lines.reduce((s, l) => s + l.price * l.qty, 0);
      const last4 = payment.method === 'card' ? String(payment.cardNumber).replace(/\s+/g, '').slice(-4) : null;

      // kartyanal rogton fizetett, helyszininel atvetelkor fizet
      const status = payment.method === 'card' ? 'paid' : 'pending';
      const orderId = db
        .prepare('INSERT INTO orders (user_id, total, status, payment_method, card_last4) VALUES (?,?,?,?,?)')
        .run(req.user.id, total, status, payment.method, last4).lastInsertRowid;

      const insItem = db.prepare(
        `INSERT INTO order_items (order_id, item_type, product_id, pass_type_id, name, unit_price, quantity)
         VALUES (?,?,?,?,?,?,?)`
      );
      for (const l of lines) {
        insItem.run(orderId, l.type, l.type === 'product' ? l.ref.id : null, l.type === 'pass' ? l.ref.id : null,
                    l.ref.name, l.price, l.qty);
        if (l.type === 'product') {
          db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?').run(l.qty, l.ref.id);
        } else {
          for (let i = 0; i < l.qty; i++) issuePass(req.user.id, l.ref, orderId);
        }
      }
      // csak berlet volt benne -> nincs mit atvenni
      if (lines.every((l) => l.type === 'pass')) db.prepare("UPDATE orders SET status = 'completed' WHERE id = ?").run(orderId);
      return { orderId, total };
    })();

    res.status(201).json({ ok: true, ...result });
  } catch (e) {
    if (e instanceof OrderError) return res.status(400).json({ error: e.message });
    throw e;
  }
});

router.get('/my', (req, res) => {
  const orders = db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC').all(req.user.id);
  const itemsStmt = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
  res.json(orders.map((o) => ({ ...o, items: itemsStmt.all(o.id) })));
});

router.get('/my-passes', (req, res) => res.json(getUserPasses(req.user.id)));

router.get('/my-checkins', (req, res) => {
  res.json(
    db.prepare(
      `SELECT c.id, c.created_at, up.name AS pass_name FROM checkins c
       JOIN user_passes up ON up.id = c.user_pass_id
       WHERE c.user_id = ? ORDER BY c.id DESC LIMIT 50`
    ).all(req.user.id)
  );
});

module.exports = router;

const express = require('express');
const bcrypt = require('bcryptjs');
const QRCode = require('qrcode');
const { db, generateMemberCode } = require('../db');
const { signToken, requireAuth } = require('../middleware/auth');

const router = express.Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

router.post('/register', (req, res) => {
  const { name, email, password, phone } = req.body || {};
  if (!name?.trim() || !email?.trim() || !password)
    return res.status(400).json({ error: 'Név, e-mail és jelszó megadása kötelező.' });
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Érvénytelen e-mail cím.' });
  if (password.length < 6) return res.status(400).json({ error: 'A jelszó legalább 6 karakter legyen.' });

  const normEmail = email.trim().toLowerCase();
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(normEmail))
    return res.status(409).json({ error: 'Ezzel az e-mail címmel már regisztráltak.' });

  const info = db
    .prepare('INSERT INTO users (name, email, password_hash, phone, member_code) VALUES (?,?,?,?,?)')
    .run(name.trim(), normEmail, bcrypt.hashSync(password, 10), phone?.trim() || null, generateMemberCode());

  const user = db.prepare('SELECT id, name, email, phone, role, member_code FROM users WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ token: signToken(user), user });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get((email || '').trim().toLowerCase());
  if (!user || !bcrypt.compareSync(password || '', user.password_hash))
    return res.status(401).json({ error: 'Hibás e-mail cím vagy jelszó.' });
  if (!user.active) return res.status(403).json({ error: 'A fiók le van tiltva. Keresd a recepciót.' });

  const { password_hash, ...safe } = user;
  res.json({ token: signToken(user), user: safe });
});

router.get('/me', requireAuth, (req, res) => res.json(req.user));

// tagkartya QR kod (SVG), a recepcion ezt olvassa be a kamera
router.get('/me/qr', requireAuth, async (req, res) => {
  const svg = await QRCode.toString('FORGEGYM:' + req.user.member_code, {
    type: 'svg',
    margin: 1,
    color: { dark: '#111111', light: '#ffffff' },
  });
  res.type('image/svg+xml').send(svg);
});

router.put('/me', requireAuth, (req, res) => {
  const { name, phone } = req.body || {};
  if (!name?.trim()) return res.status(400).json({ error: 'A név nem lehet üres.' });
  db.prepare('UPDATE users SET name = ?, phone = ? WHERE id = ?').run(name.trim(), phone?.trim() || null, req.user.id);
  res.json(db.prepare('SELECT id, name, email, phone, role, member_code, created_at FROM users WHERE id = ?').get(req.user.id));
});

router.put('/password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(currentPassword || '', row.password_hash))
    return res.status(400).json({ error: 'A jelenlegi jelszó hibás.' });
  if (!newPassword || newPassword.length < 6)
    return res.status(400).json({ error: 'Az új jelszó legalább 6 karakter legyen.' });
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(newPassword, 10), req.user.id);
  res.json({ ok: true });
});

module.exports = router;

const jwt = require('jsonwebtoken');
const { db } = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'fejlesztoi-titok-csereld-le';

function signToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
}

function userFromRequest(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const payload = jwt.verify(header.slice(7), JWT_SECRET);
  return db
    .prepare('SELECT id, name, email, phone, role, member_code, active, created_at FROM users WHERE id = ?')
    .get(payload.id);
}

function requireAuth(req, res, next) {
  let user;
  try {
    user = userFromRequest(req);
  } catch {
    return res.status(401).json({ error: 'Lejárt vagy érvénytelen munkamenet, jelentkezz be újra.' });
  }
  if (!user) return res.status(401).json({ error: 'Ehhez be kell jelentkezned.' });
  // letiltott fiok -> 401, igy a frontend rogton kilepteti
  if (!user.active) return res.status(401).json({ error: 'A fiók le van tiltva.' });
  req.user = user;
  next();
}

// ha van ervenyes token, beallitja a req.user-t, ha nincs, akkor sem dob hibat
function optionalAuth(req, res, next) {
  try {
    const user = userFromRequest(req);
    if (user?.active) req.user = user;
  } catch {}
  next();
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Ehhez nincs jogosultságod.' });
  next();
}

module.exports = { signToken, requireAuth, optionalAuth, requireAdmin };

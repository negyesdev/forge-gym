const { db } = require('../db');

const pad = (n) => String(n).padStart(2, '0');
const toDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => toDateStr(new Date());

function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return toDateStr(new Date(y, m - 1, d + days));
}

// statusz: active | upcoming | expired | used_up | revoked
// nem taroljuk, mindig kiszamoljuk, igy nem tud elavulni
function passStatus(p, now = today()) {
  if (p.revoked) return 'revoked';
  if (p.end_date < now) return 'expired';
  if (p.kind === 'occasion' && p.remaining <= 0) return 'used_up';
  if (p.start_date > now) return 'upcoming';
  return 'active';
}

function withStatus(list) {
  const now = today();
  return list.map((p) => ({ ...p, status: passStatus(p, now) }));
}

function getUserPasses(userId) {
  return withStatus(
    db.prepare('SELECT * FROM user_passes WHERE user_id = ? ORDER BY end_date DESC, id DESC').all(userId)
  );
}

function issuePass(userId, passType, orderId) {
  let start = today();

  // ha mar van ervenyes havi/eves berlete, az uj a regi lejarta utan indul
  if (passType.kind === 'time') {
    const last = db
      .prepare(
        `SELECT MAX(end_date) AS last_end FROM user_passes
         WHERE user_id = ? AND kind = 'time' AND revoked = 0 AND end_date >= ?`
      )
      .get(userId, start);
    if (last?.last_end) start = addDays(last.last_end, 1);
  }

  const end = addDays(start, passType.duration_days - 1);
  return db
    .prepare(
      `INSERT INTO user_passes (user_id, pass_type_id, order_id, name, kind, start_date, end_date, remaining)
       VALUES (?,?,?,?,?,?,?,?)`
    )
    .run(userId, passType.id, orderId, passType.name, passType.kind, start, end,
         passType.kind === 'occasion' ? passType.occasions : null).lastInsertRowid;
}

// belepeshez: elobb az idoalapu (az nem fogy), utana a leghamarabb lejaro alkalmas
function findUsablePass(userId) {
  const usable = getUserPasses(userId).filter((p) => p.status === 'active');
  usable.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'time' ? -1 : 1;
    return a.end_date.localeCompare(b.end_date);
  });
  return usable[0] || null;
}

// van-e olyan berlete, ami az adott napon ervenyes (orafoglalashoz)
function hasPassOn(userId, date) {
  return getUserPasses(userId).some(
    (p) => !p.revoked && p.start_date <= date && p.end_date >= date && (p.kind === 'time' || p.remaining > 0)
  );
}

module.exports = { today, addDays, passStatus, withStatus, getUserPasses, issuePass, findUsablePass, hasPassOn };

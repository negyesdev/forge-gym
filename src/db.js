const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { openDatabase } = require('./sqlite');

const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'gym.db');
// a repoban levo kesz adatbazis, elso inditaskor ebbol masoljuk at a data mappaba
const TEMPLATE_DB = path.join(__dirname, '..', 'database', 'gym.db');

// a route-ok ezt importaljak, a tenyleges kapcsolat az init()-ben jon letre
const db = {
  conn: null,
  prepare: (sql) => db.conn.prepare(sql),
  exec: (sql) => db.conn.exec(sql),
  transaction: (fn) => db.conn.transaction(fn),
  save: () => db.conn && db.conn.saveNow(),
};

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  email         TEXT    NOT NULL UNIQUE,
  password_hash TEXT    NOT NULL,
  phone         TEXT,
  role          TEXT    NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  member_code   TEXT    NOT NULL UNIQUE,
  active        INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS pass_types (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  description   TEXT,
  kind          TEXT    NOT NULL CHECK (kind IN ('time','occasion')),
  duration_days INTEGER NOT NULL,
  occasions     INTEGER,
  price         INTEGER NOT NULL,
  highlighted   INTEGER NOT NULL DEFAULT 0,
  active        INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS products (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  description TEXT,
  category    TEXT    NOT NULL,
  price       INTEGER NOT NULL,
  stock       INTEGER NOT NULL DEFAULT 0,
  active      INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS orders (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        INTEGER NOT NULL REFERENCES users(id),
  total          INTEGER NOT NULL,
  status         TEXT    NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending','paid','ready','completed','cancelled')),
  payment_method TEXT    NOT NULL,
  card_last4     TEXT,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS order_items (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id     INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  item_type    TEXT    NOT NULL CHECK (item_type IN ('product','pass')),
  product_id   INTEGER REFERENCES products(id),
  pass_type_id INTEGER REFERENCES pass_types(id),
  name         TEXT    NOT NULL,
  unit_price   INTEGER NOT NULL,
  quantity     INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS user_passes (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  pass_type_id INTEGER NOT NULL REFERENCES pass_types(id),
  order_id     INTEGER REFERENCES orders(id),
  name         TEXT    NOT NULL,
  kind         TEXT    NOT NULL,
  start_date   TEXT    NOT NULL,
  end_date     TEXT    NOT NULL,
  remaining    INTEGER,
  revoked      INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS checkins (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  user_pass_id INTEGER NOT NULL REFERENCES user_passes(id),
  created_at   TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
);

CREATE TABLE IF NOT EXISTS classes (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  title        TEXT    NOT NULL,
  trainer      TEXT    NOT NULL,
  room         TEXT,
  starts_at    TEXT    NOT NULL,
  duration_min INTEGER NOT NULL DEFAULT 60,
  capacity     INTEGER NOT NULL,
  cancelled    INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS class_bookings (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  class_id   INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
  UNIQUE (class_id, user_id)
);
`;

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // nincs benne 0/O, 1/I, hogy ne lehessen osszekeverni

function generateMemberCode() {
  let code;
  do {
    code = 'FG-';
    for (let i = 0; i < 8; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  } while (db.prepare('SELECT 1 FROM users WHERE member_code = ?').get(code));
  return code;
}

function seedClasses() {
  const schedule = [
    // [nap (0=hetfo), ora, cim, edzo, terem, perc, letszam]
    [0, '07:00', 'Spinning', 'Kiss Dóra', 'Bicikliterem', 45, 14],
    [0, '18:00', 'Funkcionális köredzés', 'Varga Bence', 'Nagyterem', 60, 16],
    [1, '17:30', 'Jóga', 'Szabó Anna', 'Kisterem', 60, 12],
    [1, '19:00', 'Crossfit', 'Varga Bence', 'Nagyterem', 60, 12],
    [2, '07:00', 'Spinning', 'Kiss Dóra', 'Bicikliterem', 45, 14],
    [2, '18:00', 'Pilates', 'Szabó Anna', 'Kisterem', 55, 10],
    [3, '18:30', 'Kettlebell', 'Tóth Márk', 'Nagyterem', 50, 12],
    [4, '17:00', 'Funkcionális köredzés', 'Varga Bence', 'Nagyterem', 60, 16],
    [5, '10:00', 'Jóga', 'Szabó Anna', 'Kisterem', 75, 12],
    [5, '11:30', 'Crossfit', 'Tóth Márk', 'Nagyterem', 60, 12],
  ];

  const ins = db.prepare(
    'INSERT INTO classes (title, trainer, room, starts_at, duration_min, capacity) VALUES (?,?,?,?,?,?)'
  );
  const pad = (n) => String(n).padStart(2, '0');
  const now = new Date();

  // a kovetkezo 3 het orai
  for (let d = 0; d < 21; d++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d);
    const weekday = (day.getDay() + 6) % 7;
    const date = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
    for (const [wd, time, title, trainer, room, dur, cap] of schedule) {
      if (wd === weekday) ins.run(title, trainer, room, `${date} ${time}`, dur, cap);
    }
  }
}

function seed() {
  if (db.prepare('SELECT COUNT(*) AS c FROM users').get().c > 0) return false;

  const insertUser = db.prepare(
    'INSERT INTO users (name, email, password_hash, phone, role, member_code) VALUES (?,?,?,?,?,?)'
  );
  insertUser.run('Admin', 'admin@forgegym.hu', bcrypt.hashSync('admin123', 10), '+36 1 234 5678', 'admin', generateMemberCode());
  insertUser.run('Teszt Elek', 'teszt@example.com', bcrypt.hashSync('teszt123', 10), '+36 30 123 4567', 'user', generateMemberCode());

  const insertPass = db.prepare(
    'INSERT INTO pass_types (name, description, kind, duration_days, occasions, price, highlighted) VALUES (?,?,?,?,?,?,?)'
  );
  insertPass.run('Napijegy', 'Egy belépés, egész napra.', 'occasion', 1, 1, 2500, 0);
  insertPass.run('10 alkalmas bérlet', '10 belépés, 60 napon belül felhasználható.', 'occasion', 60, 10, 19900, 0);
  insertPass.run('Havi bérlet', 'Korlátlan belépés 30 napig, csoportos órákkal.', 'time', 30, null, 14900, 1);
  insertPass.run('Diák havi bérlet', 'Ugyanaz, mint a havi, érvényes diákigazolvánnyal.', 'time', 30, null, 10900, 0);
  insertPass.run('Negyedéves bérlet', 'Korlátlan belépés 90 napig.', 'time', 90, null, 39900, 0);
  insertPass.run('Éves bérlet', 'Korlátlan belépés 365 napig.', 'time', 365, null, 129900, 0);

  const insertProduct = db.prepare(
    'INSERT INTO products (name, description, category, price, stock) VALUES (?,?,?,?,?)'
  );
  insertProduct.run('Whey fehérje 1 kg, csokoládé', 'Tejsavó fehérje, adagonként 24 g fehérje.', 'Táplálékkiegészítő', 12990, 25);
  insertProduct.run('Kreatin monohidrát 300 g', 'Mikronizált, ízesítetlen.', 'Táplálékkiegészítő', 6490, 40);
  insertProduct.run('Fehérjeszelet, mogyorós', '20 g fehérje / szelet.', 'Snack', 690, 120);
  insertProduct.run('Izotóniás ital 500 ml', 'Citromos.', 'Ital', 590, 80);
  insertProduct.run('Edzőkesztyű', 'Csúszásmentes, M és L méretben.', 'Felszerelés', 4990, 15);
  insertProduct.run('Shaker 700 ml', 'Nem folyik ki, keverőgolyóval.', 'Felszerelés', 2490, 50);
  insertProduct.run('Törölköző', 'Mikroszálas, logós.', 'Ruházat', 3490, 5);
  insertProduct.run('Forge Gym póló', '100% pamut, S-XXL.', 'Ruházat', 5990, 20);

  console.log('Demo adatok betoltve (admin@forgegym.hu / admin123, teszt@example.com / teszt123)');
  return true;
}

// nehany tag, vasarlas, belepes es foglalas, hogy a demoban ne legyen minden ures
function seedDemoActivity() {
  const pad = (n) => String(n).padStart(2, '0');
  const day = (offset) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };

  const insUser = db.prepare('INSERT INTO users (name, email, password_hash, phone, member_code, created_at) VALUES (?,?,?,?,?,?)');
  const hash = bcrypt.hashSync('jelszo123', 10);
  const members = [
    ['Kovács Anna', 'anna.kovacs@example.com', '+36 20 111 2233'],
    ['Nagy Péter', 'nagy.peter@example.com', '+36 30 222 3344'],
    ['Tóth Réka', 'reka.toth@example.com', null],
    ['Horváth Máté', 'mate.horvath@example.com', '+36 70 333 4455'],
    ['Balogh Zsófia', 'zsofi.balogh@example.com', null],
  ];
  for (const [i, [name, email, phone]] of members.entries()) {
    insUser.run(name, email, hash, phone, generateMemberCode(), `${day(-40 + i * 5)} 10:${pad(10 + i)}:00`);
  }

  const userId = (email) => db.prepare('SELECT id FROM users WHERE email = ?').get(email).id;
  const passType = (id) => db.prepare('SELECT * FROM pass_types WHERE id = ?').get(id);
  const product = (id) => db.prepare('SELECT * FROM products WHERE id = ?').get(id);

  const insOrder = db.prepare(
    'INSERT INTO orders (user_id, total, status, payment_method, card_last4, created_at) VALUES (?,?,?,?,?,?)'
  );
  const insItem = db.prepare(
    `INSERT INTO order_items (order_id, item_type, product_id, pass_type_id, name, unit_price, quantity)
     VALUES (?,?,?,?,?,?,?)`
  );
  const insPass = db.prepare(
    `INSERT INTO user_passes (user_id, pass_type_id, order_id, name, kind, start_date, end_date, remaining, created_at)
     VALUES (?,?,?,?,?,?,?,?,?)`
  );

  // berlet vasarlas n nappal ezelott, kartyaval
  function buyPass(email, typeId, daysAgo, used = 0) {
    const uid = userId(email);
    const pt = passType(typeId);
    const at = `${day(-daysAgo)} 17:${pad(daysAgo % 60)}:00`;
    const orderId = insOrder.run(uid, pt.price, 'completed', 'card', '4242', at).lastInsertRowid;
    insItem.run(orderId, 'pass', null, pt.id, pt.name, pt.price, 1);
    const remaining = pt.kind === 'occasion' ? pt.occasions - used : null;
    return insPass.run(uid, pt.id, orderId, pt.name, pt.kind, day(-daysAgo), day(-daysAgo + pt.duration_days - 1),
                       remaining, at).lastInsertRowid;
  }

  function buyProducts(email, items, status, method, daysAgo) {
    const lines = items.map(([id, qty]) => ({ p: product(id), qty }));
    const total = lines.reduce((s, l) => s + l.p.price * l.qty, 0);
    const orderId = insOrder.run(userId(email), total, status, method, method === 'card' ? '4242' : null,
                                 `${day(-daysAgo)} 12:30:00`).lastInsertRowid;
    for (const l of lines) {
      insItem.run(orderId, 'product', l.p.id, null, l.p.name, l.p.price, l.qty);
      db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?').run(l.qty, l.p.id);
    }
  }

  const passes = {
    teszt: buyPass('teszt@example.com', 3, 10),
    anna: buyPass('anna.kovacs@example.com', 5, 30),
    peter: buyPass('nagy.peter@example.com', 2, 12, 4),
    reka: buyPass('reka.toth@example.com', 4, 5),
    mate: buyPass('mate.horvath@example.com', 6, 60),
  };
  // Zsofinak lejart a berlete, igy a beleptetesnel latszik a piros eset is
  buyPass('zsofi.balogh@example.com', 3, 45);

  buyProducts('anna.kovacs@example.com', [[1, 1], [6, 1]], 'completed', 'card', 9);
  buyProducts('nagy.peter@example.com', [[3, 6], [4, 2]], 'completed', 'onsite', 6);
  buyProducts('mate.horvath@example.com', [[2, 1]], 'paid', 'card', 2);
  buyProducts('teszt@example.com', [[5, 1]], 'ready', 'card', 1);
  buyProducts('reka.toth@example.com', [[7, 1], [3, 2]], 'pending', 'onsite', 0);

  // belepesek az elmult 2 hetben
  const insCheckin = db.prepare('INSERT INTO checkins (user_id, user_pass_id, created_at) VALUES (?,?,?)');
  const visits = {
    teszt: ['teszt@example.com', [9, 7, 5, 2, 1]],
    anna: ['anna.kovacs@example.com', [13, 12, 10, 8, 6, 5, 3, 1]],
    peter: ['nagy.peter@example.com', [11, 8, 4, 2]],
    reka: ['reka.toth@example.com', [4, 3, 1]],
    mate: ['mate.horvath@example.com', [13, 11, 9, 7, 6, 4, 2, 1]],
  };
  for (const [key, [email, days]] of Object.entries(visits)) {
    for (const d of days) insCheckin.run(userId(email), passes[key], `${day(-d)} ${pad(7 + (d % 12))}:${pad((d * 7) % 60)}:00`);
  }

  // foglalasok a kovetkezo orakra
  const upcoming = db.prepare('SELECT id FROM classes WHERE starts_at >= ? ORDER BY starts_at LIMIT 6').all(day(1));
  const book = db.prepare('INSERT INTO class_bookings (class_id, user_id) VALUES (?,?)');
  const bookers = ['anna.kovacs@example.com', 'mate.horvath@example.com', 'reka.toth@example.com', 'nagy.peter@example.com'];
  upcoming.forEach((c, i) => {
    bookers.slice(0, 1 + (i % bookers.length)).forEach((email) => book.run(c.id, userId(email)));
  });
}

// ha mar nincs kiirva jovobeli ora (pl. regi adatbazis), a heti orarend alapjan kiirja a kovetkezo 3 hetet
function ensureUpcomingClasses() {
  const pad = (n) => String(n).padStart(2, '0');
  const d = new Date();
  const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const upcoming = db.prepare('SELECT COUNT(*) AS c FROM classes WHERE starts_at >= ?').get(today).c;
  if (upcoming === 0) seedClasses();
}

async function init() {
  if (!fs.existsSync(DB_FILE) && fs.existsSync(TEMPLATE_DB) && path.resolve(DB_FILE) !== TEMPLATE_DB) {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    fs.copyFileSync(TEMPLATE_DB, DB_FILE);
    console.log('Uj adatbazis a database/gym.db alapjan');
  }

  db.conn = await openDatabase(DB_FILE);
  db.exec(SCHEMA);
  const fresh = seed();
  ensureUpcomingClasses();
  if (fresh) seedDemoActivity();
  db.save();
  return db;
}

module.exports = { db, init, generateMemberCode, DB_FILE, TEMPLATE_DB };

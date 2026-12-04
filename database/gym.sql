-- Forge Gym adatbazis (SQLite)
-- generalva: 2026. 12. 04. 11:52:33
-- betoltes: sqlite3 gym.db < gym.sql

PRAGMA foreign_keys = OFF;
BEGIN TRANSACTION;

DROP TABLE IF EXISTS users;
CREATE TABLE users (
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
INSERT INTO users (id, name, email, password_hash, phone, role, member_code, active, created_at) VALUES (1, 'Admin', 'admin@forgegym.hu', '$2b$10$h6NcbGNc6MpdP/BG9QLHBuHwYykcjKT9skXsdnLQxz3UNrfhswa6.', '+36 1 234 5678', 'admin', 'FG-BPN97859', 1, '2026-12-04 11:52:33');
INSERT INTO users (id, name, email, password_hash, phone, role, member_code, active, created_at) VALUES (2, 'Teszt Elek', 'teszt@example.com', '$2b$10$aE0ZSoSMMuJ4rYV3HMJVMet0J6FliBPe7f/ZqbkdIJYgYa.z7CkQC', '+36 30 123 4567', 'user', 'FG-4AUN2TUP', 1, '2026-12-04 11:52:33');
INSERT INTO users (id, name, email, password_hash, phone, role, member_code, active, created_at) VALUES (3, 'Kovács Anna', 'anna.kovacs@example.com', '$2b$10$yb4l.o2FtuTiz/ZHCvPiCOg2PlsqmNgkl..hILB/pVOXgTeFrpuYi', '+36 20 111 2233', 'user', 'FG-QEA8X22F', 1, '2026-10-25 10:10:00');
INSERT INTO users (id, name, email, password_hash, phone, role, member_code, active, created_at) VALUES (4, 'Nagy Péter', 'nagy.peter@example.com', '$2b$10$yb4l.o2FtuTiz/ZHCvPiCOg2PlsqmNgkl..hILB/pVOXgTeFrpuYi', '+36 30 222 3344', 'user', 'FG-TZY8YA23', 1, '2026-10-30 10:11:00');
INSERT INTO users (id, name, email, password_hash, phone, role, member_code, active, created_at) VALUES (5, 'Tóth Réka', 'reka.toth@example.com', '$2b$10$yb4l.o2FtuTiz/ZHCvPiCOg2PlsqmNgkl..hILB/pVOXgTeFrpuYi', NULL, 'user', 'FG-CZR8UJPM', 1, '2026-11-04 10:12:00');
INSERT INTO users (id, name, email, password_hash, phone, role, member_code, active, created_at) VALUES (6, 'Horváth Máté', 'mate.horvath@example.com', '$2b$10$yb4l.o2FtuTiz/ZHCvPiCOg2PlsqmNgkl..hILB/pVOXgTeFrpuYi', '+36 70 333 4455', 'user', 'FG-W852PNZF', 1, '2026-11-09 10:13:00');
INSERT INTO users (id, name, email, password_hash, phone, role, member_code, active, created_at) VALUES (7, 'Balogh Zsófia', 'zsofi.balogh@example.com', '$2b$10$yb4l.o2FtuTiz/ZHCvPiCOg2PlsqmNgkl..hILB/pVOXgTeFrpuYi', NULL, 'user', 'FG-GVZQC27U', 1, '2026-11-14 10:14:00');

DROP TABLE IF EXISTS pass_types;
CREATE TABLE pass_types (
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
INSERT INTO pass_types (id, name, description, kind, duration_days, occasions, price, highlighted, active) VALUES (1, 'Napijegy', 'Egy belépés, egész napra.', 'occasion', 1, 1, 2500, 0, 1);
INSERT INTO pass_types (id, name, description, kind, duration_days, occasions, price, highlighted, active) VALUES (2, '10 alkalmas bérlet', '10 belépés, 60 napon belül felhasználható.', 'occasion', 60, 10, 19900, 0, 1);
INSERT INTO pass_types (id, name, description, kind, duration_days, occasions, price, highlighted, active) VALUES (3, 'Havi bérlet', 'Korlátlan belépés 30 napig, csoportos órákkal.', 'time', 30, NULL, 14900, 1, 1);
INSERT INTO pass_types (id, name, description, kind, duration_days, occasions, price, highlighted, active) VALUES (4, 'Diák havi bérlet', 'Ugyanaz, mint a havi, érvényes diákigazolvánnyal.', 'time', 30, NULL, 10900, 0, 1);
INSERT INTO pass_types (id, name, description, kind, duration_days, occasions, price, highlighted, active) VALUES (5, 'Negyedéves bérlet', 'Korlátlan belépés 90 napig.', 'time', 90, NULL, 39900, 0, 1);
INSERT INTO pass_types (id, name, description, kind, duration_days, occasions, price, highlighted, active) VALUES (6, 'Éves bérlet', 'Korlátlan belépés 365 napig.', 'time', 365, NULL, 129900, 0, 1);

DROP TABLE IF EXISTS products;
CREATE TABLE products (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  description TEXT,
  category    TEXT    NOT NULL,
  price       INTEGER NOT NULL,
  stock       INTEGER NOT NULL DEFAULT 0,
  active      INTEGER NOT NULL DEFAULT 1
);
INSERT INTO products (id, name, description, category, price, stock, active) VALUES (1, 'Whey fehérje 1 kg, csokoládé', 'Tejsavó fehérje, adagonként 24 g fehérje.', 'Táplálékkiegészítő', 12990, 24, 1);
INSERT INTO products (id, name, description, category, price, stock, active) VALUES (2, 'Kreatin monohidrát 300 g', 'Mikronizált, ízesítetlen.', 'Táplálékkiegészítő', 6490, 39, 1);
INSERT INTO products (id, name, description, category, price, stock, active) VALUES (3, 'Fehérjeszelet, mogyorós', '20 g fehérje / szelet.', 'Snack', 690, 112, 1);
INSERT INTO products (id, name, description, category, price, stock, active) VALUES (4, 'Izotóniás ital 500 ml', 'Citromos.', 'Ital', 590, 78, 1);
INSERT INTO products (id, name, description, category, price, stock, active) VALUES (5, 'Edzőkesztyű', 'Csúszásmentes, M és L méretben.', 'Felszerelés', 4990, 14, 1);
INSERT INTO products (id, name, description, category, price, stock, active) VALUES (6, 'Shaker 700 ml', 'Nem folyik ki, keverőgolyóval.', 'Felszerelés', 2490, 49, 1);
INSERT INTO products (id, name, description, category, price, stock, active) VALUES (7, 'Törölköző', 'Mikroszálas, logós.', 'Ruházat', 3490, 4, 1);
INSERT INTO products (id, name, description, category, price, stock, active) VALUES (8, 'Forge Gym póló', '100% pamut, S-XXL.', 'Ruházat', 5990, 20, 1);

DROP TABLE IF EXISTS orders;
CREATE TABLE orders (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        INTEGER NOT NULL REFERENCES users(id),
  total          INTEGER NOT NULL,
  status         TEXT    NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending','paid','ready','completed','cancelled')),
  payment_method TEXT    NOT NULL,
  card_last4     TEXT,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
);
INSERT INTO orders (id, user_id, total, status, payment_method, card_last4, created_at) VALUES (1, 2, 14900, 'completed', 'card', '4242', '2026-11-24 17:10:00');
INSERT INTO orders (id, user_id, total, status, payment_method, card_last4, created_at) VALUES (2, 3, 39900, 'completed', 'card', '4242', '2026-11-04 17:30:00');
INSERT INTO orders (id, user_id, total, status, payment_method, card_last4, created_at) VALUES (3, 4, 19900, 'completed', 'card', '4242', '2026-11-22 17:12:00');
INSERT INTO orders (id, user_id, total, status, payment_method, card_last4, created_at) VALUES (4, 5, 10900, 'completed', 'card', '4242', '2026-11-29 17:05:00');
INSERT INTO orders (id, user_id, total, status, payment_method, card_last4, created_at) VALUES (5, 6, 129900, 'completed', 'card', '4242', '2026-10-05 17:00:00');
INSERT INTO orders (id, user_id, total, status, payment_method, card_last4, created_at) VALUES (6, 7, 14900, 'completed', 'card', '4242', '2026-10-20 17:45:00');
INSERT INTO orders (id, user_id, total, status, payment_method, card_last4, created_at) VALUES (7, 3, 15480, 'completed', 'card', '4242', '2026-11-25 12:30:00');
INSERT INTO orders (id, user_id, total, status, payment_method, card_last4, created_at) VALUES (8, 4, 5320, 'completed', 'onsite', NULL, '2026-11-28 12:30:00');
INSERT INTO orders (id, user_id, total, status, payment_method, card_last4, created_at) VALUES (9, 6, 6490, 'paid', 'card', '4242', '2026-12-02 12:30:00');
INSERT INTO orders (id, user_id, total, status, payment_method, card_last4, created_at) VALUES (10, 2, 4990, 'ready', 'card', '4242', '2026-12-03 12:30:00');
INSERT INTO orders (id, user_id, total, status, payment_method, card_last4, created_at) VALUES (11, 5, 4870, 'pending', 'onsite', NULL, '2026-12-04 12:30:00');

DROP TABLE IF EXISTS order_items;
CREATE TABLE order_items (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id     INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  item_type    TEXT    NOT NULL CHECK (item_type IN ('product','pass')),
  product_id   INTEGER REFERENCES products(id),
  pass_type_id INTEGER REFERENCES pass_types(id),
  name         TEXT    NOT NULL,
  unit_price   INTEGER NOT NULL,
  quantity     INTEGER NOT NULL
);
INSERT INTO order_items (id, order_id, item_type, product_id, pass_type_id, name, unit_price, quantity) VALUES (1, 1, 'pass', NULL, 3, 'Havi bérlet', 14900, 1);
INSERT INTO order_items (id, order_id, item_type, product_id, pass_type_id, name, unit_price, quantity) VALUES (2, 2, 'pass', NULL, 5, 'Negyedéves bérlet', 39900, 1);
INSERT INTO order_items (id, order_id, item_type, product_id, pass_type_id, name, unit_price, quantity) VALUES (3, 3, 'pass', NULL, 2, '10 alkalmas bérlet', 19900, 1);
INSERT INTO order_items (id, order_id, item_type, product_id, pass_type_id, name, unit_price, quantity) VALUES (4, 4, 'pass', NULL, 4, 'Diák havi bérlet', 10900, 1);
INSERT INTO order_items (id, order_id, item_type, product_id, pass_type_id, name, unit_price, quantity) VALUES (5, 5, 'pass', NULL, 6, 'Éves bérlet', 129900, 1);
INSERT INTO order_items (id, order_id, item_type, product_id, pass_type_id, name, unit_price, quantity) VALUES (6, 6, 'pass', NULL, 3, 'Havi bérlet', 14900, 1);
INSERT INTO order_items (id, order_id, item_type, product_id, pass_type_id, name, unit_price, quantity) VALUES (7, 7, 'product', 1, NULL, 'Whey fehérje 1 kg, csokoládé', 12990, 1);
INSERT INTO order_items (id, order_id, item_type, product_id, pass_type_id, name, unit_price, quantity) VALUES (8, 7, 'product', 6, NULL, 'Shaker 700 ml', 2490, 1);
INSERT INTO order_items (id, order_id, item_type, product_id, pass_type_id, name, unit_price, quantity) VALUES (9, 8, 'product', 3, NULL, 'Fehérjeszelet, mogyorós', 690, 6);
INSERT INTO order_items (id, order_id, item_type, product_id, pass_type_id, name, unit_price, quantity) VALUES (10, 8, 'product', 4, NULL, 'Izotóniás ital 500 ml', 590, 2);
INSERT INTO order_items (id, order_id, item_type, product_id, pass_type_id, name, unit_price, quantity) VALUES (11, 9, 'product', 2, NULL, 'Kreatin monohidrát 300 g', 6490, 1);
INSERT INTO order_items (id, order_id, item_type, product_id, pass_type_id, name, unit_price, quantity) VALUES (12, 10, 'product', 5, NULL, 'Edzőkesztyű', 4990, 1);
INSERT INTO order_items (id, order_id, item_type, product_id, pass_type_id, name, unit_price, quantity) VALUES (13, 11, 'product', 7, NULL, 'Törölköző', 3490, 1);
INSERT INTO order_items (id, order_id, item_type, product_id, pass_type_id, name, unit_price, quantity) VALUES (14, 11, 'product', 3, NULL, 'Fehérjeszelet, mogyorós', 690, 2);

DROP TABLE IF EXISTS user_passes;
CREATE TABLE user_passes (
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
INSERT INTO user_passes (id, user_id, pass_type_id, order_id, name, kind, start_date, end_date, remaining, revoked, created_at) VALUES (1, 2, 3, 1, 'Havi bérlet', 'time', '2026-11-24', '2026-12-23', NULL, 0, '2026-11-24 17:10:00');
INSERT INTO user_passes (id, user_id, pass_type_id, order_id, name, kind, start_date, end_date, remaining, revoked, created_at) VALUES (2, 3, 5, 2, 'Negyedéves bérlet', 'time', '2026-11-04', '2027-02-01', NULL, 0, '2026-11-04 17:30:00');
INSERT INTO user_passes (id, user_id, pass_type_id, order_id, name, kind, start_date, end_date, remaining, revoked, created_at) VALUES (3, 4, 2, 3, '10 alkalmas bérlet', 'occasion', '2026-11-22', '2027-01-20', 6, 0, '2026-11-22 17:12:00');
INSERT INTO user_passes (id, user_id, pass_type_id, order_id, name, kind, start_date, end_date, remaining, revoked, created_at) VALUES (4, 5, 4, 4, 'Diák havi bérlet', 'time', '2026-11-29', '2026-12-28', NULL, 0, '2026-11-29 17:05:00');
INSERT INTO user_passes (id, user_id, pass_type_id, order_id, name, kind, start_date, end_date, remaining, revoked, created_at) VALUES (5, 6, 6, 5, 'Éves bérlet', 'time', '2026-10-05', '2027-10-04', NULL, 0, '2026-10-05 17:00:00');
INSERT INTO user_passes (id, user_id, pass_type_id, order_id, name, kind, start_date, end_date, remaining, revoked, created_at) VALUES (6, 7, 3, 6, 'Havi bérlet', 'time', '2026-10-20', '2026-11-18', NULL, 0, '2026-10-20 17:45:00');

DROP TABLE IF EXISTS checkins;
CREATE TABLE checkins (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  user_pass_id INTEGER NOT NULL REFERENCES user_passes(id),
  created_at   TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
);
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (1, 2, 1, '2026-11-25 16:03:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (2, 2, 1, '2026-11-27 14:49:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (3, 2, 1, '2026-11-29 12:35:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (4, 2, 1, '2026-12-02 09:14:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (5, 2, 1, '2026-12-03 08:07:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (6, 3, 2, '2026-11-21 08:31:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (7, 3, 2, '2026-11-22 07:24:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (8, 3, 2, '2026-11-24 17:10:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (9, 3, 2, '2026-11-26 15:56:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (10, 3, 2, '2026-11-28 13:42:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (11, 3, 2, '2026-11-29 12:35:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (12, 3, 2, '2026-12-01 10:21:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (13, 3, 2, '2026-12-03 08:07:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (14, 4, 3, '2026-11-23 18:17:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (15, 4, 3, '2026-11-26 15:56:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (16, 4, 3, '2026-11-30 11:28:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (17, 4, 3, '2026-12-02 09:14:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (18, 5, 4, '2026-11-30 11:28:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (19, 5, 4, '2026-12-01 10:21:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (20, 5, 4, '2026-12-03 08:07:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (21, 6, 5, '2026-11-21 08:31:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (22, 6, 5, '2026-11-23 18:17:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (23, 6, 5, '2026-11-25 16:03:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (24, 6, 5, '2026-11-27 14:49:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (25, 6, 5, '2026-11-28 13:42:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (26, 6, 5, '2026-11-30 11:28:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (27, 6, 5, '2026-12-02 09:14:00');
INSERT INTO checkins (id, user_id, user_pass_id, created_at) VALUES (28, 6, 5, '2026-12-03 08:07:00');

DROP TABLE IF EXISTS classes;
CREATE TABLE classes (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  title        TEXT    NOT NULL,
  trainer      TEXT    NOT NULL,
  room         TEXT,
  starts_at    TEXT    NOT NULL,
  duration_min INTEGER NOT NULL DEFAULT 60,
  capacity     INTEGER NOT NULL,
  cancelled    INTEGER NOT NULL DEFAULT 0
);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (1, 'Funkcionális köredzés', 'Varga Bence', 'Nagyterem', '2026-12-04 17:00', 60, 16, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (2, 'Jóga', 'Szabó Anna', 'Kisterem', '2026-12-05 10:00', 75, 12, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (3, 'Crossfit', 'Tóth Márk', 'Nagyterem', '2026-12-05 11:30', 60, 12, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (4, 'Spinning', 'Kiss Dóra', 'Bicikliterem', '2026-12-07 07:00', 45, 14, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (5, 'Funkcionális köredzés', 'Varga Bence', 'Nagyterem', '2026-12-07 18:00', 60, 16, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (6, 'Jóga', 'Szabó Anna', 'Kisterem', '2026-12-08 17:30', 60, 12, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (7, 'Crossfit', 'Varga Bence', 'Nagyterem', '2026-12-08 19:00', 60, 12, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (8, 'Spinning', 'Kiss Dóra', 'Bicikliterem', '2026-12-09 07:00', 45, 14, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (9, 'Pilates', 'Szabó Anna', 'Kisterem', '2026-12-09 18:00', 55, 10, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (10, 'Kettlebell', 'Tóth Márk', 'Nagyterem', '2026-12-10 18:30', 50, 12, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (11, 'Funkcionális köredzés', 'Varga Bence', 'Nagyterem', '2026-12-11 17:00', 60, 16, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (12, 'Jóga', 'Szabó Anna', 'Kisterem', '2026-12-12 10:00', 75, 12, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (13, 'Crossfit', 'Tóth Márk', 'Nagyterem', '2026-12-12 11:30', 60, 12, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (14, 'Spinning', 'Kiss Dóra', 'Bicikliterem', '2026-12-14 07:00', 45, 14, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (15, 'Funkcionális köredzés', 'Varga Bence', 'Nagyterem', '2026-12-14 18:00', 60, 16, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (16, 'Jóga', 'Szabó Anna', 'Kisterem', '2026-12-15 17:30', 60, 12, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (17, 'Crossfit', 'Varga Bence', 'Nagyterem', '2026-12-15 19:00', 60, 12, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (18, 'Spinning', 'Kiss Dóra', 'Bicikliterem', '2026-12-16 07:00', 45, 14, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (19, 'Pilates', 'Szabó Anna', 'Kisterem', '2026-12-16 18:00', 55, 10, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (20, 'Kettlebell', 'Tóth Márk', 'Nagyterem', '2026-12-17 18:30', 50, 12, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (21, 'Funkcionális köredzés', 'Varga Bence', 'Nagyterem', '2026-12-18 17:00', 60, 16, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (22, 'Jóga', 'Szabó Anna', 'Kisterem', '2026-12-19 10:00', 75, 12, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (23, 'Crossfit', 'Tóth Márk', 'Nagyterem', '2026-12-19 11:30', 60, 12, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (24, 'Spinning', 'Kiss Dóra', 'Bicikliterem', '2026-12-21 07:00', 45, 14, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (25, 'Funkcionális köredzés', 'Varga Bence', 'Nagyterem', '2026-12-21 18:00', 60, 16, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (26, 'Jóga', 'Szabó Anna', 'Kisterem', '2026-12-22 17:30', 60, 12, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (27, 'Crossfit', 'Varga Bence', 'Nagyterem', '2026-12-22 19:00', 60, 12, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (28, 'Spinning', 'Kiss Dóra', 'Bicikliterem', '2026-12-23 07:00', 45, 14, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (29, 'Pilates', 'Szabó Anna', 'Kisterem', '2026-12-23 18:00', 55, 10, 0);
INSERT INTO classes (id, title, trainer, room, starts_at, duration_min, capacity, cancelled) VALUES (30, 'Kettlebell', 'Tóth Márk', 'Nagyterem', '2026-12-24 18:30', 50, 12, 0);

DROP TABLE IF EXISTS class_bookings;
CREATE TABLE class_bookings (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  class_id   INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
  UNIQUE (class_id, user_id)
);
INSERT INTO class_bookings (id, class_id, user_id, created_at) VALUES (1, 2, 3, '2026-12-04 11:52:33');
INSERT INTO class_bookings (id, class_id, user_id, created_at) VALUES (2, 3, 3, '2026-12-04 11:52:33');
INSERT INTO class_bookings (id, class_id, user_id, created_at) VALUES (3, 3, 6, '2026-12-04 11:52:33');
INSERT INTO class_bookings (id, class_id, user_id, created_at) VALUES (4, 4, 3, '2026-12-04 11:52:33');
INSERT INTO class_bookings (id, class_id, user_id, created_at) VALUES (5, 4, 6, '2026-12-04 11:52:33');
INSERT INTO class_bookings (id, class_id, user_id, created_at) VALUES (6, 4, 5, '2026-12-04 11:52:33');
INSERT INTO class_bookings (id, class_id, user_id, created_at) VALUES (7, 5, 3, '2026-12-04 11:52:33');
INSERT INTO class_bookings (id, class_id, user_id, created_at) VALUES (8, 5, 6, '2026-12-04 11:52:33');
INSERT INTO class_bookings (id, class_id, user_id, created_at) VALUES (9, 5, 5, '2026-12-04 11:52:33');
INSERT INTO class_bookings (id, class_id, user_id, created_at) VALUES (10, 5, 4, '2026-12-04 11:52:33');
INSERT INTO class_bookings (id, class_id, user_id, created_at) VALUES (11, 6, 3, '2026-12-04 11:52:33');
INSERT INTO class_bookings (id, class_id, user_id, created_at) VALUES (12, 7, 3, '2026-12-04 11:52:33');
INSERT INTO class_bookings (id, class_id, user_id, created_at) VALUES (13, 7, 6, '2026-12-04 11:52:33');

COMMIT;
PRAGMA foreign_keys = ON;

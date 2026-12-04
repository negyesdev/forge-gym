// API tesztek, futtatas: npm test
// kulon temp adatbazissal es kulon porton inditja a szervert, a rendes adatokhoz nem nyul
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const PORT = 3999;
const BASE = `http://localhost:${PORT}/api`;
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'forgegym-'));
let server;
let userToken;
let adminToken;
let memberCode;

async function call(method, url, body, token) {
  const res = await fetch(BASE + url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
}

const card = { method: 'card', cardNumber: '4242 4242 4242 4242', expiry: '12/39', cvc: '123' };

before(async () => {
  server = spawn(process.execPath, [path.join(__dirname, '..', 'server.js')], {
    env: { ...process.env, PORT, DB_FILE: path.join(tmpDir, 'test.db') },
    stdio: 'ignore',
  });
  // varunk amig valaszol a szerver
  for (let i = 0; i < 50; i++) {
    try { await fetch(BASE + '/pass-types'); return; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  throw new Error('A szerver nem indult el.');
});

after(async () => {
  if (server) {
    const exited = new Promise((r) => server.once('exit', r));
    server.kill();
    await exited;
  }
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('regisztráció és bejelentkezés', async () => {
  const reg = await call('POST', '/auth/register', { name: 'Próba Péter', email: 'proba@teszt.hu', password: 'jelszo1' });
  assert.equal(reg.status, 201);
  assert.match(reg.data.user.member_code, /^FG-[A-Z0-9]{8}$/);
  memberCode = reg.data.user.member_code;

  const dup = await call('POST', '/auth/register', { name: 'X', email: 'proba@teszt.hu', password: 'jelszo1' });
  assert.equal(dup.status, 409);

  const bad = await call('POST', '/auth/login', { email: 'proba@teszt.hu', password: 'rossz' });
  assert.equal(bad.status, 401);

  const ok = await call('POST', '/auth/login', { email: 'proba@teszt.hu', password: 'jelszo1' });
  assert.equal(ok.status, 200);
  userToken = ok.data.token;

  const admin = await call('POST', '/auth/login', { email: 'admin@forgegym.hu', password: 'admin123' });
  adminToken = admin.data.token;
});

test('védett végpontok token nélkül 401-et adnak', async () => {
  assert.equal((await call('GET', '/orders/my')).status, 401);
  assert.equal((await call('GET', '/admin/stats')).status, 401);
});

test('sima felhasználó nem éri el az admin API-t', async () => {
  assert.equal((await call('GET', '/admin/stats', null, userToken)).status, 403);
});

test('érvénytelen kártyával nem lehet fizetni', async () => {
  const r = await call('POST', '/orders', { items: [{ type: 'product', id: 1, quantity: 1 }],
    payment: { ...card, cardNumber: '1234 5678 9012 3456' } }, userToken);
  assert.equal(r.status, 400);
});

test('bérletet csak kártyával lehet venni', async () => {
  const r = await call('POST', '/orders', { items: [{ type: 'pass', id: 3, quantity: 1 }], payment: { method: 'onsite' } }, userToken);
  assert.equal(r.status, 400);
});

test('vásárlás: készlet csökken, bérlet létrejön', async () => {
  const before = (await call('GET', '/products')).data.find((p) => p.id === 1).stock;
  const r = await call('POST', '/orders', {
    items: [{ type: 'product', id: 1, quantity: 2 }, { type: 'pass', id: 2, quantity: 1 }],
    payment: card,
  }, userToken);
  assert.equal(r.status, 201);

  const afterStock = (await call('GET', '/products')).data.find((p) => p.id === 1).stock;
  assert.equal(afterStock, before - 2);

  const passes = (await call('GET', '/orders/my-passes', null, userToken)).data;
  assert.equal(passes.length, 1);
  assert.equal(passes[0].remaining, 10);
  assert.equal(passes[0].status, 'active');
});

test('túl nagy mennyiségnél a teljes rendelés visszagörgetődik', async () => {
  const stockBefore = (await call('GET', '/products')).data.find((p) => p.id === 2).stock;
  const r = await call('POST', '/orders', {
    items: [{ type: 'product', id: 2, quantity: 1 }, { type: 'product', id: 5, quantity: 50 }],
    payment: card,
  }, userToken);
  assert.equal(r.status, 400);
  const stockAfter = (await call('GET', '/products')).data.find((p) => p.id === 2).stock;
  assert.equal(stockAfter, stockBefore);
});

test('havi bérlet hosszabbításkor a meglévő lejárata után indul', async () => {
  await call('POST', '/orders', { items: [{ type: 'pass', id: 3, quantity: 2 }], payment: card }, userToken);
  const monthly = (await call('GET', '/orders/my-passes', null, userToken)).data
    .filter((p) => p.kind === 'time')
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
  assert.equal(monthly.length, 2);
  const nextDay = new Date(monthly[0].end_date);
  nextDay.setDate(nextDay.getDate() + 1);
  assert.equal(monthly[1].start_date, nextDay.toISOString().slice(0, 10));
  assert.equal(monthly[1].status, 'upcoming');
});

test('beléptetés: időalapú bérlet elsőbbséget kap, alkalom nem fogy', async () => {
  const r = await call('POST', '/admin/checkin', { code: memberCode }, adminToken);
  assert.equal(r.status, 200);
  assert.equal(r.data.pass.kind, 'time');
  const occ = (await call('GET', '/orders/my-passes', null, userToken)).data.find((p) => p.kind === 'occasion');
  assert.equal(occ.remaining, 10);
});

test('beléptetés ismeretlen kóddal 404', async () => {
  assert.equal((await call('POST', '/admin/checkin', { code: 'FG-NINCSILYEN' }, adminToken)).status, 404);
});

test('rendelés lemondása visszaírja a készletet és visszavonja a bérletet', async () => {
  const order = await call('POST', '/orders', {
    items: [{ type: 'product', id: 4, quantity: 3 }, { type: 'pass', id: 1, quantity: 1 }], payment: card,
  }, userToken);
  const stockMid = (await call('GET', '/products')).data.find((p) => p.id === 4).stock;

  const c = await call('PUT', `/admin/orders/${order.data.orderId}/status`, { status: 'cancelled' }, adminToken);
  assert.equal(c.status, 200);

  const stockAfter = (await call('GET', '/products')).data.find((p) => p.id === 4).stock;
  assert.equal(stockAfter, stockMid + 3);
  const passes = (await call('GET', '/orders/my-passes', null, userToken)).data;
  assert.ok(passes.filter((p) => p.order_id === order.data.orderId).every((p) => p.status === 'revoked'));
});

test('admin nem tilthatja le saját magát', async () => {
  const me = (await call('GET', '/auth/me', null, adminToken)).data;
  assert.equal((await call('PUT', `/admin/users/${me.id}`, { active: false }, adminToken)).status, 400);
});

test('órafoglalás: bérlettel lehet, kétszer nem, lemondható', async () => {
  const list = (await call('GET', '/classes?days=14')).data.filter((c) => !c.past && !c.cancelled);
  // olyan ora kell, ami legalabb 3 ora mulva kezdodik, kulonben a lemondasi limit miatt elbukna
  const later = list.find((c) => new Date(c.starts_at.replace(' ', 'T')) - Date.now() > 3 * 3600e3);
  assert.ok(later, 'kell legalabb egy kesobbi ora a demo adatokban');

  // uj tag, berlet nelkul
  const reg = await call('POST', '/auth/register', { name: 'Óra Olga', email: 'olga@teszt.hu', password: 'jelszo1' });
  const t = reg.data.token;
  assert.equal((await call('POST', `/classes/${later.id}/book`, null, t)).status, 402);

  await call('POST', '/orders', { items: [{ type: 'pass', id: 5, quantity: 1 }], payment: card }, t);
  assert.equal((await call('POST', `/classes/${later.id}/book`, null, t)).status, 201);
  assert.equal((await call('POST', `/classes/${later.id}/book`, null, t)).status, 409);

  const mine = (await call('GET', '/classes/my', null, t)).data;
  assert.equal(mine.length, 1);

  assert.equal((await call('DELETE', `/classes/${later.id}/book`, null, t)).status, 200);
  assert.equal((await call('GET', '/classes/my', null, t)).data.length, 0);
});

test('óra betelik', async () => {
  const d = new Date();
  d.setDate(d.getDate() + 2);
  const day = d.toISOString().slice(0, 10);

  await call('POST', '/admin/classes', {
    title: 'Egyszemélyes', trainer: 'Teszt', starts_at: `${day} 10:00`, duration_min: 30, capacity: 1,
  }, adminToken);
  const cls = (await call('GET', `/admin/classes?from=${day}&days=1`, null, adminToken)).data
    .find((c) => c.title === 'Egyszemélyes');

  // ket tag, mindkettonek van berlete
  const tokens = [];
  for (const email of ['a@teszt.hu', 'b@teszt.hu']) {
    const t = (await call('POST', '/auth/register', { name: 'Tag', email, password: 'jelszo1' })).data.token;
    await call('POST', '/orders', { items: [{ type: 'pass', id: 3, quantity: 1 }], payment: card }, t);
    tokens.push(t);
  }

  assert.equal((await call('POST', `/classes/${cls.id}/book`, null, tokens[0])).status, 201);
  const full = await call('POST', `/classes/${cls.id}/book`, null, tokens[1]);
  assert.equal(full.status, 409);
  assert.match(full.data.error, /betelt/);

  // 0 fos ora nem lehet
  const shrink = await call('PUT', `/admin/classes/${cls.id}`, { ...cls, capacity: 0 }, adminToken);
  assert.equal(shrink.status, 400);
});

test('ismétlődő óra kiírása', async () => {
  const r = await call('POST', '/admin/classes', {
    title: 'Heti jóga', trainer: 'Teszt', starts_at: '2099-02-01 18:00', duration_min: 60, capacity: 10, repeatWeeks: 3,
  }, adminToken);
  assert.equal(r.data.created, 4);
  const list = (await call('GET', '/admin/classes?from=2099-02-01&days=30', null, adminToken)).data;
  assert.deepEqual(list.map((c) => c.starts_at.slice(0, 10)), ['2099-02-01', '2099-02-08', '2099-02-15', '2099-02-22']);
});

test('QR kóddal is be lehet léptetni', async () => {
  const r = await call('POST', '/admin/checkin', { code: 'FORGEGYM:' + memberCode }, adminToken);
  assert.equal(r.status, 200);
});

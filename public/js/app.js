// kozos dolgok minden oldalhoz: api hivas, login, kosar, menu, ertesitesek
const App = (() => {
  const TOKEN_KEY = 'fg_token';
  const USER_KEY = 'fg_user';
  const CART_KEY = 'fg_cart';

  const ft = (n) => new Intl.NumberFormat('hu-HU').format(n) + ' Ft';
  const fdate = (s) => (s ? s.slice(0, 10).replaceAll('-', '.') + '.' : '');
  const fdatetime = (s) => (s ? fdate(s) + ' ' + s.slice(11, 16) : '');
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  const DAY_NAMES = ['vasárnap', 'hétfő', 'kedd', 'szerda', 'csütörtök', 'péntek', 'szombat'];

  // "2026-12-04" -> Date helyi idoben (a new Date("2026-12-04") UTC-t csinalna)
  function parseDate(str) {
    const [y, m, d] = str.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  function dateStr(d) {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  /* ---- ikonok ---- */

  const ICONS = {
    ticket: '<path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4z"/><path d="M14 7v10" stroke-dasharray="2 2"/>',
    jar: '<rect x="6" y="8" width="12" height="13" rx="2"/><path d="M8 8V5h8v3M6 13h12"/>',
    bar: '<path d="M4 15.5 16.5 4.5l3.5 4L7.5 19.5z"/><path d="M8 12l4 4M11 9.5l4 4"/>',
    bottle: '<path d="M10 3h4v3l2 3v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9l2-3z"/><path d="M8 13h8"/>',
    dumbbell: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
    shirt: '<path d="M8 3 3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0z"/>',
    box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/>',
    bike: '<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16l4-7h5l3 7M10 9 8.5 6H6.5M15 9l-3 7"/>',
    qr: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 20h2M20 14v2"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  };

  const icon = (name, size = 24) =>
    `<svg class="ico-svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" ` +
    `stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.box}</svg>`;

  const CATEGORY_ICONS = {
    'Táplálékkiegészítő': 'jar',
    Snack: 'bar',
    Ital: 'bottle',
    Felszerelés: 'dumbbell',
    Ruházat: 'shirt',
  };
  const productIcon = (category, size) => icon(CATEGORY_ICONS[category] || 'box', size);

  /* ---- login ---- */

  const getToken = () => localStorage.getItem(TOKEN_KEY);
  const getUser = () => JSON.parse(localStorage.getItem(USER_KEY) || 'null');

  function setSession(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  function logout() {
    clearSession();
    location.href = '/';
  }

  async function api(path, { method = 'GET', body, raw = false } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    const token = getToken();
    if (token) headers.Authorization = 'Bearer ' + token;

    const res = await fetch('/api' + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    if (raw && res.ok) return res.text();

    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && token) clearSession();
    if (!res.ok) {
      const err = new Error(data.error || 'Valami hiba történt.');
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function requireLogin(adminOnly = false) {
    const user = getUser();
    if (!user) {
      location.href = '/login?next=' + encodeURIComponent(location.pathname);
      return null;
    }
    if (adminOnly && user.role !== 'admin') {
      location.href = '/';
      return null;
    }
    return user;
  }

  /* ---- kosar (localStorage-ben, hogy belepes utan is megmaradjon) ---- */

  const getCart = () => JSON.parse(localStorage.getItem(CART_KEY) || '[]');

  function saveCart(cart) {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    updateCartBadge();
  }

  function addToCart(item) {
    const cart = getCart();
    const existing = cart.find((c) => c.type === item.type && c.id === item.id);
    if (existing) existing.quantity++;
    else cart.push({ ...item, quantity: 1 });
    saveCart(cart);
    toast(`Kosárba tettem: ${item.name}`, 'ok');
  }

  function updateCartBadge() {
    const n = getCart().reduce((s, i) => s + i.quantity, 0);
    document.querySelectorAll('[data-cart-count]').forEach((el) => {
      el.textContent = n;
      el.hidden = n === 0;
    });
  }

  function toast(msg, type = 'info') {
    let wrap = document.querySelector('.toasts');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'toasts';
      document.body.appendChild(wrap);
    }
    const el = document.createElement('div');
    el.className = 'toast toast-' + type;
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => el.classList.add('out'), 2800);
    setTimeout(() => el.remove(), 3200);
  }

  /* ---- menu ---- */

  function renderNav() {
    const nav = document.querySelector('[data-nav]');
    if (!nav) return;

    const user = getUser();
    const here = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
    const link = (href, label) => `<a href="${href}" class="${here === href ? 'active' : ''}">${label}</a>`;

    nav.innerHTML = `
      <a href="/" class="brand"><span class="brand-mark">F</span>FORGE<span>GYM</span></a>
      <button class="nav-toggle" aria-label="Menü">☰</button>
      <div class="nav-links">
        ${link('/passes', 'Bérletek')}
        ${link('/classes', 'Órarend')}
        ${link('/shop', 'Webshop')}
        ${user?.role === 'admin' ? link('/admin', 'Admin') : ''}
        <a href="/cart" class="cart-link ${here === '/cart' ? 'active' : ''}">Kosár <b data-cart-count hidden>0</b></a>
        ${user
          ? `${link('/profile', 'Profilom')}<button class="btn btn-ghost btn-sm" data-logout>Kilépés</button>`
          : '<a href="/login" class="btn btn-sm">Belépés</a>'}
      </div>`;

    nav.querySelector('[data-logout]')?.addEventListener('click', logout);
    nav.querySelector('.nav-toggle').addEventListener('click', () => nav.classList.toggle('open'));
    updateCartBadge();
  }

  document.addEventListener('DOMContentLoaded', renderNav);

  /* ---- berlet kartya (fooldal + berletek oldal) ---- */

  function passTypeCard(p) {
    const detail = p.kind === 'time'
      ? `Korlátlan belépés, ${p.duration_days} nap`
      : `${p.occasions} alkalom, ${p.duration_days} napig jó`;
    return `
      <article class="pass-card ${p.highlighted ? 'featured' : ''}">
        ${p.highlighted ? '<span class="ribbon">Legnépszerűbb</span>' : ''}
        <h3>${esc(p.name)}</h3>
        <p class="pass-detail">${detail}</p>
        <p class="price">${ft(p.price)}</p>
        <p class="muted">${esc(p.description || '')}</p>
        <button class="btn btn-block" data-buy-pass="${p.id}">Kosárba</button>
      </article>`;
  }

  function bindPassButtons(root, passTypes) {
    root.querySelectorAll('[data-buy-pass]').forEach((b) =>
      b.addEventListener('click', () => {
        const p = passTypes.find((x) => x.id === Number(b.dataset.buyPass));
        addToCart({ type: 'pass', id: p.id, name: p.name, price: p.price });
      })
    );
  }

  const STATUS_LABELS = {
    pending: 'Fizetésre vár',
    paid: 'Fizetve',
    ready: 'Átvehető',
    completed: 'Teljesítve',
    cancelled: 'Lemondva',
    active: 'Aktív',
    upcoming: 'Később indul',
    expired: 'Lejárt',
    used_up: 'Elfogyott',
    revoked: 'Visszavonva',
  };
  const badge = (status) => `<span class="badge badge-${status}">${STATUS_LABELS[status] || status}</span>`;

  return {
    ft, fdate, fdatetime, esc, parseDate, dateStr, DAY_NAMES,
    icon, productIcon,
    api, getUser, setSession, logout, requireLogin,
    getCart, saveCart, addToCart, toast,
    passTypeCard, bindPassButtons, badge, STATUS_LABELS,
  };
})();

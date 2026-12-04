(() => {
  const me = App.requireLogin(true);
  if (!me) return;

  const { api, esc, ft, fdate, fdatetime, badge, toast, icon, productIcon, dateStr, parseDate, DAY_NAMES } = App;

  const loaders = {
    dashboard: loadDashboard,
    checkin: loadCheckins,
    classes: loadClasses,
    users: loadUsers,
    orders: loadOrders,
    passtypes: loadPassTypes,
    products: loadProducts,
  };

  function showTab(name) {
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === name));
    document.querySelectorAll('.tab-panel').forEach((p) => (p.hidden = p.id !== 'tab-' + name));
    history.replaceState(null, '', '#' + name);
    if (name !== 'checkin') stopCamera();
    loaders[name]?.();
  }
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab)));

  // async kattintaskezelo, a hibat toastban mutatja
  const handle = (fn) => async (...args) => {
    try {
      await fn(...args);
    } catch (e) {
      toast(e.message, 'err');
    }
  };

  /* ===== attekintes ===== */

  function bars(el, rows, key, fmt) {
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push(dateStr(d));
    }
    const byDay = Object.fromEntries(rows.map((r) => [r.day, r[key]]));
    const max = Math.max(1, ...days.map((d) => byDay[d] || 0));

    el.innerHTML = days.map((d) => {
      const v = byDay[d] || 0;
      return `<div class="bar" title="${fdate(d)}: ${fmt(v)}"><i style="height:${(v / max) * 100}%"></i><small>${d.slice(8)}</small></div>`;
    }).join('');
  }

  async function loadDashboard() {
    const s = await api('/admin/stats');

    document.getElementById('stats').innerHTML = [
      ['Tagok', s.members],
      ['Aktív bérletek', s.activePasses],
      ['Ma belépett', s.checkinsToday],
      ['Bevétel ebben a hónapban', ft(s.revenueMonth)],
      ['Nyitott rendelés', s.openOrders],
    ].map(([label, val]) => `<div class="card stat"><span>${label}</span><b>${val}</b></div>`).join('');

    bars(document.getElementById('revChart'), s.revenueByDay, 'total', ft);
    bars(document.getElementById('chkChart'), s.checkinsByDay, 'count', (v) => v + ' belépés');

    document.getElementById('todayClasses').innerHTML = s.todayClasses.length
      ? `<table>${s.todayClasses.map((c) => `<tr>
          <td>${c.starts_at.slice(11, 16)}</td>
          <td><b>${esc(c.title)}</b><br><small class="muted">${esc(c.trainer)}</small></td>
          <td class="num">${c.cancelled ? '<span class="badge badge-cancelled">elmarad</span>' : `${c.booked}/${c.capacity} fő`}</td>
        </tr>`).join('')}</table>`
      : '<p class="muted">Ma nincs csoportos óra.</p>';

    document.getElementById('lowStock').innerHTML = s.lowStock.length
      ? `<table>${s.lowStock.map((p) => `<tr><td>${esc(p.name)}</td><td class="num"><span class="stock low">${p.stock} db</span></td></tr>`).join('')}</table>`
      : '<p class="muted">Minden termékből van elég.</p>';
  }

  /* ===== beleptetes ===== */

  const checkinForm = document.getElementById('checkinForm');

  async function doCheckin(code) {
    const out = document.getElementById('checkinResult');
    try {
      const r = await api('/admin/checkin', { method: 'POST', body: { code } });
      const p = r.pass;
      const classes = r.classesToday.length
        ? `<p style="margin:8px 0 0">Mai órája: ${r.classesToday.map((c) => `<b>${esc(c.title)}</b> ${c.starts_at.slice(11, 16)}`).join(', ')}</p>`
        : '';
      out.innerHTML = `
        <div class="checkin-result ok">
          <h3>Mehet: ${esc(r.user.name)}</h3>
          <div>${esc(p.name)}, ${fdate(p.end_date)}-ig${p.kind === 'occasion' ? `, <b>${p.remaining} alkalom maradt</b>` : ''}</div>
          ${classes}
          ${r.note ? `<p class="muted" style="margin:8px 0 0">${esc(r.note)}</p>` : ''}
        </div>`;
      checkinForm.reset();
      loadCheckins();
    } catch (err) {
      out.innerHTML = `
        <div class="checkin-result bad">
          <h3>${esc(err.message)}</h3>
          ${err.data?.user ? `<div>${esc(err.data.user.name)}, ${esc(err.data.user.email)}</div>` : ''}
        </div>`;
    }
    checkinForm.code.focus();
  }

  checkinForm.addEventListener('submit', (e) => {
    e.preventDefault();
    doCheckin(checkinForm.code.value);
  });

  async function loadCheckins() {
    const list = await api('/admin/checkins');
    document.getElementById('checkinList').innerHTML = list.length
      ? `<table><tr><th>Mikor</th><th>Tag</th><th>Bérlet</th></tr>
          ${list.map((c) => `<tr>
            <td>${fdatetime(c.created_at)}</td>
            <td>${esc(c.name)}<br><small class="muted">${esc(c.member_code)}</small></td>
            <td>${esc(c.pass_name)}${c.kind === 'occasion' ? `<br><small class="muted">maradt: ${c.remaining}</small>` : ''}</td>
          </tr>`).join('')}</table>`
      : '<p class="muted">Ma még senki.</p>';
  }

  // QR beolvasas kameraval (jsQR). localhoston mukodik, mashol https kell hozza
  let stream = null;
  let scanTimer = null;
  const video = document.getElementById('camVideo');
  const canvas = document.createElement('canvas');
  const camBtn = document.getElementById('camBtn');

  function stopCamera() {
    clearInterval(scanTimer);
    scanTimer = null;
    stream?.getTracks().forEach((t) => t.stop());
    stream = null;
    if (video) {
      video.srcObject = null;
      video.hidden = true;
    }
    if (camBtn) camBtn.innerHTML = icon('camera', 18) + ' QR beolvasás';
  }

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast('Ez a böngésző nem engedi a kamerát (localhost vagy https kell).', 'err');
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    } catch {
      toast('Nem kaptam hozzáférést a kamerához.', 'err');
      return;
    }
    video.srcObject = stream;
    video.hidden = false;
    await video.play();
    camBtn.innerHTML = icon('camera', 18) + ' Kamera ki';

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    scanTimer = setInterval(() => {
      if (!video.videoWidth) return;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const found = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
      if (found?.data) {
        stopCamera();
        checkinForm.code.value = found.data.replace(/^FORGEGYM:/i, '');
        doCheckin(found.data);
      }
    }, 250);
  }

  camBtn.addEventListener('click', () => (stream ? stopCamera() : startCamera()));
  stopCamera();

  /* ===== orak ===== */

  async function loadClasses() {
    const list = await api('/admin/classes?days=14');
    const el = document.getElementById('classList');
    if (!list.length) {
      el.innerHTML = '<p class="empty">A következő két hétre nincs óra kiírva.</p>';
      return;
    }

    let lastDay = '';
    let rows = '';
    for (const c of list) {
      const day = c.starts_at.slice(0, 10);
      if (day !== lastDay) {
        rows += `<tr class="day-sep"><td colspan="6">${DAY_NAMES[parseDate(day).getDay()]}, ${fdate(day)}</td></tr>`;
        lastDay = day;
      }
      rows += `<tr class="${c.cancelled ? 'dim' : ''}">
        <td>${c.starts_at.slice(11, 16)}</td>
        <td><b>${esc(c.title)}</b>${c.cancelled ? ' <span class="badge badge-cancelled">elmarad</span>' : ''}</td>
        <td>${esc(c.trainer)}</td>
        <td>${esc(c.room || '')}</td>
        <td class="num">${c.booked}/${c.capacity}</td>
        <td><div class="actions">
          <button class="btn btn-ghost btn-sm" data-people="${c.id}">Résztvevők</button>
          <button class="btn btn-ghost btn-sm" data-edit="${c.id}">Szerkesztés</button>
        </div></td>
      </tr>`;
    }
    el.innerHTML = `<table><tr><th>Idő</th><th>Óra</th><th>Edző</th><th>Terem</th><th class="num">Létszám</th><th></th></tr>${rows}</table>`;

    el.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      const c = list.find((x) => x.id === Number(b.dataset.edit));
      const item = { ...c, date: c.starts_at.slice(0, 10), time: c.starts_at.slice(11, 16) };
      editDialog('classDialog', item, 'Óra szerkesztése', async (data) => {
        await api('/admin/classes/' + c.id, { method: 'PUT', body: classBody(data) });
        toast('Mentve.', 'ok');
        loadClasses();
      });
      document.querySelector('#classForm [data-repeat]').hidden = true;
      document.querySelector('#classForm [data-cancelled]').hidden = false;
    }));

    el.querySelectorAll('[data-people]').forEach((b) => b.addEventListener('click', handle(async () => {
      const c = list.find((x) => x.id === Number(b.dataset.people));
      const people = await api(`/admin/classes/${c.id}/bookings`);
      document.getElementById('peopleDetail').innerHTML = `
        <h2>${esc(c.title)}</h2>
        <p class="muted">${fdatetime(c.starts_at)}, ${esc(c.trainer)}, ${people.length}/${c.capacity} fő</p>
        ${people.length
          ? `<table>${people.map((p, i) => `<tr><td>${i + 1}.</td><td>${esc(p.name)}</td><td><code>${esc(p.member_code)}</code></td><td class="muted">${esc(p.email)}</td></tr>`).join('')}</table>`
          : '<p class="muted">Még senki nem foglalt.</p>'}`;
      document.getElementById('peopleDialog').showModal();
    })));
  }

  const classBody = (d) => ({
    title: d.title,
    trainer: d.trainer,
    room: d.room,
    starts_at: `${d.date} ${d.time}`,
    duration_min: d.duration_min,
    capacity: d.capacity,
    cancelled: d.cancelled,
    repeatWeeks: d.repeatWeeks,
  });

  document.getElementById('newClass').addEventListener('click', () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    editDialog('classDialog', { date: dateStr(tomorrow), time: '18:00', duration_min: 60, capacity: 12, repeatWeeks: 0 },
      'Új óra', async (data) => {
        const r = await api('/admin/classes', { method: 'POST', body: classBody(data) });
        toast(r.created > 1 ? `${r.created} óra kiírva.` : 'Óra kiírva.', 'ok');
        loadClasses();
      });
    document.querySelector('#classForm [data-repeat]').hidden = false;
    document.querySelector('#classForm [data-cancelled]').hidden = true;
  });

  /* ===== tagok ===== */

  let searchTimer;
  document.getElementById('userSearch').addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadUsers, 250);
  });

  async function loadUsers() {
    const q = document.getElementById('userSearch').value.trim();
    const users = await api('/admin/users?q=' + encodeURIComponent(q));
    const el = document.getElementById('userList');

    el.innerHTML = `<table>
      <tr><th>Név</th><th>Tagkód</th><th>Szerep</th><th>Bérlet</th><th>Fiók</th><th></th></tr>
      ${users.map((u) => `<tr>
        <td><b>${esc(u.name)}</b><br><small class="muted">${esc(u.email)}</small></td>
        <td><code>${esc(u.member_code)}</code></td>
        <td>${u.role === 'admin' ? '<span class="badge badge-ready">Admin</span>' : 'Tag'}</td>
        <td>${u.hasValidPass ? badge('active') : '<span class="muted">nincs</span>'}</td>
        <td>${u.active ? 'Rendben' : '<span class="badge badge-cancelled">Letiltva</span>'}</td>
        <td><div class="actions"><button class="btn btn-ghost btn-sm" data-user="${u.id}">Megnyit</button></div></td>
      </tr>`).join('')}
    </table>`;
    el.querySelectorAll('[data-user]').forEach((b) => b.addEventListener('click', handle(() => openUser(b.dataset.user))));
  }

  async function openUser(id) {
    const [u, types] = await Promise.all([api('/admin/users/' + id), api('/admin/pass-types')]);
    const el = document.getElementById('userDetail');
    const isSelf = u.id === me.id;

    el.innerHTML = `
      <h2>${esc(u.name)}</h2>
      <p class="muted">${esc(u.email)} · ${esc(u.phone || 'nincs telefonszám')} · <code>${esc(u.member_code)}</code> · tag ${fdate(u.created_at)} óta</p>
      <div class="toolbar">
        <button class="btn btn-ghost btn-sm" data-act="role" ${isSelf ? 'disabled' : ''}>${u.role === 'admin' ? 'Admin jog elvétele' : 'Legyen admin'}</button>
        <button class="btn btn-sm ${u.active ? 'btn-danger' : ''}" data-act="active" ${isSelf ? 'disabled' : ''}>${u.active ? 'Letiltás' : 'Tiltás feloldása'}</button>
      </div>

      <h3>Bérletek</h3>
      <div class="toolbar">
        <select id="grantType">${types.filter((t) => t.active).map((t) => `<option value="${t.id}">${esc(t.name)} (${ft(t.price)})</option>`).join('')}</select>
        <button class="btn btn-sm" data-act="grant">Kiadás, a recepción fizetett</button>
      </div>
      ${u.passes.length ? `<table>
        <tr><th>Bérlet</th><th>Érvényes</th><th>Állapot</th><th></th></tr>
        ${u.passes.map((p) => `<tr>
          <td>${esc(p.name)}${p.kind === 'occasion' ? `<br><small class="muted">${p.remaining} alkalom</small>` : ''}</td>
          <td>${fdate(p.start_date)} - ${fdate(p.end_date)}</td>
          <td>${badge(p.status)}</td>
          <td class="num">${p.status !== 'revoked' && p.status !== 'expired'
            ? `<button class="btn btn-ghost btn-sm" data-revoke="${p.id}">Visszavonás</button>` : ''}</td>
        </tr>`).join('')}</table>` : '<p class="muted">Nincs bérlete.</p>'}

      <h3 style="margin-top:20px">Utolsó belépések</h3>
      ${u.checkins.length
        ? u.checkins.map((c) => `<div class="muted">${fdatetime(c.created_at)}, ${esc(c.pass_name)}</div>`).join('')
        : '<p class="muted">Még nem volt.</p>'}`;

    const refresh = () => {
      openUser(u.id);
      loadUsers();
    };

    el.querySelector('[data-act=role]').onclick = handle(async () => {
      await api('/admin/users/' + u.id, { method: 'PUT', body: { role: u.role === 'admin' ? 'user' : 'admin' } });
      toast('Szerepkör átállítva.', 'ok');
      refresh();
    });
    el.querySelector('[data-act=active]').onclick = handle(async () => {
      await api('/admin/users/' + u.id, { method: 'PUT', body: { active: !u.active } });
      toast(u.active ? 'Letiltva.' : 'Tiltás feloldva.', 'ok');
      refresh();
    });
    el.querySelector('[data-act=grant]').onclick = handle(async () => {
      const passTypeId = Number(el.querySelector('#grantType').value);
      await api(`/admin/users/${u.id}/passes`, { method: 'POST', body: { passTypeId } });
      toast('Bérlet kiadva.', 'ok');
      refresh();
    });
    el.querySelectorAll('[data-revoke]').forEach((b) => (b.onclick = handle(async () => {
      if (!confirm('Biztosan visszavonod ezt a bérletet?')) return;
      await api('/admin/passes/' + b.dataset.revoke, { method: 'DELETE' });
      toast('Bérlet visszavonva.', 'ok');
      refresh();
    })));

    const dlg = document.getElementById('userDialog');
    if (!dlg.open) dlg.showModal();
  }

  /* ===== rendelesek ===== */

  document.getElementById('orderFilter').addEventListener('change', loadOrders);

  const PAYMENT = { card: 'Kártya', onsite: 'Átvételkor', reception: 'Recepción' };
  const ACTION_LABELS = { paid: 'Kifizette', ready: 'Összekészítve', completed: 'Átadva', cancelled: 'Lemondás' };
  const NEXT_STATUS = {
    pending: ['paid', 'cancelled'],
    paid: ['ready', 'completed', 'cancelled'],
    ready: ['completed', 'cancelled'],
  };

  async function loadOrders() {
    const status = document.getElementById('orderFilter').value;
    const orders = await api('/admin/orders' + (status ? '?status=' + status : ''));
    const el = document.getElementById('orderList');

    if (!orders.length) {
      el.innerHTML = '<p class="empty">Nincs ilyen rendelés.</p>';
      return;
    }
    el.innerHTML = `<table>
      <tr><th>#</th><th>Dátum</th><th>Vevő</th><th>Tételek</th><th>Fizetés</th><th>Állapot</th><th class="num">Összeg</th><th></th></tr>
      ${orders.map((o) => `<tr>
        <td>${o.id}</td>
        <td>${fdatetime(o.created_at)}</td>
        <td>${esc(o.user_name)}<br><small class="muted">${esc(o.user_email)}</small></td>
        <td>${o.items.map((i) => `${i.quantity}× ${esc(i.name)}`).join('<br>')}</td>
        <td>${PAYMENT[o.payment_method] || o.payment_method}</td>
        <td>${badge(o.status)}</td>
        <td class="num">${ft(o.total)}</td>
        <td><div class="actions">${(NEXT_STATUS[o.status] || []).map((s) =>
          `<button class="btn btn-sm ${s === 'cancelled' ? 'btn-ghost' : ''}" data-order="${o.id}" data-status="${s}">${ACTION_LABELS[s]}</button>`
        ).join('')}</div></td>
      </tr>`).join('')}
    </table>`;

    el.querySelectorAll('[data-order]').forEach((b) => b.addEventListener('click', handle(async () => {
      if (b.dataset.status === 'cancelled' &&
          !confirm('Lemondod? A termékek visszakerülnek a készletbe, a bérleteket visszavonjuk.')) return;
      await api(`/admin/orders/${b.dataset.order}/status`, { method: 'PUT', body: { status: b.dataset.status } });
      toast('Frissítve.', 'ok');
      loadOrders();
    })));
  }

  /* ===== kozos szerkeszto ablak ===== */

  function editDialog(dialogId, item, title, save) {
    const dlg = document.getElementById(dialogId);
    const form = dlg.querySelector('form');
    form.reset();
    dlg.querySelector('[data-title]').textContent = title;
    dlg.querySelector('[data-err]').textContent = '';

    for (const el of form.elements) {
      if (!el.name || !(el.name in item)) continue;
      if (el.type === 'checkbox') el.checked = !!item[el.name];
      else el.value = item[el.name] ?? '';
    }

    form.onsubmit = async (e) => {
      if (e.submitter?.value !== 'save') return; // megse gomb -> csak bezar
      e.preventDefault();
      const data = {};
      for (const el of form.elements) {
        if (el.name) data[el.name] = el.type === 'checkbox' ? el.checked : el.value;
      }
      try {
        await save(data);
        dlg.close();
      } catch (err) {
        dlg.querySelector('[data-err]').textContent = err.message;
      }
    };
    dlg.showModal();
  }

  /* ===== berlettipusok ===== */

  async function loadPassTypes() {
    const list = await api('/admin/pass-types');
    const el = document.getElementById('passTypeList');

    el.innerHTML = `<table>
      <tr><th>Név</th><th>Típus</th><th>Érvényes</th><th class="num">Ár</th><th>Állapot</th><th></th></tr>
      ${list.map((t) => `<tr>
        <td><b>${esc(t.name)}</b>${t.highlighted ? ' <span class="badge badge-ready">kiemelt</span>' : ''}<br>
          <small class="muted">${esc(t.description || '')}</small></td>
        <td>${t.kind === 'time' ? 'Korlátlan' : `${t.occasions} alkalmas`}</td>
        <td>${t.duration_days} nap</td>
        <td class="num">${ft(t.price)}</td>
        <td>${t.active ? badge('active') : '<span class="badge">Archivált</span>'}</td>
        <td><div class="actions"><button class="btn btn-ghost btn-sm" data-edit="${t.id}">Szerkesztés</button></div></td>
      </tr>`).join('')}
    </table>`;

    el.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      const t = list.find((x) => x.id === Number(b.dataset.edit));
      editDialog('passTypeDialog', t, 'Bérlettípus szerkesztése', async (data) => {
        await api('/admin/pass-types/' + t.id, { method: 'PUT', body: data });
        toast('Mentve.', 'ok');
        loadPassTypes();
      });
    }));
  }

  document.getElementById('newPassType').addEventListener('click', () =>
    editDialog('passTypeDialog', { kind: 'time', duration_days: 30, active: 1 }, 'Új bérlettípus', async (data) => {
      await api('/admin/pass-types', { method: 'POST', body: data });
      toast('Létrehozva.', 'ok');
      loadPassTypes();
    }));

  /* ===== termekek ===== */

  async function loadProducts() {
    const list = await api('/admin/products');
    const cats = [...new Set(list.map((p) => p.category))];
    document.getElementById('catList').innerHTML = cats.map((c) => `<option value="${esc(c)}">`).join('');

    const el = document.getElementById('productList');
    el.innerHTML = `<table>
      <tr><th></th><th>Név</th><th>Kategória</th><th class="num">Ár</th><th class="num">Készlet</th><th>Állapot</th><th></th></tr>
      ${list.map((p) => `<tr>
        <td class="muted">${productIcon(p.category, 22)}</td>
        <td><b>${esc(p.name)}</b></td>
        <td>${esc(p.category)}</td>
        <td class="num">${ft(p.price)}</td>
        <td class="num"><span class="stock ${p.stock <= 5 ? 'low' : ''}">${p.stock} db</span></td>
        <td>${p.active ? badge('active') : '<span class="badge">Archivált</span>'}</td>
        <td><div class="actions"><button class="btn btn-ghost btn-sm" data-edit="${p.id}">Szerkesztés</button></div></td>
      </tr>`).join('')}
    </table>`;

    el.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      const p = list.find((x) => x.id === Number(b.dataset.edit));
      editDialog('productDialog', p, 'Termék szerkesztése', async (data) => {
        await api('/admin/products/' + p.id, { method: 'PUT', body: data });
        toast('Mentve.', 'ok');
        loadProducts();
      });
    }));
  }

  document.getElementById('newProduct').addEventListener('click', () =>
    editDialog('productDialog', { stock: 0, active: 1 }, 'Új termék', async (data) => {
      await api('/admin/products', { method: 'POST', body: data });
      toast('Termék felvéve.', 'ok');
      loadProducts();
    }));

  const start = location.hash.slice(1);
  showTab(loaders[start] ? start : 'dashboard');
})();

import { firebaseConfig } from './config.js';
import { COLORS } from './store-local.js';

const mod = firebaseConfig ? await import('./store-firebase.js') : await import('./store-local.js');
const store = mod.createStore(firebaseConfig);

const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const local = d => `${ymd(d)}T${hm(d)}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const startOfWeek = d => addDays(new Date(d.getFullYear(), d.getMonth(), d.getDate()), -((d.getDay() + 6) % 7));
const DOW = ['Ma', 'Ti', 'Ke', 'To', 'Pe', 'La', 'Su'];
const fmt = (d, o) => d.toLocaleDateString('fi-FI', o);
const minutesOf = s => +s.slice(11, 13) * 60 + +s.slice(14, 16);

const ls = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

let view = ls.get('cal.view', 'month');
let cursor = new Date();
let hidden = new Set(ls.get('cal.hidden', []));

const groupById = id => store.groups.find(g => g.id === id);
const visibleEvents = () => store.events.filter(e => groupById(e.groupId) && !hidden.has(e.groupId));
function eventsOn(day) {
  const d = ymd(day);
  return visibleEvents()
    .filter(e => e.start.slice(0, 10) <= d && e.end.slice(0, 10) >= d)
    .sort((a, b) => (b.allDay - a.allDay) || a.start.localeCompare(b.start));
}
const color = e => groupById(e.groupId)?.color || '#888';

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3500);
}

/* ---------- Kutsulinkki (?join=KOODI) ---------- */
// Linkin koodi talletetaan ja käytetään heti kirjautumisen jälkeen.
{
  const code = new URLSearchParams(location.search).get('join');
  if (code) {
    try { localStorage.setItem('cal.pendingJoin', code.trim().toUpperCase()); } catch {}
    history.replaceState(null, '', location.pathname + location.hash);
  }
}
const pendingJoin = () => { try { return localStorage.getItem('cal.pendingJoin'); } catch { return null; } };
const clearPendingJoin = () => { try { localStorage.removeItem('cal.pendingJoin'); } catch {} };
let joining = false;
async function tryPendingJoin() {
  const code = pendingJoin();
  if (!code || joining || store.mode !== 'cloud' || store.needsAuth) return;
  joining = true;
  try { await store.joinGroup(code); toast('Liityit ryhmään.'); }
  catch (er) { toast(er.message); }
  clearPendingJoin(); joining = false;
}

/* ---------- Päärender ---------- */
function render() {
  const auth = $('#auth');
  if (store.needsAuth) {
    $('#app').hidden = true; auth.hidden = false;
    if (!auth.dataset.ready) renderAuth();
    return;
  }
  auth.hidden = true; auth.dataset.ready = ''; $('#app').hidden = false;
  tryPendingJoin();

  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.view === view));
  $('#chips').innerHTML = store.groups.map(g =>
    `<button class="chip ${hidden.has(g.id) ? 'off' : ''}" data-g="${esc(g.id)}"><i style="background:${esc(g.color)}"></i>${esc(g.name)}</button>`).join('');

  if (view === 'month') renderMonth();
  else renderGrid(view === 'week' ? 7 : 1);
}

function renderMonth() {
  $('#title').textContent = fmt(cursor, { month: 'long', year: 'numeric' });
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const start = startOfWeek(first);
  const todayS = ymd(new Date());
  let h = '<div class="month">' + DOW.map(d => `<div class="dow">${d}</div>`).join('');
  for (let i = 0; i < 42; i++) {
    const day = addDays(start, i);
    if (i >= 35 && day.getMonth() !== cursor.getMonth()) break;
    const evs = eventsOn(day);
    h += `<div class="cell ${day.getMonth() !== cursor.getMonth() ? 'other' : ''} ${ymd(day) === todayS ? 'today' : ''}" data-day="${ymd(day)}">
      <div class="n">${day.getDate()}</div>
      ${evs.slice(0, 3).map(e => `<span class="pill" data-ev="${esc(e.id)}" style="background:${esc(color(e))}">${e.allDay ? '' : esc(e.start.slice(11, 16)) + ' '}${esc(e.title)}</span>`).join('')}
      ${evs.length > 3 ? `<div class="more">+${evs.length - 3}</div>` : ''}</div>`;
  }
  $('#view').innerHTML = h + '</div>';
}

function renderGrid(n) {
  const days = n === 7 ? Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(cursor), i)) : [new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate())];
  $('#title').textContent = n === 7
    ? `Viikko ${isoWeek(days[0])}, ${fmt(days[0], { month: 'long', year: 'numeric' })}`
    : fmt(days[0], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const todayS = ymd(new Date());
  const cols = `44px repeat(${n}, 1fr)`;

  let h = `<div class="tg-head"><div class="tg" style="grid-template-columns:${cols}"><div></div>` +
    days.map(d => `<div class="hd ${ymd(d) === todayS ? 'today' : ''}" data-day="${ymd(d)}">${DOW[(d.getDay() + 6) % 7]}<b>${d.getDate()}</b></div>`).join('') +
    `<div></div>` + days.map(d => `<div class="allday">${eventsOn(d).filter(e => e.allDay).map(e =>
      `<span class="pill" data-ev="${esc(e.id)}" style="background:${esc(color(e))}">${esc(e.title)}</span>`).join('')}</div>`).join('') +
    `</div></div>`;

  h += `<div class="tg" style="grid-template-columns:${cols}"><div class="hours">${Array.from({ length: 24 }, (_, i) => `<div class="hour">${pad(i)}</div>`).join('')}</div>`;
  const now = new Date();
  for (const d of days) {
    const ds = ymd(d);
    const evs = eventsOn(d).filter(e => !e.allDay).map(e => ({
      e,
      s: e.start.slice(0, 10) === ds ? minutesOf(e.start) : 0,
      f: e.end.slice(0, 10) === ds ? minutesOf(e.end) : 1440,
    })).map(x => ({ ...x, f: Math.max(x.f, x.s + 25) }));
    // Sijoita limittäiset tapahtumat rinnakkain
    const colsEnd = [];
    evs.forEach(x => {
      let c = colsEnd.findIndex(end => end <= x.s);
      if (c < 0) c = colsEnd.length;
      colsEnd[c] = x.f; x.c = c;
    });
    h += `<div class="col" data-day="${ds}" data-grid="1">` + '<div class="line"></div>'.repeat(24) +
      evs.map(x => `<div class="ev" data-ev="${esc(x.e.id)}" style="top:${x.s * 0.8}px;height:${(x.f - x.s) * 0.8}px;left:${x.c / colsEnd.length * 100}%;width:${100 / colsEnd.length}%;background:${esc(color(x.e))}">
        <b>${esc(x.e.title)}</b>${esc(x.e.start.slice(11, 16))}</div>`).join('') +
      (ds === todayS ? `<div class="now" style="top:${(now.getHours() * 60 + now.getMinutes()) * 0.8}px"></div>` : '') + '</div>';
  }
  $('#view').innerHTML = h + '</div>';
  if (!renderGrid.scrolled) { $('#view').scrollTop = 7 * 48 - 4; renderGrid.scrolled = true; }
}

function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
}

/* ---------- Tapahtumadialogi ---------- */
const dlg = $('#dlg');
const openDlg = html => { dlg.innerHTML = `<div class="dlg">${html}</div>`; if (!dlg.open) dlg.showModal(); };
const closeDlg = () => dlg.open && dlg.close();

const REMINDERS = [[null, 'Ei muistutusta'], [0, 'Alkaessa'], [10, '10 min ennen'], [30, '30 min ennen'], [60, '1 h ennen'], [1440, '1 vrk ennen']];

function openEvent(ev, defaults = {}) {
  if (!store.groups.length) return toast('Luo ensin ryhmä.');
  const isNew = !ev;
  const now = new Date();
  const base = defaults.date || now;
  const s = new Date(base.getFullYear(), base.getMonth(), base.getDate(), defaults.hour ?? (now.getHours() + 1) % 24, 0);
  const e = ev ? { ...ev, images: [...(ev.images || [])] } : defaults.draft ? { ...defaults.draft, images: [...defaults.draft.images] } : {
    groupId: store.groups.find(g => !hidden.has(g.id))?.id || store.groups[0].id,
    title: '', allDay: false, start: local(s), end: local(new Date(s.getTime() + 36e5)),
    reminder: null, notes: '', images: [],
  };
  let images = e.images;

  const draw = () => {
    $('#thumbs').innerHTML = images.map((src, i) =>
      `<div class="thumb"><img src="${src}" data-big="${i}" alt=""><button type="button" data-rm="${i}" aria-label="Poista kuva">×</button></div>`).join('');
  };
  const timeInputs = () => {
    const ad = $('#f-allday').checked;
    const t = ad ? 'date' : 'datetime-local';
    for (const id of ['f-start', 'f-end']) {
      const el = $('#' + id);
      const v = el.value;
      el.type = t;
      el.value = ad ? v.slice(0, 10) : (v.length === 10 ? v + (id === 'f-start' ? 'T09:00' : 'T10:00') : v);
    }
  };

  openDlg(`
    <h2>${isNew ? 'Uusi tapahtuma' : 'Muokkaa tapahtumaa'}</h2>
    <form id="evForm" autocomplete="off">
      <label>Otsikko</label>
      <input id="f-title" required value="${esc(e.title)}" placeholder="Mitä tapahtuu?">
      <label>Ryhmä</label>
      <select id="f-group">${store.groups.map(g => `<option value="${esc(g.id)}" ${g.id === e.groupId ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>
      <label class="check"><input type="checkbox" id="f-allday" ${e.allDay ? 'checked' : ''}> Koko päivän tapahtuma</label>
      <div class="two">
        <div><label>Alkaa</label><input id="f-start" type="${e.allDay ? 'date' : 'datetime-local'}" required value="${e.allDay ? e.start.slice(0, 10) : e.start}"></div>
        <div><label>Päättyy</label><input id="f-end" type="${e.allDay ? 'date' : 'datetime-local'}" required value="${e.allDay ? e.end.slice(0, 10) : e.end}"></div>
      </div>
      <label>Muistutus</label>
      <select id="f-rem">${REMINDERS.map(([v, l]) => `<option value="${v ?? ''}" ${v === e.reminder ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <label>Muistiinpanot</label>
      <textarea id="f-notes" placeholder="Lisätietoja…">${esc(e.notes)}</textarea>
      <label>Kuvat (enintään 4)</label>
      <input id="f-img" type="file" accept="image/*" multiple>
      <div class="thumbs" id="thumbs"></div>
      ${e.createdByName ? `<div class="meta">Lisännyt ${esc(e.createdByName)}</div>` : ''}
      <div class="err" id="f-err"></div>
      <div class="actions">
        ${isNew ? '' : '<button type="button" class="danger" id="f-del">Poista</button>'}
        <span class="sp"></span>
        <button type="button" id="f-cancel">Peruuta</button>
        <button type="submit" class="primary">Tallenna</button>
      </div>
    </form>`);
  draw();

  $('#f-allday').onchange = timeInputs;
  $('#f-start').onchange = () => {
    if ($('#f-end').value < $('#f-start').value) $('#f-end').value = $('#f-start').value;
  };
  $('#f-rem').onchange = () => { if ($('#f-rem').value !== '') askNotify(); };
  $('#f-cancel').onclick = closeDlg;
  $('#thumbs').onclick = ev2 => {
    const rm = ev2.target.dataset.rm, big = ev2.target.dataset.big;
    if (rm !== undefined) { images.splice(+rm, 1); draw(); }
    else if (big !== undefined) {
      const snap = { ...(ev || {}), ...collect() };   // säilytä lomakkeen sisältö kuvan katselun ajaksi
      openDlg(`<img class="big" src="${images[+big]}" alt=""><div class="actions"><button id="back">Takaisin</button></div>`);
      $('#back').onclick = () => openEvent(ev ? snap : null, ev ? {} : { date: new Date(snap.start), hour: new Date(snap.start).getHours(), draft: snap });
    }
  };
  $('#f-img').onchange = async ev2 => {
    for (const f of ev2.target.files) {
      if (images.length >= 4) { $('#f-err').textContent = 'Kuvia voi olla enintään 4.'; break; }
      try { images.push(await shrink(f)); } catch { $('#f-err').textContent = 'Kuvan lataus epäonnistui.'; }
    }
    ev2.target.value = ''; draw();
  };
  if (!isNew) $('#f-del').onclick = async () => {
    if (!confirm('Poistetaanko tapahtuma?')) return;
    try { await store.deleteEvent(ev); closeDlg(); } catch (er) { $('#f-err').textContent = er.message; }
  };

  const collect = () => {
    const ad = $('#f-allday').checked;
    const st = $('#f-start').value, en = $('#f-end').value;
    const r = $('#f-rem').value;
    return {
      groupId: $('#f-group').value, title: $('#f-title').value.trim(), allDay: ad,
      start: ad ? st + 'T00:00' : st, end: ad ? en + 'T23:59' : en,
      reminder: r === '' ? null : +r, notes: $('#f-notes').value, images,
    };
  };
  $('#evForm').onsubmit = async ev2 => {
    ev2.preventDefault();
    const data = collect();
    if (data.end < data.start) { $('#f-err').textContent = 'Päättymisaika on ennen alkamista.'; return; }
    try {
      await store.saveEvent({ ...(ev || {}), ...data });
      closeDlg();
    } catch (er) { $('#f-err').textContent = er.message || 'Tallennus epäonnistui.'; }
  };
}

// Pienennä kuva ja pakkaa JPEGiksi, jotta se mahtuu tietokantaan.
function shrink(file, max = 800, q = 0.7) {
  return new Promise((res, rej) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', q));
    };
    img.onerror = rej;
    img.src = url;
  });
}

/* ---------- Ryhmät ja asetukset ---------- */
function openMenu() {
  const cloud = store.mode === 'cloud';
  openDlg(`
    <h2>Ryhmät</h2>
    <ul class="glist">${store.groups.map(g => `
      <li><i style="background:${esc(g.color)}"></i>
        <div class="nm">${esc(g.name)}${g.code ? `<small>Liittymiskoodi: <b>${esc(g.code)}</b></small>` : ''}</div>
        ${g.code ? `<button data-share="${esc(g.code)}" data-name="${esc(g.name)}">Jaa</button>` : `<button class="danger" data-delg="${esc(g.id)}">Poista</button>`}
      </li>`).join('') || '<li>Ei ryhmiä.</li>'}</ul>

    <h2 style="margin-top:18px">Uusi ryhmä</h2>
    <form id="gForm">
      <input id="g-name" required placeholder="Esim. Perhe, Harrastukset, Työ">
      <div class="swatches">${COLORS.map((c, i) => `<label><input type="radio" name="gc" value="${c}" ${i === store.groups.length % COLORS.length ? 'checked' : ''}><span style="background:${c}"></span></label>`).join('')}</div>
      <div class="actions"><button class="primary" type="submit">Luo ryhmä</button></div>
    </form>

    ${cloud ? `<h2 style="margin-top:18px">Liity ryhmään</h2>
    <form id="jForm"><input id="j-code" required placeholder="Liittymiskoodi" autocapitalize="characters">
    <div class="actions"><button type="submit">Liity</button></div></form>` : `
    <p class="meta">Paikallinen tila: tiedot tallentuvat vain tähän laitteeseen. Ota jakaminen käyttöön lisäämällä Firebase-asetukset (README.md).</p>`}

    <div class="err" id="m-err"></div>
    <div class="actions">
      ${cloud ? `<span class="meta">${esc(store.user?.name || '')}</span><span class="sp"></span><button id="signout">Kirjaudu ulos</button>` : '<span class="sp"></span>'}
      <button id="m-close">Sulje</button>
    </div>`);
  const err = m => { $('#m-err').textContent = m; };
  $('#m-close').onclick = closeDlg;
  $('#gForm').onsubmit = async ev => {
    ev.preventDefault();
    try { await store.addGroup($('#g-name').value.trim(), dlg.querySelector('[name=gc]:checked').value); openMenu(); }
    catch (er) { err(er.message); }
  };
  if (cloud) {
    $('#jForm').onsubmit = async ev => {
      ev.preventDefault();
      try { await store.joinGroup($('#j-code').value); toast('Liityit ryhmään.'); closeDlg(); }
      catch (er) { err(er.message); }
    };
    $('#signout').onclick = async () => { closeDlg(); await store.signOut(); };
  }
  dlg.querySelectorAll('[data-share]').forEach(b => b.onclick = async () => {
    const link = `${location.origin}${location.pathname}?join=${encodeURIComponent(b.dataset.share)}`;
    const text = `Liity kalenteriryhmääni "${b.dataset.name}":\n${link}\n(Koodi: ${b.dataset.share})`;
    if (navigator.share) { try { await navigator.share({ text }); } catch {} }
    else { try { await navigator.clipboard.writeText(text); toast('Kutsu kopioitu leikepöydälle.'); } catch { err(text); } }
  });
  dlg.querySelectorAll('[data-delg]').forEach(b => b.onclick = async () => {
    if (!confirm('Poistetaanko ryhmä ja kaikki sen tapahtumat?')) return;
    try { await store.deleteGroup(groupById(b.dataset.delg)); openMenu(); } catch (er) { err(er.message); }
  });
}

/* ---------- Kirjautuminen ---------- */
function renderAuth() {
  const auth = $('#auth');
  auth.dataset.ready = '1';
  let signup = false;
  const draw = () => {
    auth.innerHTML = `<div class="card"><h1>Perhekalenteri</h1>
      ${pendingJoin() ? '<p class="meta" style="text-align:center">Sinut on kutsuttu ryhmään. Kirjaudu tai luo tunnus, niin liityt automaattisesti.</p>' : ''}
      <form id="aForm">
        ${signup ? '<label>Nimi</label><input id="a-name" required autocomplete="name">' : ''}
        <label>Sähköposti</label><input id="a-mail" type="email" required autocomplete="email">
        <label>Salasana${signup ? ' (väh. 6 merkkiä)' : ''}</label><input id="a-pw" type="password" required minlength="6" autocomplete="${signup ? 'new-password' : 'current-password'}">
        <div class="err" id="a-err"></div>
        <div class="actions"><button class="primary" style="flex:1">${signup ? 'Luo tunnus' : 'Kirjaudu'}</button></div>
      </form>
      <div class="actions"><button type="button" id="a-toggle" style="flex:1">${signup ? 'Minulla on jo tunnus' : 'Luo uusi tunnus'}</button></div></div>`;
    $('#a-toggle').onclick = () => { signup = !signup; draw(); };
    $('#aForm').onsubmit = async ev => {
      ev.preventDefault();
      try {
        if (signup) await store.signUp($('#a-mail').value, $('#a-pw').value, $('#a-name').value.trim());
        else await store.signIn($('#a-mail').value, $('#a-pw').value);
      } catch (er) {
        const m = { 'auth/invalid-credential': 'Väärä sähköposti tai salasana.', 'auth/email-already-in-use': 'Sähköposti on jo käytössä.', 'auth/weak-password': 'Salasana on liian lyhyt.' };
        $('#a-err').textContent = m[er.code] || er.message;
      }
    };
  };
  draw();
}

/* ---------- Muistutukset (toimivat, kun sovellus on auki) ---------- */
function askNotify() {
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
}
const fired = new Set(ls.get('cal.fired', []));
function checkReminders() {
  if (store.needsAuth) return;
  const now = Date.now();
  for (const e of store.events) {
    if (e.reminder == null || !groupById(e.groupId)) continue;
    const at = new Date(e.start).getTime() - e.reminder * 60000;
    const key = e.id + '@' + e.start + '@' + e.reminder;
    if (now >= at && now < at + 120000 && !fired.has(key)) {
      fired.add(key); ls.set('cal.fired', [...fired].slice(-200));
      const body = `${e.allDay ? 'Koko päivä' : e.start.slice(11, 16)}${e.notes ? ' – ' + e.notes.slice(0, 80) : ''}`;
      if ('Notification' in window && Notification.permission === 'granted') {
        try { new Notification(e.title, { body, icon: 'icon-192.png' }); } catch {}
      }
      toast(`⏰ ${e.title} – ${body}`);
    }
  }
}
setInterval(checkReminders, 20000);

/* ---------- Tapahtumat ---------- */
$('#prev').onclick = () => step(-1);
$('#next').onclick = () => step(1);
$('#today').onclick = () => { cursor = new Date(); render(); };
function step(dir) {
  if (view === 'month') cursor = new Date(cursor.getFullYear(), cursor.getMonth() + dir, 1);
  else cursor = addDays(cursor, dir * (view === 'week' ? 7 : 1));
  render();
}
$('#tabs').onclick = e => {
  const v = e.target.dataset.view; if (!v) return;
  view = v; ls.set('cal.view', v); renderGrid.scrolled = false; render();
};
$('#chips').onclick = e => {
  const b = e.target.closest('[data-g]'); if (!b) return;
  hidden.has(b.dataset.g) ? hidden.delete(b.dataset.g) : hidden.add(b.dataset.g);
  ls.set('cal.hidden', [...hidden]); render();
};
$('#menuBtn').onclick = openMenu;
$('#fab').onclick = () => openEvent(null, { date: cursor });
$('#view').onclick = e => {
  const evEl = e.target.closest('[data-ev]');
  if (evEl) { const ev = store.events.find(x => x.id === evEl.dataset.ev); if (ev) openEvent(ev); return; }
  const col = e.target.closest('[data-grid]');
  if (col) {
    const hour = Math.floor((e.clientY - col.getBoundingClientRect().top) / 48);
    openEvent(null, { date: new Date(col.dataset.day + 'T00:00'), hour: Math.max(0, Math.min(23, hour)) });
    return;
  }
  const d = e.target.closest('[data-day]');
  if (d) {
    cursor = new Date(d.dataset.day + 'T12:00');
    if (view === 'month') { view = 'day'; ls.set('cal.view', 'day'); renderGrid.scrolled = false; }
    else if (view === 'week') { view = 'day'; renderGrid.scrolled = false; }
    render();
  }
};
dlg.addEventListener('click', e => { if (e.target === dlg) closeDlg(); });

// Vaihda näkymää pyyhkäisemällä sivusuunnassa
let tx = null, ty = null;
$('#view').addEventListener('touchstart', e => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
$('#view').addEventListener('touchend', e => {
  if (tx === null) return;
  const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
  tx = null;
  if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) step(dx < 0 ? 1 : -1);
});

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

let lastErr = null;
await store.start(() => {
  if (store.needsAuth) closeDlg();
  render();
  if (store.error && store.error !== lastErr) toast('Virhe: ' + store.error);
  lastErr = store.error;
});
render();

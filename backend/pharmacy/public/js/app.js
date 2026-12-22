import { api, submitOfflineCapable, syncNow, onSyncChange, queueList, queueRemove, retryItem } from './api.js';
import { t, setLang, getLang, speechLang } from './i18n.js';

// ------------------------------------------------------------------ helpers
const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dt = (s) => (s ? new Date(s).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '');
const dOnly = (s) => (s ? new Date(s).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : '');
const STATUS_CLS = { SENT: 'info', ACCEPTED: 'info', READY: '', DELIVERED: '', REJECTED: 'bad', CANCELLED: 'grey', ACTIVE: '', FULFILLED: 'grey', EXPIRED: 'bad', PENDING: 'warn', VERIFIED: '', GRANTED: '', REVOKED: 'grey', REQUESTED: 'warn', DENIED: 'bad', PAID: '', UNPAID: 'warn', PARTIAL: 'warn', NOT_APPLICABLE: 'grey', PREPARED: 'warn', SUBMITTED: 'info', PENDING_INTEGRATION: 'warn' };
const chip = (s) => `<span class="chip ${STATUS_CLS[s] ?? 'grey'}">${esc(t(s))}</span>`;
function toast(msg, kind = '') { const d = document.createElement('div'); d.className = kind; d.textContent = msg; $('#toast').append(d); setTimeout(() => d.remove(), 5000); }
function table(cols, rows) {
  if (!rows.length) return `<div class="tbl-wrap"><div class="empty">${t('noRecords')}</div></div>`;
  return `<div class="tbl-wrap"><table><thead><tr>${cols.map((c) => `<th class="${c.num ? 'num' : ''}">${esc(c.h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${cols.map((c) => `<td class="${c.num ? 'num' : ''}">${c.html ? c.html(r) : esc(c.v(r))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
const stat = (label, value, cls = '') => `<div class="stat ${cls}"><div class="l">${esc(label)}</div><div class="v">${esc(value)}</div></div>`;
function bars(rows, label, value, fmt = (v) => v) {
  const max = Math.max(1, ...rows.map(value));
  return `<div class="bars" role="img" aria-label="bar chart">${rows.map((r) => `<div class="bar"><span>${esc(label(r))}</span><div class="track"><div class="fill" style="width:${(value(r) / max) * 100}%"></div></div><b class="num">${esc(fmt(value(r)))}</b></div>`).join('') || `<div class="empty">${t('noRecords')}</div>`}</div>`;
}
function modal(html) { $('#modal-body').innerHTML = html; $('#modal').showModal(); }
function closeModal() { $('#modal').close(); }
$('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal(); });
const formData = (form) => Object.fromEntries([...new FormData(form).entries()].map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== undefined && v !== null));
async function guard(fn, okMsg) {
  try { const r = await fn(); if (r?.queued) toast('Saved offline. It will sync automatically when you are back online.', 'ok'); else if (okMsg) toast(okMsg, 'ok'); return r; }
  catch (e) {
    if (e.status === 401) { state.user = null; render(); }
    const extra = e.details?.shortages ? ` (${e.details.shortages.map((s) => `${s.medicine}: ${s.available}/${s.required}`).join(', ')})` : '';
    toast(e.message + extra, 'err'); throw e;
  }
}

// --------------------------------------------------------------- read aloud
function speak(text) {
  if (!('speechSynthesis' in window)) return toast('Read-aloud is not supported in this browser', 'err');
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/\s+/g, ' ').slice(0, 4000));
  u.lang = speechLang(); u.rate = 0.95;
  speechSynthesis.speak(u);
}

// -------------------------------------------------------------------- state
const state = { user: null, route: '', demo: null, syncItems: [] };
const NAV = {
  citizen: [['home', '🏠'], ['profile', '🪪'], ['prescriptions', '📄'], ['pharmacies', '🏥'], ['orders', '🚚'], ['bills', '🧾'], ['reminders', '⏰'], ['consents', '🔐']],
  doctor: [['home', '🏠'], ['patients', '🧑‍⚕️'], ['newRx', '✍️'], ['prescriptions', '📄']],
  pharmacist: [['home', '🏠'], ['orders', '📥'], ['inventory', '📦'], ['medicines', '💊'], ['purchaseOrders', '🛒'], ['billing', '🧾'], ['reports', '📊']],
  officer: [['overview', '🏠'], ['performance', '🏥'], ['availability', '💊'], ['shortages', '⚠️'], ['fulfilment', '📈'], ['schemes', '🎯'], ['downloads', '⬇️']],
};
const ROLE_LABEL = { citizen: 'Citizen', doctor: 'Doctor', pharmacist: 'Pharmacist', officer: 'District Officer' };

// -------------------------------------------------------------------- login
async function renderLogin(mode = 'citizen') {
  if (!state.demo) state.demo = await api('/meta/demo-accounts').catch(() => ({ accounts: [] }));
  const demo = state.demo;
  $('#app').innerHTML = `
  <div class="login">
    <section class="hero">
      <div class="row"><img src="/icons/icon.svg" width="54" height="54" alt=""><div><small style="letter-spacing:3px">BHARAT HIE</small></div></div>
      <h1>${t('appName')}</h1>
      <p style="font-size:18px;opacity:.9">Prescriptions, medicine orders, inventory, billing and district monitoring — for citizens, doctors, pharmacists and district officers.</p>
      <div class="row" style="margin-top:16px">
        <select id="lang" aria-label="Language" style="width:auto"><option value="en">English</option><option value="hi">हिन्दी</option><option value="mr">मराठी</option></select>
      </div>
    </section>
    <section class="panel"><div class="box">
      <div class="tabs" role="tablist">
        <button role="tab" data-mode="citizen" class="${mode === 'citizen' ? 'active' : ''}">${t('citizenLogin')}</button>
        <button role="tab" data-mode="staff" class="${mode === 'staff' ? 'active' : ''}">${t('staffLogin')}</button>
      </div>
      <form id="step1">
        <div class="field"><label for="mobile">${t('mobile')}</label><input id="mobile" name="mobile" inputmode="numeric" maxlength="10" pattern="[6-9][0-9]{9}" required autocomplete="tel"></div>
        ${mode === 'staff' ? `<div class="field"><label for="password">${t('password')}</label><input id="password" name="password" type="password" required autocomplete="current-password"></div>` : ''}
        <button class="primary" style="width:100%">${t('getOtp')}</button>
      </form>
      <form id="step2" hidden>
        <p class="muted small" id="otpInfo"></p>
        <div class="field"><label for="otp">${t('otp')}</label><input id="otp" name="otp" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" required autocomplete="one-time-code"></div>
        <div class="field" id="nameField" hidden><label for="fullName">${t('fullName')}</label><input id="fullName" name="fullName"></div>
        <button class="primary" style="width:100%">${t('verify')}</button>
      </form>
      ${demo.demoMode ? `<div class="demo"><b>Demo accounts</b> — staff password <code>${esc(demo.staffPassword)}</code>; OTP appears on screen.
        <table><tbody>${demo.accounts.map((a) => `<tr><td>${esc(a.role)}</td><td>${esc(a.full_name)}</td><td><a href="#" data-fill="${esc(a.mobile)}" data-role="${esc(a.role)}">${esc(a.mobile)}</a></td><td>${esc(a.district || '')}</td></tr>`).join('')}</tbody></table></div>` : ''}
    </div></section>
  </div>`;
  $('#lang').value = getLang();
  $('#lang').onchange = (e) => { setLang(e.target.value); renderLogin(mode); };
  document.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => renderLogin(b.dataset.mode); });
  document.querySelectorAll('[data-fill]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); const m = a.dataset.role === 'citizen' ? 'citizen' : 'staff'; if (m !== mode) { renderLogin(m).then(() => { $('#mobile').value = a.dataset.fill; if ($('#password')) $('#password').value = demo.staffPassword; }); } else { $('#mobile').value = a.dataset.fill; if ($('#password')) $('#password').value = demo.staffPassword; } }; });
  let ticket = null;
  $('#step1').onsubmit = async (e) => {
    e.preventDefault();
    const f = formData(e.target);
    const r = await guard(() => (mode === 'citizen' ? api('/auth/citizen/request-otp', { method: 'POST', body: { mobile: f.mobile } }) : api('/auth/staff/login', { method: 'POST', body: f })));
    ticket = r.ticket;
    $('#step1').hidden = true; $('#step2').hidden = false;
    $('#otpInfo').textContent = `OTP sent to XXXXXX${f.mobile.slice(-4)}. Valid for ${Math.round(r.expiresInSeconds / 60)} minutes.` + (r.devOtp ? ` [Demo OTP: ${r.devOtp}]` : '');
    if (r.devOtp) $('#otp').value = r.devOtp;
    if (r.newUser) $('#nameField').hidden = false;
    $('#step2').dataset.mobile = f.mobile;
    $('#otp').focus();
  };
  $('#step2').onsubmit = async (e) => {
    e.preventDefault();
    const f = formData(e.target);
    const r = await guard(() => (mode === 'citizen'
      ? api('/auth/citizen/verify-otp', { method: 'POST', body: clean({ mobile: e.target.dataset.mobile, otp: f.otp, fullName: f.fullName }) })
      : api('/auth/staff/verify-otp', { method: 'POST', body: { ticket, otp: f.otp } })));
    state.user = r.user; location.hash = ''; render();
  };
}

// -------------------------------------------------------------------- shell
function renderShell() {
  const u = state.user;
  const nav = NAV[u.role];
  const route = nav.some(([k]) => k === state.route) ? state.route : nav[0][0];
  state.route = route;
  const pending = state.syncItems.length;
  $('#app').innerHTML = `
  <div class="shell">
    <aside class="sidebar" id="sidebar" aria-label="Main navigation">
      <div class="brand"><img src="/icons/icon.svg" alt=""><div><small>BHARAT HIE</small><b>${t('appName')}</b></div></div>
      <nav class="nav">${nav.map(([k, i]) => `<a href="#${k}" class="${k === route ? 'active' : ''}"><span class="ico" aria-hidden="true">${i}</span>${t(k)}</a>`).join('')}</nav>
      <div style="margin-top:24px;padding:10px;font-size:13px;opacity:.85">${esc(u.name)}<br>${esc(ROLE_LABEL[u.role])}</div>
    </aside>
    <div>
      <header class="topbar">
        <button class="menu-btn sm" id="menuBtn" aria-label="Menu">☰</button>
        <h1 id="pageTitle">${t(route)}</h1>
        <button class="sm" id="syncBtn" title="${t('sync')}">${navigator.onLine ? '🟢 ' + t('online') : '🔴 ' + t('offline')}${pending ? ` · ${pending} ${t('pendingSync')}` : ''}</button>
        <button class="sm" id="notifBtn" aria-label="${t('notifications')}">🔔</button>
        <button class="sm" id="readBtn" aria-label="${t('readAloud')}">🔊 ${t('readAloud')}</button>
        <select id="lang" aria-label="Language"><option value="en">EN</option><option value="hi">हिन्दी</option><option value="mr">मराठी</option></select>
        <button class="sm" id="logoutBtn">${t('logout')}</button>
      </header>
      <main id="main" tabindex="-1"><div class="notice info small">${t('demoNote')}</div><div id="view"><p class="muted">Loading…</p></div></main>
    </div>
  </div>`;
  $('#lang').value = getLang();
  $('#lang').onchange = (e) => { setLang(e.target.value); renderShell(); };
  $('#menuBtn').onclick = () => $('#sidebar').classList.toggle('open');
  $('#logoutBtn').onclick = async () => { await api('/auth/logout', { method: 'POST' }).catch(() => {}); state.user = null; render(); };
  $('#readBtn').onclick = () => { if (speechSynthesis.speaking) speechSynthesis.cancel(); else speak($('#pageTitle').textContent + '. ' + $('#view').innerText); };
  $('#syncBtn').onclick = showSync;
  $('#notifBtn').onclick = showNotifications;
  const view = VIEWS[u.role][route];
  Promise.resolve(view($('#view'))).catch((e) => { $('#view').innerHTML = `<div class="card">${esc(e.message)}</div>`; if (e.status === 401) { state.user = null; render(); } });
}

async function showSync() {
  const items = await queueList();
  modal(`<div class="modal-head"><h2>${t('sync')}</h2><button data-close class="sm">${t('close')}</button></div>
    <p>${navigator.onLine ? '🟢 ' + t('online') : '🔴 ' + t('offline')}. ${items.length ? '' : t('synced')}</p>
    ${table([{ h: 'Form', v: (r) => r.label }, { h: 'Saved', v: (r) => dt(r.createdAt) }, { h: t('status'), html: (r) => `<span class="chip ${r.status === 'pending' ? 'warn' : 'bad'}">${esc(r.status)}</span> <span class="small">${esc(r.error || '')}</span>` },
      { h: '', html: (r) => `<button class="sm" data-retry="${r.id}">Retry</button> <button class="sm danger" data-del="${r.id}">Discard</button>` }], items)}
    <div class="row" style="margin-top:12px"><button class="primary" id="syncNow">Sync now</button></div>`);
  $('#syncNow').onclick = async () => { await syncNow(); showSync(); };
  document.querySelectorAll('[data-retry]').forEach((b) => { b.onclick = async () => { await retryItem(b.dataset.retry); showSync(); }; });
  document.querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => { if (confirm('Discard this unsynced form permanently? It has NOT reached the server.')) { await queueRemove(b.dataset.del); showSync(); } }; });
}
async function showNotifications() {
  const rows = await api('/notifications');
  modal(`<div class="modal-head"><h2>${t('notifications')}</h2><button data-close class="sm">${t('close')}</button></div>
    ${rows.length ? `<ul class="timeline">${rows.map((n) => `<li><div>${esc(n.body)}</div><div class="small muted">${dt(n.created_at)}</div></li>`).join('')}</ul>` : `<p class="muted">${t('noRecords')}</p>`}`);
  api('/notifications/read-all', { method: 'POST' }).catch(() => {});
}

// --------------------------------------------------------- shared components
const STEPS = ['SENT', 'ACCEPTED', 'READY', 'DELIVERED'];
function stepper(status) {
  if (['REJECTED', 'CANCELLED'].includes(status)) return `<div class="steps"><span class="done" style="background:var(--red)">${esc(t(status))}</span></div>`;
  const idx = STEPS.indexOf(status);
  return `<div class="steps">${STEPS.map((s, i) => `<span class="${i <= idx ? 'done' : ''}">${esc(t(s))}</span>`).join('')}</div>`;
}
async function orderDetail(id, after) {
  const o = await api(`/orders/${id}`);
  const role = state.user.role;
  const act = [];
  if (role === 'pharmacist') {
    if (o.status === 'SENT') act.push(`<button class="primary" data-st="ACCEPTED">${t('accept')}</button>`, `<button class="danger" data-st="REJECTED">${t('reject')}</button>`);
    if (o.status === 'ACCEPTED') act.push(`<button class="primary" data-st="READY">${t('ready')}</button>`, `<button class="danger" data-st="REJECTED">${t('reject')}</button>`);
    if (o.status === 'READY') act.push(`<button class="primary" data-st="DELIVERED">${t('deliver')}</button>`, `<button data-st="CANCELLED">${t('cancel')}</button>`);
    if (o.rx_source === 'UPLOAD' && o.verification_status === 'PENDING' && ['SENT', 'ACCEPTED'].includes(o.status)) act.unshift(`<button data-verify="${o.prescription_id}">Verify uploaded Rx</button>`);
  } else if (['SENT', 'ACCEPTED'].includes(o.status) && (role === 'citizen' || role === 'doctor')) act.push(`<button class="danger" data-st="CANCELLED">${t('cancel')} order</button>`);
  modal(`<div class="modal-head"><h2>${esc(o.order_number)}</h2><button data-close class="sm">${t('close')}</button></div>
    ${stepper(o.status)}
    <div class="grid2"><div><b>${t('patient')}:</b> ${esc(o.patient_name)}<br><b>${t('pharmacy')}:</b> ${esc(o.pharmacy_name)}<br><span class="small muted">${esc(o.pharmacy_address || '')}</span></div>
    <div><b>Rx:</b> ${esc(o.rx_number)} (${esc(o.rx_source)}) ${chip(o.verification_status)}<br><b>Valid until:</b> ${dOnly(o.valid_until)}<br>${o.rejection_reason ? `<b>${t('reason')}:</b> ${esc(o.rejection_reason)}` : ''}${o.cancellation_reason ? `<b>${t('reason')}:</b> ${esc(o.cancellation_reason)}` : ''}</div></div>
    ${role === 'pharmacist' && o.consentActive === false ? '<div class="notice">Patient consent for this pharmacy is missing or revoked. You cannot process this order.</div>' : ''}
    <h3>${t('medicine')}</h3>
    ${table([{ h: t('medicine'), v: (r) => r.medicine_name }, { h: 'Sch.', html: (r) => r.schedule ? `<span class="chip ${['H1', 'X'].includes(r.schedule) ? 'bad' : r.schedule === 'OTC' ? 'grey' : 'warn'}">${esc(r.schedule)}</span>` : '<span class="chip warn">unmapped</span>' },
      { h: t('dosage'), v: (r) => `${r.dosage} · ${r.frequency} · ${r.duration_days}d` }, { h: t('quantity'), v: (r) => r.quantity, num: true },
      ...(role === 'pharmacist' ? [{ h: 'In stock', html: (r) => (r.medicine_id ? `<span class="chip ${o.availability?.[r.medicine_id] >= r.quantity ? '' : 'bad'}">${o.availability?.[r.medicine_id] ?? 0}</span>` : '—') }] : [])], o.items)}
    ${o.dispensed.length ? `<h3>Dispensed (FEFO)</h3>${table([{ h: t('medicine'), v: (r) => r.medicine }, { h: t('batch'), v: (r) => r.batch_number }, { h: t('expiry'), v: (r) => dOnly(r.expiry_date) }, { h: t('quantity'), v: (r) => r.quantity + (r.returned ? ' (returned)' : ''), num: true }], o.dispensed)}` : ''}
    <h3>History</h3><ul class="timeline">${o.history.map((h) => `<li><b>${esc(t(h.to_status))}</b> <span class="small muted">${dt(h.created_at)} · ${esc(h.changed_by_name || h.actor_role)}</span>${h.reason ? `<div class="small">${esc(h.reason)}</div>` : ''}</li>`).join('')}</ul>
    <div class="row" style="margin-top:12px">${act.join('')}</div>`);
  document.querySelectorAll('[data-st]').forEach((b) => {
    b.onclick = async () => {
      const st = b.dataset.st;
      let reason;
      if (['REJECTED', 'CANCELLED'].includes(st)) { reason = prompt(`${t('reason')}:`); if (!reason) return; }
      b.disabled = true;
      try {
        const r = await guard(() => api(`/orders/${id}/status`, { method: 'POST', body: clean({ status: st, reason, version: o.version }) }), `${o.order_number}: ${t(st)}`);
        if (r.dispensed) toast(`FEFO: ${r.dispensed.map((d) => `${d.medicine} ${d.quantity} from ${d.batchNumber}`).join('; ')}`, 'ok');
        await orderDetail(id, after); after?.();
      } catch { b.disabled = false; }
    };
  });
  document.querySelectorAll('[data-verify]').forEach((b) => { b.onclick = () => verifyRxModal(b.dataset.verify, () => orderDetail(id, after)); });
}

async function medicineOptions(selected = '') {
  if (!state.meds) state.meds = await api('/meta/medicines');
  return `<option value="">Select medicine…</option>${state.meds.map((m) => `<option value="${m.id}" ${m.id === selected ? 'selected' : ''}>${esc(m.name)} ${esc(m.strength || '')} [${esc(m.schedule)}]</option>`).join('')}`;
}
function itemRow(opts) {
  return `<div class="items-row"><div><label>${t('medicine')}</label><select name="medicineId" required>${opts}</select></div>
    <div><label>${t('dosage')}</label><input name="dosage" value="1 tablet" required></div>
    <div><label>${t('frequency')}</label><input name="frequency" value="1-0-1" required></div>
    <div><label>${t('duration')}</label><input name="durationDays" type="number" min="1" max="365" value="5" required></div>
    <div><label>${t('quantity')}</label><input name="quantity" type="number" min="1" value="10" required></div>
    <button type="button" class="sm" data-rm aria-label="Remove">✕</button></div>`;
}
function readItems(container) {
  return [...container.querySelectorAll('.items-row')].map((row) => {
    const g = (n) => row.querySelector(`[name="${n}"]`).value.trim();
    const sel = row.querySelector('[name="medicineId"]');
    return { medicineId: g('medicineId'), medicineName: sel.options[sel.selectedIndex].text.replace(/\s*\[.*\]$/, ''), dosage: g('dosage'), frequency: g('frequency'), durationDays: Number(g('durationDays')), quantity: Number(g('quantity')) };
  });
}
async function itemsEditor(container) {
  const opts = await medicineOptions();
  container.innerHTML = `<div id="items">${itemRow(opts)}</div><button type="button" class="sm" id="addItem">+ Add medicine</button>`;
  $('#addItem', container).onclick = () => $('#items', container).insertAdjacentHTML('beforeend', itemRow(opts));
  container.addEventListener('click', (e) => { if (e.target.matches('[data-rm]') && container.querySelectorAll('.items-row').length > 1) e.target.closest('.items-row').remove(); });
}
async function verifyRxModal(rxId, after) {
  modal(`<div class="modal-head"><h2>Verify uploaded prescription</h2><button data-close class="sm">${t('close')}</button></div>
    <p class="small muted">Read the uploaded prescription and enter the medicines exactly as prescribed. Schedule H/H1/X rules apply at dispensing.</p>
    <iframe src="/api/prescriptions/${rxId}/file" style="width:100%;height:320px;border:1px solid var(--line);border-radius:10px" title="Prescription file"></iframe>
    <form id="vf"><div id="ie"></div><div class="field"><label>Note</label><input name="note"></div>
    <div class="row"><button class="primary">Mark verified</button><button type="button" class="danger" id="vrej">Reject prescription</button></div></form>`);
  await itemsEditor($('#ie'));
  $('#vf').onsubmit = async (e) => { e.preventDefault(); await guard(() => api(`/prescriptions/${rxId}/verify`, { method: 'POST', body: clean({ decision: 'VERIFIED', note: formData(e.target).note, items: readItems($('#ie')) }) }), 'Prescription verified'); after?.(); };
  $('#vrej').onclick = async () => { const note = prompt('Rejection note:'); if (!note) return; await guard(() => api(`/prescriptions/${rxId}/verify`, { method: 'POST', body: { decision: 'REJECTED', note } }), 'Prescription rejected'); after?.(); };
}
async function rxDetail(id) {
  const rx = await api(`/prescriptions/${id}`);
  modal(`<div class="modal-head"><h2>${esc(rx.rx_number)}</h2><button data-close class="sm">${t('close')}</button></div>
    <p>${chip(rx.status)} ${chip(rx.verification_status)} <span class="chip grey">${esc(rx.source)}</span></p>
    <p><b>${t('patient')}:</b> ${esc(rx.patient_name)} ${rx.allergies ? `<span class="chip bad">Allergy: ${esc(rx.allergies)}</span>` : ''}<br>
    <b>${t('doctor')}:</b> ${esc(rx.doctor_name || '—')} ${rx.doctor_name ? (rx.doctor_verified ? '<span class="chip">HPR verified</span>' : '<span class="chip warn">HPR not verified</span>') : ''}<br>
    <b>Diagnosis:</b> ${esc(rx.diagnosis || '—')}<br><b>Issued:</b> ${dOnly(rx.issued_on)} · <b>Valid until:</b> ${dOnly(rx.valid_until)}</p>
    ${table([{ h: t('medicine'), v: (r) => r.medicine_name }, { h: 'Sch.', v: (r) => r.schedule || '' }, { h: t('dosage'), v: (r) => r.dosage }, { h: t('frequency'), v: (r) => r.frequency }, { h: t('duration'), v: (r) => r.duration_days, num: true }, { h: t('quantity'), v: (r) => r.quantity, num: true }], rx.items)}
    ${rx.file_id ? `<p><a href="/api/prescriptions/${rx.id}/file" target="_blank" rel="noopener">Open uploaded file</a></p>` : ''}`);
}

// ==================================================================== CITIZEN
const citizen = {
  async home(el) {
    const [d, orders] = await Promise.all([api('/dashboard'), api('/orders')]);
    el.innerHTML = `<h2>${t('welcome')}, ${esc(state.user.name)}</h2>
      <div class="stats">${stat(t('prescriptions'), d.active_prescriptions)}${stat(t('orders'), d.open_orders)}${stat(t('DELIVERED'), d.delivered_orders)}${stat(t('reminders'), d.upcoming_refills, d.upcoming_refills ? 'warn' : '')}${stat(t('consents') + ' ' + t('PENDING'), d.pending_consents, d.pending_consents ? 'warn' : '')}${stat('Amount due', money(d.amount_due))}</div>
      <div class="card"><h3>${t('orders')}</h3>${orders.slice(0, 5).map((o) => `<div style="margin-bottom:10px"><b>${esc(o.order_number)}</b> · ${esc(o.pharmacy_name)} <button class="sm" data-o="${o.id}">${t('track')}</button>${stepper(o.status)}</div>`).join('') || `<p class="muted">${t('noRecords')}</p>`}</div>`;
    el.querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => orderDetail(b.dataset.o, () => citizen.home(el)); });
  },
  async profile(el) {
    const [p, districts] = await Promise.all([api('/patients/me'), api('/meta/districts')]);
    el.innerHTML = `<div class="grid2"><div class="card"><h3>ABHA</h3>
      ${p.abha_verified ? `<p><span class="chip">ABHA linked</span> <b>${esc(p.abha_number_masked)}</b><br>${esc(p.abha_address || '')}<br><span class="small muted">Verified ${dt(p.abha_verified_at)} (mock ABDM adapter)</span></p>` : '<p class="notice">No ABHA linked yet.</p>'}
      <form id="abha"><div class="field"><label>ABHA number (14 digits)</label><input name="abhaNumber" placeholder="XX-XXXX-XXXX-XXXX" required></div>
      <div class="field"><label>ABHA address (optional)</label><input name="abhaAddress" placeholder="name@abdm"></div><button class="primary">Verify & link ABHA</button></form>
      <p class="small muted">ABDM verification is a mock until sandbox credentials are configured.</p></div>
      <div class="card"><h3>${t('profile')}</h3><form id="pf">
      <div class="form-grid"><div class="field"><label>Name</label><input name="fullName" value="${esc(p.full_name)}"></div>
      <div class="field"><label>Gender</label><select name="gender">${['', 'M', 'F', 'O', 'U'].map((g) => `<option ${p.gender === g ? 'selected' : ''}>${g}</option>`).join('')}</select></div>
      <div class="field"><label>Date of birth</label><input type="date" name="dateOfBirth" value="${esc(p.date_of_birth || '')}"></div>
      <div class="field"><label>District</label><select name="districtId"><option value=""></option>${districts.map((d) => `<option value="${d.id}" ${p.district_id === d.id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></div></div>
      <div class="field"><label>Address</label><input name="address" value="${esc(p.address || '')}"></div>
      <div class="field"><label>Allergies</label><input name="allergies" value="${esc(p.allergies || '')}"></div>
      <div class="field"><label>PM-JAY beneficiary ID</label><input name="pmjayBeneficiaryId" value="${esc(p.pmjay_beneficiary_id || '')}"></div>
      <button class="primary">${t('save')}</button></form></div></div>`;
    $('#abha').onsubmit = async (e) => { e.preventDefault(); await guard(() => api('/patients/me/abha', { method: 'POST', body: clean(formData(e.target)) }), 'ABHA linked'); citizen.profile(el); };
    $('#pf').onsubmit = async (e) => { e.preventDefault(); const f = clean(formData(e.target)); if (f.districtId) f.districtId = Number(f.districtId); await guard(() => api('/patients/me', { method: 'PATCH', body: f }), 'Saved'); };
  },
  async prescriptions(el) {
    const rows = await api('/prescriptions');
    el.innerHTML = `<div class="card"><h3>${t('uploadRx')}</h3><form id="up" class="form-grid">
      <div class="field"><label>File (PDF / JPG / PNG, max 5 MB)</label><input type="file" name="file" accept="application/pdf,image/jpeg,image/png" required></div>
      <div class="field"><label>${t('doctor')}</label><input name="doctorName"></div><div class="field"><label>Issued on</label><input type="date" name="issuedOn"></div>
      <div class="field" style="align-self:end"><button class="primary">${t('uploadRx')}</button></div></form><p class="small muted">Works offline: the upload is saved on this device and synced when you are online.</p></div>
      ${table([{ h: 'Rx', v: (r) => r.rx_number }, { h: t('doctor'), v: (r) => r.doctor_name || '(uploaded)' }, { h: t('date'), v: (r) => dOnly(r.issued_on) },
        { h: t('status'), html: (r) => `${chip(r.status)} ${r.source === 'UPLOAD' ? chip(r.verification_status) : ''}` },
        { h: t('orders'), html: (r) => (r.latest_order ? `${esc(r.latest_order.pharmacy)} ${chip(r.latest_order.status)}` : '—') },
        { h: '', html: (r) => `<button class="sm" data-v="${r.id}">${t('view')}</button> ${r.status === 'ACTIVE' && (!r.latest_order || ['REJECTED', 'CANCELLED'].includes(r.latest_order.status)) ? `<button class="sm primary" data-send="${r.id}">${t('sendToPharmacy')}</button>` : ''}` }], rows)}`;
    $('#up').onsubmit = async (e) => {
      e.preventDefault();
      const f = formData(e.target); const file = f.file;
      if (file.size > 5 * 1024 * 1024) return toast('File exceeds 5 MB', 'err');
      const dataBase64 = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(file); });
      await guard(() => submitOfflineCapable('/prescriptions/upload', clean({ fileName: file.name, mimeType: file.type, dataBase64, doctorName: f.doctorName, issuedOn: f.issuedOn, clientRef: crypto.randomUUID() }), 'Prescription upload'), 'Prescription uploaded');
      citizen.prescriptions(el);
    };
    el.querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => rxDetail(b.dataset.v); });
    el.querySelectorAll('[data-send]').forEach((b) => { b.onclick = () => sendToPharmacyModal(b.dataset.send, () => citizen.prescriptions(el)); });
  },
  async pharmacies(el) {
    const districts = await api('/meta/districts');
    el.innerHTML = `<div class="toolbar"><input id="q" placeholder="${t('search')} (name / PIN code)"><select id="dist"><option value="">${t('all')}</option>${districts.map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select></div><div id="list"></div>`;
    const load = async () => {
      const rows = await api(`/meta/pharmacies?${new URLSearchParams(clean({ q: $('#q').value, district: $('#dist').value }))}`);
      $('#list').innerHTML = table([{ h: t('pharmacy'), html: (r) => `<b>${esc(r.name)}</b><div class="small muted">${esc(r.address)} ${esc(r.pincode || '')}</div>` }, { h: 'District', v: (r) => r.district },
        { h: 'Type', html: (r) => `<span class="chip grey">${esc(r.ownership)}</span> ${r.accepts_pmjay ? '<span class="chip">PM-JAY</span>' : ''} ${r.hfr_verified ? '<span class="chip">HFR ✓</span>' : ''}` }, { h: 'Phone', v: (r) => r.phone || '' }], rows);
    };
    $('#q').oninput = load; $('#dist').onchange = load; load();
  },
  async orders(el) {
    const rows = await api('/orders');
    el.innerHTML = table([{ h: 'Order', v: (r) => r.order_number }, { h: t('pharmacy'), v: (r) => r.pharmacy_name }, { h: t('date'), v: (r) => dt(r.created_at) }, { h: t('status'), html: (r) => chip(r.status) }, { h: '', html: (r) => `<button class="sm" data-o="${r.id}">${t('track')}</button>` }], rows);
    el.querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => orderDetail(b.dataset.o, () => citizen.orders(el)); });
  },
  async bills(el) {
    const rows = await api('/bills');
    el.innerHTML = table([{ h: 'Invoice', v: (r) => r.invoice_number }, { h: t('pharmacy'), v: (r) => r.pharmacy_name }, { h: t('date'), v: (r) => dOnly(r.created_at) }, { h: 'Scheme', v: (r) => r.scheme }, { h: t('total'), v: (r) => money(r.total_amount), num: true }, { h: 'Payable', v: (r) => money(r.amount_payable), num: true }, { h: 'Payment', html: (r) => chip(r.payment_status) }, { h: '', html: (r) => `<a href="/api/bills/${r.id}/pdf" target="_blank" rel="noopener">${t('downloadPdf')}</a>` }], rows);
  },
  async reminders(el) {
    const rows = await api('/reminders');
    el.innerHTML = `<p class="muted">Refill reminders are created when an order is delivered and sent by SMS a few days before your medicine runs out.</p>${table([{ h: t('medicine'), v: (r) => r.medicine_name }, { h: t('dosage'), v: (r) => `${r.dosage} · ${r.frequency}` }, { h: 'Remind on', v: (r) => dOnly(r.remind_on) }, { h: 'Refills left', v: (r) => r.refills_remaining, num: true }, { h: t('pharmacy'), v: (r) => r.pharmacy }, { h: '', html: (r) => `<button class="sm" data-d="${r.id}">Dismiss</button>` }], rows)}`;
    el.querySelectorAll('[data-d]').forEach((b) => { b.onclick = async () => { await guard(() => api(`/reminders/${b.dataset.d}/dismiss`, { method: 'POST' })); citizen.reminders(el); }; });
  },
  async consents(el) {
    const rows = await api('/consents');
    el.innerHTML = `<div class="card"><h3>Share dispensing records with Shared Health Record</h3><p class="small muted">Allow your dispensed-medicine records to be sent to the Bharat HIE Shared Health Record. You can revoke any time.</p><button class="primary" id="shr">Grant SHR sharing</button></div>
      ${table([{ h: 'Granted to', v: (r) => r.grantee_name }, { h: 'Type', v: (r) => r.grantee_type }, { h: 'Purpose', v: (r) => r.purpose }, { h: t('status'), html: (r) => chip(r.status) }, { h: 'Expires', v: (r) => dOnly(r.expires_at) },
        { h: '', html: (r) => (r.status === 'GRANTED' ? `<button class="sm danger" data-a="revoke" data-id="${r.id}">Revoke</button>` : r.status === 'REQUESTED' ? `<button class="sm primary" data-a="approve" data-id="${r.id}">Approve</button> <button class="sm" data-a="deny" data-id="${r.id}">Deny</button>` : '') }], rows)}`;
    $('#shr').onclick = async () => { await guard(() => api('/consents', { method: 'POST', body: { granteeType: 'SHR', purpose: 'SHR_SHARE' } }), 'Consent granted'); citizen.consents(el); };
    el.querySelectorAll('[data-a]').forEach((b) => { b.onclick = async () => { await guard(() => api(`/consents/${b.dataset.id}/${b.dataset.a}`, { method: 'POST' }), 'Updated'); citizen.consents(el); }; });
  },
};
async function sendToPharmacyModal(rxId, after, doctorMode = false) {
  const ph = await api('/meta/pharmacies');
  modal(`<div class="modal-head"><h2>${t('sendToPharmacy')}</h2><button data-close class="sm">${t('close')}</button></div>
    <form id="sf"><div class="field"><label>${t('pharmacy')}</label><select name="pharmacyId" required><option value="">Select…</option>${ph.map((p) => `<option value="${p.id}">${esc(p.name)} — ${esc(p.district)}</option>`).join('')}</select></div>
    <div class="field"><label>Delivery</label><select name="deliveryMode"><option value="PICKUP">Pickup</option><option value="HOME_DELIVERY">Home delivery</option></select></div>
    ${doctorMode ? '<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="patientConsent" style="width:auto;min-height:auto" required> Patient has agreed to share this prescription with the selected pharmacy</label>' : '<p class="small muted">By sending, you consent to this pharmacy viewing and processing this prescription. You can revoke it under Consents.</p>'}
    <button class="primary">${t('submit')}</button></form>`);
  $('#sf').onsubmit = async (e) => {
    e.preventDefault();
    const f = formData(e.target);
    await guard(() => submitOfflineCapable('/orders', { prescriptionId: rxId, pharmacyId: f.pharmacyId, deliveryMode: f.deliveryMode, clientRef: crypto.randomUUID(), ...(doctorMode ? { patientConsent: f.patientConsent === 'on' } : {}) }, 'Medicine order'), 'Sent to pharmacy');
    closeModal(); after?.();
  };
}

// ===================================================================== DOCTOR
const doctor = {
  async home(el) {
    const d = await api('/dashboard');
    el.innerHTML = `<div class="stats">${stat('Total prescriptions', d.total_prescriptions)}${stat('Today', d.today)}${stat('In progress', d.in_progress)}${stat(t('FULFILLED'), d.fulfilled)}${stat(t('REJECTED'), d.rejected, d.rejected ? 'bad' : '')}</div>
      <div class="row"><a href="#newRx"><button class="primary">✍️ ${t('newRx')}</button></a><a href="#patients"><button>🧑‍⚕️ ${t('patients')}</button></a></div>`;
  },
  async patients(el) {
    el.innerHTML = `<div class="card"><h3>Find patient</h3><form id="ps" class="toolbar"><input name="q" placeholder="Mobile (10 digits) or ABHA number" required><button class="primary">${t('search')}</button></form><div id="res"></div></div>
      <div class="card"><h3>Register walk-in patient</h3><form id="reg" class="form-grid">
      <div class="field"><label>Full name</label><input name="fullName" required></div><div class="field"><label>${t('mobile')}</label><input name="mobile" pattern="[6-9][0-9]{9}" required></div>
      <div class="field"><label>Gender</label><select name="gender"><option value="">—</option><option>M</option><option>F</option><option>O</option></select></div>
      <div class="field"><label>Date of birth</label><input type="date" name="dateOfBirth"></div><div class="field"><label>ABHA number (optional)</label><input name="abhaNumber"></div>
      <div class="field" style="align-self:end"><button class="primary">Register</button></div></form></div>`;
    $('#ps').onsubmit = async (e) => {
      e.preventDefault();
      const q = formData(e.target).q.replace(/\s/g, '');
      const rows = await guard(() => api(`/patients/search?${/^[6-9]\d{9}$/.test(q) ? 'mobile' : 'abha'}=${encodeURIComponent(q)}`));
      $('#res').innerHTML = table([{ h: t('patient'), v: (r) => r.full_name }, { h: 'ABHA', html: (r) => (r.abha_verified ? `<span class="chip">${esc(r.abha_number_masked)}</span>` : '<span class="chip grey">not linked</span>') }, { h: 'DOB', v: (r) => r.date_of_birth || '' }, { h: t('mobile'), v: (r) => r.mobileMasked },
        { h: '', html: (r) => `<button class="sm" data-h="${r.id}">History</button> <button class="sm primary" data-rx="${r.id}" data-name="${esc(r.full_name)}">${t('newRx')}</button>` }], rows);
      $('#res').querySelectorAll('[data-h]').forEach((b) => { b.onclick = () => patientHistory(b.dataset.h); });
      $('#res').querySelectorAll('[data-rx]').forEach((b) => { b.onclick = () => { state.rxPatient = { id: b.dataset.rx, name: b.dataset.name }; location.hash = 'newRx'; }; });
    };
    $('#reg').onsubmit = async (e) => { e.preventDefault(); const r = await guard(() => api('/patients', { method: 'POST', body: clean(formData(e.target)) }), 'Patient registered'); state.rxPatient = { id: r.id, name: formData(e.target).fullName }; location.hash = 'newRx'; };
  },
  async newRx(el) {
    const p = state.rxPatient;
    if (!p) { el.innerHTML = `<div class="card"><p>Select a patient first.</p><a href="#patients"><button class="primary">${t('patients')}</button></a></div>`; return; }
    el.innerHTML = `<div class="card"><h3>${t('newRx')} — ${esc(p.name)}</h3><form id="rx">
      <div class="form-grid"><div class="field"><label>Diagnosis</label><input name="diagnosis"></div><div class="field"><label>Valid for (days)</label><input type="number" name="validDays" value="30" min="1" max="180"></div></div>
      <div id="ie"></div><div class="field"><label>Notes / advice</label><textarea name="notes" rows="2"></textarea></div>
      <button class="primary">Issue prescription</button> <span class="small muted">Works offline — it syncs automatically.</span></form></div>`;
    await itemsEditor($('#ie'));
    $('#rx').onsubmit = async (e) => {
      e.preventDefault();
      const f = formData(e.target);
      const body = clean({ patientId: p.id, diagnosis: f.diagnosis, notes: f.notes, validDays: Number(f.validDays), items: readItems($('#ie')), clientRef: crypto.randomUUID() });
      const r = await guard(() => submitOfflineCapable('/prescriptions', body, `e-Prescription for ${p.name}`), 'Prescription issued');
      state.rxPatient = null;
      if (r && !r.queued) sendToPharmacyModal(r.id, () => { location.hash = 'prescriptions'; }, true); else location.hash = 'prescriptions';
    };
  },
  async prescriptions(el) {
    const rows = await api('/prescriptions');
    el.innerHTML = table([{ h: 'Rx', v: (r) => r.rx_number }, { h: t('patient'), v: (r) => r.patient_name }, { h: t('date'), v: (r) => dOnly(r.issued_on) }, { h: 'Items', v: (r) => r.item_count, num: true }, { h: t('status'), html: (r) => chip(r.status) },
      { h: 'Fulfilment', html: (r) => (r.latest_order ? `${esc(r.latest_order.pharmacy)} ${chip(r.latest_order.status)}` : '<span class="chip warn">Not routed</span>') },
      { h: '', html: (r) => `<button class="sm" data-v="${r.id}">${t('view')}</button> ${r.latest_order ? `<button class="sm" data-o="${r.latest_order.id}">${t('track')}</button>` : r.status === 'ACTIVE' ? `<button class="sm primary" data-send="${r.id}">${t('sendToPharmacy')}</button>` : ''}` }], rows);
    el.querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => rxDetail(b.dataset.v); });
    el.querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => orderDetail(b.dataset.o, () => doctor.prescriptions(el)); });
    el.querySelectorAll('[data-send]').forEach((b) => { b.onclick = () => sendToPharmacyModal(b.dataset.send, () => doctor.prescriptions(el), true); });
  },
};
async function patientHistory(pid) {
  try {
    const h = await api(`/patients/${pid}/history`);
    modal(`<div class="modal-head"><h2>${esc(h.patient.full_name)}</h2><button data-close class="sm">${t('close')}</button></div>
      <p>${h.patient.allergies ? `<span class="chip bad">Allergy: ${esc(h.patient.allergies)}</span>` : ''} ${esc(h.patient.gender || '')} ${esc(h.patient.date_of_birth || '')}</p>
      <h3>${t('prescriptions')}</h3>${table([{ h: 'Rx', v: (r) => r.rx_number }, { h: t('date'), v: (r) => dOnly(r.issued_on) }, { h: t('doctor'), v: (r) => r.doctor || '(upload)' }, { h: 'Diagnosis', v: (r) => r.diagnosis || '' }, { h: t('medicine'), v: (r) => (r.items || []).map((i) => i.medicine).join(', ') }], h.prescriptions)}
      <h3>Dispensed</h3>${table([{ h: t('medicine'), v: (r) => r.medicine }, { h: t('quantity'), v: (r) => r.quantity, num: true }, { h: t('date'), v: (r) => dOnly(r.delivered_at) }], h.dispensed)}`);
  } catch (e) {
    if (e.code !== 'CONSENT_REQUIRED') return toast(e.message, 'err');
    modal(`<div class="modal-head"><h2>Consent required</h2><button data-close class="sm">${t('close')}</button></div><p>${esc(e.message)}</p><button class="primary" id="reqc">Send consent request to patient</button>`);
    $('#reqc').onclick = async () => { await guard(() => api('/consents/request', { method: 'POST', body: { patientId: pid } }), 'Consent request sent'); closeModal(); };
  }
}

// ================================================================= PHARMACIST
const pharmacist = {
  async home(el) {
    const [d, a] = await Promise.all([api('/dashboard'), api('/inventory/alerts')]);
    el.innerHTML = `<div class="stats">${stat('New orders', d.new_orders, d.new_orders ? 'warn' : '')}${stat('In progress', d.in_progress)}${stat('Delivered today', d.delivered_today)}${stat('Sales today', money(d.sales_today))}${stat('Rx to verify', d.pending_verification, d.pending_verification ? 'warn' : '')}${stat(t('lowStock'), d.low_stock, d.low_stock ? 'bad' : '')}${stat(t('expiring'), d.expiring_batches, d.expiring_batches ? 'warn' : '')}${stat(t('expired'), d.expired_batches, d.expired_batches ? 'bad' : '')}</div>
      ${!state.user.pharmacistVerified ? '<div class="notice">Your pharmacist registration is not verified. You can view orders but dispensing is blocked until a district officer/HPR verification completes.</div>' : ''}
      <div class="grid2"><div class="card"><h3>⚠️ ${t('expiring')} / ${t('expired')}</h3>${table([{ h: t('medicine'), v: (r) => r.medicine }, { h: t('batch'), v: (r) => r.batch_number }, { h: t('expiry'), html: (r) => `${dOnly(r.expiry_date)} <span class="chip ${r.days_left <= 0 ? 'bad' : 'warn'}">${r.days_left <= 0 ? t('expired') : r.days_left + 'd'}</span>` }, { h: 'Qty', v: (r) => r.quantity_available, num: true }], [...a.expired, ...a.expiring])}</div>
      <div class="card"><h3>📉 ${t('lowStock')}</h3>${table([{ h: t('medicine'), v: (r) => r.medicine }, { h: 'Available', v: (r) => r.available, num: true }, { h: 'Minimum', v: (r) => r.min_stock_level, num: true }], a.lowStock)}</div></div>`;
  },
  async orders(el) {
    el.innerHTML = `<div class="toolbar"><input id="q" placeholder="${t('search')} (order, patient, Rx)"><select id="st"><option value="">${t('all')}</option>${['SENT', 'ACCEPTED', 'READY', 'DELIVERED', 'REJECTED', 'CANCELLED'].map((s) => `<option value="${s}">${t(s)}</option>`).join('')}</select><button id="rf">↻</button></div><div id="list"></div>`;
    const load = async () => {
      const rows = await api(`/orders?${new URLSearchParams(clean({ q: $('#q').value, status: $('#st').value }))}`);
      $('#list').innerHTML = table([{ h: 'Order', v: (r) => r.order_number }, { h: t('patient'), v: (r) => r.patient_name }, { h: 'Rx', html: (r) => `${esc(r.rx_number)} ${r.rx_source === 'UPLOAD' ? chip(r.verification_status) : ''}` }, { h: t('date'), v: (r) => dt(r.created_at) }, { h: t('status'), html: (r) => chip(r.status) }, { h: 'Invoice', v: (r) => r.invoice_number || '' }, { h: '', html: (r) => `<button class="sm primary" data-o="${r.id}">Open</button>` }], rows);
      $('#list').querySelectorAll('[data-o]').forEach((b) => { b.onclick = () => orderDetail(b.dataset.o, load); });
    };
    $('#q').oninput = load; $('#st').onchange = load; $('#rf').onclick = load; load();
  },
  async inventory(el) {
    el.innerHTML = `<div class="row" style="margin-bottom:12px"><button class="primary" id="si">+ ${t('stockIn')}</button><button data-tab="summary">Stock summary & ${t('reorder')}</button><button data-tab="batches">Batches</button><button data-tab="txns">Transactions</button></div><div id="inv"></div>`;
    const tabs = {
      async summary() {
        const rows = await api('/inventory/summary');
        $('#inv').innerHTML = table([{ h: t('medicine'), html: (r) => `<b>${esc(r.name)}</b> ${esc(r.strength || '')} <span class="chip grey">${esc(r.schedule)}</span>` }, { h: 'Category', v: (r) => r.category || '' }, { h: 'Available', html: (r) => `<span class="chip ${r.low_stock ? 'bad' : ''}">${r.available}</span>`, num: true }, { h: 'Min', v: (r) => r.min_stock_level, num: true }, { h: 'Expired qty', v: (r) => r.expired_qty, num: true }, { h: 'Next expiry', v: (r) => dOnly(r.next_expiry) }, { h: '30-day use', v: (r) => r.dispensed_30d, num: true }, { h: t('reorder'), html: (r) => (r.suggested_reorder ? `<b>${r.suggested_reorder}</b>` : '—'), num: true }, { h: '', html: (r) => `<button class="sm" data-lvl="${r.medicine_id}" data-min="${r.min_stock_level}" data-re="${r.reorder_quantity}">Levels</button>` }], rows);
        $('#inv').querySelectorAll('[data-lvl]').forEach((b) => { b.onclick = async () => { const min = prompt('Minimum stock level', b.dataset.min); if (min === null) return; const re = prompt('Reorder quantity', b.dataset.re); if (re === null) return; await guard(() => api(`/inventory/levels/${b.dataset.lvl}`, { method: 'PUT', body: { minStockLevel: Number(min), reorderQuantity: Number(re) } }), 'Saved'); tabs.summary(); }; });
      },
      async batches() {
        $('#inv').innerHTML = `<div class="toolbar"><input id="bq" placeholder="${t('search')}"><select id="bf"><option value="all">${t('all')}</option><option value="instock">In stock</option><option value="expiring">${t('expiring')} (90d)</option><option value="expired">${t('expired')}</option></select></div><div id="bl"></div>`;
        const load = async () => {
          const rows = await api(`/inventory/batches?${new URLSearchParams({ q: $('#bq').value, filter: $('#bf').value })}`);
          $('#bl').innerHTML = table([{ h: t('medicine'), v: (r) => `${r.medicine} ${r.strength || ''}` }, { h: t('batch'), v: (r) => r.batch_number }, { h: 'Mfg', v: (r) => dOnly(r.mfg_date) }, { h: t('expiry'), html: (r) => `${dOnly(r.expiry_date)} ${r.days_to_expiry <= 0 ? `<span class="chip bad">${t('expired')}</span>` : r.days_to_expiry <= 90 ? `<span class="chip warn">${r.days_to_expiry}d</span>` : ''}` }, { h: 'Available', v: (r) => r.quantity_available, num: true }, { h: 'MRP', v: (r) => money(r.mrp), num: true }, { h: '', html: (r) => (r.quantity_available > 0 && r.days_to_expiry <= 30 ? `<button class="sm danger" data-wo="${r.id}">Write off</button>` : r.written_off_at ? '<span class="chip grey">written off</span>' : '') }], rows);
          $('#bl').querySelectorAll('[data-wo]').forEach((b) => { b.onclick = async () => { const reason = prompt('Write-off reason', 'Expired'); if (!reason) return; await guard(() => api(`/inventory/batches/${b.dataset.wo}/write-off`, { method: 'POST', body: { reason } }), 'Written off'); load(); }; });
        };
        $('#bq').oninput = load; $('#bf').onchange = load; load();
      },
      async txns() {
        const rows = await api('/inventory/transactions');
        $('#inv').innerHTML = table([{ h: t('date'), v: (r) => dt(r.created_at) }, { h: 'Type', html: (r) => `<span class="chip ${r.quantity < 0 ? 'warn' : ''}">${esc(r.txn_type)}</span>` }, { h: t('medicine'), v: (r) => r.medicine }, { h: t('batch'), v: (r) => r.batch_number }, { h: 'Qty', v: (r) => r.quantity, num: true }, { h: 'Balance', v: (r) => r.balance_after, num: true }, { h: 'By', v: (r) => r.performed_by_name || '' }], rows);
      },
    };
    el.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => tabs[b.dataset.tab](); });
    $('#si').onclick = async () => {
      modal(`<div class="modal-head"><h2>${t('stockIn')}</h2><button data-close class="sm">${t('close')}</button></div><form id="sif" class="form-grid">
        <div class="field" style="grid-column:1/-1"><label>${t('medicine')}</label><select name="medicineId" required>${await medicineOptions()}</select></div>
        <div class="field"><label>${t('batch')}</label><input name="batchNumber" required></div><div class="field"><label>Mfg date</label><input type="date" name="mfgDate" required></div>
        <div class="field"><label>${t('expiry')}</label><input type="date" name="expiryDate" required></div><div class="field"><label>${t('quantity')}</label><input type="number" name="quantity" min="1" required></div>
        <div class="field"><label>Purchase price / unit</label><input type="number" step="0.01" name="purchasePrice"></div><div class="field"><label>MRP / unit</label><input type="number" step="0.01" name="mrp" required></div>
        <div class="field"><label>Supplier</label><input name="supplierName"></div><div class="field" style="align-self:end"><button class="primary">${t('save')}</button></div></form>`);
      $('#sif').onsubmit = async (e) => {
        e.preventDefault();
        const f = clean(formData(e.target)); ['quantity', 'purchasePrice', 'mrp'].forEach((k) => { if (f[k]) f[k] = Number(f[k]); });
        const r = await guard(() => submitOfflineCapable('/inventory/stock-in', { ...f, clientRef: crypto.randomUUID() }, `Stock in ${f.batchNumber}`), 'Stock received');
        (r?.warnings || []).forEach((w) => toast(w, 'err'));
        closeModal(); tabs.summary();
      };
    };
    tabs.summary();
  },
  async medicines(el) {
    const [rows, cats] = await Promise.all([api('/meta/medicines'), api('/meta/categories')]);
    el.innerHTML = `<div class="row" style="margin-bottom:12px"><button class="primary" id="am">+ Add medicine</button></div>
      ${table([{ h: t('medicine'), html: (r) => `<b>${esc(r.name)}</b> ${esc(r.strength || '')}<div class="small muted">${esc(r.generic_name)}</div>` }, { h: 'Form', v: (r) => r.dosage_form }, { h: 'Category', v: (r) => r.category || '' }, { h: 'Schedule', html: (r) => `<span class="chip ${['H1', 'X'].includes(r.schedule) ? 'bad' : r.schedule === 'OTC' ? 'grey' : 'warn'}">${esc(r.schedule)}</span>` }, { h: 'HSN / GST', v: (r) => `${r.hsn_code} / ${r.gst_rate}%` }, { h: 'MRP', v: (r) => money(r.mrp), num: true }, { h: 'NPPA ceiling*', v: (r) => (r.ceiling_price ? money(r.ceiling_price) : '—'), num: true }, { h: '', html: (r) => (r.is_jan_aushadhi ? '<span class="chip">Jan Aushadhi</span>' : '') }], rows)}
      <p class="small muted">*Ceiling prices in sample data are illustrative. Official NPPA / PMBJP price lists must be imported before production (importer pending).</p>`;
    $('#am').onclick = () => {
      modal(`<div class="modal-head"><h2>Add medicine</h2><button data-close class="sm">${t('close')}</button></div><form id="mf" class="form-grid">
        <div class="field"><label>Brand / name</label><input name="name" required></div><div class="field"><label>Generic name</label><input name="genericName" required></div>
        <div class="field"><label>Category</label><select name="categoryId"><option value=""></option>${cats.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Form</label><input name="dosageForm" value="Tablet" required></div><div class="field"><label>Strength</label><input name="strength"></div>
        <div class="field"><label>Schedule</label><select name="schedule">${['OTC', 'G', 'H', 'H1', 'X'].map((s) => `<option>${s}</option>`).join('')}</select></div>
        <div class="field"><label>HSN</label><input name="hsnCode" value="3004"></div><div class="field"><label>GST %</label><select name="gstRate">${[0, 5, 12, 18, 28].map((g) => `<option ${g === 12 ? 'selected' : ''}>${g}</option>`).join('')}</select></div>
        <div class="field"><label>MRP / unit</label><input type="number" step="0.01" name="mrp" required></div><div class="field"><label>NPPA ceiling / unit</label><input type="number" step="0.01" name="ceilingPrice"></div>
        <div class="field" style="align-self:end"><button class="primary">${t('save')}</button></div></form>`);
      $('#mf').onsubmit = async (e) => { e.preventDefault(); const f = clean(formData(e.target)); ['categoryId', 'gstRate', 'mrp', 'ceilingPrice'].forEach((k) => { if (f[k] !== undefined) f[k] = Number(f[k]); }); await guard(() => api('/medicines', { method: 'POST', body: f }), 'Medicine added'); state.meds = null; closeModal(); pharmacist.medicines(el); };
    };
  },
  async purchaseOrders(el) {
    const [rows, summary] = await Promise.all([api('/purchase-orders'), api('/inventory/summary')]);
    const sugg = summary.filter((s) => s.suggested_reorder > 0);
    el.innerHTML = `<div class="card"><h3>${t('reorder')}</h3>${sugg.length ? `${table([{ h: t('medicine'), v: (r) => r.name }, { h: 'Available', v: (r) => r.available, num: true }, { h: 'Min', v: (r) => r.min_stock_level, num: true }, { h: 'Suggested', v: (r) => r.suggested_reorder, num: true }], sugg)}<button class="primary" id="fromSugg" style="margin-top:10px">Create PO from suggestions</button>` : `<p class="muted">${t('noRecords')}</p>`}</div>
      ${table([{ h: 'PO', v: (r) => r.po_number }, { h: 'Supplier', v: (r) => r.supplier_name }, { h: 'Items', v: (r) => (r.items || []).map((i) => `${i.medicine} ×${i.quantity} (rcvd ${i.received_quantity})`).join(', ') }, { h: t('total'), v: (r) => money(r.total_amount), num: true }, { h: t('status'), html: (r) => `<span class="chip ${r.status === 'RECEIVED' ? '' : r.status === 'CANCELLED' ? 'grey' : 'warn'}">${esc(r.status)}</span>` },
        { h: '', html: (r) => (r.status === 'DRAFT' ? `<button class="sm primary" data-po="${r.id}" data-s="SUBMITTED">Submit</button> ` : '') + (['SUBMITTED', 'PARTIALLY_RECEIVED'].includes(r.status) ? `<button class="sm primary" data-rcv="${r.id}">Receive</button> ` : '') + (['DRAFT', 'SUBMITTED'].includes(r.status) ? `<button class="sm" data-po="${r.id}" data-s="CANCELLED">Cancel</button>` : '') }], rows)}`;
    $('#fromSugg')?.addEventListener('click', async () => {
      const supplier = prompt('Supplier name', 'Sample Distributors Pune'); if (!supplier) return;
      await guard(() => submitOfflineCapable('/purchase-orders', { supplierName: supplier, clientRef: crypto.randomUUID(), items: sugg.map((s) => ({ medicineId: s.medicine_id, quantity: s.suggested_reorder, unitCost: Math.round(s.mrp * 0.6 * 100) / 100 })) }, 'Purchase order'), 'Purchase order created');
      pharmacist.purchaseOrders(el);
    });
    el.querySelectorAll('[data-po]').forEach((b) => { b.onclick = async () => { await guard(() => api(`/purchase-orders/${b.dataset.po}/status`, { method: 'POST', body: { status: b.dataset.s } }), 'Updated'); pharmacist.purchaseOrders(el); }; });
    el.querySelectorAll('[data-rcv]').forEach((b) => {
      b.onclick = () => {
        const po = rows.find((r) => r.id === b.dataset.rcv);
        const pend = po.items.filter((i) => i.received_quantity < i.quantity);
        const exp = new Date(Date.now() + 540 * 86400000).toISOString().slice(0, 10); const mfg = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
        modal(`<div class="modal-head"><h2>Receive ${esc(po.po_number)}</h2><button data-close class="sm">${t('close')}</button></div><form id="rf">${pend.map((i) => `<fieldset class="card" data-item="${i.id}"><legend><b>${esc(i.medicine)}</b> (pending ${i.quantity - i.received_quantity})</legend><div class="form-grid">
          <div class="field"><label>${t('quantity')}</label><input name="quantity" type="number" min="1" max="${i.quantity - i.received_quantity}" value="${i.quantity - i.received_quantity}"></div>
          <div class="field"><label>${t('batch')}</label><input name="batchNumber" required></div><div class="field"><label>Mfg</label><input type="date" name="mfgDate" value="${mfg}" required></div>
          <div class="field"><label>${t('expiry')}</label><input type="date" name="expiryDate" value="${exp}" required></div><div class="field"><label>MRP</label><input type="number" step="0.01" name="mrp" required></div></div></fieldset>`).join('')}<button class="primary">Receive & add to stock</button></form>`);
        $('#rf').onsubmit = async (e) => {
          e.preventDefault();
          const items = [...e.target.querySelectorAll('[data-item]')].map((fs) => { const g = (n) => fs.querySelector(`[name="${n}"]`).value; return { itemId: fs.dataset.item, quantity: Number(g('quantity')), batchNumber: g('batchNumber'), mfgDate: g('mfgDate'), expiryDate: g('expiryDate'), mrp: Number(g('mrp')) }; });
          await guard(() => api(`/purchase-orders/${po.id}/receive`, { method: 'POST', body: { items } }), 'Stock received'); closeModal(); pharmacist.purchaseOrders(el);
        };
      };
    });
  },
  async billing(el) {
    const [bills, ready] = await Promise.all([api('/bills'), api('/orders')]);
    const unbilled = ready.filter((o) => ['READY', 'DELIVERED'].includes(o.status) && !o.invoice_number);
    el.innerHTML = `<div class="card"><h3>${t('createInvoice')}</h3>${unbilled.length ? `<form id="bf" class="form-grid">
      <div class="field"><label>Order</label><select name="orderId" required>${unbilled.map((o) => `<option value="${o.id}">${esc(o.order_number)} — ${esc(o.patient_name)}</option>`).join('')}</select></div>
      <div class="field"><label>Scheme</label><select name="scheme" id="scheme"><option value="RETAIL">Retail (patient pays)</option><option value="PMJAY">PM-JAY (claim prepared)</option><option value="FREE_SCHEME">Free healthcare scheme</option></select></div>
      <div class="field" id="pmj" hidden><label>PM-JAY beneficiary ID</label><input name="pmjayBeneficiaryId" placeholder="Uses patient profile if blank"></div>
      <div class="field" id="sch" hidden><label>Scheme name</label><input name="schemeName" placeholder="e.g. State Free Drug Scheme"></div>
      <div class="field"><label>Discount (₹)</label><input type="number" step="0.01" name="discount" value="0"></div>
      <div class="field" style="align-self:end"><button class="primary">${t('createInvoice')}</button></div></form>` : `<p class="muted">No dispensed orders awaiting invoice.</p>`}
      <p class="small muted">PM-JAY: claims are prepared and can be submitted to the <b>mock</b> NHA TMS adapter. Live NHA TMS integration is pending official access.</p></div>
      ${table([{ h: 'Invoice', v: (r) => r.invoice_number }, { h: 'Order', v: (r) => r.order_number }, { h: t('patient'), v: (r) => r.patient_name }, { h: 'Scheme', v: (r) => r.scheme_name || r.scheme }, { h: t('total'), v: (r) => money(r.total_amount), num: true }, { h: 'Paid', v: (r) => `${money(r.amount_paid)} / ${money(r.amount_payable)}`, num: true }, { h: 'Payment', html: (r) => chip(r.payment_status) }, { h: 'Claim', html: (r) => (r.scheme === 'PMJAY' ? `${chip(r.claim_status)} <span class="small">${esc(r.claim_reference || '')}</span>` : '') },
        { h: '', html: (r) => `<a href="/api/bills/${r.id}/pdf" target="_blank" rel="noopener">PDF</a> ${['UNPAID', 'PARTIAL'].includes(r.payment_status) ? `<button class="sm primary" data-pay="${r.id}" data-due="${r.amount_payable - r.amount_paid}">${t('recordPayment')}</button>` : ''} ${r.scheme === 'PMJAY' && ['PREPARED', 'PENDING_INTEGRATION'].includes(r.claim_status) ? `<button class="sm" data-claim="${r.id}">Submit claim</button>` : ''}` }], bills)}`;
    $('#scheme')?.addEventListener('change', (e) => { $('#pmj').hidden = e.target.value !== 'PMJAY'; $('#sch').hidden = e.target.value !== 'FREE_SCHEME'; });
    $('#bf')?.addEventListener('submit', async (e) => { e.preventDefault(); const f = clean(formData(e.target)); f.discount = Number(f.discount || 0); await guard(() => api('/bills', { method: 'POST', body: f }), 'Invoice created'); pharmacist.billing(el); });
    el.querySelectorAll('[data-pay]').forEach((b) => {
      b.onclick = () => {
        modal(`<div class="modal-head"><h2>${t('recordPayment')}</h2><button data-close class="sm">${t('close')}</button></div><form id="pf" class="form-grid"><div class="field"><label>${t('amount')}</label><input type="number" step="0.01" name="amount" value="${Number(b.dataset.due).toFixed(2)}" required></div>
          <div class="field"><label>Method</label><select name="method"><option>CASH</option><option>UPI</option><option>CARD</option><option>NETBANKING</option></select></div><div class="field"><label>Reference</label><input name="reference"></div><div class="field" style="align-self:end"><button class="primary">${t('save')}</button></div></form>`);
        $('#pf').onsubmit = async (e) => { e.preventDefault(); const f = clean(formData(e.target)); f.amount = Number(f.amount); await guard(() => api(`/bills/${b.dataset.pay}/payments`, { method: 'POST', body: { ...f, clientRef: crypto.randomUUID() } }), 'Payment recorded'); closeModal(); pharmacist.billing(el); };
      };
    });
    el.querySelectorAll('[data-claim]').forEach((b) => { b.onclick = async () => { const r = await guard(() => api(`/bills/${b.dataset.claim}/claim`, { method: 'POST' })); toast(r.mock ? `MOCK claim ${r.claimReference} — not sent to NHA TMS` : r.message || r.claimStatus, r.mock ? '' : 'err'); pharmacist.billing(el); }; });
  },
  async reports(el) {
    const today = new Date().toISOString().slice(0, 10);
    el.innerHTML = `<div class="toolbar"><label style="margin:0">Daily</label><input type="date" id="day" value="${today}" style="max-width:200px"><label style="margin:0">Monthly</label><input type="month" id="mon" value="${today.slice(0, 7)}" style="max-width:200px">
      <a id="dcsv" href="#"><button>Daily CSV</button></a><a id="mcsv" href="#"><button>Monthly CSV</button></a><a href="/api/reports/schedule-h1-register?format=csv"><button>Schedule H1 register CSV</button></a></div><div id="rep"></div>`;
    const load = async () => {
      const day = $('#day').value; const mon = $('#mon').value;
      $('#dcsv').href = `/api/reports/sales/daily?date=${day}&format=csv`; $('#mcsv').href = `/api/reports/sales/monthly?month=${mon}&format=csv`;
      const [d, m, h1] = await Promise.all([api(`/reports/sales/daily?date=${day}`), api(`/reports/sales/monthly?month=${mon}`), api('/reports/schedule-h1-register')]);
      $('#rep').innerHTML = `<div class="stats">${stat('Invoices (day)', d.summary.invoices)}${stat('Sales (day)', money(d.summary.total))}${stat('Collected (day)', money(d.summary.collected))}${stat('GST (day)', money(d.summary.cgst + d.summary.sgst + d.summary.igst))}${stat('Sales (month)', money(m.total))}</div>
        <div class="grid2"><div class="card"><h3>Daily sales — ${esc(m.month)}</h3>${bars(m.days, (r) => r.day.slice(5), (r) => r.total, money)}</div>
        <div class="card"><h3>Scheme mix — ${esc(m.month)}</h3>${bars(m.byScheme, (r) => r.scheme, (r) => r.total, money)}<h3 style="margin-top:16px">Top medicines</h3>${bars(m.topMedicines, (r) => r.medicine, (r) => r.amount, money)}</div></div>
        <div class="card"><h3>Invoices on ${esc(day)}</h3>${table([{ h: 'Invoice', v: (r) => r.invoice_number }, { h: t('patient'), v: (r) => r.patient }, { h: 'Scheme', v: (r) => r.scheme }, { h: t('total'), v: (r) => money(r.total_amount), num: true }, { h: 'Payment', html: (r) => chip(r.payment_status) }], d.invoices)}</div>
        <div class="card"><h3>Schedule H1 / X register</h3>${table([{ h: t('date'), v: (r) => r.dispensed_at }, { h: t('medicine'), v: (r) => `${r.medicine} (${r.schedule})` }, { h: t('batch'), v: (r) => r.batch_number }, { h: 'Qty', v: (r) => r.quantity, num: true }, { h: t('patient'), v: (r) => r.patient }, { h: 'Prescriber', v: (r) => r.prescriber }, { h: 'Pharmacist', v: (r) => r.pharmacist }], h1)}</div>`;
    };
    $('#day').onchange = load; $('#mon').onchange = load; load();
  },
};

// ==================================================================== OFFICER
const officer = {
  async overview(el) {
    const d = await api('/district/overview');
    el.innerHTML = `<p class="muted">Data restricted to your district.</p><div class="stats">${stat('Pharmacies', d.pharmacies)}${stat('Total orders', d.total_orders)}${stat('Open orders', d.open_orders)}${stat('Fill rate', d.fill_rate === null ? '—' : d.fill_rate + '%', d.fill_rate !== null && d.fill_rate < 80 ? 'warn' : '')}${stat(t('shortages'), d.shortageCount, d.shortageCount ? 'bad' : '')}${stat('Total billed', money(d.total_billed))}</div>
      <div class="grid2"><div class="card"><h3>Orders by status</h3>${bars(d.byStatus, (r) => t(r.status), (r) => r.n)}</div><div class="card"><h3>${t('schemes')}</h3>${bars(d.schemes, (r) => r.scheme, (r) => r.amount, money)}</div></div>`;
  },
  async performance(el) {
    const rows = await api('/district/pharmacies');
    el.innerHTML = table([{ h: t('pharmacy'), html: (r) => `<b>${esc(r.name)}</b> <span class="chip grey">${esc(r.ownership)}</span> ${r.hfr_verified ? '<span class="chip">HFR ✓</span>' : '<span class="chip warn">HFR pending</span>'}` }, { h: 'Orders', v: (r) => r.orders, num: true }, { h: t('DELIVERED'), v: (r) => r.delivered, num: true }, { h: t('REJECTED'), v: (r) => r.rejected, num: true }, { h: 'Open', v: (r) => r.open, num: true }, { h: 'Fill rate', html: (r) => (r.fill_rate === null ? '—' : `<span class="chip ${r.fill_rate < 80 ? 'warn' : ''}">${r.fill_rate}%</span>`), num: true }, { h: 'Avg hrs to deliver', v: (r) => r.avg_hours_to_deliver ?? '—', num: true }], rows);
  },
  async availability(el) {
    const rows = await api('/district/availability');
    el.innerHTML = `<div class="toolbar"><input id="q" placeholder="${t('search')}"></div><div id="l"></div>`;
    const draw = () => { const q = $('#q').value.toLowerCase(); $('#l').innerHTML = table([{ h: t('medicine'), html: (r) => `${esc(r.medicine)} ${r.is_essential ? '<span class="chip">NLEM</span>' : ''}` }, { h: 'Schedule', v: (r) => r.schedule }, { h: 'Units available', v: (r) => r.total_available, num: true }, { h: 'Pharmacies stocking', html: (r) => `<span class="chip ${r.pharmacies_stocking === 0 ? 'bad' : r.pharmacies_stocking < r.pharmacies_total ? 'warn' : ''}">${r.pharmacies_stocking} / ${r.pharmacies_total}</span>`, num: true }], rows.filter((r) => r.medicine.toLowerCase().includes(q))); };
    $('#q').oninput = draw; draw();
  },
  async shortages(el) {
    const rows = await api('/district/shortages');
    el.innerHTML = table([{ h: t('pharmacy'), v: (r) => r.pharmacy }, { h: t('medicine'), v: (r) => r.medicine }, { h: 'Available', html: (r) => `<span class="chip ${r.available === 0 ? 'bad' : 'warn'}">${r.available}</span>`, num: true }, { h: 'Minimum', v: (r) => r.min_stock_level, num: true }], rows);
  },
  async fulfilment(el) {
    const rows = await api('/district/fulfilment');
    el.innerHTML = `<div class="card"><h3>Orders per day (last 30 days)</h3>${bars(rows, (r) => r.day.slice(5), (r) => r.orders)}</div>${table([{ h: t('date'), v: (r) => r.day }, { h: 'Orders', v: (r) => r.orders, num: true }, { h: t('DELIVERED'), v: (r) => r.delivered, num: true }, { h: t('REJECTED'), v: (r) => r.rejected, num: true }], rows)}`;
  },
  async schemes(el) {
    const rows = await api('/district/schemes');
    el.innerHTML = table([{ h: 'Scheme', v: (r) => r.scheme_name }, { h: t('medicine'), v: (r) => r.medicine }, { h: t('quantity'), v: (r) => r.quantity, num: true }, { h: t('amount'), v: (r) => money(r.amount), num: true }], rows);
  },
  async downloads(el) {
    el.innerHTML = `<div class="card"><h3>${t('downloads')} (CSV)</h3><div class="row">${[['pharmacies', 'Pharmacy performance'], ['shortages', 'Medicine shortages'], ['schemes', 'Scheme distribution'], ['orders', 'All orders']].map(([k, l]) => `<a href="/api/district/reports/${k}"><button class="primary">⬇️ ${l}</button></a>`).join('')}</div><p class="small muted">Downloads are audit-logged. Only your district's data is included.</p></div>
      <div class="card"><h3>Recent audit events (district)</h3><div id="aud"></div></div>`;
    const rows = await api('/district/audit');
    $('#aud').innerHTML = table([{ h: t('date'), v: (r) => dt(r.occurred_at) }, { h: 'Action', v: (r) => r.action }, { h: 'Actor', v: (r) => `${r.actor || ''} (${r.actor_role})` }, { h: 'Entity', v: (r) => r.entity_type || '' }], rows);
  },
};

const VIEWS = { citizen, doctor, pharmacist, officer };

// --------------------------------------------------------------------- boot
async function render() {
  if (!state.user) {
    try { state.user = (await api('/auth/me')).user; } catch { return renderLogin(); }
  }
  state.route = location.hash.slice(1);
  renderShell();
}
window.addEventListener('hashchange', () => { if (state.user) { state.route = location.hash.slice(1); renderShell(); } });
onSyncChange((items) => { state.syncItems = items; const b = $('#syncBtn'); if (b) b.textContent = `${navigator.onLine ? '🟢 ' + t('online') : '🔴 ' + t('offline')}${items.length ? ` · ${items.length} ${t('pendingSync')}` : ''}`; });
queueList().then((items) => { state.syncItems = items; });
setLang(getLang());
render();
syncNow();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

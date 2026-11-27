/* SafePlate frontend. Plain JS, no build step. */
(() => {
  'use strict';
  const I = window.I18N;
  const $ = (s, el = document) => el.querySelector(s);
  const main = $('#main');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- state ----------
  const S = {
    cfg: null,
    lang: localStorage.getItem('sp.lang') || pickLang(),
    session: localStorage.getItem('sp.session') || null,
    user: JSON.parse(localStorage.getItem('sp.user') || 'null'),
    passport: JSON.parse(localStorage.getItem('sp.passport') || '{"avoid":[],"diets":[],"share_with_kitchen":true}'),
    hideUnsafe: localStorage.getItem('sp.hide') === '1',
    venue: null, table: null, bill: null, poll: null,
    pay: { mode: 'mine', parts: 2, tipPct: 0 },
  };
  function pickLang() {
    const n = (navigator.language || 'en').slice(0, 2).toLowerCase();
    return I.langs[n] ? n : 'en';
  }
  const t = (k, vars) => {
    const e = I.ui[k]; let s = e ? (e[S.lang] || e.en) : k;
    if (vars) for (const [a, b] of Object.entries(vars)) s = s.replace(`{${a}}`, b);
    return s;
  };
  const tl = (obj) => (obj && (obj[S.lang] || obj.en)) || '';
  const an = (code) => tl(I.allergens[code]) || code;
  const dn = (code) => tl(I.diets[code]) || code;
  const pi = (n) => `${Number(n).toLocaleString(S.lang, { maximumFractionDigits: 3 })} Pi`;

  function toast(msg, ms = 2600) {
    const el = $('#toast'); el.textContent = msg; el.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('on'), ms);
  }

  async function api(path, opts = {}) {
    const headers = { 'content-type': 'application/json' };
    if (S.session) headers.authorization = `Bearer ${S.session}`;
    const r = await fetch(path, { ...opts, headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && S.session) { signOutLocal(); }
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
    return j;
  }

  // ---------- Pi SDK wrapper (real SDK in live mode, demo wallet in mock mode) ----------
  const Pay = {
    live() { return S.cfg && S.cfg.mode === 'live'; },
    inPiBrowser() { return /PiBrowser/i.test(navigator.userAgent) || location.hostname.endsWith('.minepi.com') || window.self !== window.top; },
    init() {
      if (this.live() && window.Pi) window.Pi.init({ version: '2.0', sandbox: !!S.cfg.sandbox });
    },
    async authenticate() {
      if (this.live()) {
        if (!window.Pi) throw new Error('Pi SDK not loaded');
        const auth = await Promise.race([
          window.Pi.authenticate(['username', 'payments'], onIncompletePaymentFound),
          new Promise((_, rej) => setTimeout(() => rej(new Error(t('openInPiBrowser'))), 15000)),
        ]);
        return auth.accessToken;
      }
      const name = await demoSignIn();
      return `mock:${name}`;
    },
    createPayment(data, cb) {
      if (this.live()) return window.Pi.createPayment(data, cb);
      return demoWallet(data, cb);
    },
  };

  async function onIncompletePaymentFound(payment) {
    try {
      // Session may not exist yet at this point; retry after sign-in completes.
      S.pendingIncomplete = payment.identifier;
      if (S.session) await api('/api/payments/incomplete', { method: 'POST', body: { paymentId: payment.identifier } });
      S.pendingIncomplete = null;
    } catch (e) { console.warn('incomplete payment', e); }
  }

  async function signIn() {
    try {
      const accessToken = await Pay.authenticate();
      const r = await api('/api/auth', { method: 'POST', body: { accessToken } });
      S.session = r.session; S.user = r.user;
      localStorage.setItem('sp.session', S.session); localStorage.setItem('sp.user', JSON.stringify(S.user));
      if (S.pendingIncomplete) await onIncompletePaymentFound({ identifier: S.pendingIncomplete });
      // merge passport: local edits made before sign-in win if the server one is empty
      const me = await api('/api/me');
      if (!me.passport.avoid.length && !me.passport.diets.length && (S.passport.avoid.length || S.passport.diets.length)) {
        await api('/api/passport', { method: 'PUT', body: S.passport });
      } else { S.passport = me.passport; savePassportLocal(); }
      renderTop(); route();
      return true;
    } catch (e) {
      if (e && e.message !== 'cancelled') toast(e.message || 'Sign-in failed', 4000);
      return false;
    }
  }
  function signOutLocal() {
    S.session = null; S.user = null;
    localStorage.removeItem('sp.session'); localStorage.removeItem('sp.user');
    renderTop();
  }
  const savePassportLocal = () => localStorage.setItem('sp.passport', JSON.stringify(S.passport));

  // ---------- sheets ----------
  function openSheet(html, onMount) {
    const sh = $('#sheet');
    sh.innerHTML = `<div class="panel">${html}</div>`;
    sh.hidden = false;
    sh.onclick = (e) => { if (e.target === sh) closeSheet(); };
    document.addEventListener('keydown', escClose);
    onMount && onMount(sh);
    const f = sh.querySelector('[autofocus], button, input'); f && f.focus();
  }
  function escClose(e) { if (e.key === 'Escape') closeSheet(); }
  function closeSheet() { const sh = $('#sheet'); sh.hidden = true; sh.innerHTML = ''; document.removeEventListener('keydown', escClose); if (S.onSheetClose) { const f = S.onSheetClose; S.onSheetClose = null; f(); } }

  function demoSignIn() {
    return new Promise((resolve, reject) => {
      S.onSheetClose = () => reject(new Error('cancelled'));
      openSheet(`
        <button class="btn small ghost close" data-x>${t('close')}</button>
        <h2 id="sheet-title">${t('signin')}</h2>
        <div class="wallet"><div class="note">Demo mode: this stands in for the Pi Browser sign-in. No Pi account is touched.</div>
        <form class="form" id="demo-auth"><label>Demo Pi username<input type="text" id="demo-user" value="${esc(localStorage.getItem('sp.demoUser') || 'ana_demo')}" pattern="[a-z0-9_]{3,20}" required autofocus></label>
        <button class="btn block" type="submit">${t('signin')}</button></form></div>`, (sh) => {
        sh.querySelector('[data-x]').onclick = closeSheet;
        sh.querySelector('#demo-auth').onsubmit = (e) => {
          e.preventDefault();
          const v = sh.querySelector('#demo-user').value.trim().toLowerCase();
          if (!/^[a-z0-9_]{3,20}$/.test(v)) return toast('3-20 letters, digits or _');
          localStorage.setItem('sp.demoUser', v);
          S.onSheetClose = null; closeSheet(); resolve(v);
        };
      });
    });
  }

  // Simulated Pi wallet sheet: follows the exact U2A callback order of Pi.createPayment.
  async function demoWallet(data, cb) {
    let payment;
    try { payment = await api('/api/mock/payments', { method: 'POST', body: data }); }
    catch (e) { cb.onError(e, null); return; }
    try { await cb.onReadyForServerApproval(payment.identifier); }
    catch (e) { cb.onError(e, payment); return; }
    S.onSheetClose = () => cb.onCancel(payment.identifier);
    openSheet(`
      <h2 id="sheet-title">Confirm payment</h2>
      <div class="wallet">
        <div class="note">Demo wallet: simulated Test-π. No real or test Pi moves. In the Pi Browser this is the native Pi wallet sheet.</div>
        <div class="amt">${pi(data.amount)}</div>
        <div class="line"><span>To</span><b>${esc(data.memo)}</b></div>
        <div class="line"><span>Network</span><b>Pi Testnet (simulated)</b></div>
        <div class="line"><span>Payment ID</span><small>${esc(payment.identifier)}</small></div>
        <div class="row" style="margin-top:14px"><button class="btn ghost" data-no>Cancel</button><button class="btn accent" data-yes autofocus>Confirm</button></div>
      </div>`, (sh) => {
      sh.querySelector('[data-no]').onclick = closeSheet;
      sh.querySelector('[data-yes]').onclick = async (e) => {
        e.target.disabled = true; e.target.textContent = 'Signing…';
        try {
          const signed = await api(`/api/mock/payments/${payment.identifier}/sign`, { method: 'POST', body: {} });
          S.onSheetClose = null; closeSheet();
          await cb.onReadyForServerCompletion(payment.identifier, signed.transaction.txid);
        } catch (err) { S.onSheetClose = null; closeSheet(); cb.onError(err, payment); }
      };
    });
  }

  // ---------- safety ----------
  function evaluate(d, p) {
    const avoid = new Set(p.avoid);
    const hits = d.allergens.filter((a) => avoid.has(a));
    const traceHits = d.traces.filter((a) => avoid.has(a) && !hits.includes(a));
    const tags = new Set(d.tags); const dietMiss = [];
    for (const x of p.diets) {
      if (x === 'vegan' && !tags.has('vegan')) dietMiss.push(x);
      else if (x === 'vegetarian' && !(tags.has('vegetarian') || tags.has('vegan'))) dietMiss.push(x);
      else if (x === 'no-alcohol' && tags.has('alcohol')) dietMiss.push(x);
      else if (x === 'no-pork' && tags.has('pork')) dietMiss.push(x);
    }
    const verdict = hits.length ? 'contains' : dietMiss.length ? 'diet' : traceHits.length ? 'traces' : 'safe';
    return { verdict, hits, traceHits, dietMiss };
  }
  function verdictPill(v, hasPassport) {
    if (!hasPassport) return '';
    if (v.verdict === 'safe') return `<span class="verdict safe"><span aria-hidden="true">✓</span>${t('safe')}</span>`;
    if (v.verdict === 'traces') return `<span class="verdict traces"><span aria-hidden="true">!</span>${t('traces')}: ${v.traceHits.map(an).join(', ')}</span>`;
    if (v.verdict === 'contains') return `<span class="verdict contains"><span aria-hidden="true">✕</span>${t('contains')}: ${v.hits.map(an).join(', ')}</span>`;
    return `<span class="verdict diet"><span aria-hidden="true">✕</span>${t('notDiet')} ${v.dietMiss.map(dn).join(', ')}</span>`;
  }

  // ---------- views ----------
  function renderTop() {
    const sel = $('#lang');
    sel.innerHTML = Object.entries(I.langs).map(([k, v]) => `<option value="${k}" ${k === S.lang ? 'selected' : ''}>${v}</option>`).join('');
    sel.onchange = () => { S.lang = sel.value; localStorage.setItem('sp.lang', S.lang); document.documentElement.lang = S.lang; renderTop(); route(); };
    const b = $('#signin');
    b.textContent = S.user ? `@${S.user.username}` : t('signin');
    b.onclick = S.user ? () => { if (confirm('Sign out?')) { signOutLocal(); route(); } } : signIn;
    const demo = S.cfg && S.cfg.mode === 'mock';
    const ban = $('#demo-banner');
    ban.hidden = !demo;
    ban.textContent = 'Public demo: Pi sign-in and payments are simulated (no Pi moves). Live build uses the Pi SDK on Pi Testnet.';
    $('#foot-mode').textContent = demo ? 'Demo mode' : (S.cfg && S.cfg.sandbox ? 'Pi Testnet (sandbox)' : 'Pi');
  }

  function viewHome() {
    stopPoll();
    main.className = '';
    main.innerHTML = `
      <section class="hero">
        <h1>${t('heroTitle')}</h1>
        <p>${t('heroSub')}</p>
        <div class="grid2">
          <a class="btn accent block" href="/r/lumen-kitchen?t=4" data-link>${t('tryDemo')}</a>
          <a class="btn ghost block" href="/passport" data-link>${t('myPassport')}</a>
        </div>
      </section>
      <ol class="steps">
        <li>${t('step1')}</li><li>${t('step2')}</li><li>${t('step3')}</li><li>${t('step4')}</li>
      </ol>
      <div class="card"><h3>${t('forVenues')}</h3>
        <p style="color:var(--muted);margin:0 0 12px">Menu with the 14 EU allergens, table QR codes, a kitchen screen with allergy alerts, and pay-at-table in Pi. Free during the pilot.</p>
        <div class="row"><a class="btn small" href="/owner" data-link>Open venue tools</a><a class="btn small ghost" href="/k/lumen-kitchen" data-link>Demo kitchen screen</a></div>
      </div>`;
  }

  function passportSummary() {
    const p = S.passport;
    const list = [...p.avoid.map(an), ...p.diets.map(dn)];
    return `<div class="passbar"><div><div class="who">${t('myPassport')}${S.user ? ` · @${esc(S.user.username)}` : ''}</div>
      <div class="list">${list.length ? `${t('avoiding')}: ${esc(list.join(', '))}` : t('noPassport')}</div></div>
      <a class="btn small ghost" href="/passport?back=${encodeURIComponent(location.pathname + location.search)}" data-link>${t('edit')}</a></div>`;
  }

  async function viewVenue(slug, table) {
    stopPoll();
    main.className = '';
    try { S.venue = await api(`/api/r/${slug}`); } catch (e) { main.innerHTML = `<p>${esc(e.message)}</p>`; return; }
    S.table = table && table >= 1 && table <= S.venue.restaurant.tables ? table : null;
    renderVenue();
    if (S.table) { await refreshBill(); startPoll(); }
  }

  function renderVenue() {
    const { restaurant: r, dishes } = S.venue;
    const has = S.passport.avoid.length + S.passport.diets.length > 0;
    let hidden = 0; let html = '';
    let lastSection = null;
    for (const d of dishes) {
      if (!d.available) continue;
      const v = evaluate(d, S.passport);
      if (has && S.hideUnsafe && (v.verdict === 'contains' || v.verdict === 'diet')) { hidden++; continue; }
      if (d.section !== lastSection) { html += `<h2 class="section-h">${esc(d.section)}</h2>`; lastSection = d.section; }
      const badges = d.allergens.map((a) => `<span class="al ${v.hits.includes(a) ? 'hit' : ''}">${esc(an(a))}</span>`).join('')
        + d.traces.map((a) => `<span class="al trace ${v.traceHits.includes(a) ? 'hit' : ''}">${t('traces')}: ${esc(an(a))}</span>`).join('');
      html += `<article class="dish ${v.verdict}" aria-label="${esc(tl(d.name))}">
        <h3>${esc(tl(d.name))}</h3><div class="price">${pi(d.price)}</div>
        <p>${esc(tl(d.description))}</p>
        <div class="meta">${verdictPill(v, has)}${badges}</div>
        ${S.table ? `<div class="dish-actions"><button class="btn small" data-add="${d.id}" aria-label="${t('add')} ${esc(tl(d.name))}">+ ${t('add')}</button></div>` : ''}
      </article>`;
    }
    main.innerHTML = `
      <div class="venue-head"><div><h1>${esc(r.name)}</h1><p>${esc(r.tagline)}</p></div>
        ${S.table ? `<span class="chip table">${t('table')} ${S.table}</span>` : ''}</div>
      ${passportSummary()}
      ${has ? `<label class="toggle"><input type="checkbox" id="hide" ${S.hideUnsafe ? 'checked' : ''}> ${t('hideUnsafe')}</label>` : ''}
      ${hidden ? `<p class="hidden-note">${t('hiddenN', { n: hidden })}</p>` : ''}
      ${html}
      ${S.table ? '<div class="basketbar" id="basketbar"></div>' : ''}`;
    const hide = $('#hide');
    if (hide) hide.onchange = () => { S.hideUnsafe = hide.checked; localStorage.setItem('sp.hide', hide.checked ? '1' : '0'); renderVenue(); };
    main.querySelectorAll('[data-add]').forEach((b) => b.onclick = () => addDish(b.dataset.add, b));
    renderBasketBar();
  }

  function renderBasketBar() {
    const bar = $('#basketbar'); if (!bar) return;
    const st = S.bill;
    const n = st ? st.basket.reduce((s, i) => s + i.qty, 0) : 0;
    const left = st ? st.totals.outstanding : 0;
    const label = n ? `${t('tableBasket')} · ${n} ${t('items')}` : left > 0 ? `${t('left')}: ${pi(left)}` : t('tableBasket');
    const right = n ? pi(st.basket.reduce((s, i) => s + i.qty * i.price, 0)) : left > 0 ? t('payYourPart') : '';
    bar.innerHTML = `<button class="btn" id="openbill"><span>${label}</span><span>${right}</span></button>`;
    $('#openbill').onclick = openBill;
  }

  async function ensureSignedIn() {
    if (S.session) return true;
    if (Pay.live() && !Pay.inPiBrowser()) { toast(t('openInPiBrowser'), 5000); return false; }
    return signIn();
  }

  async function addDish(id, btn) {
    if (!(await ensureSignedIn())) return;
    btn && (btn.disabled = true);
    try {
      S.bill = await api(`/api/r/${S.venue.restaurant.slug}/table/${S.table}/items`, { method: 'POST', body: { dishId: id, qty: 1 } });
      toast(t('added')); renderBasketBar();
    } catch (e) { toast(e.message); }
    btn && (btn.disabled = false);
  }

  async function refreshBill() {
    if (!S.venue || !S.table) return;
    try { S.bill = await api(`/api/r/${S.venue.restaurant.slug}/table/${S.table}`); renderBasketBar(); if (!$('#sheet').hidden && $('#bill-panel')) renderBillSheet(); } catch {}
  }
  function startPoll() { stopPoll(); S.poll = setInterval(refreshBill, 5000); }
  function stopPoll() { if (S.poll) clearInterval(S.poll); S.poll = null; }

  function openBill() { openSheet('<div id="bill-panel"></div>'); renderBillSheet(); }

  function renderBillSheet() {
    const el = $('#bill-panel'); if (!el) return;
    const st = S.bill || { basket: [], rounds: [], shares: [], totals: { total: 0, paid: 0, pending: 0, outstanding: 0 } };
    const line = (i) => `<div class="line"><span>${i.qty}× ${esc(tl(i.name))} <small>${t('by')} @${esc(i.by)}</small></span>
      <span>${pi(i.qty * i.price)} ${i.mine && el.dataset.basket !== '0' && i._basket ? `<button class="btn small ghost" data-rm="${i.id}">${t('remove')}</button>` : ''}</span></div>`;
    const basket = st.basket.map((i) => line({ ...i, _basket: true })).join('');
    const rounds = st.rounds.map((r) => `<div style="margin-top:8px"><b>${t('round')} ${r.no}</b> <span class="status ${r.status}">${t('status_' + r.status)}</span>${r.items.map(line).join('')}</div>`).join('');
    const shares = st.shares.map((s) => `<div class="line"><span>@${esc(s.by)} <span class="status ${s.status}">${s.status === 'paid' ? t('paid') : '…'}</span></span><span>${pi(s.amount)}${s.tip ? ` <small>(${t('tip')} ${pi(s.tip)})</small>` : ''}</span></div>`).join('');
    const canPay = st.totals.outstanding > 0;
    el.innerHTML = `
      <button class="btn small ghost close" data-x>${t('close')}</button>
      <h2 id="sheet-title">${t('table')} ${S.table} · ${esc(S.venue.restaurant.name)}</h2>
      <h3>${t('tableBasket')}</h3>
      ${basket || `<p style="color:var(--muted)">${t('empty')}</p>`}
      ${st.basket.length ? `<button class="btn block" data-send style="margin-top:10px">${t('sendKitchen')}</button>` : ''}
      ${st.rounds.length ? `<h3 style="margin-top:18px">${t('sentRounds')}</h3>${rounds}` : ''}
      ${st.rounds.length ? `
        <div class="tot"><span>${t('billTotal')}</span><span>${pi(st.totals.total)}</span></div>
        ${shares}
        <div class="tot"><span>${t('left')}</span><span>${pi(st.totals.outstanding)}</span></div>` : ''}
      ${canPay ? `
        <h3>${t('payYourPart')}</h3>
        <div class="seg" role="group" aria-label="${t('payYourPart')}">
          ${['mine', 'equal', 'full'].map((m) => `<button data-mode="${m}" aria-pressed="${S.pay.mode === m}">${t({ mine: 'myItems', equal: 'splitEq', full: 'whole' }[m])}</button>`).join('')}
        </div>
        ${S.pay.mode === 'equal' ? `<label class="toggle">÷ <input type="number" id="parts" min="2" max="20" value="${S.pay.parts}" style="width:80px"> ${t('people')}</label>` : ''}
        <div>${t('tip')}</div>
        <div class="tips" role="group" aria-label="${t('tip')}">${[0, 5, 10, 15].map((p) => `<button data-tip="${p}" aria-pressed="${S.pay.tipPct === p}">${p}%</button>`).join('')}</div>
        <button class="btn accent block" data-pay>${t('payYourPart')} →</button>` : ''}
      ${S.lastReceipt ? `<div class="receipt">${esc(S.lastReceipt)}</div>` : ''}`;
    el.querySelector('[data-x]').onclick = closeSheet;
    el.querySelectorAll('[data-rm]').forEach((b) => b.onclick = async () => {
      try { await api(`/api/items/${b.dataset.rm}`, { method: 'DELETE' }); await refreshBill(); } catch (e) { toast(e.message); }
    });
    const send = el.querySelector('[data-send]');
    if (send) send.onclick = async () => {
      if (!(await ensureSignedIn())) return;
      send.disabled = true;
      try { S.bill = await api(`/api/r/${S.venue.restaurant.slug}/table/${S.table}/send`, { method: 'POST', body: {} }); toast(t('sent')); renderBillSheet(); renderBasketBar(); }
      catch (e) { toast(e.message); send.disabled = false; }
    };
    el.querySelectorAll('[data-mode]').forEach((b) => b.onclick = () => { S.pay.mode = b.dataset.mode; renderBillSheet(); });
    el.querySelectorAll('[data-tip]').forEach((b) => b.onclick = () => { S.pay.tipPct = Number(b.dataset.tip); renderBillSheet(); });
    const parts = el.querySelector('#parts'); if (parts) parts.onchange = () => { S.pay.parts = Math.max(2, Math.min(20, Number(parts.value) || 2)); };
    const pay = el.querySelector('[data-pay]'); if (pay) pay.onclick = () => payShare(pay);
  }

  async function payShare(btn) {
    if (!(await ensureSignedIn())) return;
    btn.disabled = true;
    let share;
    try {
      share = await api(`/api/r/${S.venue.restaurant.slug}/table/${S.table}/shares`, { method: 'POST', body: S.pay });
    } catch (e) { toast(e.message); btn.disabled = false; return; }
    btn.textContent = t('payN', { n: share.amount });
    const done = (msg) => { toast(msg, 4000); refreshBill(); };
    Pay.createPayment({ amount: share.amount, memo: share.memo, metadata: share.metadata }, {
      onReadyForServerApproval: (paymentId) => api('/api/payments/approve', { method: 'POST', body: { paymentId } }),
      onReadyForServerCompletion: async (paymentId, txid) => {
        try {
          const r = await api('/api/payments/complete', { method: 'POST', body: { paymentId, txid } });
          S.lastReceipt = `✓ ${t('paidOk', { n: share.amount })} txid ${txid}`;
          done(r.closed ? t('billClosed') : t('paidOk', { n: share.amount }));
          if (!$('#bill-panel')) openBill();
        } catch (e) { toast(e.message, 5000); }
      },
      onCancel: (paymentId) => { api('/api/payments/cancelled', { method: 'POST', body: { paymentId } }).catch(() => {}); toast('Payment cancelled'); refreshBill(); },
      onError: (err) => { toast((err && err.message) || 'Payment error', 5000); refreshBill(); },
    });
  }

  function viewPassport() {
    stopPoll();
    main.className = '';
    const p = S.passport;
    const back = new URLSearchParams(location.search).get('back');
    main.innerHTML = `
      <h1>${t('passportTitle')}</h1>
      <p style="color:var(--muted)">${t('passportSub')}</p>
      <form id="pp">
        <h2 class="section-h">${t('allergensH')}</h2>
        <div class="pgrid">${S.cfg.allergens.map((a) => `<label><input type="checkbox" name="a" value="${a}" ${p.avoid.includes(a) ? 'checked' : ''}>${esc(an(a))}</label>`).join('')}</div>
        <h2 class="section-h">${t('dietsH')}</h2>
        <div class="pgrid">${S.cfg.diets.map((d) => `<label><input type="checkbox" name="d" value="${d}" ${p.diets.includes(d) ? 'checked' : ''}>${esc(dn(d))}</label>`).join('')}</div>
        <label class="toggle" style="margin-top:14px"><input type="checkbox" id="sk" ${p.share_with_kitchen !== false ? 'checked' : ''}> ${t('shareKitchen')}</label>
        <div class="row" style="margin-top:14px"><button class="btn" type="submit">${t('save')}</button>
        ${back ? `<a class="btn ghost" href="${esc(back)}" data-link>${t('back')}</a>` : ''}</div>
        ${!S.user ? `<p style="color:var(--muted);font-size:14px">${t('signin')}: saves the passport to your Pi account so it follows you.</p>` : ''}
      </form>`;
    $('#pp').onsubmit = async (e) => {
      e.preventDefault();
      S.passport = {
        avoid: [...main.querySelectorAll('input[name=a]:checked')].map((x) => x.value),
        diets: [...main.querySelectorAll('input[name=d]:checked')].map((x) => x.value),
        share_with_kitchen: $('#sk').checked,
      };
      savePassportLocal();
      if (S.session) { try { await api('/api/passport', { method: 'PUT', body: S.passport }); } catch (err) { toast(err.message); return; } }
      toast(t('saved'));
      if (back) navigate(back);
    };
  }

  async function viewKitchen(slug) {
    stopPoll();
    main.className = 'wide';
    const draw = async () => {
      let k;
      try { k = await api(`/api/kitchen/${slug}`); } catch (e) { main.innerHTML = `<h1>Kitchen</h1><p>${esc(e.message)}</p>${!S.user ? `<button class="btn" id="ks">${t('signin')}</button>` : ''}`; const ks = $('#ks'); if (ks) ks.onclick = signIn; return; }
      const col = (st, label, next, nextLabel) => `<section class="kcol"><h2>${label}</h2>${k.rounds.filter((r) => r.status === st).map((r) => `
        <div class="ticket"><h3><span>${t('table')} ${r.table} · ${t('round')} ${r.no}</span><small>${new Date(r.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small></h3>
        ${r.allergyNote.length ? `<div class="alert" role="alert">⚠ Allergy at this table: ${esc(r.allergyNote.map((a) => I.allergens[a] ? I.allergens[a].en : a).join(', '))}</div>` : ''}
        ${r.items.map((i) => `<div class="line"><span>${i.qty}× ${esc(i.name)}</span>${i.conflict.length ? `<span class="conflict">CHECK: ${esc(i.conflict.map((a) => I.allergens[a] ? I.allergens[a].en : a).join(', '))}</span>` : ''}</div>`).join('')}
        ${next ? `<button class="btn small block" style="margin-top:8px" data-next="${r.id}" data-st="${next}">${nextLabel}</button>` : ''}</div>`).join('') || '<p style="color:var(--muted)">—</p>'}</section>`;
      main.innerHTML = `<div class="venue-head"><div><h1>${esc(k.restaurant.name)} · Kitchen</h1><p>Orders in rounds. Allergy alerts come from guests' passports, never their names.</p></div></div>
        <div class="kitchen">${col('new', 'New', 'cooking', 'Start')}${col('cooking', 'Cooking', 'ready', 'Ready')}${col('ready', 'Ready', 'served', 'Served')}</div>
        <h2 class="section-h">Open tables</h2>
        ${k.tables.map((x) => `<div class="line"><span>${t('table')} ${x.table}</span><span>${t('billTotal')} ${pi(x.totals.total)} · ${t('paid')} ${pi(x.totals.paid)} · ${t('left')} ${pi(x.totals.outstanding)}</span></div>`).join('') || '<p style="color:var(--muted)">—</p>'}`;
      main.querySelectorAll('[data-next]').forEach((b) => b.onclick = async () => { b.disabled = true; try { await api(`/api/kitchen/rounds/${b.dataset.next}`, { method: 'POST', body: { status: b.dataset.st } }); } catch (e) { toast(e.message); } draw(); });
    };
    await draw();
    S.poll = setInterval(draw, 4000);
  }

  async function viewOwner() {
    stopPoll();
    main.className = '';
    if (!S.user) {
      main.innerHTML = `<h1>Venue tools</h1><p style="color:var(--muted)">Sign in with Pi to create your venue, add dishes with allergens, print table QR codes and open the kitchen screen. Payments go to the venue's Pi wallet.</p><button class="btn" id="os">${t('signin')}</button>`;
      $('#os').onclick = signIn; return;
    }
    const me = await api('/api/me');
    main.innerHTML = `<h1>Venue tools</h1>
      ${me.venues.map((v) => `<div class="card" style="margin-bottom:10px"><h3>${esc(v.name)}</h3>
        <div class="row"><a class="btn small" href="/owner/menu/${v.slug}" data-link>Menu</a><a class="btn small ghost" href="/k/${v.slug}" data-link>Kitchen</a><a class="btn small ghost" href="/owner/qr/${v.slug}" data-link>QR codes</a></div></div>`).join('')}
      <div class="card"><h3>New venue</h3><form class="form" id="nv">
        <label>Venue name<input type="text" id="vn" required minlength="2" maxlength="60"></label>
        <label>Tables<input type="number" id="vt" min="1" max="200" value="10"></label>
        <button class="btn" type="submit">Create venue</button></form></div>`;
    $('#nv').onsubmit = async (e) => {
      e.preventDefault();
      try { const r = await api('/api/venues', { method: 'POST', body: { name: $('#vn').value, tables: Number($('#vt').value) } }); navigate(`/owner/menu/${r.slug}`); }
      catch (err) { toast(err.message); }
    };
  }

  async function viewOwnerMenu(slug) {
    stopPoll();
    const v = await api(`/api/r/${slug}`);
    const box = (name, list) => S.cfg.allergens.map((a) => `<label><input type="checkbox" name="${name}" value="${a}">${esc(an(a))}</label>`).join('');
    main.innerHTML = `<h1>${esc(v.restaurant.name)} · Menu</h1>
      ${v.dishes.map((d) => `<div class="line"><span>${esc(tl(d.name))} <small>${d.allergens.map(an).join(', ') || 'no allergens'}</small></span>
        <span>${pi(d.price)} ${v.restaurant.owner ? `<button class="btn small ghost" data-av="${d.id}" data-on="${d.available ? 0 : 1}">${d.available ? 'Mark sold out' : 'Back on'}</button>` : ''}</span></div>`).join('') || '<p>No dishes yet.</p>'}
      ${v.restaurant.owner ? `<div class="card" style="margin-top:16px"><h3>Add a dish</h3><form class="form" id="nd">
        <label>Name<input type="text" id="dn" required maxlength="80"></label>
        <label>Section<input type="text" id="ds" value="Mains" maxlength="40"></label>
        <label>Price (Pi)<input type="number" id="dp" min="0.001" step="0.001" required></label>
        <label>Description<input type="text" id="dd" maxlength="300"></label>
        <b>Contains</b><div class="pgrid">${box('al')}</div>
        <b>May contain traces of</b><div class="pgrid">${box('tr')}</div>
        <b>Tags</b><div class="pgrid">${['vegan', 'vegetarian', 'spicy', 'alcohol', 'pork'].map((x) => `<label><input type="checkbox" name="tg" value="${x}">${x}</label>`).join('')}</div>
        <button class="btn" type="submit">Add dish</button></form></div>` : ''}
      <p><a href="/r/${slug}?t=1" data-link>Preview as guest at table 1 →</a></p>`;
    main.querySelectorAll('[data-av]').forEach((b) => b.onclick = async () => { await api(`/api/dishes/${b.dataset.av}`, { method: 'PATCH', body: { available: b.dataset.on === '1' } }); viewOwnerMenu(slug); });
    const f = $('#nd');
    if (f) f.onsubmit = async (e) => {
      e.preventDefault();
      const vals = (n) => [...f.querySelectorAll(`input[name=${n}]:checked`)].map((x) => x.value);
      try {
        await api(`/api/venues/${slug}/dishes`, { method: 'POST', body: { name: $('#dn').value, section: $('#ds').value, price: Number($('#dp').value), description: $('#dd').value, allergens: vals('al'), traces: vals('tr'), tags: vals('tg') } });
        toast(t('saved')); viewOwnerMenu(slug);
      } catch (err) { toast(err.message); }
    };
  }

  async function viewQr(slug) {
    stopPoll();
    const v = await api(`/api/r/${slug}`);
    const n = v.restaurant.tables;
    main.innerHTML = `<div class="noprint"><h1>${esc(v.restaurant.name)} · Table QR codes</h1><p>Print and place one on each table. Guests scan with the Pi Browser to order and pay, or any camera to read the menu.</p>
      <button class="btn small" onclick="window.print()">Print</button></div>
      <div class="qrsheet" style="margin-top:14px">${Array.from({ length: n }, (_, i) => `<figure><img src="/qr/${slug}/${i + 1}.svg" alt="QR code for table ${i + 1}" loading="lazy"><figcaption><b>${esc(v.restaurant.name)}</b><br>${t('table')} ${i + 1}</figcaption></figure>`).join('')}</div>`;
  }

  // ---------- router ----------
  function navigate(href) { history.pushState({}, '', href); route(); window.scrollTo(0, 0); }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[data-link]');
    if (a && a.origin === location.origin) { e.preventDefault(); navigate(a.getAttribute('href')); }
  });
  window.addEventListener('popstate', route);

  function route() {
    closeSheetSilently();
    const p = location.pathname; let m;
    if ((m = p.match(/^\/r\/([a-z0-9-]+)$/))) return viewVenue(m[1], Number(new URLSearchParams(location.search).get('t')) || null);
    if ((m = p.match(/^\/k\/([a-z0-9-]+)$/))) return viewKitchen(m[1]);
    if ((m = p.match(/^\/owner\/menu\/([a-z0-9-]+)$/))) return viewOwnerMenu(m[1]);
    if ((m = p.match(/^\/owner\/qr\/([a-z0-9-]+)$/))) return viewQr(m[1]);
    if (p === '/owner') return viewOwner();
    if (p === '/passport') return viewPassport();
    return viewHome();
  }
  function closeSheetSilently() { S.onSheetClose = null; const sh = $('#sheet'); sh.hidden = true; sh.innerHTML = ''; }

  (async function boot() {
    document.documentElement.lang = S.lang;
    try { S.cfg = await api('/api/config'); } catch { S.cfg = { mode: 'mock', sandbox: true, allergens: Object.keys(I.allergens), diets: Object.keys(I.diets) }; }
    Pay.init();
    renderTop();
    route();
  })();
})();

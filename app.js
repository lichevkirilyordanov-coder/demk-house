/* ============================================================
   CASA DEMK · logica
   - turni: rotazione di 4 settimane dal PDF, ripetuta all'infinito
     a partire da lunedì 30 novembre 2026
   - dati condivisi (turni fatti, cambi, segnalazioni, post) su Firebase,
     oppure solo su questo telefono se Firebase non è configurato
   ============================================================ */
(() => {
  'use strict';
  const icon = window.icon;

  // ---------- Coinquilini ----------
  const PEOPLE = {
    marco:  { nick: 'Marco',  ini: 'M' },
    davide: { nick: 'Davide', ini: 'D' },
    kiril:  { nick: 'Kiril',  ini: 'K' },
    enrico: { nick: 'Leryn',  ini: 'L', real: 'Enrico' }
  };
  const IDS = Object.keys(PEOPLE);

  // ---------- Turni (dal PDF) ----------
  const KINDS = {
    SM: { label: 'Scopa + mocio', icon: 'mocio', help: 'Spazzare e lavare per terra ovunque, tutti i locali.' },
    S:  { label: 'Scopa',         icon: 'scopa', help: 'Spazzare ovunque, tutti i locali.' },
    B:  { label: 'Bagno',         icon: 'bagno', help: 'Lavare tutto con la candeggina e spazzare per terra.' }
  };
  // ROT[settimana 0-3][giorno 0=lun … 6=dom]
  const ROT = [
    [[], [['SM','marco'],['B','enrico']], [['S','kiril']],  [['S','marco'],['B','davide']], [['S','enrico']], [['SM','davide'],['B','kiril']],  []],
    [[], [['SM','enrico'],['B','kiril']], [['S','davide']], [['S','enrico'],['B','marco']], [['S','kiril']],  [['SM','marco'],['B','davide']],  []],
    [[], [['SM','kiril'],['B','davide']], [['S','marco']],  [['S','kiril'],['B','enrico']], [['S','davide']], [['SM','enrico'],['B','marco']],  []],
    [[], [['SM','davide'],['B','marco']], [['S','enrico']], [['S','davide'],['B','kiril']], [['S','marco']],  [['SM','kiril'],['B','enrico']],  []]
  ];
  const ANCHOR = Date.UTC(2026, 10, 30); // lun 30 nov 2026
  const LAUNCH = Date.UTC(2026, 11, 15); // da qui si contano i turni saltati
  const DAY = 86400000;
  const DOW = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
  const DOW_LONG = ['lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato', 'domenica'];
  const MONTHS = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
  const MONTHS_LONG = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];

  const utcOf = d => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const todayUtc = () => utcOf(new Date());
  const keyOf = t => new Date(t).toISOString().slice(0, 10);
  const dowOf = t => ((Math.floor((t - ANCHOR) / DAY) % 7) + 7) % 7;
  const weekOf = t => Math.floor((t - ANCHOR) / DAY / 7);
  const rotOf = w => ((w % 4) + 4) % 4;
  const mondayOf = w => ANCHOR + w * 7 * DAY;
  const dnum = t => new Date(t).getUTCDate();
  const fmt = t => `${dnum(t)} ${MONTHS[new Date(t).getUTCMonth()]}`;
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const dayLabel = t => `${DOW[dowOf(t)].toLowerCase()} ${fmt(t)}`;

  function tasksOn(t) {
    return ROT[rotOf(weekOf(t))][dowOf(t)].map(([k, p], i) => {
      const id = `${keyOf(t)}_${i}`;
      const sw = (state.swaps || {})[id];
      return { id, t, kind: k, who: sw ? sw.to : p, orig: p };
    });
  }
  function findTask(id) {
    const t = Date.UTC(...id.slice(0, 10).split('-').map((n, i) => i === 1 ? n - 1 : +n));
    return tasksOn(t).find(x => x.id === id);
  }
  function weekRange(w) {
    const a = mondayOf(w), b = a + 6 * DAY;
    return new Date(a).getUTCMonth() === new Date(b).getUTCMonth()
      ? `${dnum(a)} – ${dnum(b)} ${MONTHS[new Date(b).getUTCMonth()]}` : `${fmt(a)} – ${fmt(b)}`;
  }

  // ---------- Archivio dati ----------
  const LS_DATA = 'casaTurni.data';
  const LS_ME = 'casaDemk.me';
  const LS_SEEN = 'casaDemk.seenBacheca';
  const LS_THEME = 'casaDemk.theme';
  const LS_CALM = 'casaDemk.calm';
  function applyPrefs() {
    document.documentElement.dataset.theme = localStorage.getItem(LS_THEME) || 'night';
    document.documentElement.classList.toggle('calm', localStorage.getItem(LS_CALM) === '1');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = document.documentElement.dataset.theme === 'day' ? '#eef1f5' : '#111827';
  }
  applyPrefs();
  // Password di ognuno (impronta SHA-256, non il testo in chiaro).
  // Per cambiarla: printf 'nuova' | shasum -a 256
  const PASS = {
    marco:  '2d0c2af65b08856f715e848940be39eee91db7331153390db40863f0bf61025f',
    davide: '2d0c2af65b08856f715e848940be39eee91db7331153390db40863f0bf61025f',
    kiril:  '2d0c2af65b08856f715e848940be39eee91db7331153390db40863f0bf61025f',
    enrico: '2d0c2af65b08856f715e848940be39eee91db7331153390db40863f0bf61025f'
  };
  async function sha256(txt) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  let state = { done: {}, posts: {}, swaps: {}, away: {}, tonight: {}, pays: {}, nudges: {} };
  let db = null;
  let fbAuth = null;
  const FB = (window.CASA_CONFIG || {}).firebase || {};
  const FB_ON = !!(FB.apiKey && FB.databaseURL);
  // nome dell'account Firebase di ognuno (Marco è "mark", Enrico è "leryn")
  const ACCOUNT = Object.assign({ marco: 'mark', enrico: 'leryn' }, (window.CASA_CONFIG || {}).account);
  const emailOf = id => `${ACCOUNT[id] || id}@${(window.CASA_CONFIG || {}).emailDomain || 'demk.house'}`;
  const idOfEmail = email => { const n = String(email).split('@')[0]; return Object.keys(ACCOUNT).find(k => ACCOUNT[k] === n) || n; };
  try { state = Object.assign(state, JSON.parse(localStorage.getItem(LS_DATA) || '{}')); } catch (e) { /* si riparte */ }

  function setPath(path, value) {
    if (db) {
      const w = db.ref('casa/' + path).set(value);
      // cose nuove che gli altri devono sapere: dopo il salvataggio avvisa il "postino" (Cloudflare)
      if (value !== null && NOTIFY_URL && (/^posts\/[\w-]+(\/acceptedBy|\/comments\/[\w-]+)?$/.test(path) || /^nudges\/[\w-]+$/.test(path))) {
        w.then(() => fbAuth.currentUser && fbAuth.currentUser.getIdToken())
          .then(idToken => idToken && fetch(NOTIFY_URL.replace(/\/$/, '') + '/notify', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken, path }), keepalive: true
          }))
          .catch(() => {});
      }
      return;
    }
    const parts = path.split('/');
    let o = state;
    for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]] = o[parts[i]] || {};
    if (value === null) delete o[parts.at(-1)]; else o[parts.at(-1)] = value;
    localStorage.setItem(LS_DATA, JSON.stringify(state));
    render();
  }

  function startFirebase() {
    if (!FB_ON) return;
    const load = src => new Promise((ok, ko) => { const x = document.createElement('script'); x.src = src; x.onload = ok; x.onerror = ko; document.head.appendChild(x); });
    const v = 'https://www.gstatic.com/firebasejs/10.14.1/';
    let ref = null;
    load(v + 'firebase-app-compat.js')
      .then(() => Promise.all([load(v + 'firebase-auth-compat.js'), load(v + 'firebase-database-compat.js')]))
      .then(() => {
        firebase.initializeApp(FB);
        fbAuth = firebase.auth();
        fbAuth.onAuthStateChanged(user => {
          if (ref) { ref.off(); ref = null; db = null; }
          if (!user) {
            // sessione scaduta (Safari a volte la cancella): il nome resta, si chiede solo la password
            if (me()) openGate('login', me());
            return;
          }
          const id = idOfEmail(user.email);
          if (PEOPLE[id] && me() !== id) localStorage.setItem(LS_ME, id);
          db = firebase.database();
          ref = db.ref('casa');
          if (!window._demkConn) {
            window._demkConn = true;
            let t = null;
            db.ref('.info/connected').on('value', sn => {
              clearTimeout(t);
              if (sn.val()) { if (document.body.classList.contains('offline')) toast('Di nuovo online: tutto sincronizzato', 'check'); document.body.classList.remove('offline'); }
              else t = setTimeout(() => document.body.classList.add('offline'), 2500);
            });
          }
          setTimeout(() => enablePush(true), 1500);
          ref.on('value', snap => {
            const val = snap.val() || {};
            state = { done: val.done || {}, posts: val.posts || {}, swaps: val.swaps || {}, away: val.away || {}, tonight: val.tonight || {}, pays: val.pays || {}, nudges: val.nudges || {} };
            render();
          }, () => toast('Il database non mi fa entrare: controlla le regole', 'alert'));
        });
      })
      .catch(() => toast('Non riesco a collegarmi a Firebase', 'alert'));
  }
  window.addEventListener('storage', e => {
    if (e.key === LS_DATA && !db) { try { state = JSON.parse(e.newValue); render(); } catch (_) {} }
  });

  // ---------- Tastiera aperta: via la barra in basso (su iPhone finiva a metà schermo) ----------
  const isField = el => el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|date|time)$/.test(el.type)));
  document.addEventListener('focusin', e => { if (isField(e.target)) document.body.classList.add('typing'); });
  document.addEventListener('focusout', () => setTimeout(() => { if (!isField(document.activeElement)) document.body.classList.remove('typing'); }, 60));

  // ---------- Notifiche push ----------
  const VAPID = (window.CASA_CONFIG || {}).vapidKey || '';
  const NOTIFY_URL = (window.CASA_CONFIG || {}).notifyUrl || '';
  const isIos = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const pushSupported = () => 'serviceWorker' in navigator && 'Notification' in window && 'PushManager' in window;
  const pushState = () => {
    if (!FB_ON || !VAPID || !NOTIFY_URL) return 'off';
    if (isIos && !isInstalled()) return 'install';
    if (!pushSupported()) return 'no';
    return Notification.permission; // granted | denied | default
  };
  let pushBusy = false;
  async function enablePush(silent) {
    if (pushBusy || !db || !me()) return;
    const st = pushState();
    if (st === 'install') { if (!silent) toast('Su iPhone: Condividi → Aggiungi alla schermata Home, poi apri da lì', 'alert'); return; }
    if (st === 'no' || st === 'off') { if (!silent) toast('Questo telefono non supporta le notifiche', 'alert'); return; }
    if (st === 'denied') { if (!silent) toast('Notifiche bloccate: riattivale nelle impostazioni del telefono', 'lock'); return; }
    if (silent && st !== 'granted') return;
    pushBusy = true;
    try {
      if (!firebase.messaging) await new Promise((ok, ko) => { const x = document.createElement('script'); x.src = 'https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js'; x.onload = ok; x.onerror = ko; document.head.appendChild(x); });
      const reg = await navigator.serviceWorker.register('firebase-messaging-sw.js');
      if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') { if (!silent) toast('Notifiche non attivate', 'x'); return; }
      const msg = firebase.messaging();
      const token = await msg.getToken({ vapidKey: VAPID, serviceWorkerRegistration: reg });
      if (!token) throw new Error('niente token');
      await db.ref(`tokens/${me()}/${token.replace(/[^A-Za-z0-9_-]/g, '_').slice(-120)}`).set({ token, at: Date.now() });
      if (!msg._demkOn) { msg._demkOn = true; msg.onMessage(m => m.notification && toast(m.notification.title, 'stella')); }
      if (!silent) toast('Notifiche attive su questo telefono', 'check');
    } catch (e) {
      if (!silent) toast('Non riesco ad attivare le notifiche, riprova', 'alert');
    } finally { pushBusy = false; renderMenu(); }
  }

  // ---------- Utilità ----------
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const me = () => localStorage.getItem(LS_ME);
  const nick = id => PEOPLE[id]?.nick || '?';
  const av = (id, cls = '') => `<span class="av p-${id} ${cls}" aria-hidden="true">${PEOPLE[id]?.ini || '?'}</span>`;

  function ago(ts) {
    const s = Math.floor((Date.now() - ts) / 1000);
    if (s < 60) return 'adesso';
    if (s < 3600) return `${Math.floor(s / 60)} min fa`;
    if (s < 86400) return `${Math.floor(s / 3600)} h fa`;
    const d = Math.floor(s / 86400);
    return d === 1 ? 'ieri' : `${d} giorni fa`;
  }

  let toastTimer;
  function toast(msg, ic = 'check') {
    const el = $('#toast');
    el.innerHTML = `${icon(ic)}<span>${esc(msg)}</span>`;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }
  function confetti() {
    if (document.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cols = ['#58cc02', '#1cb0f6', '#ff9600', '#ce82ff', '#ffc800'];
    for (let i = 0; i < 26; i++) {
      const c = document.createElement('span');
      c.className = 'confetti';
      c.style.background = cols[i % cols.length];
      c.style.left = Math.random() * 100 + 'vw';
      c.style.animationDelay = Math.random() * 0.35 + 's';
      c.style.borderRadius = i % 2 ? '50%' : '3px';
      document.body.appendChild(c);
      setTimeout(() => c.remove(), 2000);
    }
  }
  const CHEERS = ['Casa splendente', 'Che profumino', 'Leggenda del mocio', 'Il bagno ti ringrazia', 'Pulito come mai', 'Grazie capo'];

  // ---------- Cose che mancano ----------
  const ITEMS = [
    ['Carta igienica', 'carta'], ['Scottex', 'scottex'], ['Olio', 'olio'],
    ['Detersivo piatti', 'piatti'], ['Sacchi spazzatura', 'sacchi'], ['Sapone mani', 'sapone'],
    ['Candeggina', 'candeggina'], ['Sale', 'sale'], ['Caffè', 'caffe'],
    ['Spugne', 'spugna'], ['Detersivo lavatrice', 'bucato'], ['Pasta', 'pasta']
  ];
  const iconFor = name => (ITEMS.find(([n]) => n.toLowerCase() === String(name).toLowerCase()) || [0, 'pacco'])[1];

  const posts = () => Object.entries(state.posts || {}).map(([id, p]) => ({ id, ...p })).sort((a, b) => b.at - a.at);
  const openMisses = () => posts().filter(p => p.type === 'manca' && !p.solvedBy);
  // fuori casa: { from, to } in giorni (UTC)
  const awayOf = p => (state.away || {})[p];
  const isAway = (p, t) => { const a = awayOf(p); return !!a && t >= a.from && t <= a.to; };
  // soldi: in centesimi; net[p] > 0 vuol dire che p deve dei soldi a me
  const euro = c => (Math.round(c) / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
  function balances() {
    const id = me();
    const net = Object.fromEntries(IDS.filter(p => p !== id).map(p => [p, 0]));
    Object.values(state.pays || {}).forEach(x => {
      if (!x || !(x.amount > 0)) return;
      if (x.type === 'saldo') {
        if (x.from === id && x.to in net) net[x.to] += x.amount;
        else if (x.to === id && x.from in net) net[x.from] -= x.amount;
        return;
      }
      const share = x.amount / IDS.length;
      if (x.by === id) Object.keys(net).forEach(p => { net[p] += share; });
      else if (x.by in net) net[x.by] -= share;
    });
    return net;
  }
  const pendingSwap = taskId => posts().find(p => p.type === 'cambio' && p.taskId === taskId && !p.acceptedBy);

  function reportMissing(item) {
    item = item.trim();
    if (!item) return;
    const existing = openMisses().find(p => p.item.toLowerCase() === item.toLowerCase());
    if (existing) {
      if (existing.author === me() || (existing.plus || {})[me()]) { toast(`${item}: già segnalato`, 'alert'); return; }
      setPath(`posts/${existing.id}/plus/${me()}`, true);
      toast(`+1 su ${item}`);
      return;
    }
    setPath(`posts/${uid()}`, { type: 'manca', item, author: me(), at: Date.now() });
    toast(`Segnalato: manca ${item.toLowerCase()}`, 'alert');
  }

  // ---------- Pezzi comuni ----------
  let screen = 'oggi';
  let weekShown = weekOf(todayUtc());
  const openReplies = new Set();
  let justReplied = null, poppedReact = null, justDoneTask = null;
  let whoFilter = null; // null = tutti, altrimenti l'id di una persona
  let showPast = false;
  let daySel = null; // giorno aperto in Turni

  function taskHtml(task, opts = {}) {
    const d = state.done[task.id];
    const k = KINDS[task.kind];
    const today = todayUtc();
    const mine = task.who === me();
    const swap = pendingSwap(task.id);
    let action = '', status = '';
    if (d) {
      // "Fatto" lo può togliere solo chi l'ha segnato
      action = d.by === me()
        ? `<button class="pill pill-done" data-done="${task.id}" type="button" aria-pressed="true" title="Tocca per annullare">${icon('check')}<span>Fatto</span></button>`
        : `<span class="pill pill-done is-static">${icon('check')}<span>Fatto</span></span>`;
    } else if (task.t <= today) {
      if (task.t < today) status = 'late';
      action = `<button class="act ${mine ? 'act-primary' : ''}" data-done="${task.id}" type="button" aria-pressed="false">${icon('check')}<span>Fatto</span></button>`;
    } else if (mine && !swap) {
      action = `<button class="act act-ghost" data-askswap="${task.id}" type="button">${icon('swap')}<span>Cambio</span></button>`;
    } else if (mine && swap) {
      action = `<button class="act act-ghost is-on" data-cancelswap="${swap.id}" type="button" title="Tocca per annullare">${icon('clock')}<span>Chiesto</span></button>`;
    } else if (swap) {
      action = `<button class="act act-blue" data-accept="${swap.id}" type="button">${icon('swap')}<span>Lo faccio io</span></button>`;
    }
    const notes = [];
    if (status === 'late') notes.push('<span class="note-late">In ritardo</span>');
    if (d) notes.push(`${d.by !== task.who ? `segnato da ${nick(d.by)} · ` : ''}${ago(d.at)}`);
    if (task.orig !== task.who) notes.push(`al posto di ${nick(task.orig)}`);
    if (swap && !mine) notes.push(`${nick(swap.author)} cerca un cambio`);
    if (!d && isAway(task.who, task.t)) notes.push('fuori casa');
    let nudge = '';
    if (status === 'late' && !mine) {
      const nd = (state.nudges || {})[task.id];
      nudge = nd ? `<span class="nudged" title="Ricordato da ${nick(nd.by)}">${icon('clock')}Ricordato</span>`
        : `<button class="act act-ghost act-nudge" data-nudge="${task.id}" type="button" aria-label="Ricorda a ${nick(task.who)} questo turno">${icon('alert')}<span>Ricorda</span></button>`;
    }
    return `<div class="task k-${task.kind} p-${task.who} ${d ? 'is-done' : ''} ${mine ? 'is-mine' : ''} ${status === 'late' ? 'is-late' : ''}">
      <span class="task-ic">${icon(k.icon)}</span>
      <div class="task-body">
        <div class="task-kind">${k.label}${opts.showDay ? ` · ${dayLabel(task.t)}` : ''}</div>
        <div class="task-who">${av(task.who, 'av-sm')}${mine ? 'Tu' : nick(task.who)}</div>
        ${notes.length ? `<div class="task-note">${notes.join(' · ')}</div>` : ''}
        ${nudge}
      </div>
      ${action}
    </div>`;
  }


  function nextTaskFor(id) {
    const t0 = todayUtc();
    for (let i = 0; i < 35; i++) {
      const t = t0 + i * DAY;
      const mine = tasksOn(t).filter(x => x.who === id && !state.done[x.id]);
      if (mine.length) return { t, tasks: mine, inDays: i };
    }
    return null;
  }

  // motivo a righe oblique con l'icona, solo dentro la card in alto
  function pattern(name) {
    const p = window.ICONS[name];
    const g = (x, y) => `<g transform="translate(${x} ${y}) scale(1.3)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</g>`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120">${g(12, 12)}${g(72, 72)}</svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }

  // ---------- Oggi ----------
  function renderOggi() {
    const t = todayUtc();
    const id = me();
    const tasks = tasksOn(t);
    const mine = tasks.filter(x => x.who === id);
    const undone = mine.filter(x => !state.done[x.id]);
    const others = tasks.filter(x => x.who !== id);

    let mode, title, sub, ic, btn = '';
    if (!tasks.length) { mode = 'free'; ic = 'divano'; title = 'Giorno libero'; sub = 'Oggi nessuno pulisce. Goditi il divano.'; }
    else if (!mine.length) { mode = 'rest'; ic = 'bolle'; title = 'Oggi sei libero'; sub = `Oggi pulisce ${others.map(x => `<span class="who-in">${av(x.who, 'av-xs')}${nick(x.who)}</span> <small>${KINDS[x.kind].label.toLowerCase()}</small>`).join(' e ')}`; }
    else if (!undone.length) { mode = 'done'; ic = 'stella'; title = 'Fatto, grande!'; sub = 'Il tuo turno di oggi è a posto.'; }
    else {
      const k = KINDS[undone[0].kind];
      mode = undone[0].kind; ic = k.icon; title = k.label; sub = k.help;
      btn = `<button class="btn btn-white" data-done="${undone[0].id}" type="button">${icon('check')}Segna fatto</button>`;
    }
    const dt = new Date(t);

    // la tua settimana
    const w = weekOf(t);
    let strip = '';
    for (let i = 0; i < 7; i++) {
      const dd = mondayOf(w) + i * DAY;
      const my = tasksOn(dd).filter(x => x.who === id);
      const allDone = my.length && my.every(x => state.done[x.id]);
      strip += `<button class="wk ${my.length ? 'k-' + my[0].kind : ''} ${dd === t ? 'is-today' : ''} ${my.length ? 'has' : ''} ${allDone ? 'is-done' : ''}" data-go="turni" data-day="${dd}" type="button" aria-label="${DOW_LONG[i]} ${dnum(dd)}${my.length ? ': ' + my.map(x => KINDS[x.kind].label).join(' e ') : ''}">
        <span class="wk-d">${DOW[i].charAt(0)}</span>
        <span class="wk-n">${dnum(dd)}</span>
        <span class="wk-i">${my.length ? icon(allDone ? 'check' : KINDS[my[0].kind].icon) : ''}</span>
      </button>`;
    }

    const nx = nextTaskFor(id);

    const misses = openMisses();

    // "Da sistemare": le cose importanti, in ordine di urgenza
    const alerts = [];
    const missed = [];
    for (let i = 3; i >= 1; i--) {
      const dd = t - i * DAY;
      if (dd < LAUNCH) continue;
      tasksOn(dd).filter(x => x.who === id && !state.done[x.id]).forEach(x => missed.push(x));
    }
    if (missed.length) alerts.push(`<div class="alert alert-red alert-list">
        <div class="alert-row-head"><span class="alert-ic">${icon('clock')}</span><div class="alert-body"><b>${missed.length === 1 ? 'Un turno da recuperare' : `${missed.length} turni da recuperare`}</b><small>Se l'hai fatto, segnalo</small></div></div>
        ${missed.map(x => `<div class="alert-row"><span>${icon(KINDS[x.kind].icon)}<b>${KINDS[x.kind].label}</b> · ${DOW_LONG[dowOf(x.t)]}</span><button class="act act-primary" data-done="${x.id}" type="button">${icon('check')}<span>Fatto</span></button></div>`).join('')}
      </div>`);
    posts().filter(p => p.type === 'cambio' && !p.acceptedBy && p.author !== id).forEach(p => {
      const task = findTask(p.taskId);
      if (!task || task.t < t) return;
      alerts.push(`<div class="alert alert-blue"><span class="alert-ic">${icon('swap')}</span>
        <div class="alert-body"><b>${nick(p.author)} cerca un cambio</b><small>${esc(p.kindLabel)} · ${esc(p.dayLabel)}</small></div>
        <button class="act act-blue" data-accept="${p.id}" type="button"><span>Lo faccio io</span></button></div>`);
    });
    const myAway = awayOf(id);
    if (myAway && myAway.to >= t) alerts.unshift(`<div class="alert alert-blue"><span class="alert-ic">${icon('left')}</span>
      <div class="alert-body"><b>${myAway.from > t ? `Sarai fuori dal ${fmt(myAway.from)}` : 'Sei fuori casa'}</b><small>Fino a ${DOW_LONG[dowOf(myAway.to)]} ${fmt(myAway.to)}</small></div>
      <button class="act" data-awayclear="1" type="button"><span>${myAway.from > t ? 'Annulla' : 'Sono tornato'}</span></button></div>`);
    if (misses.length) alerts.push(`<button class="alert alert-yellow" data-go="spesa" type="button"><span class="alert-ic">${icon('cart')}</span>
      <span class="alert-body"><b>${misses.length === 1 ? 'Manca 1 cosa' : `Mancano ${misses.length} cose`}</b><small>${misses.slice(0, 3).map(m => esc(m.item)).join(', ')}${misses.length > 3 ? '…' : ''}</small></span>
      <span class="alert-go">${icon('right')}</span></button>`);

    const sunday = mondayOf(weekOf(t)) + 6 * DAY;
    const nextTxt = nx && nx.inDays > 0 ? `${nx.inDays === 1 ? 'domani' : `${DOW_LONG[dowOf(nx.t)]} ${dnum(nx.t)}`} · ${nx.tasks.map(x => KINDS[x.kind].label).join(' + ')}` : '';
    const nextOut = nx && nx.t > sunday; // se è in questa settimana si vede già nelle caselle

    return `<div class="screen home">
      <section class="today hero-${mode}" id="today">
        <div class="today-in">
          <p class="today-date">${cap(DOW_LONG[dowOf(t)])} ${dt.getUTCDate()} ${MONTHS_LONG[dt.getUTCMonth()]}</p>
          <div class="week-strip week-tiles in-hero" aria-label="La tua settimana">${strip}</div>
          <div class="today-task">
            <span class="today-ic">${icon(ic)}</span>
            <div class="today-txt">
              ${mine.length && undone.length ? '<p class="hero-kicker">Oggi tocca a te</p>' : ''}
              <h1 class="hero-title">${title}</h1>
              <p class="hero-sub">${sub}</p>
            </div>
          </div>
          ${btn}
          ${nextOut ? `<p class="door-next">${icon('clock')}<span>Prossimo turno: <b>${nextTxt}</b></span></p>` : ''}
        </div>
      </section>
      <div class="today-mini hero-${mode}" aria-hidden="true">
        <span class="today-ic">${icon(ic)}</span>
        <span class="tm-txt"><b>${title}</b><small>${btn ? 'Oggi tocca a te' : nextTxt ? `Prossimo: ${nextTxt}` : cap(DOW_LONG[dowOf(t)]) + ' ' + dt.getUTCDate()}</small></span>
        ${btn ? `<button class="tm-done" data-done="${undone[0].id}" type="button" tabindex="-1">${icon('check')}<span>Fatto</span></button>` : ''}
      </div>

      ${houseEventsHtml()}

      ${countdownRow()}

      ${alerts.length ? `<h2 class="section-title">Da sistemare <span class="count">${alerts.length}</span></h2><div class="alerts">${alerts.join('')}</div>` : ''}

      ${eventsHtml()}

      ${syncNote()}
    </div>`;
  }

  // "Stasera ci sono / No": uno per riga, si azzera ogni giorno
  function tonightHtml(t) {
    const id = me();
    const k = keyOf(t);
    const day = (state.tonight || {})[k] || {};
    const st = p => isAway(p, t) ? 'fuori' : day[p] === 'si' ? 'si' : day[p] === 'no' ? 'no' : 'boh';
    const LBL = { si: 'C\'è', no: 'No', boh: '?', fuori: 'Fuori' };
    const n = IDS.filter(p => st(p) === 'si').length;
    const mine = st(id);
    return `<section class="tonight">
      <div class="tn-head"><b>Stasera a cena</b><small>${n ? `${n} ${n === 1 ? 'c\'è' : 'ci sono'}` : 'Chi c\'è?'}</small></div>
      <div class="tn-row">
        <div class="tn-people">${[id, ...IDS.filter(p => p !== id)].map(p => `<span class="tn-p tn-${st(p)}" title="${nick(p)}: ${LBL[st(p)]}">${av(p)}<i>${st(p) === 'si' ? icon('check') : st(p) === 'no' ? icon('x') : st(p) === 'fuori' ? icon('left') : '?'}</i></span>`).join('')}</div>
        ${mine === 'fuori' ? '' : `<div class="tn-btns">
          <button class="tn-b ${mine === 'si' ? 'on' : ''}" data-tonight="si" type="button" aria-pressed="${mine === 'si'}">${icon('check')}<span>Ci sono</span></button>
          <button class="tn-b tn-b-no ${mine === 'no' ? 'on' : ''}" data-tonight="no" type="button" aria-pressed="${mine === 'no'}">${icon('x')}<span>No</span></button>
        </div>`}
      </div>
    </section>`;
  }

  // Capodanno & co.: una riga sottile sotto la settimana; si apre toccandola, l'ultimo giorno è sempre aperta
  let cdOpen = false;
  function countdownRow() {
    const ev = liveEvents().find(e => e.tema === 'stelle');
    if (!ev) return '';
    const end = Date.parse(ev.countdownTo);
    const d = new Date(end - 1);
    const near = end - Date.now() < 7 * DAY;
    return `<article class="cdy ${near ? 'is-near' : ''}" aria-label="${esc(ev.titolo)}">
      <div class="cdy-head"><b>${esc(ev.titolo)}</b><span class="cdy-date">${d.getDate()} ${MONTHS[d.getMonth()]}</span></div>
      ${cdTimerHtml(ev)}
    </article>`;
  }

  // ---------- I miei numeri del mese (niente punti, niente classifica) ----------
  function myStats(id, month) {
    const st = { turni: 0, cambi: 0, spesa: 0 };
    Object.entries(state.done || {}).forEach(([k, v]) => {
      if (!k.startsWith(month) || v.who !== id) return;
      st.turni++;
      const sw = (state.swaps || {})[k];
      if (sw && sw.to === id) st.cambi++;
    });
    posts().forEach(p => {
      if (p.type === 'manca' && p.solvedBy === id && keyOf(utcOf(new Date(p.solvedAt))).startsWith(month)) st.spesa++;
    });
    return st;
  }

  // ---------- Eventi della casa (li crea chiunque dal "+") ----------
  const EVT_DAYS = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  function whenLabel(ms, allDay) {
    const d = new Date(ms);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const day0 = new Date(d); day0.setHours(0, 0, 0, 0);
    const diff = Math.round((day0 - today) / 864e5);
    const giorno = diff === 0 ? 'oggi' : diff === 1 ? 'domani' : `${EVT_DAYS[d.getDay()]} ${d.getDate()} ${MONTHS_LONG[d.getMonth()]}`;
    return allDay ? giorno : `${giorno} alle ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  function untilLabel(ms) {
    const left = ms - Date.now();
    if (left <= 0) return 'in corso';
    const m = Math.floor(left / 6e4), h = Math.floor(m / 60), g = Math.floor(h / 24);
    if (g >= 1) return `tra ${g} ${g === 1 ? 'giorno' : 'giorni'}`;
    if (h >= 1) return `tra ${h} ${h === 1 ? 'ora' : 'ore'}`;
    return `tra ${Math.max(1, m)} min`;
  }
  // visibile fino a fine giornata dell'evento
  function upcomingEvents() {
    return posts().filter(p => p.type === 'evento' && p.quando && Date.now() < endOfDay(p.quando)).sort((a, b) => a.quando - b.quando);
  }
  function endOfDay(ms) { const d = new Date(ms); d.setHours(23, 59, 59, 999); return d.getTime(); }
  function goingHtml(p) {
    const going = Object.keys(p.going || {}).filter(u => PEOPLE[u] && p.going[u] === true);
    return going.length
      ? `<span class="going">${going.map(u => av(u, 'av-xs')).join('')}<small>${going.length === IDS.length ? 'Tutta la casa' : going.map(nick).join(', ')}</small></span>`
      : '<span class="going"><small>Ancora nessuno</small></span>';
  }
  function goingBtn(p) {
    const on = !!(p.going || {})[me()];
    return `<button class="btn btn-sm ${on ? 'btn-ok' : 'btn-purple'}" data-going="${p.id}" type="button" aria-pressed="${on}">${icon(on ? 'check' : 'plus')}${on ? 'Ci sono' : 'Ci sto'}</button>`;
  }
  // che tipo di evento è, dal titolo: colore ed emoji
  function evtTheme(t) {
    const x = String(t || '').toLowerCase();
    if (/cena|pizza|pranzo|mangi|grigliata|aperitivo|colazione/.test(x)) return ['cena', 'cena'];
    if (/film|cinema|serie|netflix/.test(x)) return ['film', 'film'];
    if (/festa|compleanno|party|capodanno/.test(x)) return ['festa', 'festa'];
    if (/partita|calcio|calcetto|gioco|giochi/.test(x)) return ['gioco', 'palla'];
    if (/pulizia|pulire|spesa/.test(x)) return ['casa', 'spugna'];
    return ['altro', 'calendario'];
  }
  function houseEventsHtml() {
    const list = upcomingEvents().slice(0, 3);
    if (!list.length) return '';
    return `<div class="ev-list">${list.map(p => {
      const [th, emo] = evtTheme(p.titolo);
      const g = p.going || {};
      const yes = IDS.filter(u => g[u] === true);
      const no = IDS.filter(u => g[u] === false);
      const mine = g[me()];
      const isToday = new Date(p.quando).toDateString() === new Date().toDateString();
      return `<article class="ev ev-${th} ${isToday ? 'is-today' : ''}">
        <div class="ev-top">
          <span class="ev-emo" aria-hidden="true">${icon(emo)}</span>
          <div class="ev-txt">
            <small class="ev-when">${cap(whenLabel(p.quando, p.tuttoIlGiorno))} · ${untilLabel(p.quando)}</small>
            <b class="ev-title">${esc(p.titolo)}</b>
            ${p.nota ? `<small class="ev-note">${esc(p.nota)}</small>` : ''}
          </div>
          <button class="ev-cal" data-ics="${p.id}" type="button" aria-label="Aggiungi al calendario">${icon('calendario')}</button>
        </div>
        <div class="ev-bottom">
          <span class="ev-people">${IDS.map(u => `<span class="ev-p ${g[u] === true ? 'yes' : g[u] === false ? 'no' : ''}" title="${nick(u)}">${av(u)}</span>`).join('')}
            <small>${yes.length ? `${yes.length === IDS.length ? 'Tutta la casa' : `${yes.length} ${yes.length === 1 ? 'c\'è' : 'ci sono'}`}` : 'Chi c\'è?'}${no.length ? ` · ${no.length} no` : ''}</small></span>
          <span class="ev-acts">
            <button class="ev-b ${mine === true ? 'on' : ''}" data-rsvp="${p.id}" data-v="si" type="button" aria-pressed="${mine === true}">${icon('check')}<span>Ci sono</span></button>
            <button class="ev-b ev-b-no ${mine === false ? 'on' : ''}" data-rsvp="${p.id}" data-v="no" type="button" aria-pressed="${mine === false}">${icon('x')}</button>
          </span>
        </div>
      </article>`;
    }).join('')}</div>`;
  }
  function addToCalendar(p) {
    if (!p) return;
    const z = n => String(n).padStart(2, '0');
    const d = new Date(p.quando);
    const day = `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}`;
    const icsEsc = t => String(t).replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
    let when;
    if (p.tuttoIlGiorno) {
      const e = new Date(d); e.setDate(e.getDate() + 1);
      when = `DTSTART;VALUE=DATE:${day}\r\nDTEND;VALUE=DATE:${e.getFullYear()}${z(e.getMonth() + 1)}${z(e.getDate())}`;
    } else {
      const t = x => `${x.getFullYear()}${z(x.getMonth() + 1)}${z(x.getDate())}T${z(x.getHours())}${z(x.getMinutes())}00`;
      when = `DTSTART:${t(d)}\r\nDTEND:${t(new Date(p.quando + 2 * 36e5))}`;
    }
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DEMK house//IT', 'BEGIN:VEVENT',
      `UID:${p.id}@demk.house`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`, when,
      `SUMMARY:${icsEsc(p.titolo)}`, p.nota ? `DESCRIPTION:${icsEsc(p.nota)}` : '', 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    const a = document.createElement('a');
    a.href = url; a.download = `${p.titolo.replace(/[^\w\s-]/g, '').trim() || 'evento'}.ics`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast('Aprilo per aggiungerlo al calendario', 'calendario');
  }
  function openEventSheet() {
    $('#sheet').dataset.locked = '0';
    const d = new Date(); d.setDate(d.getDate() + 1);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const isoOf = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    const t0 = new Date();
    const sat = new Date(); sat.setDate(sat.getDate() + ((6 - sat.getDay() + 7) % 7 || 7));
    const dayChips = [['Oggi', isoOf(t0)], ['Domani', iso], ['Sabato', isoOf(sat)]].filter((c, i, all) => all.findIndex(x => x[1] === c[1]) === i);
    openSheet(`${newHead('evento', 'Organizza un evento')}
      <button class="quick-cena" data-quickcena="1" type="button"><span aria-hidden="true">${icon('cena')}</span><span><b>Cena stasera?</b><small>Un tocco e la proponi a tutti</small></span>${icon('right')}</button>
      <p class="or-line"><span>oppure organizza altro</span></p>
      <form class="evt-form" data-form="evento">
        <label class="field"><span>Cosa si fa?</span><input class="input" name="titolo" maxlength="60" required placeholder="Es. Cena tutti insieme"></label>
        <div class="chips">${['Cena insieme', 'Serata film', 'Festa', 'Pulizia grossa', 'Partita'].map(t => `<button class="chip" data-fill="titolo" data-val="${t}" type="button">${t}</button>`).join('')}</div>
        <div class="field"><span>Quando?</span>
          <div class="chips">${dayChips.map(([l, v]) => `<button class="chip ${v === iso ? 'on' : ''}" data-fill="giorno" data-val="${v}" type="button">${l}</button>`).join('')}</div>
        </div>
        <div class="field-row">
          <label class="field"><span>Giorno</span><input class="input" name="giorno" type="date" required value="${iso}"></label>
          <label class="field"><span>Ora (se c'è)</span><input class="input" name="ora" type="time"></label>
        </div>
        <div class="chips">${['19:30', '20:30', '21:30', '22:30'].map(t => `<button class="chip" data-fill="ora" data-val="${t}" type="button">${t}</button>`).join('')}</div>
        <label class="field"><span>Note (se vuoi)</span><input class="input" name="nota" maxlength="140" placeholder="Es. Porta il vino"></label>
        <p class="login-err" id="evtErr" role="alert"></p>
        <button class="btn btn-purple btn-block" type="submit">${icon('send')}Pubblica l'evento</button>
      </form>`);
    setTimeout(() => $('#sheet [name="titolo"]')?.focus(), 350);
  }

  // ---------- Eventi con countdown ----------
  const UNITS = ['giorni', 'ore', 'min', 'sec'];
  const pad = n => String(n).padStart(2, '0');
  const cdParts = ms => { const x = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(x / 86400), Math.floor(x / 3600) % 24, Math.floor(x / 60) % 60, x % 60]; };
  const calm = () => document.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const digits = str => [...str].map(c => `<i class="cd-d" data-d="${c}"><span>${c}</span></i>`).join('');
  const preloaded = {}; // l'immagine della scena si carica subito, così il tocco parte senza attese
  function liveEvents() {
    return (window.CASA_EVENTS || []).filter(e => e && e.active !== false && e.countdownTo
      && Date.now() < Date.parse(e.countdownTo) + (e.nascondiDopoGiorni ?? 3) * 864e5);
  }
  function cdTimerHtml(ev) {
    const end = Date.parse(ev.countdownTo);
    if (end <= Date.now()) return `<span class="cd-done">${esc(ev.fineTesto || 'Ci siamo!')}</span>`;
    const p = cdParts(end - Date.now());
    return `<span class="cd-timer" data-cd="${end}" data-cd-end="${esc(ev.fineTesto || 'Ci siamo!')}" role="timer" aria-label="Mancano ${p[0]} giorni e ${p[1]} ore">${p.map((v, k) => `<span class="cd-u"><b>${digits(k ? pad(v) : String(v))}</b><small>${UNITS[k]}</small></span>`).join('')}</span>`;
  }
  // countdown piccolo, in una riga (nel cielo della casa)
  function miniLeft(ms) {
    const p = cdParts(ms);
    return p[0] ? `${p[0]}g ${pad(p[1])}h ${pad(p[2])}m` : `${pad(p[1])}:${pad(p[2])}:${pad(p[3])}`;
  }
  function miniCd(ev) {
    const end = Date.parse(ev.countdownTo);
    const left = end - Date.now();
    return `<span class="cd-mini" role="timer" aria-label="${esc(ev.titolo)}"><span class="cd-mini-t">${esc(ev.titolo)}</span><b ${left > 0 ? `data-cdmini="${end}" data-cd-end="${esc(ev.fineTesto || 'Ci siamo!')}"` : ''}>${left > 0 ? miniLeft(left) : esc(ev.fineTesto || 'Ci siamo!')}</b></span>`;
  }
  function eventsHtml() {
    const list = liveEvents().filter(e => e.tema !== 'stelle');
    return list.map(ev => {
      const end = Date.parse(ev.countdownTo);
      const done = end <= Date.now();
      const p = cdParts(end - Date.now());
      const timer = done ? `<span class="cd-done">${esc(ev.fineTesto || 'Ci siamo!')}</span>`
        : `<span class="cd-timer" data-cd="${end}" data-cd-end="${esc(ev.fineTesto || 'Ci siamo!')}" role="timer" aria-label="Mancano ${p[0]} giorni e ${p[1]} ore">${p.map((v, k) => `<span class="cd-u"><b>${digits(k ? pad(v) : String(v))}</b><small>${UNITS[k]}</small></span>`).join('')}</span>`;
      const head = ev.logo ? `<img class="evt-logo" src="${esc(ev.logo)}" alt="${esc(ev.titolo)}">` : `<b class="evt-title">${esc(ev.titolo)}</b>`;
      const stars = ev.tema === 'stelle' ? `<span class="evt-sky" aria-hidden="true">${Array.from({ length: 34 }, (_, i) => {
        const x = (i * 37 + 11) % 100, y = (i * 53 + 7) % 100, sz = 1 + (i % 3), d = ((i * 0.37) % 3).toFixed(2);
        return `<i class="${i % 7 === 0 ? 'big' : ''}" style="left:${x}%;top:${y}%;--s:${sz}px;--d:${d}s"></i>`;
      }).join('')}<em class="shoot"></em><em class="shoot shoot-b"></em></span>` : '';
      const inner = `${stars}${ev.tapImage ? `<span class="evt-art" style="background-image:url('${esc(ev.tapImage)}')" aria-hidden="true"></span>` : ''}
        <span class="evt-sweep" aria-hidden="true"></span>
        <span class="evt-dust" aria-hidden="true">${'<i></i>'.repeat(10)}</span>
        <span class="evt-brand">${head}${ev.sottotitolo ? `<span class="evt-sub">${esc(ev.sottotitolo)}</span>` : ''}</span>
        ${timer}`;
      if (ev.tapImage && !preloaded[ev.tapImage]) { const im = new Image(); im.src = ev.tapImage; preloaded[ev.tapImage] = im; }
      return ev.tapImage
        ? `<button class="evt" data-tap="${esc(ev.tapImage)}" type="button" aria-label="${esc(ev.titolo)}: tocca per la sorpresa">${inner}</button>`
        : `<div class="evt ${ev.tema ? 'evt-' + esc(ev.tema) : ''}" role="group" aria-label="${esc(ev.titolo)}">${inner}</div>`;
    }).join('');
  }
  setInterval(() => {
    document.querySelectorAll('[data-cdmini]').forEach(el => {
      const left = Number(el.dataset.cdmini) - Date.now();
      if (left <= 0) { el.textContent = el.dataset.cdEnd; el.removeAttribute('data-cdmini'); return; }
      el.textContent = miniLeft(left);
    });
    document.querySelectorAll('.cd-timer[data-cd]').forEach(el => {
      const left = Number(el.dataset.cd) - Date.now();
      if (left <= 0) { el.outerHTML = `<span class="cd-done">${el.dataset.cdEnd}</span>`; return; }
      const p = cdParts(left);
      el.querySelectorAll('.cd-u b').forEach((b, k) => {
        const str = k ? pad(p[k]) : String(p[k]);
        const ds = b.querySelectorAll('.cd-d');
        if (ds.length !== str.length) { b.innerHTML = digits(str); return; }
        [...str].forEach((c, j) => {
          const d = ds[j];
          if (d.dataset.d === c) return;
          d.innerHTML = calm() ? `<span>${c}</span>` : `<span class="is-out">${d.dataset.d}</span><span class="is-in">${c}</span>`;
          d.dataset.d = c;
        });
      });
    });
  }, 1000);
  // al tocco: l'immagine nasce dalla card e riempie lo schermo
  // Tocco sul riquadro evento: la stessa scena del Fanta (circa 7 secondi).
  // Buio e nebbia verde → il personaggio sale come sagoma e si illumina → gli occhi si accendono →
  // la scena si avvicina alla mano con scariche verdi → si dissolve in fumo. Un tocco la chiude.
  const TAP_SPOTS = { eyes: [[39.2, 27.2], [57.9, 26]], hand: [78, 43] };
  const BOLT = '<svg viewBox="0 0 100 100" preserveAspectRatio="none"><polyline points="10,80 24,62 18,55 34,38 28,30 46,14"/><polyline points="88,76 74,64 82,52 64,44 70,32 54,22"/><polyline points="50,96 44,78 56,70 46,56 58,46 50,34"/></svg>';
  function openTap(btn, src) {
    if (document.querySelector('.burst')) return;
    const ov = document.createElement('div');
    ov.className = 'burst';
    ov.setAttribute('aria-hidden', 'true');
    let abs = src; try { abs = new URL(src, location.href).href; } catch (_) {}
    ov.style.setProperty('--burst-mask', `url("${String(abs).replace(/["\\()]/g, '')}")`);
    const s = esc(src);
    const eyes = TAP_SPOTS.eyes.map(([x, y]) => `<span class="burst-eye" style="left:${x}%;top:${y}%"></span>`).join('');
    const [hx, hy] = TAP_SPOTS.hand;
    let puffs = '';
    for (let k = 0; k < 9; k++) puffs += `<span class="burst-puff" style="left:${12 + (k * 37) % 76}%;top:${18 + (k * 23) % 60}%"></span>`;
    ov.innerHTML = '<span class="burst-dark"></span><span class="burst-light"></span>'
      + '<span class="burst-mist burst-mist-a"></span><span class="burst-mist burst-mist-b"></span>'
      + `<span class="burst-cam" style="transform-origin:${hx}% ${hy}%"><span class="burst-fig">`
      + `<img class="burst-aura" alt="" src="${s}"><img class="burst-img" alt="" src="${s}"><span class="burst-tint"></span>`
      + `<img class="burst-shadow" alt="" src="${s}">${eyes}`
      + `<span class="burst-energy" style="left:${hx}%;top:${hy}%">${BOLT}</span><span class="burst-energy burst-energy-b" style="left:${hx}%;top:${hy}%">${BOLT}</span>`
      + `<span class="burst-handglow" style="left:${hx}%;top:${hy}%"></span>`
      + `<img class="burst-smoke" alt="" src="${s}"><img class="burst-smoke burst-smoke-b" alt="" src="${s}">`
      + `</span></span><span class="burst-puffs">${puffs}</span><span class="burst-vignette"></span>`;
    document.body.appendChild(ov);
    btn.classList.add('is-bursting');
    let ended = false;
    const end = () => { if (ended) return; ended = true; ov.remove(); btn.classList.remove('is-bursting'); };
    const q = sel => ov.querySelector(sel);
    if (calm() || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      q('.burst-shadow').style.opacity = 0;
      ov.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: 2400, easing: 'ease' }).onfinish = end;
      ov.addEventListener('click', end);
      return;
    }
    const D = 7200;
    const t = ms => Math.min(1, Math.max(0, ms / D));
    const play = (el, frames) => el && el.animate(frames.map(([ms, pr, e]) => Object.assign({ offset: t(ms), easing: e || 'ease-in-out' }, pr)), { duration: D, fill: 'both', easing: 'linear' });
    const SLOW = 'cubic-bezier(.22, .9, .3, 1)';
    // 1) buio e nebbia
    play(q('.burst-dark'), [[0, { opacity: 0 }], [700, { opacity: 1 }], [6500, { opacity: 1 }], [D, { opacity: 0 }]]);
    play(q('.burst-light'), [[0, { opacity: 0 }], [900, { opacity: 0 }], [2600, { opacity: 1 }], [5600, { opacity: 1 }], [D, { opacity: 0 }]]);
    ov.querySelectorAll('.burst-mist').forEach((m, k) => play(m, [
      [0, { opacity: 0, transform: `translate(${k ? 6 : -6}%, 30%) scale(1)` }],
      [1800, { opacity: 0.95, transform: `translate(${k ? 2 : -2}%, 6%) scale(1.06)` }],
      [5400, { opacity: 0.8, transform: `translate(${k ? -5 : 5}%, -6%) scale(1.14)` }],
      [D, { opacity: 0, transform: `translate(${k ? -8 : 8}%, -16%) scale(1.2)` }]
    ]));
    // 2) sale dall'ombra, poi si illumina
    play(q('.burst-fig'), [
      [0, { transform: 'translateY(38%)', opacity: 0 }, SLOW], [500, { transform: 'translateY(34%)', opacity: 1 }, SLOW],
      [2400, { transform: 'translateY(0)', opacity: 1 }], [5400, { transform: 'translateY(-1%)', opacity: 1 }, 'ease-in'],
      [D, { transform: 'translateY(-9%)', opacity: 0 }]
    ]);
    play(q('.burst-shadow'), [[0, { opacity: 1 }], [1700, { opacity: 1 }, 'ease-out'], [2900, { opacity: 0 }], [D, { opacity: 0 }]]);
    play(q('.burst-aura'), [[0, { opacity: 0 }], [600, { opacity: 0.9 }], [1600, { opacity: 0.6 }], [2400, { opacity: 1 }], [3000, { opacity: 0.55 }],
      [3800, { opacity: 0.85 }], [4600, { opacity: 0.6 }], [5400, { opacity: 0.9 }], [D, { opacity: 0 }]]);
    play(q('.burst-tint'), [[0, { opacity: 0.9 }], [2600, { opacity: 0.55 }], [3400, { opacity: 0.3 }], [5400, { opacity: 0.4 }], [D, { opacity: 0.9 }]]);
    // 3) gli occhi si accendono
    ov.querySelectorAll('.burst-eye').forEach(e => play(e, [
      [0, { opacity: 0, transform: 'translate(-50%, -50%) scale(.3)' }],
      [2700, { opacity: 0, transform: 'translate(-50%, -50%) scale(.3)' }, 'cubic-bezier(.2, 1.6, .4, 1)'],
      [3000, { opacity: 1, transform: 'translate(-50%, -50%) scale(1.25)' }], [3250, { opacity: 0.7, transform: 'translate(-50%, -50%) scale(.95)' }],
      [3450, { opacity: 1, transform: 'translate(-50%, -50%) scale(1.05)' }], [5300, { opacity: 0.85, transform: 'translate(-50%, -50%) scale(1)' }],
      [6200, { opacity: 0, transform: 'translate(-50%, -50%) scale(.6)' }], [D, { opacity: 0, transform: 'translate(-50%, -50%) scale(.6)' }]
    ]));
    // 4) ci si avvicina alla mano, scariche fra le dita
    play(q('.burst-cam'), [[0, { transform: 'scale(1)' }], [3400, { transform: 'scale(1)' }, 'cubic-bezier(.45, 0, .2, 1)'],
      [5300, { transform: 'scale(1.55)' }, 'ease-in-out'], [D, { transform: 'scale(1.7)' }]]);
    play(q('.burst-handglow'), [
      [0, { opacity: 0, transform: 'translate(-50%, -50%) scale(.4)' }], [3600, { opacity: 0, transform: 'translate(-50%, -50%) scale(.4)' }],
      [4300, { opacity: 0.9, transform: 'translate(-50%, -50%) scale(1)' }], [4700, { opacity: 0.6, transform: 'translate(-50%, -50%) scale(.85)' }],
      [5200, { opacity: 1, transform: 'translate(-50%, -50%) scale(1.1)' }], [5900, { opacity: 0, transform: 'translate(-50%, -50%) scale(1.4)' }],
      [D, { opacity: 0, transform: 'translate(-50%, -50%) scale(1.4)' }]
    ]);
    ov.querySelectorAll('.burst-energy').forEach((el, k) => {
      const fr = [[0, { opacity: 0, transform: `translate(-50%, -50%) rotate(${k * 40}deg)` }], [3800, { opacity: 0, transform: `translate(-50%, -50%) rotate(${k * 40}deg)` }]];
      for (let i = 0; i < 12; i++) fr.push([3900 + i * 140 + k * 70, { opacity: i % 2 ? 0.15 : 1, transform: `translate(-50%, -50%) rotate(${k * 40 + (i % 3) * 25 - 20}deg) scale(${i % 2 ? 0.9 : 1.08})` }, 'steps(1)']);
      fr.push([5700, { opacity: 0, transform: `translate(-50%, -50%) rotate(${k * 40}deg)` }], [D, { opacity: 0, transform: `translate(-50%, -50%) rotate(${k * 40}deg)` }]);
      play(el, fr);
    });
    // 5) si dissolve in fumo verde
    play(q('.burst-img'), [[0, { opacity: 1 }], [5500, { opacity: 1 }, 'ease-in'], [6700, { opacity: 0 }], [D, { opacity: 0 }]]);
    ov.querySelectorAll('.burst-smoke').forEach((el, k) => play(el, [
      [0, { opacity: 0, transform: 'translate(0, 0) scale(1)' }], [5300, { opacity: 0, transform: 'translate(0, 0) scale(1)' }, 'ease-out'],
      [5900, { opacity: 0.7, transform: `translate(${k ? 2 : -2}%, -3%) scale(1.03)` }, 'ease-in'],
      [D, { opacity: 0, transform: `translate(${k ? 6 : -6}%, -18%) scale(${k ? 1.2 : 1.12})` }]
    ]));
    ov.querySelectorAll('.burst-puff').forEach((el, k) => play(el, [
      [0, { opacity: 0, transform: 'translate(-50%, 0) scale(.4)' }], [5300 + k * 60, { opacity: 0, transform: 'translate(-50%, 0) scale(.4)' }, 'ease-out'],
      [6000 + k * 50, { opacity: 0.6, transform: 'translate(-50%, -60%) scale(1.1)' }, 'ease-in'],
      [D, { opacity: 0, transform: 'translate(-50%, -190%) scale(1.9)' }]
    ]));
    play(q('.burst-vignette'), [[0, { opacity: 0 }], [800, { opacity: 1 }], [6400, { opacity: 1 }], [D, { opacity: 0 }]]);
    if (navigator.vibrate) try { navigator.vibrate([0, 2900, 40, 1100, 20, 80, 20]); } catch (_) {}
    const timer = setTimeout(end, D + 60);
    ov.addEventListener('click', () => {
      clearTimeout(timer);
      if (navigator.vibrate) try { navigator.vibrate(0); } catch (_) {}
      ov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-out', fill: 'both' }).onfinish = end;
    }, { once: true });
  }

  // ---------- Turni ----------
  function renderTurni() {
    const w = weekShown;
    const today = todayUtc();
    const id = me();
    const curW = weekOf(today);
    const mon = mondayOf(w);
    const weekName = w === curW ? 'Questa settimana' : w === curW + 1 ? 'Settimana prossima' : w === curW - 1 ? 'Settimana scorsa' : `Settimana del ${dnum(mon)} ${MONTHS_LONG[new Date(mon).getUTCMonth()].slice(0, 3)}`;
    const days = Array.from({ length: 7 }, (_, i) => mon + i * DAY);
    let sel = daySel;
    if (sel == null || sel < mon || sel > mon + 6 * DAY) sel = w === curW ? today : mon;
    const people = [id, ...IDS.filter(p => p !== id)];
    const myTs = days.flatMap(t => tasksOn(t).filter(x => x.who === id));
    const myDone = myTs.filter(x => state.done[x.id]).length;
    const myWeek = !myTs.length ? 'Settimana libera per te' : `<span class="ph-prog ${myDone === myTs.length ? 'is-full' : ''}">${myTs.map((x, k) => `<i class="${k < myDone ? 'on' : ''}"></i>`).join('')}</span>${myDone === myTs.length ? 'Tutto fatto!' : `${myDone} di ${myTs.length} fatti`}`;

    // la tabella: 4 persone x 7 giorni, tutta la settimana in un colpo d'occhio
    const head = `<div class="g-corner"></div>${days.map((t, i) => `<button class="g-day ${t === today ? 'is-today' : ''} ${t === sel ? 'is-sel' : ''}" data-sel="${t}" type="button" aria-pressed="${t === sel}" aria-label="${DOW_LONG[i]} ${dnum(t)}"><i>${t === today ? 'oggi' : DOW[i].charAt(0)}</i><b>${dnum(t)}</b></button>`).join('')}<span class="g-band" style="grid-column:${days.indexOf(sel) + 2} / span 1" aria-hidden="true"></span>`;
    const rows = people.map(p => `<div class="g-who p-${p} ${p === id ? 'is-me' : ''}">${av(p)}<b>${p === id ? 'Tu' : nick(p)}</b></div>${days.map((t, i) => {
      const ts = tasksOn(t).filter(x => x.who === p);
      const aw = isAway(p, t) ? ' is-away' : '';
      if (!ts.length) return `<button class="g-cell is-empty${aw} ${t === sel ? 'is-sel' : ''}" data-sel="${t}" type="button" tabindex="-1" aria-label="${nick(p)}, ${DOW_LONG[i]}: libero"><span></span></button>`;
      const x = ts[0];
      const done = ts.every(y => state.done[y.id]);
      const late = !done && t < today;
      const swapped = ts.some(y => y.orig !== y.who) || ts.some(y => pendingSwap(y.id));
      return `<button class="g-cell p-${p} k-${x.kind}${aw} ${done ? 'is-done' : ''} ${late ? 'is-late' : ''} ${t === sel ? 'is-sel' : ''} ${t === today ? 'is-today' : ''}" data-sel="${t}" type="button" tabindex="-1" aria-label="${nick(p)}, ${DOW_LONG[i]}: ${ts.map(y => KINDS[y.kind].label).join(' e ')}${done ? ', fatto' : late ? ', non ancora fatto' : ''}">${icon(done ? 'check' : KINDS[x.kind].icon)}${swapped ? '<em aria-hidden="true">⇄</em>' : ''}</button>`;
    }).join('')}`).join('');

    // il giorno scelto, con i tasti
    const st = tasksOn(sel);
    const si = dowOf(sel);
    const selTag = sel === today ? '<span class="tday-tag">Oggi</span>' : sel === today + DAY ? '<span class="tday-tag tday-soon">Domani</span>' : '';
    const nx = nextTaskFor(id);
    const nextTxt = nx ? (nx.inDays === 0 ? 'oggi' : nx.inDays === 1 ? 'domani' : `${DOW_LONG[dowOf(nx.t)]} ${dnum(nx.t)}`) + ' · ' + nx.tasks.map(x => KINDS[x.kind].label).join(' + ') : '';

    return `<div class="screen turni">
      ${pageHead('turni', 'Turni', myWeek, `<div class="week-pill">
          <button class="round-btn" data-week="-1" type="button" aria-label="Settimana prima">${icon('left')}</button>
          <button class="wp-lbl" data-week="0" type="button" aria-label="Torna a questa settimana"><b>${weekName}</b><span>${weekRange(w)}</span></button>
          <button class="round-btn" data-week="1" type="button" aria-label="Settimana dopo">${icon('right')}</button>
        </div>`)}
      <div class="grid" role="group" aria-label="Turni della settimana">${head}${rows}</div>
      <div class="g-legend" aria-hidden="true">${Object.values(KINDS).map(k => `<span>${icon(k.icon)}${k.label}</span>`).join('')}<span class="lg-done">${icon('check')}Fatto</span><span class="lg-late"><i></i>In ritardo</span>${IDS.some(p => days.some(t => isAway(p, t))) ? '<span class="lg-away"><i></i>Fuori casa</span>' : ''}</div>

      <section class="tsel ${sel === today ? 'is-today' : ''}" aria-live="polite">
        <header class="tsel-head"><b>${cap(DOW_LONG[si])} ${dnum(sel)} ${MONTHS_LONG[new Date(sel).getUTCMonth()]}</b>${selTag}</header>
        ${st.length ? st.map(x => taskHtml(x)).join('') : `<p class="tsel-free">${icon('divano')}Nessun turno: giorno libero</p>`}
      </section>
      ${nextTxt ? `<p class="t-next">${icon('clock')}<span>Il tuo prossimo turno: <b>${nextTxt}</b></span></p>` : ''}

      <details class="card legend-box">
        <summary>${icon('alert')}Come funziona</summary>
        <div class="legend">
          ${Object.values(KINDS).map(k => `<div class="rule">${icon(k.icon)}<p><b>${k.label}</b>${k.help}</p></div>`).join('')}
          <div class="rule">${icon('check')}<p><b>Fatto</b>Quando hai pulito premi “Fatto”. Solo chi l'ha segnato può toglierlo.</p></div>
          <div class="rule">${icon('swap')}<p><b>Cambi turno</b>Premi “Cambio” su un tuo turno futuro: chi lo prende preme “Lo faccio io”.</p></div>
          <div class="rule">${icon('alert')}<p><b>Bagno saltato</b>Chi salta il bagno fa la scopa del giovedì.</p></div>
        </div>
      </details>
    </div>`;
  }

  // scorrendo di lato in Turni si cambia settimana
  (() => {
    let x0 = null, y0 = 0;
    document.addEventListener('touchstart', e => {
      if (screen !== 'turni' || !$('#sheet').hidden || e.target.closest('.nav, .team, input, textarea')) { x0 = null; return; }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    }, { passive: true });
    document.addEventListener('touchend', e => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) < 70 || Math.abs(dy) > 50) return;
      weekShown += dx < 0 ? 1 : -1;
      showPast = false; daySel = null;
      lastScreen = dx < 0 ? 'oggi' : 'spesa'; // per far entrare la pagina dal lato giusto
      window.scrollTo({ top: 0 });
      render();
    }, { passive: true });
  })();

  // ---------- Spesa ----------
  function quickGrid() {
    const open = openMisses().map(m => m.item.toLowerCase());
    return `<div class="quick-grid">${ITEMS.map(([n, ic]) => {
      const on = open.includes(n.toLowerCase());
      return `<button class="quick ${on ? 'is-open' : ''}" data-miss="${esc(n)}" type="button" aria-label="${n}${on ? ', già in lista: tocca per +1' : ''}">${icon(ic)}<span>${n}</span>${on ? '<em>in lista</em>' : ''}</button>`;
    }).join('')}</div>`;
  }
  function missHtml(m) {
    const plus = Object.keys(m.plus || {}).length;
    return `<div class="miss ${m.solvedBy ? 'is-solved' : ''}">
      <span class="miss-ic">${icon(iconFor(m.item))}</span>
      <div class="miss-body">
        <b>${esc(m.item)}${plus ? `<span class="plus1">+${plus}</span>` : ''}</b>
        <small>${m.solvedBy ? `preso da ${nick(m.solvedBy)} · ${ago(m.solvedAt)}` : `${nick(m.author)} · ${ago(m.at)}`}</small>
      </div>
      ${m.solvedBy
        ? (m.solvedBy === me() ? `<button class="mini-btn" data-unsolve="${m.id}" type="button">Annulla</button>` : '')
        : `${m.author === me() ? `<button class="del" data-delmiss="${m.id}" type="button" aria-label="Togli ${esc(m.item)}">${icon('trash')}</button>` : ''}<button class="btn btn-sm" data-solve="${m.id}" type="button">${icon('cart')}Preso</button>`}
    </div>`;
  }
  function renderSpesa() {
    const open = openMisses();
    const solved = posts().filter(p => p.type === 'manca' && p.solvedBy).slice(0, 8);
    return `<div class="screen">
      ${pageHead('spesa', 'Spesa', open.length ? `${open.length === 1 ? 'Manca 1 cosa' : `Mancano ${open.length} cose`}` : 'Non manca niente', `<button class="ph-add" data-new="manca" type="button"><span class="ph-add-ic">${icon('plus')}</span><span><b>Manca qualcosa?</b><small>Aggiungilo alla lista della casa</small></span></button>`)}
      ${open.length ? `<div class="notepad"><h2 class="notepad-title">Da comprare <span class="count">${open.length}</span></h2>${open.map(missHtml).join('')}</div>` : `<div class="card empty">${icon('check', 'ic-xl')}<p>Non manca niente. Siete degli adulti responsabili.</p></div>`}
      ${contiHtml()}
      ${solved.length ? `<h2 class="section-title">Comprati di recente</h2>${solved.map(missHtml).join('')}` : ''}
    </div>`;
  }

  // "Ho pagato io": chi compra scrive quanto ha speso, si divide per 4
  function contiHtml() {
    const net = balances();
    const rows = Object.entries(net).filter(([, v]) => Math.abs(v) >= 1);
    const recent = Object.entries(state.pays || {}).map(([pid, x]) => ({ pid, ...x })).filter(x => x.type !== 'saldo').sort((a, b) => b.at - a.at).slice(0, 3);
    return `<section class="conti">
      <div class="conti-head"><b>${icon('cart')}Conti di casa</b><button class="mini-btn" data-pay="new" type="button">${icon('plus')}Ho pagato io</button></div>
      ${rows.length ? rows.map(([p, v]) => `<div class="conti-row ${v > 0 ? 'is-plus' : 'is-minus'}">${av(p)}
          <span class="conti-txt">${v > 0 ? `<b>${nick(p)}</b> ti deve <b class="eur">${euro(v)}</b>` : `Devi <b class="eur">${euro(-v)}</b> a <b>${nick(p)}</b>`}</span>
          <button class="act" data-settle="${p}" type="button"><span>${v > 0 ? 'Mi ha pagato' : 'Pagato'}</span></button>
        </div>`).join('') : `<p class="conti-ok">${icon('check')}Siete pari</p>`}
      ${recent.length ? `<p class="conti-recent">${recent.map(x => `${nick(x.by)} · ${esc(x.what || 'spesa')} <b>${euro(x.amount)}</b>${x.by === me() ? ` <button class="link-del" data-delpay="${x.pid}" type="button" aria-label="Togli">${icon('x')}</button>` : ''}`).join('<br>')}</p>` : ''}
    </section>`;
  }
  function openPaySheet(what) {
    $('#sheet').dataset.locked = '0';
    openSheet(`${sheetHead(what ? `Preso: ${esc(what)}` : 'Ho pagato io')}
      <form class="sheet-form" data-form="pay">
        <label class="field"><span>Quanto hai speso?</span><input class="input input-eur" name="amount" inputmode="decimal" autocomplete="off" placeholder="0,00 €" required></label>
        <div class="chips">${['2', '5', '10', '20'].map(v => `<button class="chip" data-fill="amount" data-val="${v}" type="button">${v} €</button>`).join('')}</div>
        <label class="field"><span>Per cosa</span><input class="input" name="what" maxlength="40" value="${esc(what || '')}" placeholder="Es. Detersivi"></label>
        <p class="field-help">Si divide per ${IDS.length}: a ognuno ${'tocca'} la sua parte.</p>
        <p class="login-err" id="payErr" role="alert"></p>
        <button class="btn btn-block" type="submit">${icon('check')}Salva</button>
        ${what ? `<button class="btn-text" data-close type="button">Non l'ho pagato io / salta</button>` : ''}
      </form>`);
    setTimeout(() => $('#sheet [name="amount"]')?.focus(), 350);
  }
  function openAwaySheet() {
    $('#sheet').dataset.locked = '0';
    const iso = t => keyOf(t);
    const t = todayUtc();
    const a = awayOf(me());
    openSheet(`${sheetHead('Fuori casa')}
      <form class="sheet-form" data-form="away">
        <p class="field-help" style="text-align:left">Segna quando non ci sei: i tuoi turni di quei giorni finiscono in Bacheca come “Cerco un cambio”.</p>
        <div class="field-row">
          <label class="field"><span>Dal</span><input class="input" name="from" type="date" required min="${iso(t)}" value="${iso(a && a.to >= t ? a.from : t + DAY)}"></label>
          <label class="field"><span>Al</span><input class="input" name="to" type="date" required min="${iso(t)}" value="${iso(a && a.to >= t ? a.to : t + 2 * DAY)}"></label>
        </div>
        <label class="check-row"><input type="checkbox" name="swap" checked><span>Chiedi un cambio per i miei turni</span></label>
        <p class="login-err" id="awayErr" role="alert"></p>
        <button class="btn btn-block" type="submit">${icon('check')}Salva</button>
        ${a && a.to >= t ? `<button class="btn-text" data-awayclear="1" type="button">Non vado più / sono tornato</button>` : ''}
      </form>`);
  }

  // ---------- Bacheca ----------
  const REACTS = ['up', 'cuore', 'ride', 'bleah'];
  const REACT_LABEL = { up: 'Mi piace', cuore: 'Cuore', ride: 'Che ridere', bleah: 'Bleah' };
  function postHtml(p) {
    const mine = p.author === me();
    let body, kind = '';
    if (p.type === 'manca') {
      kind = p.solvedBy ? 'is-done' : 'is-miss';
      body = `<div class="post-tag">${icon(iconFor(p.item))}Manca ${esc(p.item).toLowerCase()}</div>
        ${p.solvedBy ? `<p class="task-note">Preso da ${nick(p.solvedBy)}</p>` : ''}`;
    } else if (p.type === 'evento') {
      const past = endOfDay(p.quando) < Date.now();
      kind = past ? 'is-past' : 'is-evt';
      body = `<div class="post-tag">${icon('calendario')}${past ? 'Evento passato' : 'Evento'}</div>
        <p class="post-text"><b>${esc(p.titolo)}</b><br><span class="evt-when">${cap(whenLabel(p.quando, p.tuttoIlGiorno))}${past ? '' : ` · ${untilLabel(p.quando)}`}</span></p>
        ${p.nota ? `<p class="task-note">${esc(p.nota)}</p>` : ''}
        ${goingHtml(p)}`;
    } else if (p.type === 'cambio') {
      kind = p.acceptedBy ? 'is-done' : 'is-swap';
      body = `<div class="post-tag">${icon('swap')}Cerco un cambio</div>
        <p class="post-text"><b>${esc(p.kindLabel)}</b> di ${esc(p.dayLabel)}. Qualcuno lo fa al posto mio?</p>
        ${p.acceptedBy ? `<p class="task-note">Lo fa ${nick(p.acceptedBy)}</p>` : ''}`;
    } else {
      body = `<p class="post-text">${esc(p.text)}</p>`;
    }
    const reacts = p.reacts || {};
    let extra = '';
    if (p.type === 'manca' && !p.solvedBy) extra = `<button class="btn btn-sm" data-solve="${p.id}" type="button">${icon('cart')}Preso</button>`;
    if (p.type === 'evento' && endOfDay(p.quando) >= Date.now()) extra = `${goingBtn(p)}<button class="react" data-ics="${p.id}" type="button" aria-label="Aggiungi al calendario" title="Aggiungi al calendario">${icon('calendario')}</button>`;
    if (p.type === 'cambio' && !p.acceptedBy && !mine) extra = `<button class="btn btn-sm btn-blue" data-accept="${p.id}" type="button">${icon('swap')}Lo faccio io</button>`;
    const comments = Object.entries(p.comments || {}).map(([cid, c]) => ({ cid, ...c })).filter(c => PEOPLE[c.author]).sort((a, b) => a.at - b.at);
    const open = openReplies.has(p.id);
    const shown = open ? comments : comments.slice(-1);
    const replies = `<div class="replies">
        ${shown.map(c => `<div class="reply ${justReplied === c.cid ? 'is-new' : ''}">${av(c.author, 'av-xs')}<p><b>${nick(c.author)}</b> ${esc(c.text)}<small>${ago(c.at)}</small></p>${c.author === me() ? `<button class="reply-del" data-delreply="${p.id}" data-c="${c.cid}" type="button" aria-label="Elimina risposta">${icon('x')}</button>` : ''}</div>`).join('')}
        ${!open && comments.length > 1 ? `<button class="link-btn more-replies" data-replies="${p.id}" type="button">Vedi tutte le ${comments.length} risposte</button>` : ''}
        ${open ? `<form class="reply-form" data-form="reply" data-id="${p.id}">${av(me(), 'av-xs')}<input class="input" name="reply" maxlength="300" placeholder="Rispondi…" aria-label="Rispondi a ${nick(p.author)}" autocomplete="off"><button class="send-btn" type="submit" aria-label="Invia">${icon('send')}</button></form>` : ''}
      </div>`;
    return `<article class="post ${kind}" id="post-${p.id}">
      <div class="post-head">${av(p.author)}<div><b>${nick(p.author)}</b><small>${ago(p.at)}</small></div>
        ${mine ? `<button class="del" data-del="${p.id}" type="button" aria-label="Elimina post">${icon('trash')}</button>` : ''}</div>
      ${body}
      <div class="post-actions">
        ${REACTS.map(r => {
          const who = Object.keys(reacts).filter(u => reacts[u] === r);
          const on = reacts[me()] === r;
          return `<button class="react ${on ? 'on' : ''}" data-react="${p.id}" data-r="${r}" type="button" aria-pressed="${on}" aria-label="${REACT_LABEL[r]}" title="${who.map(nick).join(', ')}">${icon(r)}${who.length ? `<span>${who.length}</span>` : ''}</button>`;
        }).join('')}
        <button class="react react-reply ${open ? 'on' : ''}" data-replies="${p.id}" type="button" aria-expanded="${open}" aria-label="Rispondi">${icon('chat')}${comments.length ? `<span>${comments.length}</span>` : ''}</button>
        ${extra}
      </div>
      ${comments.length || open ? replies : ''}
    </article>`;
  }
  function renderBacheca() {
    localStorage.setItem(LS_SEEN, String(Date.now()));
    const list = posts().filter(p => p.type !== 'manca').slice(0, 60);
    return `<div class="screen">
      ${pageHead('bacheca', 'Bacheca', 'Messaggi, eventi e cambi')}
      <form class="card composer" data-form="post">
        <div class="composer-head">${av(me())}<span>Scrivi alla casa</span></div>
        <textarea class="textarea" name="text" maxlength="500" placeholder="Es. “Stasera pizza?”" aria-label="Nuovo post"></textarea>
        <div class="composer-row"><button class="btn" type="submit">${icon('send')}Pubblica</button></div>
      </form>
      <div class="feed">
        ${list.length ? list.map(postHtml).join('') : `<div class="card empty">${icon('chat', 'ic-xl')}<p>Ancora silenzio. Rompi il ghiaccio!</p></div>`}
      </div>
    </div>`;
  }

  // testata colorata attaccata alla barra in alto (colore della lettera della pagina)
  function pageHead(kind, title, sub, inner = '') {
    return `<section class="phead ph-${kind}" data-l="${{ turni: 'E', spesa: 'M', bacheca: 'K' }[kind] || ''}"><div class="ph-in">
      <div class="ph-row"><h1 class="ph-title">${title}</h1>${sub ? `<p class="ph-sub">${sub}</p>` : ''}</div>
      ${inner}
    </div></section>`;
  }
  function syncNote() {
    return `<p class="sync-note"><span class="dot ${db ? 'on' : ''}"></span>${db ? 'Sincronizzato con tutta la casa' : 'Modalità locale: i dati restano su questo telefono'}</p>`;
  }

  // ---------- Disegno ----------
  const SCREENS = { oggi: renderOggi, turni: renderTurni, spesa: renderSpesa, bacheca: renderBacheca };
  let lastScreen = null;
  const ORDER = ['oggi', 'turni', 'spesa', 'bacheca'];
  let justDone = false;

  let lastSig = '', pendingRender = false;
  function render() {
    if (!me()) { const g = $('#gate'); if (!g || g.hidden) openGate('who'); return; }
    const id = me();
    $('#meChip').innerHTML = `${av(id)}<span>${nick(id)}</span>`;
    const drafts = {};
    document.querySelectorAll('main form [name]').forEach(el => { if (el.value) drafts[`${el.form.dataset.form}|${el.form.dataset.id || ''}|${el.name}`] = el.value; });
    const fEl = document.activeElement?.closest?.('main form');
    const focusKey = fEl ? `${fEl.dataset.form}|${fEl.dataset.id || ''}|${document.activeElement.name}` : null;
    const view = $('#view');
    // mentre la home si "spacchetta" non si ridisegna niente: i dati nuovi arrivano subito dopo, senza far ripartire le animazioni
    if (document.body.classList.contains('unboxing') && lastScreen === screen) { pendingRender = true; return; }
    const html = SCREENS[screen]();
    // se non è cambiato niente (Firebase manda spesso gli stessi dati) la pagina resta com'è
    const sig = html.replace(/<span class="cd-u">[\s\S]*?<\/small><\/span>/g, '');
    if (sig === lastSig && lastScreen === screen && view.firstElementChild) return;
    lastSig = sig;
    view.innerHTML = html;
    const sc = view.querySelector('.screen');
    if (lastScreen === screen) sc?.classList.add('no-anim');
    else if (lastScreen) sc?.classList.add(ORDER.indexOf(screen) > ORDER.indexOf(lastScreen) ? 'from-right' : 'from-left');
    lastScreen = screen;
    document.body.classList.toggle('on-home', screen === 'oggi');
    document.body.classList.add('has-head');
    onScroll();
    if (justDone) { view.querySelector('.hero')?.classList.add('just-done'); justDone = false; }
    document.querySelectorAll('main form [name]').forEach(el => {
      const k = `${el.form.dataset.form}|${el.form.dataset.id || ''}|${el.name}`;
      if (drafts[k]) el.value = drafts[k];
      if (k === focusKey) el.focus({ preventScroll: true });
    });
    // piccole animazioni dopo un'azione
    if (poppedReact) { document.querySelector(`[data-react="${poppedReact[0]}"][data-r="${poppedReact[1]}"]`)?.classList.add('pop'); poppedReact = null; }
    if (justDoneTask) { document.querySelectorAll(`[data-done="${justDoneTask}"]`).forEach(el => el.closest('.task')?.classList.add('just-done-row')); justDoneTask = null; }
    justReplied = null;
    document.querySelectorAll('.nav-item[data-go]').forEach(b => {
      const on = b.dataset.go === screen;
      const was = b.classList.contains('active');
      b.classList.toggle('active', on);
      if (on && !was && !calm()) { b.classList.remove('tap'); void b.offsetWidth; b.classList.add('tap'); }
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    const n = openMisses().length;
    const badge = $('#spesaBadge');
    bump(badge, n);
    const seen = Number(localStorage.getItem(LS_SEEN) || 0);
    const unread = screen === 'bacheca' ? 0 : posts().filter(p => p.type !== 'manca' && p.author !== id && p.at > seen).length;
    bump($('#bachecaBadge'), unread);
    // numero sull'icona dell'app: cose da comprare + messaggi non letti
    if ('setAppBadge' in navigator) { const tot = n + unread; (tot ? navigator.setAppBadge(tot) : navigator.clearAppBadge()).catch(() => {}); }
  }
  // Home: il riquadro di oggi si rimpicciolisce scorrendo e diventa una barretta in alto
  let scrollTick = false;
  function onScroll() {
    if (scrollTick) return;
    scrollTick = true;
    requestAnimationFrame(() => {
      scrollTick = false;
      const y = window.scrollY;
      const top = document.querySelector('.top');
      const th = top ? top.offsetHeight : 60;
      document.documentElement.style.setProperty('--top-h', th + 'px');
      document.body.classList.toggle('scrolled', y > 4);
      const hero = document.getElementById('today');
      if (!hero) { document.body.classList.remove('mini-on'); return; }
      const h = hero.offsetHeight;
      const pr = Math.max(0, Math.min(1, y / Math.max(1, h - 40)));
      hero.style.setProperty('--p', pr.toFixed(3));
      document.body.classList.toggle('mini-on', y > h * 0.5);
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });

  function bump(el, n) {
    const before = el.hidden ? 0 : Number(el.textContent);
    el.hidden = !n;
    el.textContent = n;
    if (n > before) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  }

  function go(s, day) {
    if (!SCREENS[s]) return;
    screen = s;
    closeMenu();
    if (s === 'turni') { weekShown = weekOf(day || todayUtc()); showPast = false; daySel = day || null; }
    window.scrollTo({ top: 0 });
    render();
  }
  // in Turni si arriva già sul giorno che serve (oggi, o quello toccato in Oggi)
  function scrollToDay(t) {
    const el = document.getElementById('d-' + keyOf(t));
    if (!el) return;
    const y = el.getBoundingClientRect().top + window.scrollY - (document.querySelector('.top')?.offsetHeight || 0) - 12;
    if (y > 200) setTimeout(() => window.scrollTo({ top: y, behavior: calm() ? 'auto' : 'smooth' }), 120);
  }

  // ---------- Foglio dal basso ----------
  let lastFocus = null;
  function openSheet(html) {
    lastFocus = document.activeElement;
    const sh = $('#sheet');
    sh.innerHTML = `<div class="sheet-grip"></div>${html}`;
    sh.dataset.kind = (html.match(/class="nh" data-kind="(\w+)"/) || [])[1] || '';
    sh.hidden = false;
    requestAnimationFrame(() => { sh.classList.add('open'); $('#backdrop').classList.add('open'); });
    document.body.classList.add('sheet-open');
    setTimeout(() => sh.querySelector('button, input')?.focus({ preventScroll: true }), 50);
  }
  function closeSheet() {
    const sh = $('#sheet');
    if (sh.hidden || sh.dataset.locked === '1') return;
    sh.classList.remove('open');
    $('#backdrop').classList.remove('open');
    document.body.classList.remove('sheet-open');
    setTimeout(() => { sh.hidden = true; }, 300);
    lastFocus?.focus?.({ preventScroll: true });
  }

  // ---------- Entrata: logo grande, poi profilo e password a schermo intero ----------
  const LOGO = `<div class="gate-logo" aria-label="DEMK house" role="img">
      <svg class="logo-roof" viewBox="0 0 120 22" aria-hidden="true"><path d="M4 20 60 3l56 17" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><rect x="88" y="2" width="9" height="13" rx="2" fill="currentColor"/></svg>
      <span class="logo-tiles" aria-hidden="true"><i class="l-d">D</i><i class="l-e">E</i><i class="l-m">M</i><i class="l-k">K</i></span>
      <span class="logo-house" aria-hidden="true">house</span>
    </div>`;
  function gateEl() {
    let g = $('#gate');
    if (!g) {
      g = document.createElement('section');
      g.id = 'gate';
      g.className = 'gate';
      g.setAttribute('aria-label', 'Accesso a DEMK house');
      g.innerHTML = `<div class="gate-glow" aria-hidden="true"></div>${LOGO}<div class="gate-body" id="gateBody"></div>`;
      document.body.appendChild(g);
    }
    return g;
  }
  function openGate(stage, id) {
    const g = gateEl();
    g.hidden = false;
    g.classList.remove('leaving');
    document.body.classList.add('gate-open');
    const body = $('#gateBody');
    if (stage === 'splash') {
      g.classList.add('splash');
      body.innerHTML = '';
      return;
    }
    g.classList.remove('splash');
    const cur = me();
    if (stage === 'who') {
      body.innerHTML = `<div class="gate-step" key="who">
        <h1 class="gate-title">Chi sei?</h1>
        <p class="gate-sub">Scegli il tuo profilo per entrare in casa.</p>
        <div class="who-grid">${IDS.map((p, i) => `<button class="who p-${p}" style="--i:${i}" data-me="${p}" type="button">
          ${av(p)}<b>${nick(p)}</b>${PEOPLE[p].real ? `<small>${PEOPLE[p].real}</small>` : '<small>&nbsp;</small>'}</button>`).join('')}</div>
        ${cur ? `<button class="text-btn text-muted" data-gate="cancel" type="button">${icon('left')}Torna a ${nick(cur)}</button>` : ''}
      </div>`;
      setTimeout(() => body.querySelector('.who')?.focus({ preventScroll: true }), 400);
    } else {
      body.innerHTML = `<div class="gate-step">
        <button class="gate-back" data-gate="who" type="button">${icon('left')}<span>Cambia profilo</span></button>
        <div class="login-who p-${id}">${av(id)}<b>Ciao ${nick(id)}</b><small>Scrivi la tua password</small></div>
        <form data-form="login" data-id="${id}" class="gate-form" action="#" method="post">
          <input class="sr-only" type="email" name="username" autocomplete="username" value="${emailOf(id)}" readonly tabindex="-1" aria-hidden="true">
          <label class="pin-wrap">${icon('lock')}<input class="input pin" name="pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="20" placeholder="••••••••" aria-label="Password di ${nick(id)}"></label>
          <p class="login-err" id="loginErr" role="alert"></p>
          <button class="btn btn-brand btn-block" type="submit">Entra</button>
        </form>
      </div>`;
      setTimeout(() => body.querySelector('.pin')?.focus(), 350);
    }
  }
  function leaveGate() {
    const g = $('#gate');
    if (!g || g.hidden) { unbox(); return; }
    if (g.classList.contains('splash') && !calm()) return flyLogo(g);
    g.classList.add('leaving');
    setTimeout(() => {
      g.hidden = true;
      g.classList.remove('leaving');
      document.body.classList.remove('gate-open');
      unbox();
    }, calm() ? 0 : 520);
  }
  // la scritta DEMK house della splash vola in alto a sinistra e si ricompone nel logo della barra
  function flyLogo(g) {
    document.body.classList.add('logo-flying', 'logo-flown');
    unbox();
    const D = 720, ease = 'cubic-bezier(.55,0,.15,1)';
    const pairs = [['.logo-roof', '.logo-roof'], ['.logo-house', '.logo-house']];
    [1, 2, 3, 4].forEach(n => pairs.push([`.logo-tiles i:nth-child(${n})`, `.logo-tiles i:nth-child(${n})`]));
    const layer = document.createElement('div');
    layer.className = 'fly-layer';
    document.body.appendChild(layer);
    pairs.forEach(([a, b], k) => {
      const src = g.querySelector(a), dst = document.querySelector('.top ' + b);
      if (!src || !dst) return;
      const r1 = src.getBoundingClientRect(), r2 = dst.getBoundingClientRect();
      const c1 = getComputedStyle(src), c2 = getComputedStyle(dst);
      const el = dst.cloneNode(true);
      ['font', 'letterSpacing', 'borderRadius', 'boxShadow', 'display', 'placeItems', 'lineHeight', 'textAlign'].forEach(x => { el.style[x] = c2[x]; });
      Object.assign(el.style, { position: 'fixed', left: r2.left + 'px', top: r2.top + 'px', width: r2.width + 'px', height: r2.height + 'px', margin: 0, padding: c2.padding, transformOrigin: 'center', boxSizing: 'border-box' });
      const dx = (r1.left + r1.width / 2) - (r2.left + r2.width / 2), dy = (r1.top + r1.height / 2) - (r2.top + r2.height / 2);
      const sc = r1.width / r2.width;
      el.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${sc})`, color: c1.color, backgroundColor: c1.backgroundColor },
        { transform: 'none', color: c2.color, backgroundColor: c2.backgroundColor }
      ], { duration: D, delay: k > 1 ? (k - 2) * 35 : 0, easing: ease, fill: 'both' });
      layer.appendChild(el);
    });
    g.classList.add('flying');
    setTimeout(() => {
      g.hidden = true;
      g.classList.remove('flying', 'splash');
      document.body.classList.remove('gate-open', 'logo-flying');
      layer.remove();
    }, D + 160);
  }
  // la home si "spacchetta": testata, blocchi e barra arrivano uno alla volta
  function unbox() {
    lastScreen = null;
    screen = 'oggi';
    document.body.classList.add('unboxing');
    render();
    // solo questa prima pagina si "spacchetta": se poi la pagina si ridisegna
    // (arrivano i dati, si apre il "+"), i blocchi non ripartono da capo
    $('#view .screen')?.classList.add('unbox-in');
    window.scrollTo({ top: 0 });
    setTimeout(() => {
      document.body.classList.remove('unboxing', 'logo-flown');
      if (pendingRender) { pendingRender = false; render(); }
    }, calm() ? 0 : 2400);
  }
  function boot() {
    if (calm()) { me() ? unbox() : openGate('who'); return; }
    openGate('splash');
    const go2 = () => {
      clearTimeout(timer);
      gateEl().removeEventListener('click', go2);
      if (!gateEl().classList.contains('splash')) return; // nel frattempo si è aperta la password
      if (me()) leaveGate(); else openGate('who');
    };
    const timer = setTimeout(go2, me() ? 1800 : 1600);
    gateEl().addEventListener('click', go2);
  }

  function logout() {
    localStorage.removeItem(LS_ME);
    if (fbAuth) fbAuth.signOut();
    $('#sheet').dataset.locked = '0';
    closeSheet();
    openGate('who');
  }

  // tendina del profilo, in alto a destra
  // profilo: tessera con i numeri del mese e riquadri da toccare
  function profileInner() { return profileA(); }
  function profCommon() {
    const id = me();
    const t = todayUtc();
    const month = keyOf(t).slice(0, 7);
    const aw = awayOf(id) && awayOf(id).to >= t ? awayOf(id) : null;
    const ps = pushState();
    return { id, t, month, st: myStats(id, month), aw, ps, day: document.documentElement.dataset.theme === 'day', isCalm: localStorage.getItem(LS_CALM) === '1' };
  }
  function profileA() {
    const { id, t, st, aw, ps, day, isCalm } = profCommon();
    if (!id) return '';
    const tile = (k, color, ic, label, state, on, extra = '') => `<button class="pa-tile ${on ? 'on' : ''}" data-menu="${k}" type="button" ${extra}><span class="pr-ic pr-${color}">${icon(ic)}</span><b>${label}</b><small>${state}</small></button>`;
    return `<div class="prof prof-a">
      <div class="pa-card p-${id}">
        <div class="pa-top">${av(id, 'pr-av')}<div class="pr-who"><b>${nick(id)}</b><small>${MONTHS_LONG[new Date(t).getUTCMonth()]} in casa DEMK</small></div>
          <button class="x-btn pr-x" data-close type="button" aria-label="Chiudi">${icon('x')}</button></div>
        <div class="pa-stats"><span><b>${st.turni}</b>turni</span><span><b>${st.spesa}</b>spesa</span><span><b>${st.cambi}</b>cambi</span></div>
      </div>
      <div class="pa-grid">
        ${tile('away', 'blue', 'valigia', 'Fuori casa', aw ? `fino a ${DOW_LONG[dowOf(aw.to)]} ${fmt(aw.to)}` : 'No, sono a casa', !!aw)}
        ${ps === 'off' ? '' : tile('push', 'red', 'alert', 'Notifiche', ps === 'granted' ? 'Attive' : ps === 'denied' ? 'Bloccate' : 'Spente', ps === 'granted', `role="switch" aria-checked="${ps === 'granted'}"`)}
        ${tile('theme', day ? 'orange' : 'purple', day ? 'sole' : 'luna', 'Tema', day ? 'Giorno' : 'Notte', false, `data-val="${day ? 'night' : 'day'}"`)}
        ${tile('calm', 'orange', 'stella', 'Animazioni', isCalm ? 'Spente' : 'Accese', !isCalm, `role="switch" aria-checked="${!isCalm}"`)}
      </div>
      <div class="pa-links">
        <button class="pa-link" data-menu="regole" type="button">${icon('scopa')}Turni e regole</button>
        <button class="pa-link" data-menu="who" type="button">${icon('utenti')}Cambia utente</button>
      </div>
      <button class="pa-out" data-menu="logout" type="button">${icon('logout')}Esci</button>
      <p class="menu-foot"><span class="dot ${db ? 'on' : ''}"></span>${db ? 'Sincronizzato con la casa' : 'Modalità locale'}</p>
    </div>`;
  }
  // cambio tema: il nuovo colore si allarga a cerchio dal riquadro toccato
  function switchTheme(val, from) {
    const apply = () => { localStorage.setItem(LS_THEME, val); applyPrefs(); renderMenu(); };
    if (calm() || !document.startViewTransition) {
      apply();
      document.documentElement.classList.add('theme-fade');
      setTimeout(() => document.documentElement.classList.remove('theme-fade'), 450);
      return;
    }
    const r = from.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const vt = document.startViewTransition(apply);
    vt.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
        { duration: 650, easing: 'cubic-bezier(.65,0,.25,1)', pseudoElement: '::view-transition-new(root)' }
      );
    }).catch(() => {});
  }
  function renderMenu() { const pr = $('#sheet .prof'); if (pr && !$('#sheet').hidden) pr.outerHTML = profileInner(); }
  function openProfile() { $('#sheet').dataset.locked = '0'; openSheet(profileInner()); $('#meChip').setAttribute('aria-expanded', 'true'); }
  function toggleMenu() { $('#menu').hidden ? openMenu() : closeMenu(); }
  function openMenu() {
    renderMenu();
    const m = $('#menu');
    m.hidden = false;
    $('#meChip').setAttribute('aria-expanded', 'true');
    requestAnimationFrame(() => m.classList.add('open'));
    setTimeout(() => m.querySelector('button')?.focus({ preventScroll: true }), 60);
  }
  function closeMenu() {
    const m = $('#menu');
    if (m.hidden) return;
    m.classList.remove('open');
    $('#meChip').setAttribute('aria-expanded', 'false');
    setTimeout(() => { m.hidden = true; }, 200);
  }
  document.addEventListener('pointerdown', e => {
    if (!$('#menu').hidden && !e.target.closest('#menu, #meChip')) closeMenu();
  });

  // testata comune dei fogli: indietro (se si arriva dal "+"), titolo, chiudi
  function sheetHead(title, back) {
    return `<div class="sheet-head">${back ? `<button class="x-btn" data-new="back" type="button" aria-label="Indietro">${icon('left')}</button>` : ''}<h2 id="sheetTitle">${title}</h2><button class="x-btn" data-close type="button" aria-label="Chiudi">${icon('x')}</button></div>`;
  }
  const NEW_KINDS = { manca: ['cart', 'Manca'], post: ['chat', 'Scrivi'], evento: ['festa', 'Organizza'], cambio: ['swap', 'Cambio'] };
  function newHead(kind, title) {
    return `<div class="nh" data-kind="${kind}">
      <div class="nh-tabs" role="tablist">${Object.entries(NEW_KINDS).map(([k, [ic, l]]) => `<button class="nh-tab nt-${{ manca: 'm', post: 'k', evento: 'd', cambio: 'e' }[k]} ${k === kind ? 'on' : ''}" data-new="${k}" type="button" role="tab" aria-selected="${k === kind}">${icon(ic)}<span>${l}</span></button>`).join('')}</div>
      <div class="nh-row"><button class="x-btn" data-new="back" type="button" aria-label="Indietro">${icon('left')}</button><h2 id="sheetTitle">${title}</h2><button class="x-btn" data-close type="button" aria-label="Chiudi">${icon('x')}</button></div>
    </div>`;
  }
  function openNewSheet() {
    $('#sheet').dataset.locked = '0';
    const n = openMisses().length;
    const tile = (k, cls, ic, t, sub) => `<button class="nt ${cls}" data-new="${k}" type="button"><span class="nt-emo" aria-hidden="true">${icon(ic)}</span><b>${t}</b><small>${sub}</small></button>`;
    const cenaOggi = upcomingEvents().some(e => evtTheme(e.titolo)[0] === 'cena' && new Date(e.quando).toDateString() === new Date().toDateString());
    openSheet(`<div class="new-head"><h2 id="sheetTitle">Che si fa, ${nick(me())}?</h2><button class="x-btn" data-close type="button" aria-label="Chiudi">${icon('x')}</button></div>
      <div class="nt-grid">
        ${tile('manca', 'nt-m', 'cart', 'Manca qualcosa', n ? `${n} già in lista` : 'Carta, olio, Scottex…')}
        ${tile('post', 'nt-k', 'chat', 'Scrivi alla casa', 'Un avviso in Bacheca')}
        ${tile('evento', 'nt-d', 'festa', 'Organizza', 'Cena, film, festa')}
        ${tile('cambio', 'nt-e', 'swap', 'Cambio turno', 'Qualcuno pulisce per te')}
      </div>
      <p class="nt-label">Al volo</p>
      <div class="nt-quick">
        ${cenaOggi ? '' : `<button class="ntq" data-quickcena="1" type="button"><span aria-hidden="true">${icon('cena')}</span>Cena stasera?</button>`}
        <button class="ntq" data-miss="Carta igienica" type="button"><span aria-hidden="true">${icon('carta')}</span>Manca la carta</button>
        <button class="ntq" data-menu="away" type="button"><span aria-hidden="true">${icon('valigia')}</span>Sono fuori casa</button>
      </div>`);
  }
  // Scrivi alla casa: un foglio vero, con qualche idea pronta
  const POST_IDEAS = ['Stasera cena insieme?', 'Ospiti in arrivo', 'È arrivato un pacco', 'Chi ha visto le chiavi?', 'Bolletta da pagare'];
  function openPostSheet() {
    $('#sheet').dataset.locked = '0';
    openSheet(`${newHead('post', 'Scrivi alla casa')}
      <form class="sheet-form" data-form="post">
        <div class="chips">${POST_IDEAS.map(t => `<button class="chip" data-fill="text" data-val="${esc(t)}" type="button">${esc(t)}</button>`).join('')}</div>
        <textarea class="textarea" name="text" maxlength="500" rows="4" placeholder="Scrivi qui…" aria-label="Messaggio per la casa"></textarea>
        <p class="field-help"><span data-count>0</span>/500 · lo vedono tutti in Bacheca</p>
        <button class="btn btn-block" type="submit">${icon('send')}Pubblica</button>
      </form>`);
    setTimeout(() => $('#sheet textarea')?.focus(), 350);
  }
  function openSwapSheet() {
    const t0 = todayUtc();
    const list = [];
    for (let i = 0; i < 21 && list.length < 6; i++) {
      tasksOn(t0 + i * DAY).filter(x => x.who === me() && !state.done[x.id]).forEach(x => list.push(x));
    }
    openSheet(`${newHead('cambio', 'Quale turno cambi?')}
      <p class="sub sheet-sub">Scegli il turno: la richiesta arriva a tutti e chi lo prende preme “Lo faccio io”.</p>
      <div class="new-list">${list.length ? list.map(x => {
        const pend = pendingSwap(x.id);
        return `<button class="new-opt ${pend ? 'is-pending' : ''}" ${pend ? 'disabled' : `data-askswap="${x.id}"`} type="button"><span class="new-ic k-${x.kind} kind-ic">${icon(KINDS[x.kind].icon)}</span><span><b>${KINDS[x.kind].label}</b><small>${cap(DOW_LONG[dowOf(x.t)])} ${fmt(x.t)}${pend ? ' · già chiesto' : ''}</small></span>${pend ? icon('clock') : icon('swap')}</button>`;
      }).join('') : '<p class="sub">Non hai turni nelle prossime tre settimane.</p>'}</div>`);
  }

  function openMissSheet() {
    $('#sheet').dataset.locked = '0';
    openSheet(`${newHead('manca', 'Cosa manca?')}
      <form class="custom-row custom-top" data-form="miss">
        <input class="input" name="item" maxlength="40" placeholder="Scrivi cosa manca…" aria-label="Cosa manca" autocomplete="off">
        <button class="btn btn-alert" type="submit">${icon('plus')}Aggiungi</button>
      </form>
      <p class="field-help">Oppure tocca una cosa qui sotto</p>
      ${quickGrid(true)}`);
  }

  // ---------- Azioni ----------
  document.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) { if (e.target.id === 'backdrop') closeSheet(); return; }
    const d = b.dataset;

    if (d.go) return go(d.go, d.day ? Number(d.day) : undefined);
    if (d.cdopen) { cdOpen = !cdOpen; return render(); }
    if (d.tonight && false) {
      const k = keyOf(todayUtc());
      const cur = ((state.tonight || {})[k] || {})[me()];
      setPath(`tonight/${k}/${me()}`, cur === d.tonight ? null : d.tonight);
      if (cur !== d.tonight) toast(d.tonight === 'si' ? 'Ci sei a cena' : 'Ok, stasera no', d.tonight === 'si' ? 'check' : 'x');
      return;
    }
    if (d.nudge) {
      const task = findTask(d.nudge);
      if (!task || (state.nudges || {})[d.nudge]) return;
      setPath(`nudges/${d.nudge}`, { by: me(), to: task.who, kindLabel: KINDS[task.kind].label, dayLabel: dayLabel(task.t), at: Date.now() });
      toast(`Ho ricordato a ${nick(task.who)}`, 'alert');
      return;
    }
    if (d.pay === 'new') return openPaySheet('');
    if (d.delpay) { const x = (state.pays || {})[d.delpay]; if (x && x.by === me()) { setPath(`pays/${d.delpay}`, null); toast('Spesa tolta', 'trash'); } return; }
    if (d.settle) {
      const v = balances()[d.settle] || 0;
      if (Math.abs(v) < 1) return;
      const amount = Math.round(Math.abs(v));
      setPath(`pays/${uid()}`, v > 0 ? { type: 'saldo', by: me(), from: d.settle, to: me(), amount, at: Date.now() } : { type: 'saldo', by: me(), from: me(), to: d.settle, amount, at: Date.now() });
      toast(`Pari con ${nick(d.settle)}`, 'check');
      return;
    }
    if (d.awayclear) {
      setPath(`away/${me()}`, null);
      if (!$('#sheet').hidden) closeSheet();
      toast('Bentornato!', 'check');
      return;
    }
    if (d.sel) { daySel = Number(d.sel); return render(); }
    if (b.id === 'plusBtn') return openNewSheet();
    if (d.tap) return openTap(b, d.tap);
    if (d.new === 'manca') return openMissSheet();
    if (d.new === 'cambio') return openSwapSheet();
    if (d.new === 'evento') return openEventSheet();
    if (d.rsvp) {
      const p = state.posts[d.rsvp];
      if (!p) return;
      const want = d.v === 'si';
      const cur = (p.going || {})[me()];
      setPath(`posts/${d.rsvp}/going/${me()}`, cur === want ? null : want);
      if (cur !== want) toast(want ? `Ci sei: ${p.titolo}` : 'Ok, segnato che non ci sei', want ? 'check' : 'x');
      return;
    }
    if (d.quickcena !== undefined) {
      const now = new Date();
      const q = new Date(); q.setHours(20, 30, 0, 0);
      // se le 20:30 sono già passate: la prossima mezz'ora, almeno fra 20 minuti
      if (q.getTime() < now.getTime() + 20 * 60000) q.setTime(Math.ceil((now.getTime() + 20 * 60000) / 1800000) * 1800000);
      const dup = upcomingEvents().find(e => evtTheme(e.titolo)[0] === 'cena' && new Date(e.quando).toDateString() === q.toDateString());
      if (dup) { closeSheet(); go('oggi'); toast('C\'è già una cena stasera', 'alert'); return; }
      setPath(`posts/${uid()}`, { type: 'evento', titolo: 'Cena stasera', quando: q.getTime(), tuttoIlGiorno: false, going: { [me()]: true }, author: me(), at: Date.now() });
      closeSheet(); go('oggi');
      toast('Cena proposta a tutta la casa', 'calendario');
      return;
    }
    if (d.going) {
      const p = state.posts[d.going];
      if (!p) return;
      const on = !!(p.going || {})[me()];
      setPath(`posts/${d.going}/going/${me()}`, on ? null : true);
      toast(on ? 'Ok, non ci sei' : `Ci sei: ${p.titolo}`, on ? 'x' : 'check');
      return;
    }
    if (d.new === 'back') return openNewSheet();
    if (d.new === 'post') return openPostSheet();
    if (d.fill) {
      const f = b.closest('form');
      const el = f && f.elements[d.fill];
      if (!el) return;
      el.value = d.val;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      b.parentElement.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b));
      if (d.fill === 'text' || d.fill === 'titolo') el.focus();
      return;
    }
    if (b.id === 'meChip') return openProfile();
    if (d.menu) {
      const a = d.menu;
      if (a === 'theme') return switchTheme(d.val, b);
      if (a === 'push') {
        if (pushState() === 'granted') { toast('Per spegnerle: impostazioni del telefono → notifiche del sito', 'alert'); return; }
        return enablePush(false);
      }
      if (a === 'calm') { localStorage.setItem(LS_CALM, localStorage.getItem(LS_CALM) === '1' ? '0' : '1'); applyPrefs(); return renderMenu(); }
      $('#meChip').setAttribute('aria-expanded', 'false');
      if (a === 'away') return openAwaySheet();
      closeSheet();
      if (a === 'who') return openGate('who');
      if (a === 'regole') return go('turni');
      if (a === 'logout') return logout();
      return;
    }
    if ('close' in d) return closeSheet();

    if (d.me) return openGate('login', d.me);
    if (d.gate === 'who') return openGate('who');
    if (d.gate === 'cancel') return leaveGate();
    if ('logout' in d) return logout();
    if (d.week) {
      weekShown = d.week === '0' ? weekOf(todayUtc()) : weekShown + Number(d.week);
      daySel = null;
      showPast = false;
      return render();
    }
    if (d.who) { whoFilter = whoFilter === d.who || d.who === 'all' ? null : d.who; return render(); }
    if (d.past) { showPast = !showPast; return render(); }

    if (d.done) {
      const task = findTask(d.done);
      if (state.done[d.done]) {
        if (state.done[d.done].by !== me()) { toast(`L'ha segnato ${nick(state.done[d.done].by)}: solo lui può toglierlo`, 'lock'); return; }
        setPath(`done/${d.done}`, null);
        toast('Ok, segnato come non fatto', 'x');
      } else if (task) {
        justDone = true;
        justDoneTask = d.done;
        setPath(`done/${d.done}`, { who: task.who, by: me(), at: Date.now() });
        toast(CHEERS[Math.floor(Math.random() * CHEERS.length)], 'stella');
        confetti();
      }
      return;
    }
    if (d.askswap) {
      const task = findTask(d.askswap);
      if (!task) return;
      setPath(`posts/${uid()}`, { type: 'cambio', taskId: task.id, kindLabel: KINDS[task.kind].label, dayLabel: dayLabel(task.t), author: me(), at: Date.now() });
      toast('Richiesta di cambio in Bacheca', 'swap');
      if (!$('#sheet').hidden) closeSheet();
      return;
    }
    if (d.cancelswap) {
      const p = state.posts[d.cancelswap];
      if (!p || p.author !== me() || p.acceptedBy) return;
      setPath(`posts/${d.cancelswap}`, null);
      toast('Richiesta annullata', 'x');
      return;
    }
    if (d.accept) {
      const p = state.posts[d.accept];
      if (!p || p.acceptedBy) return;
      if (p.author === me() || (state.swaps || {})[p.taskId]) return;
      setPath(`swaps/${p.taskId}`, { from: p.author, to: me(), at: Date.now() });
      setPath(`posts/${d.accept}/acceptedAt`, Date.now());
      setPath(`posts/${d.accept}/acceptedBy`, me());
      toast(`Fatto: ${p.kindLabel.toLowerCase()} di ${p.dayLabel} è tuo`, 'swap');
      return;
    }
    if (d.miss) {
      reportMissing(d.miss);
      if (!$('#sheet').hidden) closeSheet();
      return;
    }
    if (d.solve) {
      const p = state.posts[d.solve];
      if (!p || p.solvedBy) return;
      const row = b.closest('.miss, .post');
      const doIt = () => {
        setPath(`posts/${d.solve}/solvedAt`, Date.now());
        setPath(`posts/${d.solve}/solvedBy`, me());
        toast(`Grazie per ${p.item.toLowerCase()}`, 'cart');
        setTimeout(() => openPaySheet(p.item), 350);
      };
      if (row && !calm()) { row.classList.add('leaving'); setTimeout(doIt, 320); } else doIt();
      return;
    }
    if (d.replies) {
      if (openReplies.has(d.replies)) openReplies.delete(d.replies); else openReplies.add(d.replies);
      render();
      if (openReplies.has(d.replies)) setTimeout(() => document.querySelector(`[data-form="reply"][data-id="${d.replies}"] input`)?.focus(), 60);
      return;
    }
    if (d.delreply) {
      const c = state.posts[d.delreply]?.comments?.[d.c];
      if (c && c.author === me() && confirm('Eliminare la tua risposta?')) setPath(`posts/${d.delreply}/comments/${d.c}`, null);
      return;
    }
    if (d.ics) return addToCalendar(state.posts[d.ics]);
    if (d.react) {
      const cur = (state.posts[d.react].reacts || {})[me()];
      if (cur !== d.r) poppedReact = [d.react, d.r];
      setPath(`posts/${d.react}/reacts/${me()}`, cur === d.r ? null : d.r);
      return;
    }
    if (d.unsolve) {
      const p = state.posts[d.unsolve];
      if (!p) return;
      if (p.solvedBy !== me()) return;
      // se nel frattempo qualcuno l'ha già risegnalata, non creo un doppione
      const twin = openMisses().find(m => m.item.toLowerCase() === p.item.toLowerCase());
      if (twin && p.author === me()) setPath(`posts/${d.unsolve}`, null);
      else { setPath(`posts/${d.unsolve}/solvedAt`, null); setPath(`posts/${d.unsolve}/solvedBy`, null); }
      toast(`${p.item}: di nuovo da comprare`, 'cart');
      return;
    }
    if (d.delmiss) {
      const p = state.posts[d.delmiss];
      if (p && p.author === me() && confirm(`Togliere “${p.item}” dalla lista?`)) setPath(`posts/${d.delmiss}`, null);
      return;
    }
    if (d.del) {
      if (state.posts[d.del]?.author === me() && confirm('Eliminare questo post?')) setPath(`posts/${d.del}`, null);
    }
  });

  document.addEventListener('submit', e => {
    const f = e.target;
    e.preventDefault();
    if (f.dataset.form === 'login') {
      const id = f.dataset.id;
      const err = $('#loginErr');
      const pin = f.pin.value.trim();
      const fail = msg => {
        err.textContent = msg;
        f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake');
        f.pin.select();
      };
      const ok = () => {
        localStorage.setItem(LS_ME, id);
        try { navigator.storage?.persist?.(); } catch (_) {}
        f.closest('.gate-step')?.classList.add('is-ok');
        setTimeout(leaveGate, calm() ? 0 : 350);
      };
      if (FB_ON) {
        // con Firebase la password la controlla Firebase (account vero per ognuno)
        if (!fbAuth) { err.textContent = 'Un attimo, mi sto collegando…'; return; }
        f.querySelector('button[type="submit"]').disabled = true;
        fbAuth.signInWithEmailAndPassword(emailOf(id), pin)
          .then(ok)
          .catch(e2 => fail(e2 && e2.code === 'auth/network-request-failed' ? 'Niente connessione, riprova' : 'Password sbagliata, riprova'))
          .finally(() => { const bt = f.querySelector('button[type="submit"]'); if (bt) bt.disabled = false; });
        return;
      }
      if (!window.crypto?.subtle) { err.textContent = 'Apri il sito da https per entrare'; return; }
      sha256(pin).then(h => (h === PASS[id] ? ok() : fail('Password sbagliata, riprova')));
      return;
    }
    if (f.dataset.form === 'pay') {
      const v = parseFloat(String(f.amount.value).replace(/[^\d,.]/g, '').replace(',', '.'));
      const cents = Math.round(v * 100);
      if (!(cents > 0) || cents > 100000) { $('#payErr').textContent = 'Scrivi una cifra, es. 4,50'; return; }
      setPath(`pays/${uid()}`, { type: 'spesa', by: me(), amount: cents, what: f.what.value.trim().slice(0, 40) || 'Spesa', at: Date.now() });
      closeSheet();
      toast(`Segnato: ${euro(cents)}, ${euro(cents / IDS.length)} a testa`, 'cart');
      return;
    }
    if (f.dataset.form === 'away') {
      const toUtc = s2 => { const [y, mo, da] = (s2 || '').split('-').map(Number); return y ? Date.UTC(y, mo - 1, da) : NaN; };
      const from = toUtc(f.from.value), to = toUtc(f.to.value);
      const err = $('#awayErr');
      if (!(from >= todayUtc())) { err.textContent = 'Scegli un giorno da oggi in poi'; return; }
      if (!(to >= from)) { err.textContent = 'Il ritorno è prima della partenza'; return; }
      if (to - from > 60 * DAY) { err.textContent = 'Massimo due mesi'; return; }
      setPath(`away/${me()}`, { from, to });
      let n = 0;
      if (f.swap.checked) for (let t = from; t <= to; t += DAY) {
        tasksOn(t).filter(x => x.who === me() && !state.done[x.id] && !pendingSwap(x.id)).forEach(task => {
          setPath(`posts/${uid()}`, { type: 'cambio', taskId: task.id, kindLabel: KINDS[task.kind].label, dayLabel: dayLabel(task.t), author: me(), at: Date.now() });
          n++;
        });
      }
      closeSheet();
      toast(n ? `Buon viaggio! Chiesti ${n} ${n === 1 ? 'cambio' : 'cambi'}` : 'Buon viaggio!', 'check');
      return;
    }
    if (f.dataset.form === 'miss') {
      const v = f.item.value;
      if (!v.trim()) return;
      f.item.value = '';
      f.item.blur();
      reportMissing(v);
      if (!$('#sheet').hidden) closeSheet();
    }
    if (f.dataset.form === 'reply') {
      const v = f.reply.value.trim();
      if (!v || !state.posts[f.dataset.id]) return;
      const cid = uid();
      justReplied = cid;
      f.reply.value = '';
      setPath(`posts/${f.dataset.id}/comments/${cid}`, { author: me(), text: v, at: Date.now() });
      setTimeout(() => document.querySelector(`[data-form="reply"][data-id="${f.dataset.id}"] input`)?.focus({ preventScroll: true }), 30);
      return;
    }
    if (f.dataset.form === 'evento') {
      const titolo = f.titolo.value.trim();
      const [y, mo, da] = (f.giorno.value || '').split('-').map(Number);
      const err = $('#evtErr');
      if (!titolo) { err.textContent = 'Scrivi cosa si fa'; return; }
      if (!y) { err.textContent = 'Scegli il giorno'; return; }
      const [hh, mm] = f.ora.value ? f.ora.value.split(':').map(Number) : [20, 0];
      const quando = new Date(y, mo - 1, da, hh, mm).getTime();
      if (endOfDay(quando) < Date.now()) { err.textContent = 'Questo giorno è già passato'; return; }
      const nota = f.nota.value.trim();
      setPath(`posts/${uid()}`, { type: 'evento', titolo, quando, tuttoIlGiorno: !f.ora.value, ...(nota ? { nota } : {}), going: { [me()]: true }, author: me(), at: Date.now() });
      closeSheet();
      go('oggi');
      toast('Evento pubblicato', 'calendario');
      return;
    }
    if (f.dataset.form === 'post') {
      const v = f.text.value.trim();
      if (!v) return;
      f.text.value = '';
      f.text.blur();
      setPath(`posts/${uid()}`, { type: 'post', text: v, author: me(), at: Date.now() });
      toast('Pubblicato in Bacheca', 'send');
      if (f.closest('#sheet')) { closeSheet(); if (screen !== 'bacheca') go('bacheca'); }
    }
  });

  // contatore dei caratteri nel foglio "Scrivi alla casa"
  document.addEventListener('input', e => {
    const c = e.target.form?.querySelector('[data-count]');
    if (c && e.target.name === 'text') c.textContent = e.target.value.length;
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeMenu(); closeSheet(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

  boot();
  startFirebase();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('firebase-messaging-sw.js').catch(() => {}));
  }
})();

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

  let state = { done: {}, posts: {}, swaps: {} };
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
      if (value !== null && NOTIFY_URL && /^posts\/[\w-]+(\/acceptedBy|\/comments\/[\w-]+)?$/.test(path)) {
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
            // senza accesso a Firebase non si vede niente: si torna alla scelta del nome
            if (me()) { localStorage.removeItem(LS_ME); render(); }
            return;
          }
          const id = idOfEmail(user.email);
          if (PEOPLE[id] && me() !== id) localStorage.setItem(LS_ME, id);
          db = firebase.database();
          ref = db.ref('casa');
          setTimeout(() => enablePush(true), 1500);
          ref.on('value', snap => {
            const val = snap.val() || {};
            state = { done: val.done || {}, posts: val.posts || {}, swaps: val.swaps || {} };
            render();
          }, () => toast('Il database non mi fa entrare: controlla le regole', 'alert'));
        });
      })
      .catch(() => toast('Non riesco a collegarmi a Firebase', 'alert'));
  }
  window.addEventListener('storage', e => {
    if (e.key === LS_DATA && !db) { try { state = JSON.parse(e.newValue); render(); } catch (_) {} }
  });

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
    if (status === 'late') notes.push('<span class="note-late">Non ancora fatto</span>');
    if (d) notes.push(`${d.by !== task.who ? `segnato da ${nick(d.by)} · ` : ''}${ago(d.at)}`);
    if (task.orig !== task.who) notes.push(`al posto di ${nick(task.orig)}`);
    if (swap && !mine) notes.push(`${nick(swap.author)} cerca un cambio`);
    return `<div class="task k-${task.kind} p-${task.who} ${d ? 'is-done' : ''} ${mine ? 'is-mine' : ''} ${status === 'late' ? 'is-late' : ''}">
      <span class="task-ic">${icon(k.icon)}</span>
      <div class="task-body">
        <div class="task-kind">${k.label}${opts.showDay ? ` · ${dayLabel(task.t)}` : ''}</div>
        <div class="task-who">${av(task.who, 'av-sm')}${mine ? 'Tu' : nick(task.who)}</div>
        ${notes.length ? `<div class="task-note">${notes.join(' · ')}</div>` : ''}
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
    else if (!mine.length) { mode = 'rest'; ic = 'bolle'; title = 'Oggi sei libero'; sub = `Tocca a ${others.map(x => nick(x.who)).join(' e ')}.`; }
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
      strip += `<button class="wk ${dd === t ? 'is-today' : ''} ${my.length ? 'has' : ''} ${allDone ? 'is-done' : ''}" data-go="turni" data-day="${dd}" type="button" aria-label="${DOW_LONG[i]} ${dnum(dd)}${my.length ? ': ' + my.map(x => KINDS[x.kind].label).join(' e ') : ''}">
        <span class="wk-d">${DOW[i].charAt(0)}</span>
        <span class="wk-n">${dnum(dd)}</span>
        <span class="wk-i">${my.length ? icon(allDone ? 'check' : KINDS[my[0].kind].icon) : ''}</span>
      </button>`;
    }

    const nx = nextTaskFor(id);
    const nextLine = !nx || nx.inDays === 0 ? '' :
      `<div class="next-line">${icon('clock')}<span>Prossimo turno: <b>${nx.inDays === 1 ? 'domani' : `${DOW_LONG[dowOf(nx.t)]} ${dnum(nx.t)}`}</b> · ${nx.tasks.map(x => KINDS[x.kind].label).join(' + ')}</span></div>`;

    const misses = openMisses();

    // "Da sistemare": le cose importanti, in ordine di urgenza
    const alerts = [];
    for (let i = 3; i >= 1; i--) {
      const dd = t - i * DAY;
      if (dd < LAUNCH) continue;
      tasksOn(dd).filter(x => x.who === id && !state.done[x.id]).forEach(x => alerts.push(
        `<div class="alert alert-red"><span class="alert-ic">${icon(KINDS[x.kind].icon)}</span>
          <div class="alert-body"><b>${KINDS[x.kind].label} di ${DOW_LONG[dowOf(dd)]}</b><small>Non risulta fatto. Recuperi?</small></div>
          <button class="act act-primary" data-done="${x.id}" type="button">${icon('check')}<span>Fatto</span></button></div>`));
    }
    posts().filter(p => p.type === 'cambio' && !p.acceptedBy && p.author !== id).forEach(p => {
      const task = findTask(p.taskId);
      if (!task || task.t < t) return;
      alerts.push(`<div class="alert alert-blue"><span class="alert-ic">${icon('swap')}</span>
        <div class="alert-body"><b>${nick(p.author)} cerca un cambio</b><small>${esc(p.kindLabel)} · ${esc(p.dayLabel)}</small></div>
        <button class="act act-blue" data-accept="${p.id}" type="button"><span>Lo faccio io</span></button></div>`);
    });
    if (misses.length) alerts.push(`<button class="alert alert-yellow" data-go="spesa" type="button"><span class="alert-ic">${icon('cart')}</span>
      <span class="alert-body"><b>${misses.length === 1 ? 'Manca 1 cosa' : `Mancano ${misses.length} cose`}</b><small>${misses.slice(0, 3).map(m => esc(m.item)).join(', ')}${misses.length > 3 ? '…' : ''}</small></span>
      <span class="alert-go">${icon('right')}</span></button>`);

    return `<div class="screen">
      ${eventsHtml()}
      <section class="hero hero-${mode}">
        <div class="hero-pattern" style="background-image:${pattern(ic)}"></div>
        <div class="hero-top"><span>${cap(DOW_LONG[dowOf(t)])} ${dt.getUTCDate()} ${MONTHS_LONG[dt.getUTCMonth()]}</span><span class="hero-tag">Sett. ${rotOf(w) + 1}</span></div>
        <div class="hero-main">
          <span class="hero-ic">${icon(ic)}</span>
          <div>
            <p class="hero-kicker">${mine.length && undone.length ? `Ciao ${nick(id)}, oggi tocca a te` : `Ciao ${nick(id)}`}</p>
            <h1 class="hero-title">${title}</h1>
          </div>
        </div>
        <p class="hero-sub">${sub}</p>
        ${btn}
      </section>
      ${nextLine}

      ${houseEventsHtml()}

      ${alerts.length ? `<h2 class="section-title">Da sistemare <span class="count">${alerts.length}</span></h2><div class="alerts">${alerts.join('')}</div>` : ''}

      <h2 class="section-title section-2">La tua settimana</h2>
      <div class="week-strip">${strip}</div>

      ${others.length ? `<h2 class="section-title section-2">Oggi puliscono anche</h2>
      <div class="card list">${others.map(x => taskHtml(x)).join('')}</div>` : ''}

      ${syncNote()}
    </div>`;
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
    const going = Object.keys(p.going || {}).filter(u => PEOPLE[u]);
    return going.length
      ? `<span class="going">${going.map(u => av(u, 'av-xs')).join('')}<small>${going.length === IDS.length ? 'Tutta la casa' : going.map(nick).join(', ')}</small></span>`
      : '<span class="going"><small>Ancora nessuno</small></span>';
  }
  function goingBtn(p) {
    const on = !!(p.going || {})[me()];
    return `<button class="btn btn-sm ${on ? 'btn-ok' : 'btn-purple'}" data-going="${p.id}" type="button" aria-pressed="${on}">${icon(on ? 'check' : 'plus')}${on ? 'Ci sono' : 'Ci sto'}</button>`;
  }
  function houseEventsHtml() {
    const list = upcomingEvents().slice(0, 3);
    if (!list.length) return '';
    return `<h2 class="section-title">Eventi in casa</h2>
      <div class="hevt-list">${list.map(p => {
        const d = new Date(p.quando);
        return `<div class="hevt">
          <span class="hevt-date"><small>${MONTHS_LONG[d.getMonth()].slice(0, 3)}</small><b>${d.getDate()}</b></span>
          <div class="hevt-body">
            <b>${esc(p.titolo)}</b>
            <small>${cap(whenLabel(p.quando, p.tuttoIlGiorno))} · <span class="hevt-until">${untilLabel(p.quando)}</span></small>
            ${goingHtml(p)}
          </div>
          <div class="hevt-acts">${goingBtn(p)}<button class="mini-btn" data-ics="${p.id}" type="button" aria-label="Aggiungi al calendario">${icon('calendario')}</button></div>
        </div>`;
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
    const dayChips = [['Oggi', isoOf(t0)], ['Domani', iso], ['Sabato', isoOf(sat)]];
    openSheet(`${sheetHead('Organizza un evento', true)}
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
  function eventsHtml() {
    const list = (window.CASA_EVENTS || []).filter(e => e && e.active !== false && e.countdownTo
      && Date.now() < Date.parse(e.countdownTo) + (e.nascondiDopoGiorni ?? 3) * 864e5);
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

    // chi fa cosa: toccando una persona si vedono solo i suoi turni
    const per = Object.fromEntries(IDS.map(p => [p, []]));
    for (let i = 0; i < 7; i++) tasksOn(mon + i * DAY).forEach(x => per[x.who] && per[x.who].push(x));
    const team = `<div class="team" role="group" aria-label="Filtra per persona">${IDS.map(p => {
      const list = per[p];
      const done = list.filter(x => state.done[x.id]).length;
      const on = whoFilter === p;
      return `<button class="team-p p-${p} ${p === id ? 'is-me' : ''} ${on ? 'on' : ''} ${whoFilter && !on ? 'dim' : ''}" data-who="${p}" type="button" aria-pressed="${on}">
        ${av(p)}<b>${p === id ? 'Tu' : nick(p)}</b>
        <span class="team-ics">${list.length ? list.map(x => `<i class="k-${x.kind} ${state.done[x.id] ? 'ok' : ''}">${icon(state.done[x.id] ? 'check' : KINDS[x.kind].icon)}</i>`).join('') : '<small>libero</small>'}</span>
        ${list.length ? `<span class="team-bar"><span style="width:${(done / list.length) * 100}%"></span></span>` : ''}
      </button>`;
    }).join('')}</div>`;

    // i giorni passati di questa settimana, se è tutto a posto, si chiudono in una riga
    const pastDays = [];
    let pastOk = true;
    for (let i = 0; i < 7; i++) {
      const t = mon + i * DAY;
      if (t >= today) break;
      pastDays.push(t);
      if (tasksOn(t).some(x => !state.done[x.id])) pastOk = false;
    }
    const pastHadTasks = pastDays.some(t => tasksOn(t).length);
    const foldPast = w === curW && pastHadTasks && pastOk && !showPast;

    let days = '';
    if (foldPast) {
      days += `<button class="tday is-free fold" data-past="1" type="button">${icon('check')}<b class="tday-name">${pastDays.length === 1 ? cap(DOW_LONG[0]) : `${cap(DOW_LONG[0])} – ${DOW_LONG[pastDays.length - 1]}`}</b><small>Tutto fatto · mostra</small></button>`;
    }
    for (let i = 0; i < 7; i++) {
      const t = mon + i * DAY;
      if (foldPast && t < today) continue;
      let tasks = tasksOn(t);
      const all = tasks.length;
      if (whoFilter) tasks = tasks.filter(x => x.who === whoFilter);
      const tag = t === today ? '<span class="tday-tag">Oggi</span>' : t === today + DAY ? '<span class="tday-tag tday-soon">Domani</span>' : '';
      const name = `${cap(DOW_LONG[i])} <span>${dnum(t)}</span>`;
      if (!tasks.length) {
        days += `<div class="tday is-free ${t < today ? 'is-past' : ''}" id="d-${keyOf(t)}"><b class="tday-name">${name}</b>${tag}<small>${all ? (whoFilter === id ? 'Niente per te' : `Niente per ${nick(whoFilter)}`) : 'Nessun turno'}</small></div>`;
        continue;
      }
      days += `<section class="tday ${t === today ? 'is-today' : ''} ${t < today ? 'is-past' : ''}" id="d-${keyOf(t)}">
        <header class="tday-head"><b class="tday-name">${name}</b>${tag}</header>
        ${tasks.map(x => taskHtml(x)).join('')}
      </section>`;
    }
    if (w === curW && pastHadTasks && pastOk && showPast) days = `<button class="back-today fold-up" data-past="1" type="button">Nascondi i giorni passati</button>` + days;

    return `<div class="screen">
      <h1 class="h1">Turni</h1>
      <div class="week-nav">
        <button class="round-btn" data-week="-1" type="button" aria-label="Settimana prima">${icon('left')}</button>
        <div class="lbl"><b>${weekName}</b><span>${weekRange(w)}</span></div>
        <button class="round-btn" data-week="1" type="button" aria-label="Settimana dopo">${icon('right')}</button>
      </div>
      ${w === curW ? '' : '<button class="back-today" data-week="0" type="button">Torna a questa settimana</button>'}
      ${team}
      ${whoFilter ? `<button class="filter-chip p-${whoFilter}" data-who="all" type="button">Solo ${whoFilter === id ? 'i tuoi turni' : `i turni di ${nick(whoFilter)}`}${icon('x')}</button>` : '<p class="team-hint">Tocca una persona per vedere solo i suoi turni · scorri di lato per cambiare settimana</p>'}
      <div class="tdays">${days}</div>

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
      showPast = false;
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
      <h1 class="h1">Spesa</h1>
      <p class="sub">Chi compra una cosa preme “Preso”.</p>
      <button class="big-add" data-new="manca" type="button"><span class="new-ic">${icon('plus')}</span><span><b>Manca qualcosa?</b><small>Aggiungilo alla lista della casa</small></span></button>
      ${open.length ? `<h2 class="section-title">Da comprare <span class="count">${open.length}</span></h2>${open.map(missHtml).join('')}` : `<div class="card empty">${icon('check', 'ic-xl')}<p>Non manca niente. Siete degli adulti responsabili.</p></div>`}
      ${solved.length ? `<h2 class="section-title">Comprati di recente</h2>${solved.map(missHtml).join('')}` : ''}
    </div>`;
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
      <h1 class="h1">Bacheca</h1>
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

  function syncNote() {
    return `<p class="sync-note"><span class="dot ${db ? 'on' : ''}"></span>${db ? 'Sincronizzato con tutta la casa' : 'Modalità locale: i dati restano su questo telefono'}</p>`;
  }

  // ---------- Disegno ----------
  const SCREENS = { oggi: renderOggi, turni: renderTurni, spesa: renderSpesa, bacheca: renderBacheca };
  let lastScreen = null;
  const ORDER = ['oggi', 'turni', 'spesa', 'bacheca'];
  let justDone = false;

  function render() {
    if (!me()) { const g = $('#gate'); if (!g || g.hidden) openGate('who'); return; }
    const id = me();
    $('#meChip').innerHTML = `${av(id)}<span>${nick(id)}</span>`;
    const drafts = {};
    document.querySelectorAll('main form [name]').forEach(el => { if (el.value) drafts[`${el.form.dataset.form}|${el.form.dataset.id || ''}|${el.name}`] = el.value; });
    const fEl = document.activeElement?.closest?.('main form');
    const focusKey = fEl ? `${fEl.dataset.form}|${fEl.dataset.id || ''}|${document.activeElement.name}` : null;
    const view = $('#view');
    view.innerHTML = SCREENS[screen]();
    const sc = view.querySelector('.screen');
    if (lastScreen === screen) sc?.classList.add('no-anim');
    else if (lastScreen) sc?.classList.add(ORDER.indexOf(screen) > ORDER.indexOf(lastScreen) ? 'from-right' : 'from-left');
    lastScreen = screen;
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
  }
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
    if (s === 'turni') { weekShown = weekOf(day || todayUtc()); showPast = false; }
    window.scrollTo({ top: 0 });
    render();
    if (s === 'turni') scrollToDay(day || todayUtc());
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
        <form data-form="login" data-id="${id}" class="gate-form">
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
    g.classList.add('leaving');
    setTimeout(() => {
      g.hidden = true;
      g.classList.remove('leaving');
      document.body.classList.remove('gate-open');
      unbox();
    }, calm() ? 0 : 520);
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
    setTimeout(() => document.body.classList.remove('unboxing'), calm() ? 0 : 2400);
  }
  function boot() {
    if (calm()) { me() ? unbox() : openGate('who'); return; }
    openGate('splash');
    const go2 = () => {
      clearTimeout(timer);
      gateEl().removeEventListener('click', go2);
      if (me()) leaveGate(); else openGate('who');
    };
    const timer = setTimeout(go2, me() ? 1300 : 1500);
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
  function renderMenu() {
    const m = $('#menu');
    const id = me();
    if (!id) return;
    const t = todayUtc();
    const st = myStats(id, keyOf(t).slice(0, 7));
    const theme = document.documentElement.dataset.theme;
    const isCalm = localStorage.getItem(LS_CALM) === '1';
    m.innerHTML = `<div class="menu-head p-${id}">${av(id)}<div><b>${nick(id)}</b><small>I tuoi numeri di ${MONTHS_LONG[new Date(t).getUTCMonth()]}</small></div></div>
      <div class="menu-stats">
        <span><b>${st.turni}</b>turni fatti</span><span><b>${st.spesa}</b>cose prese</span><span><b>${st.cambi}</b>cambi fatti</span>
      </div>
      <p class="menu-label">Aspetto</p>
      <div class="menu-row"><span>${icon('luna')}Tema</span>
        <span class="mini-seg"><button type="button" data-menu="theme" data-val="night" class="${theme !== 'day' ? 'on' : ''}" aria-pressed="${theme !== 'day'}">Notte</button><button type="button" data-menu="theme" data-val="day" class="${theme === 'day' ? 'on' : ''}" aria-pressed="${theme === 'day'}">Giorno</button></span></div>
      <button class="menu-row" data-menu="calm" type="button" role="switch" aria-checked="${!isCalm}"><span>${icon('stella')}Animazioni</span><span class="switch ${!isCalm ? 'on' : ''}"></span></button>
      ${(() => {
        const ps = pushState();
        if (ps === 'off') return '';
        const on = ps === 'granted';
        const sub = { granted: 'Attive su questo telefono', denied: 'Bloccate nelle impostazioni', install: 'Prima aggiungi il sito alla Home', no: 'Non supportate qui', default: 'Spesa, messaggi, cambi, turno del giorno' }[ps];
        return `<p class="menu-label">Avvisi</p>
      <button class="menu-row menu-push" data-menu="push" type="button" role="switch" aria-checked="${on}"><span>${icon('alert')}<span class="mp-txt">Notifiche<small>${sub}</small></span></span><span class="switch ${on ? 'on' : ''}"></span></button>`;
      })()}
      <p class="menu-label">Casa</p>
      <button class="menu-row" data-menu="regole" type="button"><span>${icon('scopa')}Turni e regole</span>${icon('right')}</button>
      <button class="menu-row" data-menu="who" type="button"><span>${icon('utenti')}Cambia utente</span>${icon('right')}</button>
      <button class="menu-row menu-danger" data-menu="logout" type="button"><span>${icon('logout')}Esci</span></button>
      <p class="menu-foot"><span class="dot ${db ? 'on' : ''}"></span>${db ? 'Sincronizzato con la casa' : 'Modalità locale'}</p>`;
  }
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
  function openNewSheet() {
    $('#sheet').dataset.locked = '0';
    const n = openMisses().length;
    const tile = (k, cls, ic, t, sub) => `<button class="new-tile ${cls}" data-new="${k}" type="button"><span class="new-tile-ic">${icon(ic)}</span><b>${t}</b><small>${sub}</small></button>`;
    openSheet(`${sheetHead(`Ciao ${nick(me())}, che si fa?`)}
      <div class="new-grid">
        ${tile('manca', 'nt-red', 'cart', 'Manca qualcosa', n ? `${n} in lista` : 'Carta, olio, Scottex…')}
        ${tile('post', 'nt-blue', 'chat', 'Scrivi alla casa', 'Un avviso in Bacheca')}
        ${tile('evento', 'nt-purple', 'calendario', 'Organizza', 'Cena, cinema, festa')}
        ${tile('cambio', 'nt-yellow', 'swap', 'Cambio turno', 'Qualcuno pulisce per te')}
      </div>`);
  }
  // Scrivi alla casa: un foglio vero, con qualche idea pronta
  const POST_IDEAS = ['Stasera cena insieme?', 'Ospiti in arrivo', 'È arrivato un pacco', 'Chi ha visto le chiavi?', 'Bolletta da pagare'];
  function openPostSheet() {
    $('#sheet').dataset.locked = '0';
    openSheet(`${sheetHead('Scrivi alla casa', true)}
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
    openSheet(`${sheetHead('Quale turno vuoi cambiare?', true)}
      <p class="sub sheet-sub">Scegli il turno: la richiesta arriva a tutti e chi lo prende preme “Lo faccio io”.</p>
      <div class="new-list">${list.length ? list.map(x => {
        const pend = pendingSwap(x.id);
        return `<button class="new-opt ${pend ? 'is-pending' : ''}" ${pend ? 'disabled' : `data-askswap="${x.id}"`} type="button"><span class="new-ic k-${x.kind} kind-ic">${icon(KINDS[x.kind].icon)}</span><span><b>${KINDS[x.kind].label}</b><small>${cap(DOW_LONG[dowOf(x.t)])} ${fmt(x.t)}${pend ? ' · già chiesto' : ''}</small></span>${pend ? icon('clock') : icon('swap')}</button>`;
      }).join('') : '<p class="sub">Non hai turni nelle prossime tre settimane.</p>'}</div>`);
  }

  function openMissSheet() {
    $('#sheet').dataset.locked = '0';
    openSheet(`${sheetHead('Cosa manca?', true)}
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
    if (b.id === 'plusBtn') return openNewSheet();
    if (d.tap) return openTap(b, d.tap);
    if (d.new === 'manca') return openMissSheet();
    if (d.new === 'cambio') return openSwapSheet();
    if (d.new === 'evento') return openEventSheet();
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
    if (b.id === 'meChip') return toggleMenu();
    if (d.menu) {
      const a = d.menu;
      if (a === 'theme') { localStorage.setItem(LS_THEME, d.val); applyPrefs(); return renderMenu(); }
      if (a === 'push') {
        if (pushState() === 'granted') { toast('Per spegnerle: impostazioni del telefono → notifiche del sito', 'alert'); return; }
        return enablePush(false);
      }
      if (a === 'calm') { localStorage.setItem(LS_CALM, localStorage.getItem(LS_CALM) === '1' ? '0' : '1'); applyPrefs(); return renderMenu(); }
      closeMenu();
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
})();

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
  // valori di partenza: nel database (casa/config/people) li cambia il gestore
  const DEFAULT_PEOPLE = {
    marco:  { nick: 'Marco',  ini: 'M', col: 'purple', login: 'mark', ord: 0 },
    davide: { nick: 'Davide', ini: 'D', col: 'orange', login: 'davide', ord: 1 },
    kiril:  { nick: 'Kiril',  ini: 'K', col: 'blue', login: 'kiril', ord: 2 },
    enrico: { nick: 'Leryn',  ini: 'E', col: 'green', login: 'leryn', real: 'Enrico', ord: 3 }
  };
  // colori delle persone: [colore, scuro, chiaro notte, testo notte, chiaro giorno, testo giorno, testo sopra]
  const PCOLS = {
    purple: ['#8a4be0', '#6531b0', '#362652', '#d7adff', '#f1e4ff', '#6e2fb8', '#fff'],
    orange: ['#ff9600', '#c87400', '#452f17', '#ffb85c', '#ffecd4', '#a35a00', '#2b1a00'],
    blue:   ['#2f63d8', '#1f47a8', '#1a2c55', '#9dbbff', '#e2ebff', '#1d3f99', '#fff'],
    green:  ['#2b8000', '#1e5c00', '#1f3a1b', '#93e65f', '#e3f8d3', '#3a7d00', '#fff'],
    red:    ['#e5484d', '#b02a2f', '#47202a', '#ff9393', '#ffe1e1', '#a8262b', '#fff'],
    teal:   ['#0f9d8a', '#0a6e61', '#123a35', '#7fe0d2', '#d8f5f0', '#0a6e61', '#fff'],
    pink:   ['#d6409f', '#a12a77', '#44203a', '#f5a3d4', '#fde2f2', '#a12a77', '#fff'],
    yellow: ['#ffc800', '#c79a00', '#423816', '#ffd94d', '#fff4cc', '#8a6a00', '#2b1a00']
  };
  const LS_PEOPLE = 'casaDemk.people';
  const PEOPLE = {};   // tutti, anche chi è uscito (serve per lo storico)
  const IDS = [];      // solo chi abita in casa adesso, in ordine
  function applyPeople(pp) {
    pp = pp && Object.keys(pp).length ? pp : DEFAULT_PEOPLE;
    Object.keys(PEOPLE).forEach(k => delete PEOPLE[k]);
    Object.entries(pp).forEach(([id, v]) => { PEOPLE[id] = { ...v, ini: (v.ini || v.nick || '?').charAt(0).toUpperCase(), col: PCOLS[v.col] ? v.col : 'blue' }; });
    IDS.length = 0;
    Object.keys(PEOPLE).filter(id => !PEOPLE[id].off).sort((a, b) => (PEOPLE[a].ord ?? 99) - (PEOPLE[b].ord ?? 99)).forEach(id => IDS.push(id));
    let st = document.getElementById('peopleCss');
    if (!st) { st = document.createElement('style'); st.id = 'peopleCss'; document.head.appendChild(st); }
    st.textContent = Object.entries(PEOPLE).map(([id, v]) => {
      const [c, d, l, tt, dl, dt, on] = PCOLS[v.col];
      return `.p-${id}{--p:${c};--pd:${d};--pl:${l};--pt:${tt};--on:${on}}:root[data-theme="day"] .p-${id}{--pl:${dl};--pt:${dt}}.hero-me.p-${id},.tw.p-${id}{--h:${c};--hd:${d}}.hero-me.p-${id}{color:${on}}`;
    }).join('');
  }
  try { applyPeople(JSON.parse(localStorage.getItem(LS_PEOPLE) || 'null')); } catch (e) { applyPeople(null); }
  const darkText = id => PCOLS[PEOPLE[id]?.col]?.[6] !== '#fff';

  // ---------- Turni (dal PDF) ----------
  // valori di partenza: se nel database c'è casa/config, vincono quelli (li cambia il gestore)
  const DEFAULT_KINDS = {
    SM: { label: 'Scopa + mocio', icon: 'mocio', help: 'Spazzare e lavare per terra ovunque, tutti i locali.', col: 'blue', days: [1, 5] },
    S:  { label: 'Scopa',         icon: 'scopa', help: 'Spazzare ovunque, tutti i locali.', col: 'orange', days: [2, 3, 4] },
    B:  { label: 'Bagno',         icon: 'bagno', help: 'Lavare tutto con la candeggina e spazzare per terra.', col: 'purple', days: [1, 3, 5] }
  };
  const KINDS = {};
  const KIND_FALLBACK = { label: 'Turno', icon: 'scopa', help: '', col: 'green', days: [] };
  // ROT[settimana 0-3][giorno 0=lun … 6=dom]
  const ROT = [
    [[], [['SM','marco'],['B','enrico']], [['S','kiril']],  [['S','marco'],['B','davide']], [['S','enrico']], [['SM','davide'],['B','kiril']],  []],
    [[], [['SM','enrico'],['B','kiril']], [['S','davide']], [['S','enrico'],['B','marco']], [['S','kiril']],  [['SM','marco'],['B','davide']],  []],
    [[], [['SM','kiril'],['B','davide']], [['S','marco']],  [['S','kiril'],['B','enrico']], [['S','davide']], [['SM','enrico'],['B','marco']],  []],
    [[], [['SM','davide'],['B','marco']], [['S','enrico']], [['S','davide'],['B','kiril']], [['S','marco']],  [['SM','kiril'],['B','enrico']],  []]
  ];
  const ANCHOR = Date.UTC(2026, 10, 30); // lun 30 nov 2026
  // ---------- Piani di rotazione (storico): ognuno vale dal suo lunedì ----------
  // griglia salvata come { "settimana-giorno": "SM:marco,B:enrico" }
  const gridFromRot = rot => { const g = {}; rot.forEach((wk, w) => wk.forEach((cell, d) => { if (cell.length) g[`${w}-${d}`] = cell.map(([k, p]) => `${k}:${p}`).join(','); })); return g; };
  const DEFAULT_PLAN = { from: '2026-11-30', weeks: 4, grid: gridFromRot(ROT) };
  const ymdToUtc = ymd => Date.UTC(...ymd.split('-').map((n, i) => i === 1 ? n - 1 : +n));
  let PLANS = [];
  let MANAGERS = { kiril: true };
  let cfgSig = '';
  function applyConfig(c) {
    const sig = JSON.stringify(c || null);
    if (sig === cfgSig && PLANS.length) return;
    cfgSig = sig;
    Object.keys(KINDS).forEach(k => delete KINDS[k]);
    Object.entries({ ...DEFAULT_KINDS, ...((c && c.kinds) || {}) }).forEach(([k, v]) => { KINDS[k] = { ...KIND_FALLBACK, ...v, days: Array.isArray(v.days) ? v.days : Object.values(v.days || {}) }; });
    const plans = c && c.plans ? Object.values(c.plans) : [];
    if (!plans.some(p => p.from <= DEFAULT_PLAN.from)) plans.push(DEFAULT_PLAN);
    PLANS = plans.filter(p => p && p.from && p.weeks > 0).map(p => {
      const cells = {};
      Object.entries(p.grid || {}).forEach(([key, v]) => { cells[key] = String(v).split(',').filter(Boolean).map(x => x.split(':')); });
      return { from: p.from, fromT: ymdToUtc(p.from), weeks: Number(p.weeks), cells };
    }).sort((a, b) => b.fromT - a.fromT);
    MANAGERS = (c && c.managers) || { kiril: true };
    if (c && c.people) { applyPeople(c.people); try { localStorage.setItem(LS_PEOPLE, JSON.stringify(c.people)); } catch (e) {} }
    // colori dei tipi di turno
    let st = document.getElementById('kindCss');
    if (!st) { st = document.createElement('style'); st.id = 'kindCss'; document.head.appendChild(st); }
    st.textContent = Object.entries(KINDS).map(([k, v]) => `.k-${k}{--k:var(--${v.col});--kd:var(--${v.col}-d);--kl:var(--${v.col}-l);--kt:var(--${v.col}-t)}`).join('');
  }
  const planOf = t => PLANS.find(p => p.fromT <= t) || PLANS[PLANS.length - 1];
  const isManager = id => !!MANAGERS[id];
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
    const pl = planOf(t);
    const w = ((Math.floor((t - pl.fromT) / DAY / 7) % pl.weeks) + pl.weeks) % pl.weeks;
    return (pl.cells[`${w}-${dowOf(t)}`] || []).map(([k, p], i) => {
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
  let state = { done: {}, posts: {}, swaps: {}, away: {}, tonight: {}, pays: {}, nudges: {}, prefs: {}, config: null };
  let db = null;
  let fbAuth = null;
  let lim = ''; // senza rete: vedi "senza internet"
  let ready = false, onReady = null; // ready: i dati della casa sono arrivati (prima non si mostra e non si salva niente)
  const FB = (window.CASA_CONFIG || {}).firebase || {};
  const FB_ON = !!(FB.apiKey && FB.databaseURL);
  // nome dell'account Firebase di ognuno (Marco è "mark", Enrico è "leryn")
  const DOMAIN = (window.CASA_CONFIG || {}).emailDomain || 'demk.house';
  const emailOf = id => `${PEOPLE[id]?.login || id}@${DOMAIN}`;
  const idOfEmail = email => { const n = String(email).split('@')[0]; return Object.keys(PEOPLE).find(k => PEOPLE[k].login === n) || n; };
  if (!FB_ON) ready = true;
  if (!FB_ON) try { state = Object.assign(state, JSON.parse(localStorage.getItem(LS_DATA) || '{}')); } catch (e) { /* si riparte */ }
  applyConfig(state.config);

  // rimette com'era una cosa appena tolta (senza avvisare di nuovo gli altri)
  const putBack = (path, old, raw) => () => setPath(path, old, raw, true).then(() => toast('Rimesso com\'era', 'check')).catch(() => {});
  const copyOf = v => JSON.parse(JSON.stringify(v));
  let failToastAt = 0;
  const waitToast = () => lim ? toast(lim === 'net' ? 'Serve internet: riprova quando torna la rete' : 'Il server non risponde: riprova tra poco', 'wifi', 'info') : toast('Mi sto ancora collegando: riprova tra un attimo', 'clock', 'info');
  function setPath(path, value, raw, quiet) {
    if (!ready || lim) {
      waitToast();
      return Promise.reject(new Error('offline'));
    }
    if (db) {
      const w = db.ref((raw ? '' : 'casa/') + path).set(value);
      w.catch(() => { if (Date.now() - failToastAt > 3000) { failToastAt = Date.now(); toast('Non salvato: qualcuno ha appena cambiato la stessa cosa', 'alert', 'err'); } });
      // cose nuove che gli altri devono sapere: dopo il salvataggio avvisa il "postino" (Cloudflare)
      if (value !== null && !quiet && NOTIFY_URL && (raw ? /^dm\/[\w-]+\/[\w-]+$/.test(path) : (/^posts\/[\w-]+(\/acceptedBy|\/comments\/[\w-]+)?$/.test(path) || /^(nudges|config\/info\/bollette)\/[\w-]+$/.test(path)))) {
        w.then(() => fbAuth.currentUser && fbAuth.currentUser.getIdToken())
          .then(idToken => idToken && fetch(NOTIFY_URL.replace(/\/$/, '') + '/notify', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken, path }), keepalive: true
          }))
          .catch(() => {});
      }
      return w;
    }
    const parts = path.split('/');
    let o = state;
    for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]] = o[parts[i]] || {};
    if (value === null) delete o[parts.at(-1)]; else o[parts.at(-1)] = value;
    if (parts[0] === 'config' && !raw) applyConfig(state.config);
    localStorage.setItem(LS_DATA, JSON.stringify(state));
    render();
    return Promise.resolve();
  }

  function startFirebase() {
    if (!FB_ON) return;
    const load = src => new Promise((ok, ko) => { const x = document.createElement('script'); x.src = src; x.onload = ok; x.onerror = ko; document.head.appendChild(x); });
    const v = 'https://www.gstatic.com/firebasejs/10.14.1/';
    let ref = null;
    fbFail = false;
    load(v + 'firebase-app-compat.js')
      .then(() => Promise.all([load(v + 'firebase-auth-compat.js'), load(v + 'firebase-database-compat.js')]))
      .then(() => {
        if (!(firebase.apps && firebase.apps.length)) firebase.initializeApp(FB);
        fbAuth = firebase.auth();
        // chi abita in casa si legge anche prima di entrare: serve alla schermata d'accesso
        firebase.database().ref('casa/config/people').once('value').then(sn => {
          const v = sn.val();
          if (!v) return;
          applyPeople(v);
          try { localStorage.setItem(LS_PEOPLE, JSON.stringify(v)); } catch (e) {}
          const g = $('#gate');
          if (g && !g.hidden && g.dataset.stage === 'who') openGate('who'); else if (me()) render();
        }).catch(() => {});
        fbAuth.onAuthStateChanged(user => {
          if (ref) { ref.off(); ref = null; db = null; }
          ready = false; passAsked = false; noUser = !user;
          if (user) planCheck(navigator.onLine === false ? 300 : 3500); else { clearTimeout(netT); setNet('', true); } // chi deve ancora entrare vede solo l'accesso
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
            db.ref('.info/connected').on('value', sn => {
              if (sn.val()) { conn = true; clearTimeout(netT); if (ready) setNet(''); }
              else { if (conn) stampCopy(); conn = false; if (Date.now() - bootAt > 5000 || navigator.onLine === false) planCheck(navigator.onLine === false ? 1200 : 6000); }
            });
          }
          setTimeout(() => enablePush(true), 1500);
          listenChats();
          ref.on('value', snap => {
            const val = snap.val() || {};
            state = { done: val.done || {}, posts: val.posts || {}, swaps: val.swaps || {}, away: val.away || {}, tonight: val.tonight || {}, pays: val.pays || {}, nudges: val.nudges || {}, prefs: val.prefs || {}, config: val.config || null };
            applyConfig(state.config);
            saveCopy();
            if (!ready) { ready = true; if (lim) setNet('', true); firstData(); } else render();
          }, () => toast('Il database non mi fa entrare: controlla le regole', 'alert'));
        });
      })
      .catch(() => { fbFail = true; planCheck(300); });
  }
  // ---------- senza internet: restano i turni, il resto è spento ----------
  // lim: '' = tutto ok · 'net' = niente internet · 'srv' = internet c'è, ma il server della casa non risponde
  const LS_COPY = 'casaDemk.copia', LS_COPYAT = 'casaDemk.copiaAt';
  const bootAt = Date.now();
  let conn = false, netT = null, seenAt = 0, fbFail = false, noUser = false, hasCopy = false, copyT = null;
  const stampCopy = () => { try { if (localStorage.getItem(LS_COPY)) localStorage.setItem(LS_COPYAT, String(Date.now())); } catch (e) {} };
  // copia sul telefono: turni, cambi, assenze, wifi, indirizzo e numeri (niente messaggi, conti o bollette)
  function saveCopy() {
    clearTimeout(copyT);
    copyT = setTimeout(() => {
      if (!me() || !ready) return;
      const from = keyOf(todayUtc() - 60 * DAY), recent = o => Object.fromEntries(Object.entries(o || {}).filter(([k]) => k >= from));
      const c = state.config || {}, i = c.info || {};
      const swapPosts = {};
      Object.entries(state.posts || {}).forEach(([id, p]) => { if (p && p.type === 'cambio' && !p.acceptedBy && (p.taskId || '') >= from) swapPosts[id] = { type: 'cambio', taskId: p.taskId, author: p.author, at: p.at || 0, kindLabel: p.kindLabel || '', dayLabel: p.dayLabel || '', ...(p.to ? { to: p.to } : {}) }; });
      const copy = { done: recent(state.done), swaps: recent(state.swaps), away: state.away, posts: swapPosts, config: { kinds: c.kinds || null, plans: c.plans || null, managers: c.managers || null, people: c.people || null, home: c.home || null, sirio: c.sirio || null, faccende: c.faccende || null, info: { indirizzo: i.indirizzo || '', wifiNome: i.wifiNome || '', wifiPass: i.wifiPass || '', numeri: i.numeri || null } } };
      try { localStorage.setItem(LS_COPY, JSON.stringify(copy)); localStorage.setItem(LS_COPYAT, String(Date.now())); } catch (e) {}
    }, 800);
  }
  function loadCopy() {
    try {
      const c = JSON.parse(localStorage.getItem(LS_COPY) || 'null');
      if (!c) return false;
      state = { done: c.done || {}, posts: c.posts || {}, swaps: c.swaps || {}, away: c.away || {}, tonight: {}, pays: {}, nudges: {}, prefs: {}, config: c.config || null };
      applyConfig(state.config);
      return true;
    } catch (e) { return false; }
  }
  function copyWhen() {
    const at = Number(localStorage.getItem(LS_COPYAT) || 0);
    if (!at) return '';
    const d = new Date(at), k = Math.round((todayUtc() - utcOf(d)) / DAY);
    return `${k <= 0 ? 'oggi' : k === 1 ? 'ieri' : `il ${d.getDate()} ${MONTHS_LONG[d.getMonth()]}`} alle ${hhmm(at)}`;
  }
  // si prova a leggere un file del sito: se risponde, internet c'è e il problema è il server della casa
  async function probe() {
    if (navigator.onLine === false) return false;
    const c = new AbortController(), t = setTimeout(() => c.abort(), 5000);
    try { await fetch('manifest.webmanifest', { method: 'HEAD', cache: 'no-store', signal: c.signal }); return true; }
    catch (e) { return false; } finally { clearTimeout(t); }
  }
  const planCheck = ms => { clearTimeout(netT); netT = setTimeout(checkNet, ms); };
  async function checkNet() {
    if (!FB_ON || noUser || document.hidden || (conn && ready)) return;
    if (conn || (navigator.onLine !== false && Date.now() - seenAt < 4000)) return planCheck(4000); // appena riaperta, o i dati stanno arrivando
    const ok = await probe();
    if (conn || noUser) return;
    if (ok && fbFail) startFirebase();
    else if (ok && lim === 'net') kick();
    if (ok && !lim && Date.now() - bootAt < 10000) return planCheck(3000); // rete lenta: ancora un attimo
    if (me()) setNet(ok ? 'srv' : 'net');
    planCheck(12000);
  }
  function kick() { try { firebase.database().goOffline(); firebase.database().goOnline(); } catch (e) {} }
  function setNet(v, quiet) {
    if (lim === v) return;
    const was = lim;
    if (v && !was && !ready) { hasCopy = loadCopy(); if (screen === 'oggi') screen = 'turni'; }
    lim = v;
    document.body.classList.toggle('lim', !!v);
    lastSig = '';
    if (!v && !quiet) toast('Di nuovo online: tutto aggiornato', 'wifi', 'ok');
    if (v && !was && onReady) return onReady(); // il logo d'apertura si toglie e si va ai turni
    document.body.classList.remove('unboxing', 'logo-flown');
    pendingRender = false;
    if (me()) render(); // anche mentre il logo sta ancora volando via
  }
  async function retryNet(b) {
    b.classList.add('busy');
    const ok = await probe();
    if (ok) { if (fbFail) startFirebase(); else kick(); }
    setTimeout(() => {
      b.classList.remove('busy');
      if (!lim) return;
      setNet(ok ? 'srv' : 'net');
      toast(ok ? 'Internet c\'è, il server ancora no' : 'Ancora niente internet', 'wifi', 'info');
    }, ok ? 2500 : 400);
  }
  window.addEventListener('offline', () => planCheck(1200));
  window.addEventListener('online', () => { if (!conn) { kick(); planCheck(800); } });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (conn) stampCopy(); return; }
    seenAt = Date.now();
    if (!conn) planCheck(4500);
  });
  const netTitle = () => lim === 'net' ? 'Non sei connesso a internet' : 'Il server della casa non risponde';
  const netWhy = () => lim === 'net' ? 'Controlla il wifi o i dati del telefono.' : 'Internet c\'è: il problema non è il tuo telefono.';
  const netNote = txt => `<div class="net-note" role="status"><span class="net-ic">${icon('nowifi')}</span><span class="net-t"><b>${netTitle()}</b><small>${txt}</small></span><button class="net-try" data-netretry="1" type="button">Riprova</button></div>`;
  function limHtml() {
    const copy = ready || hasCopy;
    if (copy && screen === 'turni') return renderTurni();
    if (copy && screen === 'info') return renderInfo();
    const [k, t, what] = { oggi: ['oggi', 'Oggi', 'La Home torna'], turni: ['turni', 'Turni', 'I turni tornano'], spesa: ['spesa', 'Spesa', 'La Spesa torna'], bacheca: ['bacheca', 'Bacheca', 'La Bacheca torna'], chat: ['bacheca', 'Bacheca', 'La chat torna'], info: ['info', 'Info casa', 'Le info tornano'], gestione: ['turni', 'Gestione casa', 'La Gestione torna'] }[screen];
    const row = (attr, col, ic, b, s) => `<button class="net-row" ${attr} type="button"><span class="pr-ic pr-${col}">${icon(ic)}</span><span class="net-t"><b>${b}</b><small>${s}</small></span>${icon('right')}</button>`;
    return `<div class="screen limited">
      ${pageHead(k, t, lim === 'net' ? 'Senza internet' : 'Non collegata')}
      <section class="net-card"><span class="net-ic">${icon('nowifi')}</span><h2>${netTitle()}</h2>
        <p>${netWhy()} ${what} da ${/tornano/.test(what) ? 'soli' : 'sola'} appena si ricollega.</p>
        <button class="btn btn-block net-again" data-netretry="1" type="button">Riprova</button></section>
      <p class="sp-kick net-kick">Intanto puoi vedere</p>
      ${copy ? row('data-go="turni"', 'green', 'calendario', 'I turni', `Aggiornati ${copyWhen()}`) : '<p class="g-hint">I turni ci saranno dopo aver aperto l\'app almeno una volta con internet.</p>'}
      ${row('data-sirio="emi"', 'red', 'tram', 'Gli orari del Sirio', 'Tutte le fermate')}
      ${copy ? row('data-go="info"', 'purple', 'wifi', 'Wifi e numeri utili', 'E l\'indirizzo di casa') : ''}
    </div>`;
  }
  // arrivano i primi dati: si toglie la schermata d'attesa e si va dove voleva la notifica
  function firstData() {
    lastScreen = null; lastSig = ''; pendingRender = false;
    document.body.classList.remove('unboxing');
    if (onReady) return onReady();
    if ($('#gate')?.hidden !== false) { setTimeout(maybeNews, 1200); if (openStart()) return; }
    render();
  }
  // ---------- chat private: dm/{a_b}, le leggono solo quei due ----------
  const pairOf = (a, b) => [a, b].sort().join('_');
  let dmState = {}, dmRefs = [], dmSeen = {};
  function listenChats() {
    dmRefs.forEach(r => r.off()); dmRefs = []; dmState = {}; dmSeen = {};
    if (!db || !me()) return;
    IDS.filter(p => p !== me()).forEach(p => {
      const pair = pairOf(me(), p);
      const r = db.ref('dm/' + pair).limitToLast(300);
      r.on('value', sn => { dmState[pair] = sn.val() || {}; render(); }, () => {});
      // fin dove ha letto ognuno dei due: serve per «Visto»
      const s2 = db.ref('dmread/' + pair);
      s2.on('value', sn => { dmSeen[pair] = sn.val() || {}; render(); }, () => {});
      dmRefs.push(r, s2);
    });
  }
  const chatOf = pair => Object.entries((db ? dmState[pair] : (state.dm || {})[pair]) || {}).map(([id, m]) => ({ id, ...m })).filter(m => m && m.at).sort((a, b) => a.at - b.at);
  const LS_DMREAD = 'casaDemk.dmread';
  const dmRead = () => { try { return JSON.parse(localStorage.getItem(LS_DMREAD) || '{}'); } catch (e) { return {}; } };
  const seenOf = pair => (db ? dmSeen[pair] : (state.dmread || {})[pair]) || {};
  const unreadFrom = p => { const pair = pairOf(me(), p), r = Math.max(dmRead()[pair] || 0, seenOf(pair)[me()] || 0); return chatOf(pair).filter(m => m.by !== me() && m.at > r).length; };
  // chat private: le accende o spegne il gestore (Gestione casa); spente se non è stato scelto
  const chatsOn = () => !!(state.config && state.config.chats);
  const dmUnread = () => !chatsOn() ? 0 : IDS.filter(p => p !== me()).reduce((n, p) => n + unreadFrom(p), 0);

  // ---------- foto: rimpicciolite sul telefono, salvate a parte (foto/{id}), cancellate dopo 30 giorni ----------
  const PHOTO_DAYS = 30;
  const hhmm = ms => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const photoCache = {};
  const photoOld = at => Date.now() - at > PHOTO_DAYS * DAY;
  async function shrinkPhoto(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
      for (const [max, q] of [[1280, 0.72], [1024, 0.6], [800, 0.5]]) {
        const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const data = c.toDataURL('image/jpeg', q);
        if (data.length < 420000) return data;
      }
      throw new Error('troppo grande');
    } finally { URL.revokeObjectURL(url); }
  }
  // scope: 'casa' (Bacheca) oppure la coppia della chat privata
  async function savePhoto(data, scope) {
    const id = uid(), at = Date.now();
    photoCache[id] = data;
    await setPath(`foto/${id}`, { by: me(), at, scope, data }, true);
    await setPath(`fotoidx/${id}`, { by: me(), at }, true);
    return id;
  }
  function photoHtml(id, at) {
    if (photoOld(at)) return `<div class="photo-gone">${icon('camera')}Foto sparita dopo ${PHOTO_DAYS} giorni</div>`;
    const src = photoCache[id];
    return `<button class="photo ${src ? 'ok' : ''}" data-photo="${id}" type="button" aria-label="Apri la foto"><img data-fid="${id}" alt="Foto" ${src && src !== 'x' ? `src="${src}"` : ''}></button>`;
  }
  function fillPhotos() {
    document.querySelectorAll('img[data-fid]:not([src])').forEach(img => {
      const id = img.dataset.fid;
      if (photoCache[id] === 'x') { img.closest('.photo')?.classList.add('gone'); return; }
      if (photoCache[id] instanceof Promise) return;
      const done = v => { photoCache[id] = v || 'x'; document.querySelectorAll(`img[data-fid="${id}"]`).forEach(el => { if (v) { el.src = v; el.closest('.photo')?.classList.add('ok'); } else el.closest('.photo')?.classList.add('gone'); }); };
      if (!db) return done((state.foto || {})[id]?.data);
      photoCache[id] = db.ref(`foto/${id}/data`).once('value').then(sn => done(sn.val())).catch(() => done(null));
    });
  }
  function openPhoto(id) {
    const src = photoCache[id];
    if (!src || src === 'x' || src instanceof Promise) return;
    const box = document.createElement('div');
    box.className = 'lightbox';
    box.innerHTML = `<img src="${src}" alt="Foto"><button class="lb-x" type="button" aria-label="Chiudi">${icon('x')}</button>`;
    box.addEventListener('click', () => box.remove());
    document.body.appendChild(box);
  }
  // un solo campo per scegliere le foto, per tutta l'app
  let photoFor = null, pendingPhoto = null, photoText = '';
  const photoIn = document.createElement('input');
  photoIn.type = 'file'; photoIn.accept = 'image/*'; photoIn.hidden = true;
  document.body.appendChild(photoIn);
  photoIn.addEventListener('change', async () => {
    const file = photoIn.files && photoIn.files[0];
    photoIn.value = '';
    if (!file) return;
    let data;
    try { data = await shrinkPhoto(file); } catch (e) { return toast('Questa foto non riesco ad aprirla', 'alert', 'err'); }
    pendingPhoto = data;
    if (photoFor === 'casa') openPhotoSheet();
    else if (photoFor) sendDm(photoFor, '', data);
  });
  function pickPhoto(target) {
    photoFor = target;
    const t = document.querySelector('#sheet textarea[name="text"]') || document.querySelector('#dock textarea');
    if (target === 'casa' && t && t.value.trim()) photoText = t.value.trim();
    photoIn.click();
  }
  function openPhotoSheet() {
    $('#sheet').dataset.locked = '0';
    openSheet(`${newHead('post', 'Foto per la casa')}
      <form class="sheet-form" data-form="photo">
        <div class="ph-prev"><img src="${pendingPhoto}" alt="Anteprima"><button class="ph-change" data-pickphoto="casa" type="button">${icon('camera')}Cambia</button></div>
        <div class="chips">${['Si è rotto', 'Da pulire', 'Di chi è?', 'Guardate qua'].map(t => `<button class="chip" data-fill="text" data-val="${t}" type="button">${t}</button>`).join('')}</div>
        <textarea class="textarea" name="text" maxlength="500" rows="2" placeholder="Cosa è successo? (si può anche lasciare vuoto)" aria-label="Testo della foto">${esc(photoText)}</textarea>
        <p class="field-help">La vedono tutti in Bacheca. Sparisce da sola dopo ${PHOTO_DAYS} giorni.</p>
        <button class="btn btn-block" type="submit">${icon('send')}Pubblica la foto</button>
      </form>`);
  }
  async function sendDm(to, text, photo) {
    const pair = pairOf(me(), to);
    const msg = { by: me(), at: Date.now() };
    if (text) msg.text = text.slice(0, 1000);
    try {
      if (photo) msg.foto = await savePhoto(photo, pair);
      await setPath(`dm/${pair}/${uid()}`, msg, true);
      markDmRead(to);
    } catch (e) { toast('Messaggio non inviato, riprova', 'alert', 'err'); }
  }
  function markDmRead(p) {
    const pair = pairOf(me(), p), r = dmRead();
    r[pair] = Date.now(); localStorage.setItem(LS_DMREAD, JSON.stringify(r));
    // si scrive nel database solo se c'è un messaggio nuovo dell'altro
    const last = chatOf(pair).filter(m => m.by !== me()).pop();
    if (last && last.at > (seenOf(pair)[me()] || 0) && !markDmRead.busy) { markDmRead.busy = true; setTimeout(() => { markDmRead.busy = false; setPath(`dmread/${pair}/${me()}`, Date.now(), true).catch(() => {}); }, 0); }
  }

  window.addEventListener('storage', e => {
    if (e.key === LS_DATA && !db) { try { state = JSON.parse(e.newValue); applyConfig(state.config); render(); } catch (_) {} }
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
    } finally { pushBusy = false; renderMenu(); refreshSheet(); }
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
  let undoFn = null; // "Annulla" nel messaggio: resta 5 secondi
  function toast(msg, ic = 'check', kind, undo) {
    const el = $('#toast');
    undoFn = undo || null;
    kind = kind || (/^(alert|x|lock)$/.test(ic) ? 'err' : 'ok');
    el.className = `toast t-${kind}`;
    el.innerHTML = `<span class="t-ic">${icon(ic)}</span><span>${esc(msg)}</span>${undo ? '<button class="t-undo" data-undo="1" type="button">Annulla</button>' : ''}`;
    el.classList.toggle('has-undo', !!undo);
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.classList.remove('show'); undoFn = null; }, undo ? 5000 : 2400);
  }
  function confetti() {
    if (document.documentElement.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cols = ['#ff9600', '#58cc02', '#b66dff', '#2f5fd0', '#ffc800'];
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
  // "4,50" "4.50" "1.200" "12 €" → centesimi
  function parseCents(txt) {
    let raw = String(txt || '').replace(/[^\d,.]/g, '');
    if (raw.includes(',')) raw = raw.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(raw)) raw = raw.replace(/\./g, '');
    return Math.round(parseFloat(raw) * 100);
  }
  function balances() {
    const id = me();
    // anche chi è uscito di casa: i suoi conti restano finché non sono pari
    const net = Object.fromEntries(Object.keys(PEOPLE).filter(p => p !== id).map(p => [p, 0]));
    Object.values(state.pays || {}).forEach(x => {
      if (!x || !(x.amount > 0)) return;
      if (x.type === 'saldo') {
        if (x.from === id && x.to in net) net[x.to] += x.amount;
        else if (x.to === id && x.from in net) net[x.from] -= x.amount;
        return;
      }
      if (x.type === 'per') {
        if (x.by === id && x.for in net) net[x.for] += x.amount;
        else if (x.for === id && x.by in net) net[x.by] -= x.amount;
        return;
      }
      // si divide tra chi abitava in casa quel giorno (le spese vecchie non lo dicono: erano i primi quattro)
      const tra = Array.isArray(x.tra) && x.tra.length ? x.tra : Object.keys(DEFAULT_PEOPLE);
      const share = x.amount / tra.length;
      if (x.by === id) tra.forEach(p => { if (p in net) net[p] += share; });
      else if (x.by in net && tra.includes(id)) net[x.by] -= share;
    });
    return net;
  }
  // cambio che avevo accettato e che posso ancora restituire
  const canGiveBack = task => !!task && task.who === me() && task.orig !== me() && task.t >= todayUtc() && !state.done[task.id];
  const gaveBack = p => Object.values(p.comments || {}).some(c => c && c.back && c.author === me());
  async function giveBack(task) {
    const p = posts().find(x => x.type === 'cambio' && x.taskId === task.id && x.acceptedBy === me());
    if (!confirm(`Non puoi più farlo? ${KINDS[task.kind].label} di ${dayLabel(task.t)} torna a ${nick(task.orig)}.`)) return;
    try {
      await setPath(`swaps/${task.id}`, null);
      if (p) {
        await setPath(`posts/${p.id}/comments/${uid()}`, { author: me(), back: true, text: 'Non riesco più a farlo: il turno torna a te', at: Date.now() });
        await setPath(`posts/${p.id}/acceptedAt`, null);
        await setPath(`posts/${p.id}/acceptedBy`, null);
      }
      toast(p ? `Il turno torna a ${nick(task.orig)}: l'ho avvisato` : `Il turno torna a ${nick(task.orig)}: avvisalo tu`, 'swap', 'ok');
    } catch (e) { render(); }
  }
  const pendingSwap = taskId => posts().find(p => p.type === 'cambio' && p.taskId === taskId && !p.acceptedBy);

  function reportMissing(item) {
    item = item.trim();
    if (!item) return;
    const existing = openMisses().find(p => p.item.toLowerCase() === item.toLowerCase());
    if (existing) {
      if (existing.author === me() || (existing.plus || {})[me()]) { toast(`${item}: già segnalato`, 'alert'); return; }
      setPath(`posts/${existing.id}/plus/${me()}`, true).then(() => toast(`+1 su ${item}`)).catch(() => {});
      return;
    }
    setPath(`posts/${uid()}`, { type: 'manca', item, author: me(), at: Date.now() })
      .then(() => toast(`Segnalato: manca ${item.toLowerCase()}`, 'alert')).catch(() => {});
  }

  // ---------- Pezzi comuni ----------
  let screen = 'oggi';
  // aperta da una notifica del supermercato (?go=spesa)
  let startPage = '';
  // le bollette ora stanno nei Conti: le notifiche che dicono "info" portano lì
  const goPage = q => { const g = new URLSearchParams(q || '').get('go'); return g === 'info' ? 'conti' : ['spesa', 'conti', 'turni'].includes(g) ? g : ''; };
  startPage = goPage(location.search);
  if (startPage) history.replaceState(null, '', location.pathname);
  let weekShown = weekOf(todayUtc());
  const openReplies = new Set();
  let justReplied = null, poppedReact = null, justDoneTask = null;
  let pickFor = null, seenMark = 0;
  let spTab = 'lista', justTook = [], billsOpen = false; // Spesa: Lista o Conti; cose appena prese, ancora senza prezzo
  const toScreen = s => { if (s === 'conti' || s === 'spesa') { spTab = s === 'conti' ? 'conti' : 'lista'; return 'spesa'; } return s; };
  let peekDay = null; // giorno toccato nella striscia della Home
  const helloWord = () => { const h = new Date().getHours(); return h >= 5 && h < 12 ? 'Buongiorno' : h < 18 && h >= 12 ? 'Buon pomeriggio' : h >= 18 && h < 23 ? 'Buonasera' : 'Buonanotte'; };
  // righe "chi pulisce": faccia, nome, compito, spunta se fatto
  // giorno senza turni: una frase diversa ogni giorno
  const FREE_LINES = [
    'Nessun turno oggi, ma teniamo comunque pulita la casa!',
    'Oggi niente turni: se vedi qualcosa fuori posto, sistemalo al volo.',
    'Giornata libera. Un piatto lavato subito è un favore a tutti!',
    'Niente turni oggi: la casa pulita piace a tutti, teniamola così.'
  ];
  // "Oggi puliscono Davide e Marco": una riga, toccandola si va ai Turni
  const whoBlock = (list, label) => {
    const ppl = [...new Set(list.map(x => x.who))];
    return `<button class="who-line" data-go="turni" type="button"><span class="wl-avs">${ppl.map(p => `<i class="${list.every(x => x.who !== p || state.done[x.id]) ? 'ok' : ''}">${av(p, 'av-sm')}</i>`).join('')}</span><span class="wl-t"><b>${label} ${esc(listNames(ppl))}</b><small>${[...new Set(list.map(x => KINDS[x.kind].label))].join(' · ')}</small></span>${icon('right')}</button>`;
  };
  const whoRows = list => `<div class="hero-who">${list.map(x => `<span class="hwr ${state.done[x.id] ? 'is-done' : ''}">${av(x.who, 'av-xs')}<b>${nick(x.who)}</b><small>${KINDS[x.kind].label}</small>${state.done[x.id] ? icon('check') : ''}</span>`).join('')}</div>`;
  const openTexts = new Set();
  let whoFilter = null; // null = tutti, altrimenti l'id di una persona
  let showPast = false;
  let daySel = null; // giorno aperto in Turni
  const LS_GRID = 'casaDemk.grid'; // la tabella di tutti: resta aperta o chiusa come l'hai lasciata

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
      if (task.t < today && task.t >= LAUNCH && !isAway(task.who, task.t)) status = 'late';
      if (mine) action = `<button class="act act-primary" data-done="${task.id}" type="button" aria-pressed="false">${icon('check')}<span>Fatto</span></button>`;
      else if (task.t === today) status = 'todo';
    } else if (mine && !swap && task.orig === task.who) {
      action = `<button class="act act-ghost" data-askswap="${task.id}" type="button">${icon('swap')}<span>Cambio</span></button>`;
    } else if (canGiveBack(task)) {
      action = `<button class="act act-ghost" data-giveback="${task.id}" type="button">${icon('x')}<span>Non posso più</span></button>`;
    } else if (mine && swap) {
      action = `<button class="act act-ghost is-on" data-cancelswap="${swap.id}" type="button" title="Tocca per annullare">${icon('clock')}<span>Chiesto</span></button>`;
    } else if (swap) {
      action = `<button class="act act-blue" data-accept="${swap.id}" type="button">${icon('swap')}<span>Lo faccio io</span></button>`;
    }
    const notes = [];
    if (status === 'late') notes.push('<span class="note-late">In ritardo</span>');
    if (status === 'todo') notes.push('da fare oggi');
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


  // ---------- Faccende che si ripetono (config/faccende, le scrive il gestore) ----------
  // { nome, ogni, unita: 'g' | 's' | 'm', da: 'aaaa-mm-gg', chi: [a turno] }; fatte in done/f_{id}_{giorno}
  // gli stessi conti li fa il "postino" (notifiche/src/index.js) per i promemoria
  function facOcc(c, n) {
    const [y, m, d] = c.da.split('-').map(Number), k = n * c.ogni;
    if (c.unita !== 'm') return Date.UTC(y, m - 1, d) + k * (c.unita === 's' ? 7 : 1) * DAY;
    return Date.UTC(y, m - 1 + k, Math.min(d, new Date(Date.UTC(y, m + k, 0)).getUTCDate())); // il 31 nei mesi corti è l'ultimo giorno
  }
  function facLast(c, t) { // numero dell'ultima volta arrivata, -1 se deve ancora cominciare
    if (facOcc(c, 0) > t) return -1;
    let n = Math.max(0, Math.floor((t - facOcc(c, 0)) / (c.ogni * (c.unita === 'm' ? 31 : c.unita === 's' ? 7 : 1) * DAY)));
    while (facOcc(c, n + 1) <= t) n++;
    return n;
  }
  function facWho(c, n) { // a turno; chi è fuori casa passa al successivo
    const l = c.chi.filter(p => IDS.includes(p)), all = l.length ? l : IDS, t = facOcc(c, n);
    for (let i = 0; i < all.length; i++) { const p = all[(n + i) % all.length]; if (!isAway(p, t)) return p; }
    return all[n % all.length];
  }
  function faccende() {
    const today = todayUtc();
    return Object.entries((state.config || {}).faccende || {}).filter(([, c]) => c && c.nome && c.da && c.ogni > 0).map(([id, c]) => {
      c = { ...c, chi: Object.values(c.chi || {}) };
      const last = facLast(c, today);
      const due = last >= 0 && !state.done[`f_${id}_${keyOf(facOcc(c, last))}`];
      const n = due ? last : last + 1, t = facOcc(c, n);
      return { id, c, due, n, t, who: facWho(c, n), late: due ? Math.round((today - t) / DAY) : 0 };
    }).sort((a, b) => a.t - b.t);
  }
  const facIcon = n => /carta|plastica|vetro|umido|spazzatura|rifiut|secco|sacch|indifferenz/i.test(n) ? 'trash' : /filtro|acqua|piant|innaffi/i.test(n) ? 'goccia' : /lenzuol|bucato|asciugaman|tovagli/i.test(n) ? 'bucato' : /caldaia|gas/i.test(n) ? 'fiamma' : /frigo|forno|cucina|puli/i.test(n) ? 'spugna' : 'swap';
  const facEvery = c => c.unita === 's' ? (c.ogni === 1 ? `ogni ${DOW_LONG[dowOf(utcKey(c.da))]}` : `ogni ${c.ogni} settimane`) : c.unita === 'm' ? (c.ogni === 1 ? 'ogni mese' : `ogni ${c.ogni} mesi`) : c.ogni === 1 ? 'ogni giorno' : `ogni ${c.ogni} giorni`;
  const utcKey = k => Date.UTC(...k.split('-').map((x, i) => i === 1 ? x - 1 : +x));
  const facWhen = f => f.due ? (f.late ? 'in ritardo' : 'oggi') : f.t === todayUtc() + DAY ? 'domani' : `${DOW_LONG[dowOf(f.t)]} ${fmt(f.t)}`;
  const facBtn = (f, cls) => `<button class="act ${cls}" data-fatta="${f.id}" type="button" aria-label="Fatto: ${esc(f.c.nome)}">${icon('check')}<span>Fatto</span></button>`;
  function faccendeHtml() {
    const l = faccende();
    if (!l.length) return '';
    return `<section class="tsel fac-card"><header class="tsel-head"><small>Si ripetono</small><b>Faccende</b></header>
      ${l.map(f => `<div class="fac-row ${f.late ? 'is-late' : ''}"><span class="fac-ic">${icon(facIcon(f.c.nome))}</span>
        <span class="now-t"><b>${esc(f.c.nome)}</b><small>${f.who === me() ? 'Tocca a te' : esc(nick(f.who))} · ${facWhen(f)}</small></span>
        ${f.due ? facBtn(f, f.who === me() ? 'act-primary' : 'act-ghost') : av(f.who, 'av-sm')}</div>`).join('')}
    </section>`;
  }
  function openFacSheet(id) {
    if (!isManager(me())) return;
    const f = faccende().find(x => x.id === id), c = f ? f.c : { nome: '', ogni: 1, unita: 's', chi: [...IDS] };
    const chi = c.chi.filter(p => IDS.includes(p));
    $('#sheet').dataset.locked = '0';
    openSheet(`${sheetHead(f ? 'Modifica faccenda' : 'Nuova faccenda')}
      <form class="sheet-form fac-form" data-form="gfac" data-id="${f ? id : 'new'}">
        <label class="field"><span>Cosa c'è da fare</span><input class="input" name="nome" maxlength="40" required value="${esc(c.nome)}" placeholder="Es. Buttare la carta" autocomplete="off"></label>
        ${f ? '' : `<div class="chips">${['Buttare la carta', 'Buttare la plastica', 'Buttare l\'umido', 'Cambiare il filtro', 'Pulire il frigo'].map(t => `<button class="chip" data-fill="nome" data-val="${t}" type="button">${t}</button>`).join('')}</div>`}
        <div class="field-row fac-ogni">
          <label class="field"><span>Ogni</span><input class="input" name="ogni" type="number" inputmode="numeric" min="1" max="60" required value="${c.ogni}"></label>
          <label class="field"><span>Quanto</span><select class="input" name="unita">${[['g', 'giorni'], ['s', 'settimane'], ['m', 'mesi']].map(([k, l]) => `<option value="${k}" ${k === c.unita ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        </div>
        <label class="field"><span>${f ? 'Prossima volta' : 'Prima volta'}</span><input class="input" name="da" type="date" required value="${f ? keyOf(f.t) : keyOf(todayUtc())}"></label>
        <p class="g-lbl">Chi la fa, a turno</p>
        <div class="gsr-opts pk">${IDS.map(p => `<label class="gsr-o"><input type="checkbox" name="chi" value="${p}" ${chi.includes(p) ? 'checked' : ''}><span>${esc(nick(p))}</span></label>`).join('')}</div>
        <p class="g-lbl">Comincia</p>
        <div class="gsr-opts pk">${IDS.map(p => `<label class="gsr-o"><input type="radio" name="primo" value="${p}" ${p === (f ? f.who : IDS[0]) ? 'checked' : ''}><span>${esc(nick(p))}</span></label>`).join('')}</div>
        <p class="login-err" id="gfacErr" role="alert"></p>
        <button class="btn btn-block" type="submit">${icon('check')}Salva</button>
        ${f ? `<button class="btn-text g-kdel" data-gfacdel="${id}" type="button">${icon('trash')}Togli questa faccenda</button>` : ''}
      </form>`);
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
    if (!tasks.length) { mode = 'free'; ic = 'divano'; title = 'Giorno libero'; sub = FREE_LINES[Math.floor(t / DAY) % FREE_LINES.length]; }
    else if (!mine.length) { mode = 'rest'; ic = 'bolle'; title = 'Oggi sei libero'; sub = whoBlock(others, others.length === 1 ? 'Oggi pulisce' : 'Oggi puliscono'); }
    else if (!undone.length) { mode = 'done'; ic = 'stella'; title = 'Fatto, grande!'; sub = `Il tuo turno di oggi è a posto.${others.length ? whoBlock(others, 'Oggi pulisce anche') : ''}`; }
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
      strip += `<button class="wk ${my.length ? 'k-' + my[0].kind : ''} ${dd === t ? 'is-today' : ''} ${my.length ? 'has' : ''} ${allDone ? 'is-done' : ''} ${peekDay === dd ? 'is-peek' : ''}" data-wkday="${dd}" type="button" aria-expanded="${peekDay === dd}" aria-label="${DOW_LONG[i]} ${dnum(dd)}${my.length ? ': ' + my.map(x => KINDS[x.kind].label).join(' e ') : ''}">
        <span class="wk-d">${DOW[i].charAt(0)}</span>
        <span class="wk-n">${dnum(dd)}</span>
        <span class="wk-i">${my.length ? icon(allDone ? 'check' : KINDS[my[0].kind].icon) : ''}</span>
      </button>`;
    }

    const nx = nextTaskFor(id);
    const wkStart = mondayOf(w);
    if (peekDay !== null && (peekDay < wkStart || peekDay > wkStart + 6 * DAY)) peekDay = null;
    const peekTasks = peekDay !== null ? tasksOn(peekDay) : [];
    const peek = peekDay === null ? '' : `<div class="wk-peek">
        <p class="wkp-h"><b>${peekDay === t ? 'Oggi' : cap(DOW_LONG[dowOf(peekDay)])} ${dnum(peekDay)}</b>${peekDay < t ? '<small>passato</small>' : ''}</p>
        ${peekTasks.length ? whoRows(peekTasks) : '<p class="wkp-none">Nessuno pulisce</p>'}
        <button class="wkp-go" data-go="turni" data-day="${peekDay}" type="button">Apri i turni${icon('right')}</button>
      </div>`;

    // "Aspettano te": tutto quello a cui devi rispondere, in un posto solo
    const alerts = [];
    const missed = [];
    for (let i = 3; i >= 1; i--) {
      const dd = t - i * DAY;
      if (dd < LAUNCH) continue;
      tasksOn(dd).filter(x => x.who === id && !state.done[x.id] && !isAway(id, x.t)).forEach(x => missed.push(x));
    }
    missed.forEach(x => alerts.push(`<div class="alert alert-red"><span class="alert-ic">${icon(KINDS[x.kind].icon)}</span>
        <div class="alert-body"><b>${KINDS[x.kind].label} di ${t - x.t === DAY ? 'ieri' : DOW_LONG[dowOf(x.t)]}</b><small>Non ancora segnato</small></div>
        <button class="act act-primary" data-done="${x.id}" type="button">${icon('check')}<span>Fatto</span></button></div>`));
    posts().filter(p => p.type === 'cambio' && !p.acceptedBy && p.author !== id && (!p.to || p.to === id) && !gaveBack(p)).forEach(p => {
      const task = findTask(p.taskId);
      if (!task || task.t < t) return;
      alerts.push(`<div class="alert alert-blue"><span class="alert-ic">${icon('swap')}</span>
        <div class="alert-body"><b>${nick(p.author)} ${p.to ? 'chiede a te un cambio' : 'cerca un cambio'}</b><small>${esc(p.kindLabel)} · ${esc(p.dayLabel)}${p.nota ? ` · “${esc(p.nota)}”` : ''}</small></div>
        <button class="act act-blue" data-accept="${p.id}" type="button"><span>Lo faccio io</span></button></div>`);
    });
    faccende().filter(f => f.due && f.who === id).forEach(f => alerts.push(`<div class="alert alert-${f.late ? 'red' : 'blue'}"><span class="alert-ic">${icon(facIcon(f.c.nome))}</span>
        <div class="alert-body"><b>${esc(f.c.nome)}</b><small>${f.late ? `In ritardo di ${f.late === 1 ? '1 giorno' : `${f.late} giorni`}` : 'Oggi tocca a te'}</small></div>
        ${facBtn(f, 'act-primary')}</div>`));
    let awayCard = '';
    const myAway = awayOf(id);
    if (myAway && myAway.to >= t) awayCard = `<div class="alert alert-blue"><span class="alert-ic">${icon('valigia')}</span>
      <div class="alert-body"><b>${myAway.from > t ? `Sarai fuori dal ${fmt(myAway.from)}` : 'Sei fuori casa'}</b><small>Fino a ${DOW_LONG[dowOf(myAway.to)]} ${fmt(myAway.to)}</small></div>
      <button class="act" data-awayclear="1" type="button"><span>${myAway.from > t ? 'Annulla' : 'Sono tornato'}</span></button></div>`;
    // proposte e sondaggi a cui non ho ancora risposto: appena rispondo escono da qui
    const answer = (p, col, ic, yes, sub) => alerts.push(`<div class="alert al-ask alert-${col}"><span class="alert-ic">${icon(ic)}</span>
        <button class="alert-body al-open" data-evopen="${p.id}" type="button"><b>${esc(p.titolo)}</b><small>${sub}</small></button>
        <button class="act" data-rsvp="${p.id}" data-v="si" type="button"><span>${yes}</span></button><button class="act act-x" data-rsvp="${p.id}" data-v="no" type="button"><span>Non posso</span></button></div>`);
    if (homeOn('eventi')) upcomingEvents().filter(waitsForMe).forEach(p => answer(p, 'orange', evtTheme(p.titolo)[1], 'Ci sono', `${esc(nick(p.author))} · ${whenLabel(p.quando, p.tuttoIlGiorno)}`));
    insList().filter(waitsForMe).forEach(p => answer(p, 'teal', 'spugna', 'Ci sto', `${esc(nick(p.author))} lo chiede · ${whenLabel(p.quando, p.tuttoIlGiorno)}`));
    posts().filter(p => p.type === 'sondaggio' && waitsForMe(p)).forEach(p => alerts.push(`<button class="alert alert-blue" data-go="bacheca" data-post="${p.id}" type="button"><span class="alert-ic">${icon('grafico')}</span>
      <span class="alert-body"><b>${esc(p.domanda)}</b><small>${esc(nick(p.author))} chiede: tocca per votare</small></span><span class="alert-go">${icon('right')}</span></button>`));

    const sunday = mondayOf(weekOf(t)) + 6 * DAY;
    const nextTxt = nx && nx.inDays > 0 ? `${nx.inDays === 1 ? 'domani' : `${DOW_LONG[dowOf(nx.t)]} ${dnum(nx.t)}`} · ${nx.tasks.map(x => KINDS[x.kind].label).join(' + ')}` : '';
    const nextOut = nx && nx.t > sunday;
    const heroCls = KINDS[mode] ? `hero-${darkText(id) ? 'S' : 'SM'} hero-me p-${id}` : `hero-${mode}`; // se è in questa settimana si vede già nelle caselle

    return `<div class="screen home">
      <section class="today ${heroCls}" id="today">
        <div class="today-in">
          <p class="today-hello">${helloWord()}, ${nick(id)}</p>
          <p class="today-date">${cap(DOW_LONG[dowOf(t)])} ${dt.getUTCDate()} ${MONTHS_LONG[dt.getUTCMonth()]}</p>
          <div class="week-strip week-tiles in-hero" aria-label="La tua settimana: tocca un giorno per vedere chi pulisce">${strip}</div>
          ${peek}
          <div class="today-task">
            <span class="today-ic">${icon(ic)}</span>
            <div class="today-txt">
              ${mine.length && undone.length ? '<p class="hero-kicker">Oggi tocca a te</p>' : ''}
              <h1 class="hero-title">${title}</h1>
            </div>
          </div>
          <div class="hero-sub hero-sub-${mode === 'rest' ? 'who' : 'txt'}">${sub}</div>
          ${btn}
          ${nextOut ? `<p class="door-next"><span class="dn-l">Prossimo</span><b>${nx.inDays === 1 ? 'Domani' : `${cap(DOW_LONG[dowOf(nx.t)]).slice(0, 3)} ${dnum(nx.t)}`}</b><span class="dn-k">${nx.tasks.map(x => KINDS[x.kind].label).join(' + ')}</span></p>` : ''}
        </div>
      </section>
      <div class="today-mini ${heroCls}" aria-hidden="true">
        <span class="today-ic">${icon(ic)}</span>
        <span class="tm-txt"><b>${title}</b><small>${btn ? 'Oggi tocca a te' : cap(DOW_LONG[dowOf(t)]) + ' ' + dt.getUTCDate()}</small></span>
        ${btn ? `<button class="tm-done" data-done="${undone[0].id}" type="button" tabindex="-1">${icon('check')}<span>Fatto</span></button>` : ''}
      </div>

      ${awayCard ? `<div class="alerts al-away">${awayCard}</div>` : ''}
      ${alerts.length ? `<h2 class="section-title">Aspettano te <span class="count">${alerts.length}</span></h2><div class="alerts">${alerts.join('')}</div>` : ''}

      ${nowHtml()}
      ${homeOn('lastmsg') ? lastMsgHtml() : ''}

      ${countdownRow()}

      ${eventsHtml()}

      ${syncNote()}
    </div>`;
  }

  // "Stasera ci sono / No": uno per riga, si azzera ogni giorno
  // il conto alla rovescia della Home: lo decide il gestore (config/countdown), altrimenti quello di config.js
  const homeOn = k => ((state.config && state.config.home) || {})[k] !== false;
  const CD_COLS = [['notte', 'Notte'], ['blu', 'Blu'], ['viola', 'Viola'], ['arancio', 'Arancio'], ['verde', 'Verde'], ['rosso', 'Rosso']];
  function cdBase() {
    const c = state.config && state.config.countdown;
    if (c) return { on: c.on !== false, tema: 'stelle', titolo: c.titolo || 'Conto alla rovescia', sottotitolo: c.sub || '', countdownTo: c.to, fineTesto: c.fine || 'Ci siamo!', col: c.col || 'notte', nascondiDopoGiorni: 1 };
    const e = (window.CASA_EVENTS || []).find(x => x && x.tema === 'stelle');
    return e ? { ...e, on: e.active !== false, sottotitolo: '', col: 'notte' } : null;
  }
  function cdEvent() {
    const ev = cdBase();
    if (!ev || !ev.on || !ev.countdownTo || isNaN(Date.parse(ev.countdownTo))) return null;
    if (Date.now() > Date.parse(ev.countdownTo) + (ev.nascondiDopoGiorni ?? 3) * 864e5) return null;
    return ev;
  }
  function countdownRow() {
    const ev = cdEvent();
    if (!ev) return '';
    const end = Date.parse(ev.countdownTo);
    const d = new Date(end - 1);
    const near = end - Date.now() < 7 * DAY;
    return `<article class="cdy cdy-${esc(ev.col || 'notte')} ${near ? 'is-near' : ''}" aria-label="${esc(ev.titolo)}">
      <div class="cdy-head"><span class="cdy-t"><small>Conto alla rovescia</small><b>${esc(ev.titolo)}</b></span><span class="cdy-date">${d.getDate()} ${MONTHS[d.getMonth()]}</span></div>
      ${ev.sottotitolo ? `<p class="cdy-sub">${esc(ev.sottotitolo)}</p>` : ''}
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
  const listNames = l => { const n = l.map(nick); return n.length > 1 ? `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}` : n[0]; };
  function whenFull(p) {
    const w = cap(whenLabel(p.quando, p.tuttoIlGiorno));
    if (p.quando <= Date.now() || /^(Domani|Oggi)$/.test(w) || /^Domani/.test(w)) return w;
    return `${w} · ${untilLabel(p.quando)}`;
  }
  // ultimo messaggio nuovo in Bacheca
  function lastMsgHtml() {
    const seen = Number(localStorage.getItem(LS_SEEN) || 0);
    const nuovi = posts().filter(p => !['manca', ...LIVE_TYPES].includes(p.type) && p.author !== me() && p.at > seen);
    // quello che è già qui in Home (evento, cambio da accettare) non si ripete
    const p = nuovi.find(x => !(x.type === 'evento' && homeOn('eventi') && endOfDay(x.quando) >= Date.now()) && !insOpen(x) && !(/^(cambio|sondaggio)$/.test(x.type) && waitsForMe(x)));
    if (!p) return '';
    const txt = p.type === 'insieme' ? p.titolo : p.type === 'evento' ? `organizza: ${p.titolo}` : p.type === 'cambio' ? `cerca un cambio: ${p.kindLabel || ''} ${p.dayLabel || ''}` : p.type === 'sondaggio' ? `chiede: ${p.domanda}` : p.text;
    return `<button class="last-msg" data-go="bacheca" type="button">${av(p.author)}
      <span class="lm-txt"><small class="lm-k">Nuovo in Bacheca</small><b>${nick(p.author)}</b><span>${esc(txt || '')}</span></span>
      ${nuovi.length > 1 ? `<span class="lm-more">+${nuovi.length - 1}</span>` : ''}${icon('right')}</button>`;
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
  // ---------- cose "dal vivo": supermercato, lavatrice, ospiti ----------
  const LIVE_TYPES = ['super', 'lavatrice', 'ospiti'];
  const superEnded = p => Object.values(p.comments || {}).some(c => c && c.end && c.author === p.author);
  const liveSuper = () => posts().filter(p => p.type === 'super' && !superEnded(p) && Date.now() - p.at < 2 * 3600000);
  const SHOPS = [['Conad', 'conad'], ['Lidl', 'lidl'], ['Carrefour', 'carrefour'], ['Eurospin', 'eurospin']];
  const shopAt = p => (p.shop ? (/^(lidl|eurospin|esselunga|coop|pam)$/i.test(p.shop) ? 'alla ' : /^(carrefour|conad)$/i.test(p.shop) ? 'da ' : 'a ') + esc(p.shop) : 'al supermercato');
  const ASK_OPTS = { cash: ['Ti do i contanti', 'Ti dà i contanti'], card: ['Te li giro sulla carta', 'Te li gira sulla carta'], urgent: ['È urgente', 'È urgente'], easy: ['Se non riesci, tranquillo', 'Se non riesci, tranquillo'] };
  // richieste fatte a chi è al super: commenti con ask, risposte con re
  function superAsks(p) {
    const cs = Object.entries(p.comments || {}).map(([cid, c]) => ({ cid, ...c })).filter(c => c && PEOPLE[c.author]);
    return cs.filter(c => c.ask).sort((a, b) => a.at - b.at).map(a => {
      const rs = cs.filter(r => r.re === a.cid);
      const got = rs.find(r => r.author === p.author && r.price > 0);
      return { ...a, got, miss: !got && rs.some(r => r.author === p.author && r.miss), thanked: rs.some(r => r.author === a.author && r.thanks) };
    });
  }
  // super da mostrare: quelli in corso, più quelli finiti dove ho ancora da ringraziare
  function superCards() {
    const live = liveSuper();
    const old = posts().filter(p => p.type === 'super' && !live.some(x => x.id === p.id) && Date.now() - p.at < 12 * 3600000 && p.author !== me() && superAsks(p).some(a => a.author === me() && a.got && !a.thanked));
    return [...live, ...old];
  }
  function superCardHtml(p) {
    const mine = p.author === me(), live = liveSuper().some(x => x.id === p.id);
    const asks = superAsks(p).filter(a => live || a.author === me());
    const min = Math.max(1, Math.round((Date.now() - p.at) / 60000));
    const row = a => {
      const amAsker = a.author === me();
      const tags = (a.opts || []).filter(k => ASK_OPTS[k]).map(k => `<span class="sa-tag sa-${k}">${ASK_OPTS[k][mine ? 1 : 0]}</span>`).join('');
      let st;
      if (a.got) st = `<span class="sa-st ok">${icon('check')}Preso · ${euro(a.got.price)}</span>${a.thanked ? `<span class="sa-st love">${icon('cuore')}${amAsker ? 'Hai ringraziato' : 'Ti ha ringraziato'}</span>` : amAsker ? `<button class="sa-btn sa-thx" data-sathx="${p.id}" data-c="${a.cid}" type="button">${icon('cuore')}Grazie!</button>` : ''}`;
      else if (a.miss) st = `<span class="sa-st no">Non c'era</span>`;
      else if (mine && live) st = `<button class="sa-btn sa-got" data-sagot="${p.id}" data-c="${a.cid}" type="button">${icon('check')}Preso</button><button class="sa-btn sa-miss" data-samiss="${p.id}" data-c="${a.cid}" type="button">Non c'è</button>`;
      else if (!live) st = `<span class="sa-st no">Non l'ha preso</span>`;
      else st = `<span class="sa-st wait">In attesa</span>${amAsker && live ? `<button class="link-del" data-delreply="${p.id}" data-c="${a.cid}" type="button" aria-label="Togli la richiesta">${icon('x')}</button>` : ''}`;
      return `<div class="sa-row ${a.got ? 'is-got' : a.miss ? 'is-miss' : ''} ${(a.opts || []).includes('urgent') && !a.got && !a.miss ? 'is-urgent' : ''}">${av(a.author, 'av-sm')}
        <div class="sa-main"><b>${esc(a.text || '')}</b>${tags ? `<span class="sa-tags">${tags}</span>` : ''}<span class="sa-acts">${st}</span></div></div>`;
    };
    const head = mine ? `Sei ${shopAt(p)}` : live ? `${nick(p.author)} è ${shopAt(p)}` : `${nick(p.author)} è tornato`;
    const sub = mine ? (asks.length ? `${asks.filter(a => !a.got && !a.miss).length || 'Nessuna'} richiest${asks.filter(a => !a.got && !a.miss).length === 1 ? 'a' : 'e'} da prendere` : `Gli altri sono avvisati · da ${min} min`) : live ? 'Chiedigli quello che ti serve' : 'Ti ha preso qualcosa';
    return `<section class="su-card ${mine ? 'is-mine' : ''}">
      <div class="su-head"><span class="su-ic">${icon('cart')}</span><span class="su-t"><small>${live ? 'Al supermercato' : 'Dal supermercato'}</small><b>${head}</b><span>${sub}</span></span></div>
      ${asks.length ? `<div class="sa-list">${asks.map(row).join('')}</div>` : ''}
      ${mine ? `<button class="su-btn su-end" data-superend="${p.id}" type="button">${icon('check')}Ho finito, torno a casa</button>` : live ? `<button class="su-btn" data-ask="${p.id}" type="button">${icon('plus')}Chiedi a ${esc(nick(p.author))}</button>` : ''}
    </section>`;
  }
  const lavatrici = () => posts().filter(p => p.type === 'lavatrice' && Date.now() < p.fine + 6 * 3600000);
  const ospitiList = () => posts().filter(p => p.type === 'ospiti' && Date.now() < endOfDay(p.quando)).sort((a, b) => a.quando - b.quando);
  const hm = ms => new Date(ms).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  function dayWord(ms) {
    const d = new Date(ms), n = new Date();
    const diff = Math.round((new Date(d.toDateString()) - new Date(n.toDateString())) / DAY);
    return diff === 0 ? 'oggi' : diff === 1 ? 'domani' : `${DOW_LONG[(d.getDay() + 6) % 7]} ${d.getDate()}`;
  }
  // in Spesa: il riquadro intero di chi è al super
  const liveHtml = () => superCards().map(superCardHtml).join('');
  // in Home: la mia lavatrice resta grande, il resto è una riga per cosa
  function nowHtml() {
    const lavs = lavatrici(), rows = [];
    const row = (o) => `<${o.go ? 'button type="button"' : 'div'} class="now-row ${o.cls || ''}" ${o.go || ''}><span class="pr-ic pr-${o.col}">${icon(o.ic)}</span>${o.open ? `<button class="now-t now-open" data-evopen="${o.open}" type="button">` : '<span class="now-t">'}<b>${o.b}</b><small>${o.s}</small>${o.open ? '</button>' : '</span>'}${o.act || (o.go ? icon('right') : '')}</${o.go ? 'button' : 'div'}>`;
    lavs.filter(p => p.author !== me()).forEach(p => {
      const end = Date.now() >= p.fine;
      rows.push(row({ col: 'blue', ic: 'bolle', b: `Lavatrice di ${esc(nick(p.author))}`, s: end ? `Finita alle ${hm(p.fine)}` : `Finisce alle ${hm(p.fine)}`, act: `<b class="lvh-pill ${end ? 'is-end' : ''}" ${end ? '' : `data-lvat="${p.at}" data-lvfine="${p.fine}"`}><span data-lvclock>${end ? 'Finita' : lvClock(p.fine - Date.now())}</span></b>` }));
    });
    superCards().forEach(p => {
      const live = liveSuper().some(x => x.id === p.id), mine = p.author === me(), asks = superAsks(p);
      const open = asks.filter(a => !a.got && !a.miss), my = asks.filter(a => a.author === me()), thanks = my.filter(a => a.got && !a.thanked);
      const s2 = mine ? (open.length ? `${open.length} ${open.length === 1 ? 'richiesta' : 'richieste'} da prendere` : 'Nessuna richiesta da prendere')
        : thanks.length ? `Ti ha preso: ${thanks.map(a => esc(a.text)).join(', ')}` : my.length ? `Hai chiesto: ${my.map(a => esc(a.text)).join(', ')}` : 'Ti serve qualcosa?';
      const b = mine ? `Sei ${shopAt(p)}` : live ? `${esc(nick(p.author))} è ${shopAt(p)}` : `${esc(nick(p.author))} è tornato`;
      rows.push(mine || !live || thanks.length ? row({ go: 'data-go="spesa"', col: 'purple', ic: 'cart', b, s: s2 })
        : row({ col: 'purple', ic: 'cart', b, s: s2, act: `<button class="now-act" data-ask="${p.id}" type="button">Chiedi</button>` }));
    });
    // richieste ed eventi a cui ho già risposto (gli altri stanno in "Aspettano te")
    const ci = (p, v) => {
      const y = IDS.filter(u => (p.going || {})[u] === true), altri = y.filter(u => u !== me());
      if (!y.length || y.length === IDS.length) return y.length ? 'tutta la casa' : 'ancora nessuno';
      return y.length === altri.length ? `${esc(listNames(y))} ${y.length === 1 ? v[0] : v[1]}` : altri.length ? `tu${altri.length > 1 ? ', ' : ' e '}${esc(listNames(altri))}` : `per ora ${v[2]} solo tu`;
    };
    insList().filter(p => !waitsForMe(p)).forEach(p => rows.push(row({ open: p.id, col: 'green', ic: 'spugna', b: esc(p.titolo), s: `${cap(whenLabel(p.quando, p.tuttoIlGiorno))} · ${ci(p, ['ci sta', 'ci stanno', 'ci stai'])}`, act: (p.going || {})[me()] === true ? `<button class="now-act now-ok" data-insdone="${p.id}" type="button">Fatto</button>` : '' })));
    if (homeOn('eventi')) upcomingEvents().filter(p => !waitsForMe(p)).slice(0, 3).forEach(p => rows.push(row({ go: `data-evopen="${p.id}"`, col: 'orange', ic: evtTheme(p.titolo)[1], b: esc(p.titolo), s: `${cap(whenLabel(p.quando, p.tuttoIlGiorno))} · ${ci(p, ['c\'è', 'ci sono', 'ci sei'])}` })));
    ospitiList().forEach(p => {
      const mine = p.author === me();
      rows.push(row({ col: 'orange', ic: 'utenti', b: `${mine ? 'I tuoi ospiti' : `Ospiti di ${esc(nick(p.author))}`} · ${dayWord(p.quando)}`, s: esc(p.text || ''),
        act: mine ? `<button class="x-btn live-x" data-delpost="${p.id}" type="button" aria-label="Togli">${icon('x')}</button>` : '' }));
    });
    const miss = openMisses();
    if (miss.length) rows.push(row({ go: 'data-go="spesa"', col: 'yellow', ic: 'carta', b: miss.length === 1 ? 'Manca 1 cosa' : `Mancano ${miss.length} cose`, s: miss.slice(0, 3).map(m => esc(m.item)).join(', ') + (miss.length > 3 ? '…' : '') }));
    return lavs.filter(p => p.author === me()).map(lavHomeHtml).join('') + (rows.length ? `<h2 class="section-title">In casa adesso</h2><div class="now-card">${rows.join('')}</div>` : '');
  }
  // ---------- timer della lavatrice in Home: grande per chi l'ha messa, piccolo per gli altri ----------
  const lvClock = ms => { const t = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), x = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(x).padStart(2, '0'); };
  function lavHomeHtml(p) {
    const mine = p.author === me(), now = Date.now(), doneL = now >= p.fine;
    const pct = Math.min(100, Math.max(0, (now - p.at) / (p.fine - p.at) * 100));
    if (mine) return `<section class="lvh is-mine ${doneL ? 'is-done' : ''}" data-lvat="${p.at}" data-lvfine="${p.fine}">
        <div class="lvh-ring" style="--p:${pct.toFixed(1)}"><span class="lvh-drum">${icon('bolle')}</span></div>
        <div class="lvh-txt"><small>${doneL ? 'Lavatrice finita' : 'La tua lavatrice'}</small>
          <b class="lvh-clock" data-lvclock>${doneL ? 'Da stendere' : lvClock(p.fine - now)}</b>
          <span>${doneL ? `Finita alle ${hm(p.fine)}` : `Finisce alle ${hm(p.fine)}`}</span></div>
        <button class="lvh-act" data-delpost="${p.id}" type="button">${icon('check')}${doneL ? 'Stesa' : 'Tolgo'}</button>
      </section>`;
    return '';
  }
  setInterval(() => {
    if (document.hidden) return;
    let ended = false;
    document.querySelectorAll('[data-lvfine]').forEach(el => {
      const at = +el.dataset.lvat, fine = +el.dataset.lvfine, now = Date.now();
      if (now >= fine) { if (!el.classList.contains('is-done')) ended = true; return; }
      const c = el.querySelector('[data-lvclock]'); if (c) c.textContent = lvClock(fine - now);
      const pct = Math.min(100, (now - at) / (fine - at) * 100);
      const r = el.querySelector('.lvh-ring'); if (r) r.style.setProperty('--p', pct.toFixed(1));
      const b = el.querySelector('.lvh-bar i'); if (b) b.style.width = pct.toFixed(1) + '%';
    });
    if (ended && !$('#sheet:not([hidden])')) render();
  }, 1000);
  function openLavSheet() {
    $('#sheet').dataset.locked = '0';
    const now = Date.now();
    const cur = lavatrici()[0];
    let hero;
    if (cur) {
      const mine = cur.author === me(), doneL = now >= cur.fine;
      const pct = Math.min(100, Math.round((now - cur.at) / (cur.fine - cur.at) * 100));
      const left = Math.max(1, Math.round((cur.fine - now) / 60000));
      hero = `<div class="lv-hero ${doneL ? 'is-done' : 'is-run'}">
        <span class="lv-drum">${icon('bolle')}</span>
        <div class="lv-txt"><small>${doneL ? 'Finita' : 'In corso'}</small><b>${doneL ? (mine ? 'È ora di stendere' : `Da stendere: è di ${esc(nick(cur.author))}`) : `Lavatrice di ${mine ? 'te' : esc(nick(cur.author))}`}</b>
          <span>${doneL ? `Finita alle ${hm(cur.fine)}` : `Finisce alle ${hm(cur.fine)} · tra ${left < 60 ? left + ' min' : Math.floor(left / 60) + ' h ' + String(left % 60).padStart(2, '0')}`}</span></div>
        ${doneL ? '' : `<span class="lv-bar"><i style="--w:${pct}%"></i></span>`}
        ${mine ? `<div class="lv-acts">${doneL ? '' : `<button class="lv-act lv-more" data-lavmore="${cur.id}" type="button">${icon('plus')}10 min</button>`}<button class="lv-act" data-delpost="${cur.id}" data-closeafter="1" type="button">${icon('check')}${doneL ? 'Stesa' : 'Tolgo la lavatrice'}</button></div>` : ''}
      </div>`;
    } else {
      hero = `<div class="lv-hero is-free"><span class="lv-drum">${icon('bolle')}</span><div class="lv-txt"><small>Libera</small><b>Nessuna lavatrice in corso</b><span>Scegli quanto dura: ti avviso io quando finisce.</span></div></div>`;
    }
    const opts = [[30, '30', 'min', 'Rapido'], [45, '45', 'min', 'Misti'], [60, '1', 'ora', 'Sintetici'], [90, '1:30', 'ore', 'Cotone'], [120, '2', 'ore', 'Lenzuola'], [180, '3', 'ore', 'Eco']];
    let lastM = 0;
    try { lastM = +localStorage.getItem('casaDemk.lastLav') || 0; } catch (e) {}
    const custom = lastM && !opts.some(o => o[0] === lastM) ? lastM : 75;
    openSheet(`${sheetHead('Lavatrice')}
      ${hero}
      ${cur && cur.author === me() ? '' : `<p class="sp-kick lv-kick">${cur && now < cur.fine ? 'Ne metti un\'altra? Quanto dura' : 'Ho messo la lavatrice: quanto dura?'}</p>
      <div class="lv-grid">${opts.map(([m, n, u, name], i) => `<button class="lv-opt ${m === lastM ? 'is-last' : ''}" data-lav="${m}" type="button" style="--i:${i}">${m === lastM ? '<em class="lv-last">Ultima</em>' : ''}<span class="lv-name">${name}</span><b>${n}<em>${u}</em></b><small>finisce alle ${hm(now + m * 60000)}</small></button>`).join('')}</div>
      <p class="sp-kick lv-kick">Un altro tempo</p>
      <div class="lv-step" data-min="${custom}">
        <button class="lv-pm" data-lavstep="-5" type="button" aria-label="Meno 5 minuti">−</button>
        <span class="lv-val"><b id="lvVal">${lvDur(custom)}</b><small id="lvEnd">finisce alle ${hm(now + custom * 60000)}</small></span>
        <button class="lv-pm" data-lavstep="5" type="button" aria-label="Più 5 minuti">+</button>
        <button class="lv-go" data-lavgo="1" type="button">${icon('check')}Avvia</button>
      </div>`}
      <p class="lv-foot">${icon('clock')}${cur && cur.author === me() ? 'Ti arriva una notifica quando finisce.' : 'Quando ha finito ti arriva una notifica.'}</p>`);
  }
  const lvDur = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} h`;
  function openOspitiSheet() {
    $('#sheet').dataset.locked = '0';
    const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    openSheet(`${sheetHead('Ho ospiti', 'data-plus="fuori"')}
      <form class="sheet-form" data-form="ospiti">
        <div class="chips">${['A cena stasera', 'Dormono qui stanotte', 'Restano il weekend', 'Per qualche giorno'].map(t => `<button class="chip" data-fill="text" data-val="${t}" type="button">${t}</button>`).join('')}</div>
        <label class="field"><span>Oppure scrivi tu</span><input class="input" name="text" maxlength="80" placeholder="Es. Mia sorella fino a domenica" autocomplete="off"></label>
        <label class="field"><span>Quando</span><input class="input" name="day" type="date" required min="${iso(new Date())}" value="${iso(new Date())}"></label>
        <p class="field-help">Lo vede tutta la casa in Oggi. Non serve rispondere.</p>
        <p class="login-err" id="ospErr" role="alert"></p>
        <button class="btn btn-block" type="submit">${icon('check')}Avvisa la casa</button>
      </form>`);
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
  function evCard(p, inPost = false) {
    {
      const [th, emo] = evtTheme(p.titolo);
      const g = p.going || {};
      const yes = IDS.filter(u => g[u] === true);
      const no = IDS.filter(u => g[u] === false);
      const mine = g[me()];
      const isToday = new Date(p.quando).toDateString() === new Date().toDateString();
      return `<article class="ev ev-${th} ${isToday ? 'is-today' : ''} ${inPost ? 'ev-in-post' : ''}">
        <div class="ev-top">
          <span class="ev-emo" aria-hidden="true">${icon(emo)}</span>
          <div class="ev-txt">
            <small class="ev-when">${whenFull(p)}</small>
            <b class="ev-title">${esc(p.titolo)}</b>
            ${p.nota ? `<small class="ev-note">${esc(p.nota)}</small>` : ''}
          </div>
          <button class="ev-cal" data-ics="${p.id}" type="button" aria-label="Aggiungi al calendario">${icon('calendario')}</button>
        </div>
        <div class="ev-bottom">
          <span class="ev-people">${yes.map(u => `<span class="ev-p yes" title="${nick(u)}">${av(u)}</span>`).join('')}
            <small>${yes.length === IDS.length ? 'Tutta la casa c\'è' : yes.length ? `${listNames(yes)} ${yes.length === 1 ? 'c\'è' : 'ci sono'}` : 'Ancora nessuno: ci sei?'}${no.length ? `<br>${listNames(no)} no` : ''}</small></span>
          <span class="ev-acts">
            <button class="ev-b ${mine === true ? 'on' : ''}" data-rsvp="${p.id}" data-v="si" type="button" aria-pressed="${mine === true}">${icon('check')}<span>Ci sono</span></button>
            <button class="ev-b ev-b-no ${mine === false ? 'on' : ''}" data-rsvp="${p.id}" data-v="no" type="button" aria-label="Non ci sono" aria-pressed="${mine === false}">${icon('x')}</button>
          </span>
        </div>
      </article>`;
    }
  }
  // ---------- "Facciamolo insieme": una cosa chiesta a tutta la casa (cucina, scale…) ----------
  // post { type: 'insieme', titolo, quando, tuttoIlGiorno }: going = chi ci sta, solvedBy = chi ha segnato fatto
  const insOpen = p => p.type === 'insieme' && !p.solvedBy && Date.now() < endOfDay(p.quando) + 2 * DAY; // se nessuno la segna, dopo due giorni sparisce dalla Home
  const insList = () => posts().filter(insOpen).sort((a, b) => a.quando - b.quando);
  function insCard(p, inPost = false) {
    const g = p.going || {}, yes = IDS.filter(u => g[u] === true), no = IDS.filter(u => g[u] === false), mine = g[me()];
    return `<article class="ev ev-casa ev-ins ${inPost ? 'ev-in-post' : ''}">
        <div class="ev-top">
          <span class="ev-emo" aria-hidden="true">${icon('spugna')}</span>
          <div class="ev-txt">
            <small class="ev-when">${p.author === me() ? 'L\'hai chiesto a tutti' : `${esc(nick(p.author))} lo chiede a tutti`} · ${whenLabel(p.quando, p.tuttoIlGiorno)}</small>
            <b class="ev-title">${esc(p.titolo)}</b>
          </div>
        </div>
        <div class="ev-bottom">
          <span class="ev-people">${yes.map(u => `<span class="ev-p yes" title="${esc(nick(u))}">${av(u)}</span>`).join('')}
            <small>${yes.length === IDS.length ? 'Ci stanno tutti' : yes.length ? `${esc(listNames(yes))} ${yes.length === 1 ? 'ci sta' : 'ci stanno'}` : 'Ancora nessuno: ci stai?'}${no.length ? `<br>${esc(listNames(no))} non ${no.length === 1 ? 'può' : 'possono'}` : ''}</small></span>
          <span class="ev-acts">
            ${mine === true ? `<button class="ev-b" data-insdone="${p.id}" type="button">${icon('check')}<span>Fatto</span></button>` : `<button class="ev-b" data-rsvp="${p.id}" data-v="si" type="button">${icon('plus')}<span>Ci sto</span></button>`}
            <button class="ev-b ev-b-no ${mine === false ? 'on' : ''}" data-rsvp="${p.id}" data-v="no" type="button" aria-label="Non posso" aria-pressed="${mine === false}">${icon('x')}</button>
          </span>
        </div>
      </article>`;
  }
  // il foglio di un evento o di una richiesta: tutto quello che c'è da sapere
  const evLive = p => !!p && (p.type === 'evento' ? endOfDay(p.quando) >= Date.now() : insOpen(p));
  const evInner = id => { const p = { id, ...state.posts[id] }; return `<div class="evs" data-id="${id}">${p.type === 'evento' ? evCard(p, true) : insCard(p, true)}${p.author === me() ? `<button class="btn-text ev-del" data-del="${id}" type="button">${icon('trash')}Elimina</button>` : ''}</div>`; };
  function openEvSheet(id) {
    const p = (state.posts || {})[id];
    if (!evLive(p)) return render();
    $('#sheet').dataset.locked = '0';
    openSheet(`${sheetHead(p.type === 'evento' ? 'Evento' : 'Facciamolo insieme')}${evInner(id)}`);
  }
  function openInsSheet() {
    $('#sheet').dataset.locked = '0';
    const at = n => ymdOf(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() + n, 12)), sab = (6 - new Date().getDay() + 7) % 7;
    const days = [['Oggi', at(0)], ['Domani', at(1)], ['Sabato', at(sab)]].filter((c, i, all) => all.findIndex(x => x[1] === c[1]) === i);
    openSheet(`${sheetHead('Chiedi a tutti', 'data-plus="proponi"')}
      <form class="sheet-form" data-form="insieme">
        <p class="g-lbl">Cosa facciamo?</p>
        <div class="chips">${['Puliamo la cucina', 'Puliamo le scale', 'Puliamo il bagno', 'Sistemiamo il salotto', 'Svuotiamo il frigo', 'Buttiamo la spazzatura'].map(t => `<button class="chip" data-fill="cosa" data-val="${t}" type="button">${t}</button>`).join('')}</div>
        <label class="field"><span>Oppure scrivi tu</span><input class="input" name="cosa" maxlength="60" placeholder="Es. Puliamo il balcone" autocomplete="off"></label>
        <p class="g-lbl">Quando?</p>
        <div class="chips">${days.map(([l, v], i) => `<button class="chip ${i ? '' : 'on'}" data-fill="day" data-val="${v}" type="button">${l}</button>`).join('')}</div>
        <div class="field-row">
          <label class="field"><span>Giorno</span><input class="input" name="day" type="date" required min="${at(0)}" value="${at(0)}"></label>
          <label class="field"><span>Ora <em>se vuoi</em></span><input class="input" name="ora" type="time"></label>
        </div>
        <p class="login-err" id="insErr" role="alert"></p>
        <button class="btn btn-block" type="submit">${icon('send')}Chiedi a tutti</button>
      </form>`);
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
    openSheet(`${newHead('evento', 'Organizza un evento', 'data-plus="proponi"')}
      <form class="evt-form wz" data-form="evento" data-step="0">
        <div class="wz-step" data-need="titolo">
          <button class="quick-cena" data-quickcena="1" type="button"><span aria-hidden="true">${icon('cena')}</span><span><b>Cena stasera?</b><small>Un tocco e la proponi a tutti</small></span>${icon('right')}</button>
          <p class="or-line"><span>oppure organizza altro</span></p>
          <p class="wz-q">Cosa si fa?</p>
          <input class="input" name="titolo" maxlength="60" placeholder="Es. Cena tutti insieme" aria-label="Cosa si fa" autocomplete="off">
          <div class="chips">${['Cena insieme', 'Serata film', 'Festa', 'Pulizia grossa', 'Partita'].map(t => `<button class="chip" data-fill="titolo" data-val="${t}" data-wznext="1" type="button">${t}</button>`).join('')}</div>
        </div>
        <div class="wz-step" data-need="giorno" hidden>
          <p class="wz-q">Quando?</p>
          <div class="chips">${dayChips.map(([l, v]) => `<button class="chip ${v === iso ? 'on' : ''}" data-fill="giorno" data-val="${v}" type="button">${l}</button>`).join('')}</div>
          <div class="field-row">
            <label class="field"><span>Giorno</span><input class="input" name="giorno" type="date" value="${iso}"></label>
            <label class="field"><span>Ora <em>se c'è</em></span><input class="input" name="ora" type="time"></label>
          </div>
          <div class="chips">${['19:30', '20:30', '21:30', '22:30'].map(t => `<button class="chip" data-fill="ora" data-val="${t}" type="button">${t}</button>`).join('')}</div>
        </div>
        <div class="wz-step" hidden>
          <p class="wz-q">Tutto giusto?</p>
          <div class="evt-prev" data-evtprev></div>
          <label class="field"><span>Una nota <em>se vuoi</em></span><input class="input" name="nota" maxlength="140" placeholder="Es. Porta il vino" autocomplete="off"></label>
        </div>
        <p class="login-err" id="evtErr" role="alert"></p>
        ${wzFoot(3, "Pubblica l'evento", 'btn-purple')}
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
  let lastTsel = null;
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
    const dotsOf = p => {
      const ts = days.flatMap(t => tasksOn(t).filter(x => x.who === p));
      if (!ts.length) return '';
      const n = ts.filter(x => state.done[x.id]).length;
      return `<span class="gw-n ${n === ts.length ? 'is-full' : ''}" title="${n} di ${ts.length} fatti">${n === ts.length ? icon('check') : ''}${n}/${ts.length}</span>`;
    };
    const rows = people.map(p => `<div class="g-who p-${p} ${p === id ? 'is-me' : ''}">${av(p)}<b>${p === id ? 'Tu' : nick(p)}</b>${dotsOf(p)}</div>${days.map((t, i) => {
      const ts = tasksOn(t).filter(x => x.who === p);
      const aw = isAway(p, t) ? ' is-away' : '';
      if (!ts.length) return `<button class="g-cell is-empty${aw} ${t === sel ? 'is-sel' : ''}" data-sel="${t}" type="button" tabindex="-1" aria-label="${nick(p)}, ${DOW_LONG[i]}: libero"><span></span></button>`;
      const x = ts[0];
      const done = ts.every(y => state.done[y.id]);
      const late = !done && !aw && t < today && t >= LAUNCH;
      const swapped = ts.some(y => y.orig !== y.who) || ts.some(y => pendingSwap(y.id));
      return `<button style="--d:${i}" class="g-cell p-${p} k-${x.kind}${aw} ${done ? 'is-done' : ''} ${late ? 'is-late' : ''} ${t === sel ? 'is-sel' : ''} ${t === today ? 'is-today' : ''}" data-sel="${t}" type="button" tabindex="-1" aria-label="${nick(p)}, ${DOW_LONG[i]}: ${ts.map(y => KINDS[y.kind].label).join(' e ')}${done ? ', fatto' : late ? ', non ancora fatto' : ''}">${icon(done ? 'check' : KINDS[x.kind].icon)}${swapped ? '<em aria-hidden="true">⇄</em>' : ''}${late ? '<u class="g-late" aria-hidden="true">!</u>' : ''}</button>`;
    }).join('')}`).join('');

    // il giorno scelto, con i tasti
    const st = tasksOn(sel);
    const si = dowOf(sel);
    const newSel = sel !== lastTsel; lastTsel = sel;
    const selTag = sel === today ? '<span class="tday-tag">Oggi</span>' : sel === today + DAY ? '<span class="tday-tag tday-soon">Domani</span>' : sel === today - DAY ? '<span class="tday-tag tday-past">Ieri</span>' : '';
    const nx = nextTaskFor(id), full = localStorage.getItem(LS_GRID) === '1';
    // i sette giorni, grandi: sotto la data c'è il tuo turno
    const strip = days.map((t, i) => {
      const my = tasksOn(t).filter(x => x.who === id), ok = my.length && my.every(x => state.done[x.id]);
      return `<button class="wk ${my.length ? 'k-' + my[0].kind + ' has' : ''} ${ok ? 'is-done' : ''} ${t === today ? 'is-today' : ''} ${t === sel ? 'is-sel' : ''}" data-sel="${t}" type="button" aria-pressed="${t === sel}" aria-label="${DOW_LONG[i]} ${dnum(t)}${my.length ? ', tocca a te: ' + my.map(x => KINDS[x.kind].label).join(' e ') : ''}"><span class="wk-d">${DOW[i].charAt(0)}</span><span class="wk-n">${dnum(t)}</span><span class="wk-i">${my.length ? icon(ok ? 'check' : KINDS[my[0].kind].icon) : ''}</span></button>`;
    }).join('');
    return `<div class="screen turni">
      ${pageHead('turni', 'Turni', myWeek, `${nx ? `<p class="tn-next">Il tuo prossimo: <b>${nx.tasks.map(x => KINDS[x.kind].label).join(' + ')}, ${nx.inDays === 0 ? 'oggi' : nx.inDays === 1 ? 'domani' : `${DOW_LONG[dowOf(nx.t)]} ${dnum(nx.t)}`}</b></p>` : ''}<div class="week-pill">
          <button class="round-btn" data-week="-1" type="button" aria-label="Settimana prima">${icon('left')}</button>
          <button class="wp-lbl" data-week="0" type="button" aria-label="Torna a questa settimana"><b>${weekName}</b><span>${weekRange(w)}</span></button>
          <button class="round-btn" data-week="1" type="button" aria-label="Settimana dopo">${icon('right')}</button>
        </div>${w !== curW ? `<button class="tw-today" data-week="0" type="button">${icon('left')}Torna a questa settimana</button>` : ''}<div class="week-strip week-tiles in-hero tn-days" role="group" aria-label="Giorni della settimana">${strip}</div>`)}
      ${lim ? netNote(`Turni aggiornati ${copyWhen()}. Per segnare “Fatto” serve la rete.`) : ''}
      <section class="tsel ${sel === today ? 'is-today' : ''} ${newSel ? 'is-new' : ''}" aria-live="polite">
        <header class="tsel-head"><small>${sel === today ? 'Oggi' : sel === today + DAY ? 'Domani' : sel === today - DAY ? 'Ieri' : sel < today ? 'Giorno passato' : 'Giorno scelto'}</small><b>${cap(DOW_LONG[si])} ${dnum(sel)} ${MONTHS_LONG[new Date(sel).getUTCMonth()]}</b><span class="tsel-n">${st.length ? `${st.filter(x => state.done[x.id]).length}/${st.length} fatti` : ''}</span></header>
        ${st.length ? st.map(x => taskHtml(x)).join('') : `<p class="tsel-free">${icon('divano')}Nessun turno: giorno libero</p>`}
      </section>
      ${faccendeHtml()}
      <div class="tn-grp">${nx && !lim ? `<button class="tw-manage tn-swap" data-new="cambio" type="button">${icon('swap')}Chiedi un cambio</button>` : ''}<button class="tw-manage tn-full" data-tgrid="1" type="button" aria-expanded="${full}">${icon('calendario')}Tutta la settimana<span class="tn-chev">${icon('right')}</span></button></div>
      ${full ? `<div class="grid" role="group" aria-label="Turni della settimana">${head}${rows}</div>
      <div class="g-legend" aria-hidden="true">${Object.values(KINDS).filter(k => !k.off).map(k => `<span>${icon(k.icon)}${k.label}</span>`).join('')}<span class="lg-done">${icon('check')}Fatto</span><span class="lg-late"><u>!</u>Non fatto</span>${IDS.some(p => days.some(t => isAway(p, t))) ? '<span class="lg-away"><i></i>Fuori casa</span>' : ''}</div>` : ''}

      <div class="tn-grp"><details class="legend-box">
        <summary>${icon('alert')}Come funziona</summary>
        <div class="legend">
          ${Object.values(KINDS).map(k => `<div class="rule">${icon(k.icon)}<p><b>${k.label}</b>${k.help}</p></div>`).join('')}
          <div class="rule">${icon('check')}<p><b>Fatto</b>Quando hai pulito premi “Fatto”. Solo chi l'ha segnato può toglierlo.</p></div>
          <div class="rule">${icon('swap')}<p><b>Cambi turno</b>Tocca “Chiedi un cambio” e scegli il turno: chi lo prende preme “Lo faccio io”.</p></div>
          <div class="rule">${icon('alert')}<p><b>Bagno saltato</b>Chi salta il bagno fa la scopa del giovedì.</p></div>
        </div>
      </details>
      ${isManager(me()) ? `<button class="tw-manage" data-menu="gestione" type="button">${icon('calendario')}Gestisci i turni<small>gestore</small></button>` : ''}</div>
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
    const txt = `<span class="miss-body"><b>${esc(m.item)}${plus ? `<span class="plus1">+${plus}</span>` : ''}</b><small>${m.solvedBy ? `preso da ${m.solvedBy === me() ? 'te' : nick(m.solvedBy)} · ${ago(m.solvedAt)}` : `${nick(m.author)} · ${ago(m.at)}`}</small></span>`;
    // in lista: si tocca la riga e la cosa è presa
    if (!m.solvedBy) return `<div class="miss">
      <button class="miss-tap" data-solve="${m.id}" type="button" aria-label="Segna preso: ${esc(m.item)}"><span class="miss-box" aria-hidden="true">${icon('check')}</span><span class="miss-ic">${icon(iconFor(m.item))}</span>${txt}</button>
      ${m.author === me() ? `<button class="del" data-delmiss="${m.id}" type="button" aria-label="Togli ${esc(m.item)}">${icon('trash')}</button>` : ''}
    </div>`;
    return `<div class="miss is-solved"><span class="miss-ic">${icon(iconFor(m.item))}</span>${txt}
      ${m.solvedBy === me() || m.markedBy === me() ? `<button class="mini-btn" data-unsolve="${m.id}" type="button">Annulla</button>` : ''}
    </div>`;
  }
  // quello che ho appena preso: se voglio, ci metto il prezzo
  const tookList = () => justTook.map(id => ({ id, ...(state.posts || {})[id] })).filter(p => p.item && p.solvedBy === me());
  function tookHtml() {
    const l = tookList();
    return l.length ? `<section class="took"><span class="now-t"><b>${l.length === 1 ? 'Preso!' : `Prese ${l.length} cose!`} Dividi la spesa?</b><small>${l.map(p => esc(p.item)).join(', ')}</small></span><button class="now-act" data-pay="took" type="button">Metti il prezzo</button><button class="x-btn live-x" data-tookx="1" type="button" aria-label="No, grazie">${icon('x')}</button></section>` : '';
  }
  function takeItems(ids) {
    ids = ids.filter(id => (state.posts || {})[id] && !state.posts[id].solvedBy);
    if (!ids.length) return render();
    const names = ids.map(id => state.posts[id].item);
    justTook = [...new Set([...justTook, ...ids])];
    if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) {}
    ids.forEach(id => setPath(`posts/${id}/solvedBy`, me()).then(() => setPath(`posts/${id}/solvedAt`, Date.now())).catch(() => { justTook = justTook.filter(x => x !== id); render(); }));
    toast(names.length === 1 ? `Preso: ${names[0].toLowerCase()}` : `Prese ${names.length} cose`, 'check', 'ok', () => {
      justTook = justTook.filter(x => !ids.includes(x));
      ids.forEach(id => setPath(`posts/${id}/solvedAt`, null).then(() => setPath(`posts/${id}/solvedBy`, null)).catch(() => {}));
      toast('Di nuovo da comprare', 'cart');
    });
  }
  // quanto devo e quanto mi devono, in tutto
  function sumConti() {
    const v = Object.values(balances()).filter(x => Math.abs(x) >= 1);
    return { devi: -v.filter(x => x < 0).reduce((a, x) => a + x, 0), avere: v.filter(x => x > 0).reduce((a, x) => a + x, 0) };
  }
  // il tasto della Spesa: prima chiede cosa è successo
  function openSpAdd() {
    $('#sheet').dataset.locked = '0';
    const n = openMisses().length;
    openSheet(`${sheetHead('Cosa vuoi fare?')}<div class="two">
      <button class="two-b two-no" data-spadd="manca" type="button"><span class="nb-ic">${icon('cart')}</span><b>È da comprare</b><small>Lo metto in lista e avviso gli altri</small></button>
      <button class="two-b two-si" data-spadd="preso" type="button"><span class="nb-ic">${icon('check')}</span><b>L'ho comprato</b><small>${n ? 'Lo tolgo dalla lista e divido la spesa' : 'Scrivo quanto ho speso e si divide'}</small></button></div>`);
  }
  // l'ho comprato: quali cose della lista, poi il prezzo se voglio
  function openBought() {
    const open = openMisses();
    if (!open.length) return openPaySheet();
    $('#sheet').dataset.locked = '0';
    openSheet(`${sheetHead('Cosa hai comprato?', 'data-spadd="1"')}
      <form class="sheet-form" data-form="bought">
        <div class="bo-list">${open.map(m => `<label class="bo-it"><input type="checkbox" name="it" value="${m.id}"><span class="miss-box">${icon('check')}</span><span class="bo-ic">${icon(iconFor(m.item))}</span><b>${esc(m.item)}</b></label>`).join('')}</div>
        <button class="btn btn-block" type="submit" value="prezzo"><span id="boTxt">Altro, non in lista</span>${icon('right')}</button>
        <button class="btn-text bo-only" type="submit" value="solo" hidden>Segna preso, senza prezzo</button>
      </form>`);
  }
  document.addEventListener('change', e => {
    const f = e.target.closest?.('[data-form="bought"]');
    if (!f) return;
    const n = f.querySelectorAll('[name="it"]:checked').length;
    $('#boTxt').textContent = n ? 'Metti il prezzo' : 'Altro, non in lista';
    f.querySelector('.bo-only').hidden = !n;
  });
  function renderSpesa() {
    const open = openMisses(), sum = sumConti();
    const tab = (k, ic, l, sub) => `<button class="sp-tab ${spTab === k ? 'on' : ''}" data-sptab="${k}" type="button" role="tab" aria-selected="${spTab === k}"><span class="spt-ic">${icon(ic)}</span><span class="spt-t"><b>${l}</b><small>${sub}</small></span></button>`;
    const head = pageHead('spesa', 'Spesa', '', `<div class="sp-tabs" role="tablist">${tab('lista', 'cart', 'Lista', open.length ? `${open.length} da comprare` : 'Non manca nulla')}${tab('conti', 'grafico', 'Conti', sum.devi ? `Devi ${euro(sum.devi)}` : sum.avere ? `Ti devono ${euro(sum.avere)}` : 'Siete pari')}</div>`);
    if (spTab === 'conti') return `<div class="screen spesa">${head}${contiHtml()}</div>`;
    const solved = posts().filter(p => p.type === 'manca' && p.solvedBy && Date.now() - (p.solvedAt || p.at) < 3 * DAY).sort((a, b) => (b.solvedAt || 0) - (a.solvedAt || 0)).slice(0, 6);
    return `<div class="screen spesa">
      ${head}
      ${liveHtml()}
      ${open.length ? `<div class="notepad"><h2 class="notepad-title">Da comprare${open.length > 1 ? `<button class="np-all" data-solve="*" type="button">${icon('check')}Ho preso tutto</button>` : ''}</h2>${open.map(missHtml).join('')}</div>` : `<div class="card empty">${icon('check', 'ic-xl')}<p>Non manca niente. Siete degli adulti responsabili.</p></div>`}
      ${tookHtml()}
      ${liveSuper().some(p => p.author === me()) ? '' : `<button class="sp-super" data-super="1" type="button">${icon('cart')}Sono al supermercato</button>`}
      ${solved.length ? `<section class="sp-card solved-card"><p class="sp-kick">Comprati di recente</p><div class="solved-list">${solved.map(missHtml).join('')}</div></section>` : ''}
    </div>`;
  }

  // un movimento dei Conti: chi, cosa, quanto e, se c'è, lo scontrino
  function payRow(x) {
    const d = new Date(x.at), saldo = x.type === 'saldo';
    return `<div class="st-row">${av(saldo ? x.from : x.by)}
      <span class="now-t"><b>${saldo ? (x.from === me() ? `Hai pagato ${esc(nick(x.to))}` : `${esc(nick(x.from))} ti ha pagato`) : esc(x.what || 'Spesa')}</b><small>${d.getDate()} ${MONTHS[d.getMonth()]}${saldo ? ' · rimborso' : ` · ${x.by === me() ? 'pagato da te' : `pagato da ${esc(nick(x.by))}`}`}</small></span>
      ${x.foto ? `<button class="st-ph" data-scontrino="${esc(x.foto)}" type="button" aria-label="Guarda lo scontrino">${icon('doc')}</button>` : ''}<b class="st-eur">${euro(x.amount)}</b>${x.by === me() || x.addedBy === me() ? `<button class="link-del" data-delpay="${x.pid}" type="button" aria-label="Togli">${icon('x')}</button>` : ''}</div>`;
  }
  // "Ho pagato io": chi compra scrive quanto ha speso, si divide per 4
  function contiHtml() {
    const rows = Object.entries(balances()).filter(([, v]) => Math.abs(v) >= 1);
    const recent = Object.entries(state.pays || {}).map(([pid, x]) => ({ pid, ...x })).filter(x => x.type !== 'saldo' || x.from === me() || x.to === me()).sort((a, b) => b.at - a.at).slice(0, 3);
    const sum = sumConti();
    return `<div class="co-sum">
      <span class="${sum.devi ? 'co-no' : ''}"><small>Devi</small><b>${euro(sum.devi)}</b></span>
      <span class="${sum.avere ? 'co-si' : ''}"><small>Ti devono</small><b>${euro(sum.avere)}</b></span></div>
    <section class="conti">
      <div class="conti-head"><span class="sp-ttl"><b>${rows.length ? 'Chi deve a chi' : 'Tutto a posto'}</b></span></div>
      ${rows.length ? rows.map(([p, v]) => `<div class="conti-row ${v > 0 ? 'is-plus' : 'is-minus'}">${av(p)}
          <span class="conti-txt">${v > 0 ? `<b>${nick(p)}</b> ti deve <b class="eur">${euro(v)}</b>` : `Devi <b class="eur">${euro(-v)}</b> a <b>${nick(p)}</b>`}</span>
          <button class="act" data-settle="${p}" type="button"><span>${v > 0 ? 'Mi ha pagato' : 'Pagato'}</span></button>
        </div>`).join('') : `<p class="conti-ok">${icon('check')}Siete pari</p>`}
    </section>
    ${bolletteHtml()}
    ${recent.length ? `<section class="conti"><div class="conti-head"><span class="sp-ttl"><b>Ultimi movimenti</b></span></div>${recent.map(payRow).join('')}<button class="btn-text st-all" data-storico="1" type="button">Vedi tutti${icon('right')}</button></section>` : ''}`;
  }
  // tutti i movimenti, mese per mese (i rimborsi tra due persone li vedono solo loro)
  function storicoInner() {
    const mesi = [];
    Object.entries(state.pays || {}).map(([pid, x]) => ({ pid, ...x })).filter(x => x.amount > 0 && (x.type !== 'saldo' || x.from === me() || x.to === me())).sort((a, b) => b.at - a.at).forEach(x => {
      const d = new Date(x.at), k = `${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
      let m = mesi.find(y => y.k === k);
      if (!m) mesi.push(m = { k, list: [], tot: 0, mia: 0 });
      m.list.push(x);
      if (x.type === 'saldo' || x.type === 'per') return;
      const tra = Array.isArray(x.tra) && x.tra.length ? x.tra : Object.keys(DEFAULT_PEOPLE);
      m.tot += x.amount;
      if (tra.includes(me())) m.mia += x.amount / tra.length;
    });
    return `<div class="sto">${mesi.map(m => `<section class="st-month"><div class="st-head"><b>${cap(m.k)}</b><span><b>${euro(m.tot)}</b><small>la tua parte ${euro(m.mia)}</small></span></div>${m.list.map(payRow).join('')}</section>`).join('') || '<p class="conti-ok">Ancora nessun movimento</p>'}
      ${mesi.length ? '<p class="g-hint">Il totale conta le spese divise in casa, non i rimborsi e le cose prese per una persona sola.</p>' : ''}</div>`;
  }
  function openStorico() { $('#sheet').dataset.locked = '0'; openSheet(`${sheetHead('Storico dei conti')}${storicoInner()}`); }
  // ---------- fogli a passi: una domanda per schermata ----------
  // <form class="wz"> con dentro .wz-step (data-need = cosa serve per andare avanti) e wzFoot()
  function wzFoot(n, goLabel, goCls = '') {
    return `<div class="wz-foot">
      <div class="wz-prog" aria-hidden="true">${Array.from({ length: n }, (_, k) => `<i class="${k === 0 ? 'on' : ''}"></i>`).join('')}<span class="wz-n">1 di ${n}</span></div>
      <p class="login-err wz-err" role="alert"></p>
      <div class="wz-btns">
        <button class="wz-back" data-wz="prev" type="button" aria-label="Indietro" hidden>${icon('left')}</button>
        <button class="btn btn-block wz-next" data-wz="next" type="button"><span>Avanti</span>${icon('right')}</button>
        <button class="btn btn-block wz-go ${goCls}" type="submit" hidden>${icon('check')}<span data-wzgo>${goLabel}</span></button>
      </div>
    </div>`;
  }
  function wzCheck(f, step) {
    const need = step.dataset.need;
    if (need === 'turno' && !f.querySelector('input[name="turno"]:checked')) return 'Tocca il turno da cambiare';
    if (need === 'titolo' && !f.titolo.value.trim()) return 'Scrivi cosa si fa, o tocca un\'idea';
    if (need === 'giorno') {
      const [y, mo, da] = (f.giorno.value || '').split('-').map(Number);
      if (!y) return 'Scegli il giorno';
      if (endOfDay(new Date(y, mo - 1, da, 12).getTime()) < Date.now()) return 'Questo giorno è già passato';
    }
    return '';
  }
  function wzGo(f, to) {
    const steps = [...f.querySelectorAll('.wz-step')];
    const cur = Number(f.dataset.step || 0);
    to = Math.max(0, Math.min(steps.length - 1, to));
    if (to > cur) {
      const err = wzCheck(f, steps[cur]);
      f.querySelector('.wz-err').textContent = err;
      if (err) { steps[cur].classList.remove('wz-shake'); void steps[cur].offsetWidth; steps[cur].classList.add('wz-shake'); return; }
    }
    f.querySelector('.wz-err').textContent = '';
    f.dataset.step = to;
    steps.forEach((st, k) => { st.hidden = k !== to; st.classList.toggle('wz-in-r', k === to && to > cur); st.classList.toggle('wz-in-l', k === to && to < cur); });
    f.querySelectorAll('.wz-prog i').forEach((d, k) => { d.classList.toggle('on', k <= to); });
    f.querySelector('.wz-n').textContent = `${to + 1} di ${steps.length}`;
    const last = to === steps.length - 1;
    f.querySelector('.wz-back').hidden = to === 0;
    f.querySelector('.wz-next').hidden = last;
    f.querySelector('.wz-go').hidden = !last;
    f.dispatchEvent(new CustomEvent('wzstep', { bubbles: true }));
    const first = steps[to].querySelector('input:not([type=radio]):not([type=checkbox]), textarea');
    if (first && !first.value && first.type !== 'date') setTimeout(() => first.focus({ preventScroll: true }), 220);
    else if (document.activeElement && f.contains(document.activeElement)) document.activeElement.blur();
  }
  document.addEventListener('wzstep', e => {
    const f = e.target;
    if (f.dataset.form !== 'evento') return;
    const box = f.querySelector('[data-evtprev]');
    const [y, mo, da] = (f.giorno.value || '').split('-').map(Number);
    if (!y || !box) return;
    const [hh, mm] = f.ora.value ? f.ora.value.split(':').map(Number) : [20, 0];
    const t = new Date(y, mo - 1, da, hh, mm).getTime();
    box.innerHTML = `<span class="ep-ic">${icon('festa')}</span><span><b>${esc(f.titolo.value.trim())}</b><small>${esc(whenFull({ quando: t, tuttoIlGiorno: !f.ora.value }))}</small></span>`;
  });
  // ids: le cose appena prese dalla lista (se ci sono)
  let payFoto = null; // la foto dello scontrino da allegare (o la sua preparazione)
  const payIn = document.createElement('input');
  payIn.type = 'file'; payIn.accept = 'image/*'; payIn.hidden = true;
  document.body.appendChild(payIn);
  payIn.addEventListener('change', () => {
    const file = payIn.files[0];
    payIn.value = '';
    if (!file) return;
    const job = payFoto = shrinkDoc(file);
    drawPayFoto();
    job.then(data => { if (payFoto === job) { payFoto = data; drawPayFoto(); } }).catch(() => { if (payFoto === job) { payFoto = null; drawPayFoto(); toast('Questa foto non riesco ad aprirla', 'alert', 'err'); } });
  });
  function drawPayFoto() {
    const box = $('#payPh');
    if (!box) return;
    box.innerHTML = !payFoto ? `<button class="pay-add" data-payfoto="add" type="button">${icon('camera')}<span>Allega lo scontrino <em>se vuoi</em></span></button>`
      : `<div class="pay-has">${typeof payFoto === 'string' ? `<img src="${payFoto}" alt="Scontrino">` : `<span class="pay-wait">${icon('camera')}</span>`}<b>${typeof payFoto === 'string' ? 'Scontrino allegato' : 'Preparo la foto…'}</b><button class="x-btn live-x" data-payfoto="del" type="button" aria-label="Togli la foto">${icon('x')}</button></div>`;
  }
  function openPaySheet(ids = []) {
    $('#sheet').dataset.locked = '0';
    payFoto = null;
    const names = ids.map(id => state.posts[id].item);
    openSheet(`${sheetHead(ids.length ? 'Quanto è costato?' : 'Ho pagato io')}
      <form class="sheet-form" data-form="pay" data-ids="${ids.join(',')}">
        <label class="field"><span>Quanto</span><input class="input input-eur" name="amount" inputmode="decimal" autocomplete="off" placeholder="0,00 €"></label>
        <label class="field"><span>Per cosa</span><input class="input" name="what" maxlength="40" value="${esc(names.join(', ').slice(0, 40))}" placeholder="Es. Detersivi" autocomplete="off"></label>
        <p class="g-lbl">Chi ha pagato?</p>
        <div class="gsr-opts pk">${[me(), ...IDS.filter(p => p !== me())].map(p => `<label class="gsr-o"><input type="radio" name="chi" value="${p}" ${p === me() ? 'checked' : ''}><span>${p === me() ? 'Io' : esc(nick(p))}</span></label>`).join('')}</div>
        <div id="payPh"></div>
        <p class="bp-each" id="payEach" aria-live="polite">Si divide per ${IDS.length}</p>
        <p class="login-err" id="payErr" role="alert"></p>
        <button class="btn btn-block" type="submit">${icon('check')}Salva</button>
      </form>`);
    drawPayFoto();
    setTimeout(() => $('#sheet [name="amount"]')?.focus(), 350);
  }
  document.addEventListener('input', e => {
    const f = e.target.closest?.('[data-form="pay"]');
    if (!f) return;
    const c = parseCents(f.amount.value);
    $('#payErr').textContent = '';
    $('#payEach').innerHTML = c > 0 ? `<b>${euro(c / IDS.length)}</b> a testa` : `Si divide per ${IDS.length}`;
  });
  // lo scontrino si scarica solo quando lo si apre
  async function openScontrino(id) {
    if (!photoCache[id] || photoCache[id] === 'x') {
      toast('Apro lo scontrino…', 'camera', 'info');
      try { photoCache[id] = (db ? (await db.ref(`foto/${id}/data`).once('value')).val() : (state.foto || {})[id]?.data) || 'x'; } catch (e) { photoCache[id] = 'x'; }
    }
    if (photoCache[id] === 'x') return toast('Questa foto non c\'è più', 'alert', 'err');
    openPhoto(id);
  }
  // ---------- Sono al super: dove sei? ----------
  function openSuperSheet() {
    $('#sheet').dataset.locked = '0';
    let last = '';
    try { last = localStorage.getItem('casaDemk.lastShop') || ''; } catch (e) {}
    const list = openMisses().map(x => x.item).filter(Boolean);
    const known = SHOPS.some(([n]) => n === last);
    openSheet(`${sheetHead('Sono al super')}
      <div class="lv-hero sh-hero"><span class="lv-drum">${icon('cart')}</span>
        <div class="lv-txt"><small>Avvisi la casa</small><b>Dove sei?</b><span>Gli altri ricevono una notifica e possono chiederti qualcosa.</span></div></div>
      ${list.length ? `<div class="sh-list"><p class="sp-kick">${list.length === 1 ? 'Già in lista: 1 cosa' : `Già in lista: ${list.length} cose`}</p>
        <div class="sh-items">${list.slice(0, 6).map(t => `<span class="sh-item">${esc(t)}</span>`).join('')}${list.length > 6 ? `<span class="sh-item sh-more">+${list.length - 6}</span>` : ''}</div></div>` : ''}
      <p class="sp-kick sh-kick">Scegli il supermercato</p>
      <div class="sh-grid">${SHOPS.map(([n, k], i) => `<button class="sh-opt sh-${k}" data-superat="${n}" type="button" style="--i:${i}"><span class="sh-ic">${icon('cart')}</span><b>${n}</b>${n === last ? '<em class="sh-last">Ultima volta</em>' : ''}</button>`).join('')}</div>
      <form class="sheet-form sh-other" data-form="superat">
        <p class="sp-kick">Oppure scrivilo</p>
        ${last && !known ? `<button class="sh-again" data-superat="${esc(last)}" type="button">${icon('cart')}<span>Di nuovo <b>${esc(last)}</b></span>${icon('right')}</button>` : ''}
        <div class="sh-row"><input class="input" name="shop" maxlength="24" placeholder="Es. Esselunga, mercato…" autocomplete="off"><button class="btn" type="submit">${icon('send')}Vai</button></div>
      </form>`);
  }
  function startSuper(shop) {
    closeSheet();
    try { if (String(shop || '').trim()) localStorage.setItem('casaDemk.lastShop', String(shop).trim().slice(0, 24)); } catch (e) {}
    setPath(`posts/${uid()}`, { type: 'super', author: me(), at: Date.now(), shop: String(shop || '').trim().slice(0, 24) })
      .then(() => toast('Ho avvisato la casa', 'cart')).catch(() => {});
    go('spesa');
  }
  function openAskSheet(pid) {
    const p = state.posts[pid];
    if (!p) return;
    $('#sheet').dataset.locked = '0';
    const open = openMisses().map(x => x.item).filter(Boolean).slice(0, 6);
    openSheet(`${sheetHead(`Chiedi a ${esc(nick(p.author))}`)}
      <form class="sheet-form" data-form="ask" data-pid="${pid}">
        <label class="field"><span>Cosa ti serve?</span><input class="input" name="text" maxlength="40" placeholder="Es. Latte, uova…" autocomplete="off" required></label>
        ${open.length ? `<div class="chips">${open.map(t => `<button class="chip" data-fill="text" data-val="${esc(t)}" type="button">${esc(t)}</button>`).join('')}</div>` : ''}
        <p class="sp-kick">Aggiungi un messaggio</p>
        <div class="chips ask-opts">${Object.entries(ASK_OPTS).map(([k, [l]]) => `<button class="chip ask-${k}" data-askopt="${k}" type="button" aria-pressed="false">${l}</button>`).join('')}</div>
        <p class="login-err" id="askErr" role="alert"></p>
        <button class="btn btn-block" type="submit">${icon('send')}Chiedi a ${esc(nick(p.author))}</button>
      </form>`);
    setTimeout(() => $('#sheet [name="text"]')?.focus(), 350);
  }
  function openGotSheet(pid, cid) {
    const p = state.posts[pid], a = p && p.comments && p.comments[cid];
    if (!a) return;
    $('#sheet').dataset.locked = '0';
    openSheet(`${sheetHead(`Preso: ${esc(a.text || '')}`)}
      <form class="sheet-form" data-form="got" data-pid="${pid}" data-c="${cid}">
        <label class="field"><span>Quanto l'hai pagato?</span><input class="input input-eur" name="amount" inputmode="decimal" autocomplete="off" placeholder="0,00 €" required></label>
        <p class="field-help">${esc(nick(a.author))} riceve un avviso e te lo ritrovi nei Conti di casa.</p>
        <p class="login-err" id="gotErr" role="alert"></p>
        <button class="btn btn-block" type="submit">${icon('check')}Fatto, avvisa ${esc(nick(a.author))}</button>
      </form>`);
    setTimeout(() => $('#sheet [name="amount"]')?.focus(), 350);
  }
  // Chi ha già scelto la sua password ha il segno PASS_OK sull'account Firebase: vale su tutti i suoi telefoni
  const PASS_OK = 'pw-ok';
  let passAsked = false;
  const needPass = () => FB_ON && ready && !!(fbAuth && fbAuth.currentUser) && fbAuth.currentUser.displayName !== PASS_OK;
  function openPassSheet(first) {
    $('#sheet').dataset.locked = '0';
    const fld = (name, label, ac) => `<label class="field"><span>${label}</span><input class="input" name="${name}" type="password" maxlength="20" required autocomplete="${ac}" autocapitalize="off" spellcheck="false"></label>`;
    openSheet(`${sheetHead(first ? 'Scegli la tua password' : 'Cambia password')}
      ${first ? '<p class="field-help" style="text-align:left">Scegline una che conosci solo tu, così nessun altro entra al posto tuo.</p>' : ''}
      <form class="sheet-form" data-form="pass" action="#" method="post">
        <input class="sr-only" type="email" name="username" autocomplete="username" value="${emailOf(me())}" readonly tabindex="-1" aria-hidden="true">
        ${fld('old', 'Password di adesso', 'current-password')}
        ${fld('pw1', 'Password nuova', 'new-password')}
        ${fld('pw2', 'Ripeti la nuova', 'new-password')}
        <p class="field-help" style="text-align:left">Da 8 a 20 caratteri, solo tua. Gli altri telefoni dove sei entrato te la richiederanno.</p>
        <p class="login-err" id="passErr" role="alert"></p>
        <button class="btn btn-block" type="submit">${icon('check')}${first ? 'Salva la mia password' : 'Cambia password'}</button>
        ${first ? '<button class="btn-text" data-close type="button">Più tardi</button>' : ''}
      </form>`);
  }
  async function changePass(f) {
    const err = $('#passErr'), btn = f.querySelector('[type="submit"]');
    const old = f.old.value.trim(), p1 = f.pw1.value.trim(), p2 = f.pw2.value.trim();
    const user = fbAuth && fbAuth.currentUser;
    err.textContent = '';
    if (!user) { err.textContent = 'Un attimo, mi sto collegando…'; return; }
    if (p1.length < 8) { err.textContent = 'La nuova deve avere almeno 8 caratteri'; return; }
    if (p1 !== p2) { err.textContent = 'Le due password nuove sono diverse'; return; }
    if (p1 === old) { err.textContent = 'La nuova è uguale a quella di adesso'; return; }
    btn.disabled = true;
    try {
      await user.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(user.email, old));
      await user.updatePassword(p1);
      await user.updateProfile({ displayName: PASS_OK }).catch(() => {});
      if (f.isConnected) closeSheet();
      toast('Password cambiata', 'lock', 'ok');
    } catch (e) {
      btn.disabled = false;
      const c = (e && e.code) || '';
      err.textContent = /wrong-password|invalid-credential|invalid-login/.test(c) ? 'La password di adesso non è giusta'
        : c === 'auth/too-many-requests' ? 'Troppi tentativi: riprova tra qualche minuto'
        : c === 'auth/network-request-failed' ? 'Niente connessione, riprova'
        : /weak-password|password-does-not-meet/.test(c) ? 'Password troppo debole' : 'Non sono riuscito a cambiarla, riprova';
    }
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
          <label class="field"><span>Dal</span><input class="input" name="from" type="date" required min="${iso(a && a.to >= t ? Math.min(a.from, t) : t)}" value="${iso(a && a.to >= t ? a.from : t + DAY)}"></label>
          <label class="field"><span>Al</span><input class="input" name="to" type="date" required min="${iso(t)}" value="${iso(a && a.to >= t ? a.to : t + 2 * DAY)}"></label>
        </div>
        <label class="check-row"><input type="checkbox" name="swap" checked><span>Chiedi un cambio per i miei turni</span></label>
        <p class="login-err" id="awayErr" role="alert"></p>
        <button class="btn btn-block" type="submit">${icon('check')}Salva</button>
        ${a && a.to >= t ? `<button class="btn-text" data-awayclear="1" type="button">Non vado più / sono tornato</button>` : ''}
      </form>`);
  }

  // ---------- Bacheca ----------
  // reazioni: emoji vere; le vecchie (up, cuore…) si leggono ancora
  const EMO_OLD = { up: '👍', cuore: '❤️', ride: '😂', bleah: '🤢' };
  const emo = v => EMO_OLD[v] || v;
  const QUICK = ['👍', '❤️', '😂', '😮'];
  const EMO_ALL = ['👍', '❤️', '😂', '😮', '😢', '😡', '🙏', '👏', '🔥', '🎉', '💪', '🤢', '🙄', '😴', '🤔', '😅', '😍', '🥳', '💯', '👀', '🧹', '🧽', '🍕', '🍺'];
  // prima emoji di un testo (anche composte, tipo 👍🏽 o 👨‍🍳)
  function firstEmoji(t) {
    const parts = 'Segmenter' in Intl ? [...new Intl.Segmenter('it', { granularity: 'grapheme' }).segment(t || '')].map(x => x.segment) : [...(t || '')];
    return parts.find(g => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(g)) || '';
  }
  // in Bacheca un evento è una riga: si apre toccandola
  // evento o cosa da fare insieme: riquadro colorato, si risponde da qui
  function evRow(p) {
    const ins = p.type === 'insieme', g = p.going || {}, y = IDS.filter(u => g[u] === true), m = g[me()];
    return `<div class="pb ${ins ? 'pb-t' : 'pb-o'}">
      <button class="pb-top" data-evopen="${p.id}" type="button"><span class="pb-ic">${icon(ins ? 'spugna' : evtTheme(p.titolo)[1])}</span><span class="pb-t"><b>${esc(p.titolo)}</b><small>${cap(whenLabel(p.quando, p.tuttoIlGiorno))}</small></span>${icon('right')}</button>
      <div class="pb-who">${y.length ? `<span class="pb-avs">${y.map(u => av(u, 'av-xs')).join('')}</span>` : ''}<small>${!y.length ? 'Ancora nessuno' : y.length === IDS.length ? 'Ci siete tutti!' : `${y.length} su ${IDS.length}`}</small>${m !== undefined ? `<em>${icon(m ? 'check' : 'x')}${m ? (ins ? 'Ci stai' : 'Ci sei') : 'Non puoi'}</em>` : ''}</div>
      ${m === undefined ? `<div class="pb-btns"><button class="pb-b" data-rsvp="${p.id}" data-v="si" type="button">${ins ? 'Ci sto' : 'Ci sono'}</button><button class="pb-b pb-no" data-rsvp="${p.id}" data-v="no" type="button">Non posso</button></div>` : ''}
    </div>`;
  }
  function postHtml(p) {
    const mine = p.author === me();
    let body, kind = '';
    if (p.type === 'manca') {
      kind = p.solvedBy ? 'is-done' : 'is-miss';
      body = `<div class="post-tag">${icon(iconFor(p.item))}Manca ${esc(p.item).toLowerCase()}</div>
        ${p.solvedBy ? `<p class="task-note">Preso da ${nick(p.solvedBy)}</p>` : ''}`;
    } else if (p.type === 'evento') {
      const past = endOfDay(p.quando) < Date.now();
      kind = past ? 'is-past' : '';
      if (!past) body = evRow(p);
      else body = `<div class="post-tag">${icon('calendario')}Evento passato</div>
        <p class="post-text"><b>${esc(p.titolo)}</b><br><span class="evt-when">${past ? cap(whenLabel(p.quando, p.tuttoIlGiorno)) : whenFull(p)}</span></p>
        ${p.nota ? `<p class="task-note">${esc(p.nota)}</p>` : ''}
        ${goingHtml(p)}`;
    } else if (p.type === 'insieme') {
      kind = p.solvedBy ? 'is-done' : '';
      const yes = IDS.filter(u => (p.going || {})[u] === true);
      body = insOpen(p) ? evRow(p) : `<div class="post-tag">${icon(p.solvedBy ? 'check' : 'clock')}${p.solvedBy ? 'Fatto insieme' : 'Richiesta passata'}</div>
        <p class="post-text"><b>${esc(p.titolo)}</b></p>${yes.length ? goingHtml(p) : ''}${p.solvedBy === me() ? `<button class="link-btn" data-insundo="${p.id}" type="button">Non è ancora fatto</button>` : ''}`;
    } else if (p.type === 'sondaggio') {
      kind = 'is-poll';
      const votes = p.votes || {};
      const voters = Object.keys(votes).filter(u => PEOPLE[u]);
      const mineV = votes[me()];
      const opts = Array.isArray(p.opzioni) ? p.opzioni : Object.values(p.opzioni || {});
      const counts = opts.map((_, k) => voters.filter(u => votes[u] === k).length);
      const max = Math.max(0, ...counts);
      body = `<div class="post-tag">${icon('grafico')}Sondaggio</div>
        <p class="post-text"><b>${richText(p.domanda)}</b></p>
        <div class="poll">${opts.map((o, k) => {
          const n = counts[k], pct = voters.length ? Math.round(n / voters.length * 100) : 0;
          return `<button class="poll-o ${mineV === k ? 'is-mine' : ''} ${n && n === max ? 'is-top' : ''}" data-vote="${p.id}" data-o="${k}" type="button" aria-pressed="${mineV === k}">
            <i style="width:${mineV === undefined && p.author !== me() ? 0 : pct}%"></i>
            <span class="po-t">${mineV === k ? icon('check') : ''}${esc(o)}</span>
            <span class="po-who">${voters.filter(u => votes[u] === k).map(u => av(u, 'av-xs')).join('')}${mineV !== undefined || p.author === me() ? `<b>${pct}%</b>` : ''}</span>
          </button>`;
        }).join('')}</div>
        <p class="poll-foot">${voters.length === IDS.length ? 'Hanno votato tutti' : voters.length ? `${voters.length} su ${IDS.length} hanno votato` : 'Ancora nessun voto'}${mineV === undefined ? ' · tocca per votare' : ' · puoi cambiare il voto'}</p>`;
    } else if (p.type === 'cambio') {
      kind = p.acceptedBy ? 'is-done' : 'is-swap';
      const can = !p.acceptedBy && !mine && (!p.to || p.to === me()) && !((findTask(p.taskId) || {}).t < todayUtc());
      body = `<div class="pb ${p.acceptedBy ? 'pb-g' : 'pb-s'}">
        <div class="pb-top"><span class="pb-ic">${icon(p.acceptedBy ? 'check' : 'swap')}</span><span class="pb-t"><b>${esc(p.kindLabel)}, ${esc(p.dayLabel)}</b><small>${p.acceptedBy ? (p.acceptedBy === me() ? 'Lo fai tu' : `Lo fa ${esc(nick(p.acceptedBy))}`) : p.to ? `Chiede a ${p.to === me() ? 'te' : esc(nick(p.to))}` : 'Chi lo fa al posto mio?'}</small></span></div>
        ${p.nota ? `<p class="pb-nota">“${esc(p.nota)}”</p>` : ''}
        ${can ? `<div class="pb-btns"><button class="pb-b" data-accept="${p.id}" type="button">Lo faccio io</button></div>` : ''}
        ${p.acceptedBy === me() && canGiveBack(findTask(p.taskId)) ? `<div class="pb-btns"><button class="pb-b pb-no" data-giveback="${p.taskId}" type="button">Non posso più</button></div>` : !p.acceptedBy && mine && p.to ? `<div class="pb-btns"><button class="pb-b pb-no" data-swapall="${p.id}" type="button">Chiedi a tutti</button></div>` : ''}
      </div>`;
    } else {
      body = `${p.text ? `<p class="post-text ${openTexts.has(p.id) ? '' : 'clamp'} ${!p.foto && p.text.length <= 70 && !p.text.includes('\n') ? 'big' : ''}" data-tid="${p.id}">${richText(p.text)}</p>` : ''}${p.foto ? photoHtml(p.foto, p.at) : ''}`;
    }
    const reacts = p.reacts || {};
    let extra = '';
    if (p.type === 'manca' && !p.solvedBy) extra = `<button class="btn btn-sm" data-solve="${p.id}" type="button">${icon('cart')}Preso</button>`;
    const comments = Object.entries(p.comments || {}).map(([cid, c]) => ({ cid, ...c })).filter(c => PEOPLE[c.author]).sort((a, b) => a.at - b.at);
    const open = openReplies.has(p.id);
    const shown = open ? comments : comments.slice(-2);
    const replies = `<div class="replies">
        ${!open && comments.length > 2 ? `<button class="link-btn more-replies" data-replies="${p.id}" type="button">Vedi le altre ${comments.length - 2}</button>` : ''}
        ${shown.map(c => `<div class="reply ${justReplied === c.cid ? 'is-new' : ''}">${av(c.author, 'av-xs')}<p><b>${nick(c.author)}</b> ${richText(c.text)}<small>${ago(c.at)}</small></p>${c.author === me() ? `<button class="reply-del" data-delreply="${p.id}" data-c="${c.cid}" type="button" aria-label="Elimina risposta">${icon('x')}</button>` : ''}</div>`).join('')}
        ${open ? `<form class="reply-form" data-form="reply" data-id="${p.id}">${av(me(), 'av-xs')}<input class="input" name="reply" maxlength="300" placeholder="Rispondi…" aria-label="Rispondi a ${nick(p.author)}" autocomplete="off"><button class="send-btn" type="submit" aria-label="Invia">${icon('send')}</button></form>` : comments.length ? `<button class="rp-ask" data-replies="${p.id}" type="button">${av(me(), 'av-xs')}<span>Rispondi…</span></button>` : ''}
      </div>`;
    const isNew = p.at > seenMark && !mine;
    if (!mine && mentionsIn(`${p.text || ''} ${Object.values(p.comments || {}).map(c => c.author !== me() ? c.text : '').join(' ')}`).includes(me())) kind += ' mentions-me';
    return `<article class="post ${kind} ${isNew ? 'is-new' : ''}" id="post-${p.id}">
      <div class="post-head p-${p.author}">${av(p.author)}<div><b>${nick(p.author)}${isNew ? ' <em class="new-dot">Nuovo</em>' : ''}${p.pinned ? ` <em class="pin-dot">${icon('pin')}Fissato</em>` : ''}</b><small>${ago(p.at)}${p.editedAt ? ' · modificato' : ''}</small></div>
        ${mine ? `<button class="del post-more" data-postmenu="${p.id}" type="button" aria-label="Altro">${icon('more')}</button>` : ''}</div>
      ${body}
      <div class="post-actions">
        ${(() => {
          const by = {};
          Object.entries(reacts).forEach(([u, v]) => { if (PEOPLE[u] && v) (by[emo(v)] = by[emo(v)] || []).push(u); });
          const used = Object.keys(by).sort((a, b) => by[b].length - by[a].length);
          const tot = used.reduce((n, e) => n + by[e].length, 0);
          const mineE = reacts[me()] ? emo(reacts[me()]) : '';
          return `<button class="react ra-b ra-like ${mineE ? 'on' : ''}" data-react="${p.id}" data-r="${mineE || '❤️'}" type="button" aria-pressed="${!!mineE}" aria-label="${mineE ? 'Togli la tua reazione' : 'Mi piace'}">${mineE ? `<i class="emo">${esc(mineE)}</i>` : icon('cuore')}</button>
            <button class="ra-b" data-replies="${p.id}" type="button" aria-expanded="${open}" aria-label="Risposte: ${comments.length}">${icon('chat')}${comments.length ? `<b>${comments.length}</b>` : ''}</button>
            <button class="ra-b" data-emopick="${p.id}" type="button" aria-label="Scegli un'altra reazione">${icon('faccina')}</button>
            ${tot ? `<button class="ra-tot" data-whoreact="${p.id}" type="button" aria-label="Reazioni: ${used.map(e => `${esc(e)} ${by[e].map(nick).join(', ')}`).join('; ')}">${used.slice(0, 3).map(e => `<i class="emo">${esc(e)}</i>`).join('')}<b>${tot}</b></button>` : ''}`;
        })()}
        ${extra}
      </div>
      ${comments.length || open ? replies : ''}
    </article>`;
  }
  // aspetta una mia risposta: cambi aperti di altri, eventi a cui non ho risposto
  function waitsForMe(p) {
    if (p.author === me()) return false;
    if (p.type === 'cambio') return !p.acceptedBy && !gaveBack(p) && (!p.to || p.to === me()) && !((findTask(p.taskId) || {}).t < todayUtc());
    if (p.type === 'evento') return endOfDay(p.quando) >= Date.now() && (p.going || {})[me()] === undefined;
    if (p.type === 'insieme') return insOpen(p) && (p.going || {})[me()] === undefined;
    if (p.type === 'sondaggio') return (p.votes || {})[me()] === undefined && Date.now() - p.at < 3 * DAY;
    if (p.type === 'post') return mentionsIn(p.text).includes(me()) && p.at > seenMark;
    return false;
  }
  // due tocchi su un messaggio: ❤️
  let tapId = '', tapAt = 0;
  document.addEventListener('click', e => {
    const a = e.target.closest?.('.bacheca .post');
    if (!a || e.target.closest('button, a, input, form')) { tapId = ''; return; }
    const id = a.id.slice(5), now = Date.now();
    if (tapId === id && now - tapAt < 320) { tapId = ''; const b = a.querySelector('.ra-like:not(.on)'); if (b) b.click(); }
    else { tapId = id; tapAt = now; }
  });
  function dayGroup(ms) {
    const d = new Date(ms); d.setHours(0, 0, 0, 0);
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const diff = Math.round((t - d) / 864e5);
    return diff <= 0 ? 'Oggi' : diff === 1 ? 'Ieri' : diff < 7 ? 'Questa settimana' : diff < 31 ? 'Questo mese' : 'Prima';
  }
  const canEdit = p => p && p.author === me() && p.type === 'post' && Date.now() - p.at < 10 * 60000;
  function openPostMenu(id) {
    const p = state.posts[id];
    if (!p || p.author !== me()) return;
    $('#sheet').dataset.locked = '0';
    const row = (attr, ic, t, sub, cls = '') => `<button class="pm-row ${cls}" ${attr} type="button"><span class="pm-ic">${icon(ic)}</span><span><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span></button>`;
    openSheet(`${sheetHead('Il tuo messaggio')}
      <div class="pm-list">
        ${canEdit(p) ? row(`data-editpost="${id}"`, 'matita', 'Modifica', 'Si può nei primi 10 minuti') : ''}
        ${p.type === 'post' ? row(`data-pin="${id}"`, 'pin', p.pinned ? 'Togli dai fissati' : 'Fissa in alto', p.pinned ? '' : 'Resta in cima alla Bacheca, es. password del Wi-Fi') : ''}
        ${row(`data-del="${id}"`, 'trash', 'Elimina', '', 'pm-danger')}
      </div>`);
  }
  function openEditSheet(id) {
    const p = state.posts[id];
    if (!canEdit(p)) { toast('Si può modificare solo nei primi 10 minuti', 'lock'); return closeSheet(); }
    openSheet(`${sheetHead('Modifica')}
      <form class="sheet-form" data-form="editpost" data-id="${id}">
        <textarea class="textarea" name="text" maxlength="500" required aria-label="Testo del messaggio">${esc(p.text)}</textarea>
        <button class="btn btn-block" type="submit">${icon('check')}Salva</button>
      </form>`);
    setTimeout(() => { const t = $('#sheet textarea'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }, 350);
  }
  // in cima alla Bacheca: Tutti (la Bacheca) e una chat privata per ogni coinquilino
  function chatRow(on) {
    if (!chatsOn()) return '';
    return `<nav class="chat-row" aria-label="Con chi scrivi">
      <button class="cr cr-all ${on === 'tutti' ? 'on' : ''}" ${on === 'tutti' ? 'aria-current="page"' : 'data-go="bacheca"'} type="button"><span class="cr-ring"><span class="cr-ic">${icon('casa')}</span></span><b>Tutti</b></button>
      ${IDS.filter(p => p !== me()).map(p => { const n = unreadFrom(p); return `<button class="cr p-${p} ${on === p ? 'on' : ''} ${n ? 'has-new' : ''}" ${on === p ? 'aria-current="page"' : `data-chat="${p}"`} type="button" aria-label="Chat con ${esc(nick(p))}${n ? `, ${n} da leggere` : ''}"><span class="cr-ring">${av(p)}</span>${n ? `<i class="cr-n">${n > 9 ? '9+' : n}</i>` : ''}<b>${esc(nick(p))}</b></button>`; }).join('')}
    </nav>`;
  }
  function renderChat() {
    const p = chatWith;
    if (!chatsOn() || !PEOPLE[p] || p === me()) { screen = 'bacheca'; return renderBacheca(); }
    markDmRead(p);
    const list = chatOf(pairOf(me(), p));
    const seenAt = seenOf(pairOf(me(), p))[p] || 0;
    const lastMine = [...list].reverse().find(m => m.by === me());
    let html = '', lastG = '';
    list.forEach((m, i) => {
      const g = dayGroup(m.at);
      if (g !== lastG) { html += `<h2 class="feed-day">${g}</h2>`; lastG = g; }
      const mine = m.by === me(), next = list[i + 1];
      const tail = !next || next.by !== m.by || dayGroup(next.at) !== g;
      html += `<div class="msg ${mine ? 'mine' : 'theirs'} p-${m.by} ${tail ? 'tail' : ''} ${m.foto ? 'has-photo' : ''}">
        ${m.foto ? photoHtml(m.foto, m.at) : ''}${m.text ? `<p>${richText(m.text)}</p>` : ''}
        ${tail ? `<small>${hhmm(m.at)}</small>` : ''}
        ${m === lastMine && list[list.length - 1] === m ? `<em class="msg-seen ${seenAt >= m.at ? 'on' : ''}">${seenAt >= m.at ? `${icon('check')}Visto` : 'Inviato'}</em>` : ''}
        ${mine && Date.now() - m.at < 10 * 60000 ? `<button class="msg-del" data-dmdel="${m.id}" type="button" aria-label="Elimina">${icon('x')}</button>` : ''}
      </div>`;
    });
    return `<div class="screen chat-screen">
      ${pageHead('bacheca', esc(nick(p)), `${icon('lock')}Solo voi due`, chatRow(p))}
      <div class="chat">${html || `<div class="card empty">${av(p, 'av-xl')}<p>Scrivi a ${esc(nick(p))}: lo leggete solo voi due.<br><small>Puoi mandare anche una foto: sparisce dopo ${PHOTO_DAYS} giorni.</small></p></div>`}</div>
    </div>`;
  }
  const openPins = new Set();
  function renderBacheca() {
    if (lastScreen !== 'bacheca') seenMark = Number(localStorage.getItem(LS_SEEN) || 0);
    localStorage.setItem(LS_SEEN, String(Date.now()));
    const all = posts().filter(p => p.type !== 'manca' && !LIVE_TYPES.includes(p.type)).slice(0, 80);
    const pinned = all.filter(p => p.pinned), list = all.filter(p => !p.pinned);
    let html = '', lastG = '', wasNew = null;
    list.forEach(p => {
      const g = dayGroup(p.at), isNew = p.at > seenMark && p.author !== me();
      if (wasNew === true && !isNew) html += `<div class="feed-sep sep-read"><span>Già letti</span></div>`;
      if (g !== lastG) { html += `<h2 class="feed-day">${g}</h2>`; lastG = g; }
      html += postHtml(p);
      wasNew = isNew;
    });
    return `<div class="screen bacheca">
      ${pageHead('bacheca', 'Bacheca', chatsOn() ? '' : 'Tutta la casa', chatRow('tutti'))}
      <section class="composer">
        <button class="cp-in" data-write="1" type="button">${av(me())}<span>Che succede in casa?</span></button>
        <div class="cp-row"><button data-pickphoto="casa" type="button">${icon('camera')}Foto</button><button data-new="evento" type="button">${icon('festa')}Evento</button><button data-poll="1" type="button">${icon('grafico')}Voto</button></div>
      </section>
      ${pinned.length ? `<section class="pinned">${pinned.map(p => openPins.has(p.id) ? postHtml(p) : `<button class="pin-row" data-pinopen="${p.id}" type="button">${icon('pin')}<span><b>${esc(nick(p.author))}</b> ${esc(p.text || 'Foto')}</span>${icon('right')}</button>`).join('')}</section>` : ''}
      <div class="feed">
        ${html || `<div class="card empty">${icon('chat', 'ic-xl')}<p>Ancora silenzio. Rompi il ghiaccio!</p></div>`}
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
    return db ? '' : '<p class="sync-note"><span class="dot"></span>Mi sto collegando…</p>'; // si vede solo se c'è qualcosa da sapere
  }

  // ---------- Gestione turni (solo gestori) ----------
  const KIND_ICONS = ['scopa', 'mocio', 'bagno', 'piatti', 'sacchi', 'bucato', 'spugna', 'candeggina', 'divano', 'stella', 'cart', 'bolle'];
  const KIND_COLS = ['blue', 'orange', 'purple', 'green', 'red', 'yellow'];
  const DOW1 = ['L', 'M', 'M', 'G', 'V', 'S', 'D'];
  let gTab = null; // sezione della Gestione aperta: null = menu
  let gDraft = null; // la bozza del gestore: tipi, persone, settimane, griglia
  const nextMonday = (n = 1) => mondayOf(weekOf(todayUtc()) + n);
  function newDraft() {
    const cur = planOf(nextMonday());
    const grid = {};
    Object.entries(cur.cells).forEach(([k, v]) => { grid[k] = v.map(x => [...x]); });
    return {
      kinds: JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(KINDS).filter(([, v]) => !v.off)))),
      people: [...IDS], weeks: cur.weeks, from: nextMonday(), grid, dirty: false
    };
  }
  // rotazione equa: ogni posto va a chi ne ha fatti meno di quel tipo, poi meno in tutto, senza due turni nello stesso giorno
  function genGrid(d) {
    const ppl = d.people, n = ppl.length, grid = {};
    if (!n) return grid;
    const load = Object.fromEntries(ppl.map(p => [p, 0]));
    const per = Object.fromEntries(ppl.map(p => [p, {}]));
    const lastDay = Object.fromEntries(ppl.map(p => [p, -9]));
    let slot = 0;
    for (let w = 0; w < d.weeks; w++) for (let dd = 0; dd < 7; dd++) {
      const today = [];
      Object.entries(d.kinds).forEach(([k, v]) => {
        if (!v.days.includes(dd)) return;
        const abs = w * 7 + dd;
        const pick = [...ppl].sort((a, b) =>
          (today.includes(a) - today.includes(b)) ||
          ((per[a][k] || 0) - (per[b][k] || 0)) || (load[a] - load[b]) ||
          ((abs - lastDay[a] < 2) - (abs - lastDay[b] < 2)) ||
          (((ppl.indexOf(a) - slot) % n + n) % n - ((ppl.indexOf(b) - slot) % n + n) % n))[0];
        today.push(pick); load[pick]++; per[pick][k] = (per[pick][k] || 0) + 1; lastDay[pick] = abs; slot++;
        (grid[`${w}-${dd}`] = grid[`${w}-${dd}`] || []).push([k, pick]);
      });
    }
    return grid;
  }
  const kStyle = v => v && v.col ? `style="--k:var(--${v.col});--kd:var(--${v.col}-d)"` : '';
  function renderGestione() {
    if (!isManager(me())) return `<div class="screen">${pageHead('turni', 'Gestione turni')}<div class="card empty">${icon('lock', 'ic-xl')}<p>Solo i gestori della casa possono cambiare i turni.</p></div></div>`;
    if (!gDraft) gDraft = newDraft();
    const d = gDraft;
    const kinds = Object.entries(d.kinds);
    const counts = Object.fromEntries(d.people.map(p => [p, 0]));
    Object.values(d.grid).forEach(c => c.forEach(([, p]) => { if (p in counts) counts[p]++; }));
    const mondays = [1, 2, 3].map(nextMonday);
    const weeksHtml = Array.from({ length: d.weeks }, (_, w) => {
      const rows = DOW1.map((l, dd) => {
        const cell = d.grid[`${w}-${dd}`] || [];
        if (!cell.length) return '';
        return `<div class="gr-row"><span class="gr-d">${DOW[dd]}</span><div class="gr-cells">${cell.map(([k, p], i) => `<button class="gr-c k-${k}" ${kStyle(d.kinds[k] || KINDS[k])} data-gcell="${w}-${dd}" data-i="${i}" type="button" aria-label="${(KINDS[k] || d.kinds[k] || KIND_FALLBACK).label}: ${nick(p)}, tocca per cambiare">${icon((d.kinds[k] || KINDS[k] || KIND_FALLBACK).icon)}${av(p, 'av-xs')}<b>${nick(p)}</b></button>`).join('')}</div></div>`;
      }).join('');
      return `<div class="gr-week"><p class="gr-wh">Settimana ${w + 1}</p>${rows || '<p class="gr-empty">Nessun turno</p>'}</div>`;
    }).join('');
    const mgrs = IDS.filter(isManager).length;
    const TABS = [['home', 'blue', 'casa', 'Home', 'Conto alla rovescia, riquadri'], ['turni', 'green', 'scopa', 'Turni', 'Tipi, chi partecipa, rotazione'], ['faccende', 'red', 'swap', 'Faccende', 'Carta, filtro, cose che si ripetono'], ['membri', 'purple', 'utenti', 'Membri', `${IDS.length} coinquilini, gestori`], ['bacheca', 'orange', 'chat', 'Bacheca', chatsOn() ? 'Chat private accese' : 'Solo messaggi a tutti'], ['info', 'yellow', 'doc', 'Info casa', 'Wifi, numeri, contratto, bollette']];
    const back = t => `<button class="g-back" data-gtab="" type="button">${icon('left')}Gestione</button><p class="g-now">${t}</p>`;
    if (!gTab) return `<div class="screen gestione">
      ${pageHead('turni', 'Gestione casa', 'Solo per i gestori')}
      <p class="sp-kick g-kick">Cosa vuoi cambiare?</p>
      <div class="gm-grid">${TABS.map(([k, c, ic, t, sub], i) => `<button class="gm-tile gm-${c}" data-gtab="${k}" type="button" style="--i:${i}"><span class="gm-ic">${icon(ic)}</span><b>${t}</b><small>${sub}</small></button>`).join('')}</div>
    </div>`;
    if (gTab === 'home') {
      const cd = cdBase();
      const cdOn = !!(cd && cd.on);
      const tog = (k, t, sub) => `<button class="g-tog ${homeOn(k) ? 'on' : ''}" data-ghome="${k}" type="button" role="switch" aria-checked="${homeOn(k)}"><span class="gs-txt"><b>${t}</b><small>${sub}</small></span><span class="gs-knob" aria-hidden="true"><i></i></span></button>`;
      return `<div class="screen gestione">
      ${pageHead('turni', 'Gestione casa', 'Home')}
      ${back('Home')}
      <section class="g-card">
        <h2 class="g-h g-h-ic">${icon('clock')}Conto alla rovescia</h2>
        ${cd && cd.countdownTo ? `<div class="g-cdprev cdy-${esc(cd.col || 'notte')}"><b>${esc(cd.titolo)}</b><small>${new Date(Date.parse(cd.countdownTo)).toLocaleString('it-IT', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</small>${cd.sottotitolo ? `<span>${esc(cd.sottotitolo)}</span>` : ''}</div>` : '<p class="g-hint">Nessun conto alla rovescia.</p>'}
        <button class="g-tog ${cdOn ? 'on' : ''}" data-gcd="1" type="button" role="switch" aria-checked="${cdOn}"><span class="gs-txt"><b>Mostralo nella Home</b><small>${cdOn ? 'Lo vedono tutti, sotto gli eventi' : 'Nascosto'}</small></span><span class="gs-knob" aria-hidden="true"><i></i></span></button>
        <button class="g-add" data-gcdedit="1" type="button">${icon('matita')}${cd && cd.countdownTo ? 'Cambia titolo, data e scritte' : 'Crea un conto alla rovescia'}</button>
      </section>
      <details class="g-more"><summary>${icon('right')}Altre impostazioni</summary>
        <section class="g-card">
          <h2 class="g-h g-h-ic">${icon('tram')}Giorni speciali del Sirio</h2>
          <p class="g-hint">Domeniche e feste le so già. Qui scrivi scioperi e corse straordinarie.</p>
          ${Object.entries(sirioSpecials()).filter(([k]) => k >= ymdOf(new Date())).sort().map(([k, x]) => `<button class="g-person gsr-day" data-gsir="${k}" type="button"><span class="gp-txt"><b>${cap(new Date(k + 'T12:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }))}</b><small>${x.off ? 'Non passa' : `Solo ${x.da}–${x.a}${x.da2 ? ` e ${x.da2}–${x.a2}` : ''}`}${x.nota ? ` · ${esc(x.nota)}` : ''}</small></span>${icon('matita')}</button>`).join('')}
          <button class="g-add" data-gsir="new" type="button">${icon('plus')}Aggiungi un giorno</button>
        </section>
        <section class="g-card">
          <h2 class="g-h g-h-ic">${icon('casa')}Riquadri della Home</h2>
          ${tog('sirio', 'Tram Sirio', 'Il prossimo tram, sopra la barra')}
          ${tog('lastmsg', 'Ultimo messaggio', 'Il messaggio nuovo della Bacheca')}
          ${tog('eventi', 'Eventi della casa', 'Cene, serate, feste organizzate')}
          <p class="g-hint g-hint-low">Turni, lavatrice, supermercato e cose da sistemare restano sempre: servono a tutti.</p>
        </section>
      </details>
    </div>`;
    }
    if (gTab === 'faccende') { const l = faccende(); return `<div class="screen gestione">
      ${pageHead('turni', 'Gestione casa', 'Faccende')}
      ${back('Faccende')}
      <section class="g-card">
        <h2 class="g-h g-h-ic">${icon('swap')}Cose che si ripetono</h2>
        <p class="g-hint">Le vedono tutti in Turni. Chi è di turno le trova anche nella Home, con un promemoria la mattina.</p>
        ${l.length ? `<div class="g-people">${l.map(f => `<button class="g-person" data-gfac="${f.id}" type="button">${av(f.who)}<span class="gp-txt"><b>${esc(f.c.nome)}</b><small>${cap(facEvery(f.c))} · ${facWhen(f)}</small></span>${icon('matita')}</button>`).join('')}</div>` : ''}
        <button class="g-add" data-gfac="new" type="button">${icon('plus')}Aggiungi una faccenda</button>
      </section>
    </div>`; }
    if (gTab === 'bacheca') return `<div class="screen gestione">
      ${pageHead('turni', 'Gestione casa', 'Bacheca')}
      ${back('Bacheca')}
      <section class="g-card">
        <h2 class="g-h g-h-ic">${icon('chat')}Messaggi</h2>
        <button class="g-tog ${chatsOn() ? 'on' : ''}" data-gchats="1" type="button" role="switch" aria-checked="${chatsOn()}">
          <span class="gs-txt"><b>Chat private</b><small>${chatsOn() ? 'Ognuno può scrivere da solo a un coinquilino' : 'Spente: si scrive solo in Bacheca, tutti insieme'}</small></span>
          <span class="gs-knob" aria-hidden="true"><i></i></span>
        </button>
      </section>
      <details class="g-more"><summary>${icon('right')}Altre impostazioni</summary>
        <section class="g-card"><h2 class="g-h g-h-ic">${icon('camera')}Foto</h2><p class="g-hint g-hint-low">Le foto della Bacheca e delle chat spariscono da sole dopo ${PHOTO_DAYS} giorni, così il database resta leggero. Le foto di contratto e bollette restano.</p></section>
      </details>
    </div>`;
    if (gTab === 'membri') return `<div class="screen gestione">
      ${pageHead('turni', 'Gestione casa', 'Membri')}
      ${back('Membri')}
      <section class="g-card">
        <h2 class="g-h g-h-ic">${icon('utenti')}Coinquilini <small>${IDS.length}</small></h2>
        <div class="g-people">${IDS.map(p => `<button class="g-person" data-gperson="${p}" type="button">
          ${av(p)}<span class="gp-txt"><b>${esc(nick(p))}${p === me() ? ' <em>(tu)</em>' : ''}</b><small>${PEOPLE[p].real ? `${esc(PEOPLE[p].real)} · ` : ''}accesso: ${esc(PEOPLE[p].login || p)}</small></span>
          ${isManager(p) ? '<span class="gp-badge">gestore</span>' : ''}${icon('matita')}
        </button>`).join('')}</div>
        <button class="g-add" data-gperson="new" type="button">${icon('plus')}Aggiungi un coinquilino</button>
      </section>
      <details class="g-more"><summary>${icon('right')}Altre impostazioni</summary>
        <section class="g-card"><h2 class="g-h g-h-ic">${icon('lock')}Gestori</h2><p class="g-hint g-hint-low">${mgrs === 1 ? 'C\'è un solo gestore: puoi aggiungerne altri dalla scheda di ognuno.' : `${mgrs} gestori: possono tutti cambiare persone, turni, Home e Info casa.`}</p>
        <div class="g-mgrs">${IDS.filter(isManager).map(p => `<span>${av(p, 'av-xs')}${esc(nick(p))}</span>`).join('')}</div></section>
      </details>
    </div>`;
    return `<div class="screen gestione">
      ${pageHead('turni', 'Gestione casa', 'Turni')}
      ${back('Turni')}
      <section class="g-card">
        <h2 class="g-h"><i>1</i>Tipi di turno</h2>
        ${kinds.map(([k, v]) => `<div class="g-kind">
          <button class="g-kic k-${k}" ${kStyle(v)} data-gkedit="${k}" type="button" aria-label="Modifica ${esc(v.label)}">${icon(v.icon)}</button>
          <div class="g-kbody"><button class="g-kname" data-gkedit="${k}" type="button"><b>${esc(v.label)}</b>${icon('matita')}</button>
            <div class="g-days" role="group" aria-label="Giorni di ${esc(v.label)}">${DOW1.map((l, dd) => `<button class="g-day ${v.days.includes(dd) ? 'on' : ''}" data-gday="${k}" data-d="${dd}" type="button" aria-pressed="${v.days.includes(dd)}" aria-label="${DOW_LONG[dd]}">${l}</button>`).join('')}</div>
          </div>
        </div>`).join('')}
        <button class="g-add" data-gkedit="new" type="button">${icon('plus')}Aggiungi un tipo di turno</button>
      </section>
      <section class="g-card">
        <h2 class="g-h"><i>2</i>Chi partecipa</h2>
        <div class="g-ppl">${IDS.map(p => `<button class="g-p ${d.people.includes(p) ? 'on' : ''}" data-gppl="${p}" type="button" aria-pressed="${d.people.includes(p)}">${av(p, 'av-xs')}${nick(p)}</button>`).join('')}</div>
      </section>
      <section class="g-card">
        <h2 class="g-h"><i>3</i>Ciclo</h2>
        <div class="g-row"><span>Si ripete ogni</span>
          <div class="g-step"><button data-gweeks="-1" type="button" aria-label="Meno settimane">–</button><b>${d.weeks}</b><button data-gweeks="1" type="button" aria-label="Più settimane">+</button></div>
          <span>${d.weeks === 1 ? 'settimana' : 'settimane'}</span></div>
        <p class="g-lbl">Parte da</p>
        <div class="chips">${mondays.map(m => `<button class="chip ${m === d.from ? 'on' : ''}" data-gfrom="${m}" type="button">lun ${fmt(m)}</button>`).join('')}</div>
        ${d.people.length > 1 && d.weeks % d.people.length ? `<p class="g-warn">${icon('alert')}<span>Con ${d.people.length} persone conviene un ciclo di ${d.people.length} settimane (o un multiplo): così ognuno fa a turno ogni tipo, anche quelli di un solo giorno.</span></p>` : ''}
        <button class="btn btn-block g-gen" data-ggen="1" type="button">${icon('swap')}Genera la rotazione equa</button>
      </section>
      <section class="g-card">
        <h2 class="g-h"><i>4</i>Controlla e ritocca</h2>
        <p class="g-hint">Tocca un nome per passarlo alla persona dopo.</p>
        <div class="g-bal">${d.people.map(p => `<span>${av(p, 'av-xs')}<b>${counts[p]}</b></span>`).join('')}<small>turni a testa per ciclo</small></div>
        ${weeksHtml}
      </section>
      <div class="g-save ${d.dirty ? 'on' : ''}">
        ${d.dirty ? `<button class="btn btn-block" data-gsave="1" type="button">${icon('check')}Salva: vale da lunedì ${fmt(d.from)}</button>
        <button class="btn-text g-reset" data-greset="1" type="button">Annulla le modifiche</button>` : '<p class="g-hint">Nessuna modifica da salvare.</p>'}
      </div>
    </div>`;
  }
  function openCdSheet() {
    const cd = cdBase() || {};
    const dt = cd.countdownTo ? new Date(Date.parse(cd.countdownTo)) : new Date(Date.now() + 7 * DAY);
    const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const tm = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
    $('#sheet').dataset.locked = '0';
    openSheet(`${sheetHead('Conto alla rovescia')}
      <form class="sheet-form" data-form="gcd">
        <label class="field"><span>Titolo</span><input class="input" name="titolo" maxlength="30" required value="${esc(cd.titolo || '')}" placeholder="Es. Capodanno 2027" autocomplete="off"></label>
        <div class="field-row">
          <label class="field"><span>Giorno</span><input class="input" name="day" type="date" required value="${iso}"></label>
          <label class="field"><span>Ora</span><input class="input" name="time" type="time" required value="${tm}"></label>
        </div>
        <details class="g-more g-more-in"><summary>${icon('right')}Scritte e colore</summary>
          <label class="field"><span>Scritta sotto <em>se vuoi</em></span><input class="input" name="sub" maxlength="60" value="${esc(cd.sottotitolo || '')}" placeholder="Es. Cenone a casa, porta qualcosa!" autocomplete="off"></label>
          <label class="field"><span>Quando arriva a zero</span><input class="input" name="fine" maxlength="40" value="${esc(cd.fineTesto || '')}" placeholder="Es. Buon anno, casa DEMK!" autocomplete="off"></label>
          <p class="g-lbl">Colore</p>
          <div class="cd-cols">${CD_COLS.map(([k, l]) => `<label class="cd-col cdy-${k}"><input type="radio" name="col" value="${k}" ${k === (cd.col || 'notte') ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
        </details>
        <p class="login-err" id="gcdErr" role="alert"></p>
        <button class="btn btn-block" type="submit">${icon('check')}Salva</button>
        ${cd.countdownTo ? `<button class="btn-text g-kdel" data-gcddel="1" type="button">${icon('trash')}Togli il conto alla rovescia</button>` : ''}
      </form>`);
  }
  function openKindSheet(k) {
    const v = k === 'new' ? { label: '', icon: 'piatti', help: '', col: 'green', days: [] } : gDraft.kinds[k];
    openSheet(`${sheetHead(k === 'new' ? 'Nuovo tipo di turno' : 'Modifica turno')}
      <form class="sheet-form" data-form="gkind" data-k="${k}">
        <label class="field"><span>Nome</span><input class="input" name="label" maxlength="24" required value="${esc(v.label)}" placeholder="Es. Cucina" autocomplete="off"></label>
        <label class="field"><span>Cosa si fa <em>se vuoi</em></span><input class="input" name="help" maxlength="90" value="${esc(v.help || '')}" placeholder="Es. Piano, fornelli e lavello" autocomplete="off"></label>
        <p class="g-lbl">Icona</p>
        <div class="g-icons">${KIND_ICONS.map(ic => `<label class="g-ic"><input type="radio" name="icon" value="${ic}" ${ic === v.icon ? 'checked' : ''}><span>${icon(ic)}</span></label>`).join('')}</div>
        <p class="g-lbl">Colore</p>
        <div class="g-cols">${KIND_COLS.map(c => `<label class="g-col"><input type="radio" name="col" value="${c}" ${c === v.col ? 'checked' : ''}><span style="background:var(--${c})"></span></label>`).join('')}</div>
        <p class="login-err" id="gkErr" role="alert"></p>
        <button class="btn btn-block" type="submit">${icon('check')}${k === 'new' ? 'Aggiungi' : 'Fatto'}</button>
        ${k === 'new' ? '' : `<button class="btn-text g-kdel" data-gkdel="${k}" type="button">${icon('trash')}Togli questo tipo</button>`}
      </form>`);
  }
  // ---------- coinquilini ----------
  const slug = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
  // la prima volta si scrivono nel database anche le 4 persone di partenza
  function ensureBase() {
    const c = state.config || {};
    const w = [];
    if (!c.managers) w.push(setPath('config/managers', { kiril: true }));
    if (!c.people) {
      w.push(setPath('config/people', DEFAULT_PEOPLE));
      w.push(setPath('config/logins', Object.fromEntries(Object.entries(DEFAULT_PEOPLE).map(([id, v]) => [v.login, id]))));
    }
    return Promise.all(w);
  }
  async function createLogin(login, pass) {
    if (!FB_ON) return;
    const app2 = firebase.apps.find(a => a.name === 'crea') || firebase.initializeApp(FB, 'crea');
    try { await app2.auth().createUserWithEmailAndPassword(`${login}@${DOMAIN}`, pass); }
    catch (e) { if (e.code !== 'auth/email-already-in-use') throw e; }
    finally { await app2.auth().signOut().catch(() => {}); }
  }
  function openPersonSheet(id) {
    const isNew = id === 'new';
    const v = isNew ? { nick: '', col: Object.keys(PCOLS).find(c => !IDS.some(p => PEOPLE[p].col === c)) || 'teal' } : PEOPLE[id];
    const soleMgr = !isNew && isManager(id) && IDS.filter(isManager).length === 1;
    openSheet(`${sheetHead(isNew ? 'Nuovo coinquilino' : esc(v.nick))}
      <form class="sheet-form" data-form="gperson" data-id="${id}">
        <label class="field"><span>Nome in casa</span><input class="input" name="nick" maxlength="16" required value="${esc(v.nick)}" placeholder="Es. Giulia" autocomplete="off"></label>
        <label class="field"><span>Nome vero <em>se il soprannome è diverso</em></span><input class="input" name="real" maxlength="20" value="${esc(v.real || '')}" autocomplete="off"></label>
        ${isNew ? `<label class="field"><span>Nome utente per entrare</span><input class="input" name="login" maxlength="20" required placeholder="es. giulia" autocomplete="off" autocapitalize="none" spellcheck="false"></label>
        <label class="field"><span>Password iniziale <em>almeno 6 caratteri: dagliela tu</em></span><input class="input" name="pass" type="text" minlength="6" maxlength="40" required autocomplete="new-password" autocapitalize="none" spellcheck="false"></label>`
        : `<p class="g-hint">Accede come <b>${esc(v.login || id)}</b>. Il nome utente non si cambia.</p>`}
        <p class="g-lbl">Colore</p>
        <div class="g-cols">${Object.entries(PCOLS).map(([c, [hex]]) => `<label class="g-col"><input type="radio" name="col" value="${c}" ${c === v.col ? 'checked' : ''}><span style="background:${hex}"></span></label>`).join('')}</div>
        <label class="g-switch"><input type="checkbox" name="mgr" ${!isNew && isManager(id) ? 'checked' : ''} ${soleMgr ? 'disabled' : ''}><span></span><b>Gestore</b><small>${soleMgr ? 'è l\'unico gestore: non si può togliere' : 'può cambiare persone e turni'}</small></label>
        <p class="login-err" id="gpErr" role="alert"></p>
        <button class="btn btn-block" type="submit">${icon('check')}${isNew ? 'Aggiungi alla casa' : 'Salva'}</button>
        ${isNew || id === me() ? '' : `<button class="btn-text g-kdel" data-gpdel="${id}" type="button">${icon('trash')}Togli dalla casa</button>`}
      </form>`);
    if (isNew) {
      const f = $('#sheet [data-form="gperson"]');
      f.nick.addEventListener('input', () => { if (!f.login.dataset.touched) f.login.value = slug(f.nick.value).slice(0, 20); });
      f.login.addEventListener('input', () => { f.login.dataset.touched = '1'; });
      setTimeout(() => f.nick.focus(), 300);
    }
  }
  async function savePerson(f) {
    const err = $('#gpErr');
    const id0 = f.dataset.id, isNew = id0 === 'new';
    const nick0 = f.nick.value.trim().slice(0, 16);
    const real = f.real.value.trim().slice(0, 20);
    const col = (f.querySelector('input[name="col"]:checked') || {}).value || 'blue';
    const mgr = f.mgr.checked;
    if (!nick0) { err.textContent = 'Scrivi il nome'; return; }
    if (IDS.some(p => p !== id0 && nick(p).toLowerCase() === nick0.toLowerCase())) { err.textContent = 'C\'è già qualcuno con questo nome'; return; }
    const btn = f.querySelector('[type="submit"]');
    btn.disabled = true;
    try {
      await ensureBase();
      if (isNew) {
        const login = slug(f.login.value);
        const pass = f.pass.value;
        if (login.length < 3) throw new Error('Il nome utente deve avere almeno 3 lettere o numeri');
        if (Object.values(PEOPLE).some(p => p.login === login)) throw new Error('Questo nome utente è già usato');
        if (pass.length < 6) throw new Error('La password deve avere almeno 6 caratteri');
        let id = slug(nick0) || 'persona';
        while (PEOPLE[id]) id += '2';
        await createLogin(login, pass);
        await setPath(`config/people/${id}`, { nick: nick0, ini: nick0.charAt(0).toUpperCase(), col, login, ord: Date.now() % 1e9, ...(real ? { real } : {}) });
        await setPath(`config/logins/${login}`, id);
        if (mgr) await setPath(`config/managers/${id}`, true);
        closeSheet(); render();
        toast(`${nick0} è in casa: entra come «${login}». L'ho messo nei turni: controlla e salva.`, 'utenti');
        gDraft = gDraft || newDraft();
        if (!gDraft.people.includes(id)) gDraft.people.push(id);
        gDraft.grid = genGrid(gDraft); gDraft.dirty = true; render();
      } else {
        const v = PEOPLE[id0];
        await setPath(`config/people/${id0}`, { ...Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'off')), nick: nick0, ini: nick0.charAt(0).toUpperCase(), col, ...(real ? { real } : { real: null }) });
        const soleMgr = isManager(id0) && IDS.filter(isManager).length === 1;
        if (!soleMgr) await setPath(`config/managers/${id0}`, mgr ? true : null);
        closeSheet(); render();
        toast('Salvato', 'check');
      }
    } catch (e) {
      btn.disabled = false;
      err.textContent = e.code === 'auth/weak-password' ? 'Password troppo debole' : e.code === 'auth/invalid-email' ? 'Nome utente non valido' : e.code === 'PERMISSION_DENIED' || /permission/i.test(e.message || '') ? 'Il database non mi lascia: solo i gestori possono farlo' : (e.message || 'Qualcosa non va, riprova');
    }
  }
  async function removePerson(id) {
    const v = PEOPLE[id];
    if (!v || id === me()) return;
    if (!confirm(`Togliere ${v.nick} dalla casa? Non potrà più entrare. I suoi turni passati restano nello storico.`)) return;
    try {
      await ensureBase();
      await setPath(`config/people/${id}/off`, true);
      if (v.login) await setPath(`config/logins/${v.login}`, null);
      if (isManager(id)) await setPath(`config/managers/${id}`, null);
      closeSheet();
      gDraft = gDraft || newDraft();
      gDraft.people = gDraft.people.filter(p => p !== id);
      gDraft.grid = genGrid(gDraft); gDraft.dirty = true;
      render();
      toast(`${v.nick} non è più in casa: controlla la nuova rotazione e salva`, 'utenti');
    } catch (e) { toast('Il database non mi lascia: solo i gestori possono farlo', 'alert', 'err'); }
  }
  function saveDraft() {
    const d = gDraft;
    if (!d.people.length) { toast('Scegli almeno una persona', 'alert', 'err'); return; }
    const grid = {};
    Object.entries(d.grid).forEach(([key, c]) => { const [w] = key.split('-').map(Number); if (w < d.weeks && c.length) grid[key] = c.map(([k, p]) => `${k}:${p}`).join(','); });
    const kinds = {};
    Object.entries({ ...KINDS, ...d.kinds }).forEach(([k, v]) => { kinds[k] = { label: v.label, icon: v.icon, help: v.help || '', col: v.col, days: v.days || [], ...(d.kinds[k] ? {} : { off: true }) }; });
    const from = keyOf(d.from);
    // la prima volta si salvano anche la rotazione di partenza (storico) e il gestore
    const first = !state.config || !state.config.plans;
    const writes = [ensureBase()];
    if (first) writes.push(setPath(`config/plans/${DEFAULT_PLAN.from}`, DEFAULT_PLAN));
    writes.push(setPath('config/kinds', kinds), setPath(`config/plans/${from}`, { from, weeks: d.weeks, grid, by: me(), at: Date.now() }));
    Promise.all(writes).then(() => { gDraft = null; toast(`Turni salvati: partono lunedì ${fmt(d.from)}`, 'check'); go('turni', d.from); }).catch(() => {});
  }

  // ---------- Disegno ----------
  // ---------- Info casa: indirizzo, wifi, numeri, contratto, bollette (le scrive il gestore) ----------
  const UTILS = { gas: ['Gas', 'fiamma', 'orange'], luce: ['Luce', 'lampadina', 'yellow'], acqua: ['Acqua', 'goccia', 'blue'], fibra: ['Fibra', 'wifi', 'purple'] };
  const infoOf = () => (state.config && state.config.info) || {};
  const ordered = o => Object.entries(o || {}).map(([id, v]) => ({ id, ...v })).filter(x => x && typeof x === 'object');
  const monthLbl = ym => { if (!ym) return ''; const [y, m] = ym.split('-').map(Number); return `${MONTHS_LONG[m - 1]} ${y}`; };
  const periodLbl = b => { if (!b.da) return 'Senza periodo'; if (!b.a || b.a === b.da) return cap(monthLbl(b.da)); const [y1] = b.da.split('-'), [y2] = b.a.split('-'); return y1 === y2 ? `${cap(MONTHS_LONG[+b.da.split('-')[1] - 1])} – ${MONTHS_LONG[+b.a.split('-')[1] - 1]} ${y2}` : `${cap(monthLbl(b.da))} – ${monthLbl(b.a)}`; };
  const utilChips = cosa => (cosa || []).filter(k => UTILS[k]).map(k => `<span class="ut ut-${UTILS[k][2]}">${icon(UTILS[k][1])}${UTILS[k][0]}</span>`).join('');
  // la spesa di una bolletta pagata sta nei Conti con questo nome fisso: non si può segnare due volte
  const billPay = id => (state.pays || {})[`bol_${id}`];
  const billCosa = b => { const f = (infoOf().forn || {})[b.forn]; return Object.values((f ? f.cosa : b.cosa) || {}).map(k => UTILS[k] ? UTILS[k][0] : '').filter(Boolean).join(' + '); };
  function openBillPay(id) {
    const b = (infoOf().bollette || {})[id];
    if (!b || !isManager(me())) return;
    $('#sheet').dataset.locked = '0';
    openSheet(`${sheetHead(`Bolletta ${esc(billCosa(b).toLowerCase())}`)}
      <form class="sheet-form" data-form="billpay" data-id="${id}">
        <p class="g-lbl">Chi l'ha pagata?</p>
        <div class="gsr-opts pk">${IDS.map(p => `<label class="gsr-o"><input type="radio" name="chi" value="${p}" ${p === me() ? 'checked' : ''}><span>${esc(nick(p))}</span></label>`).join('')}</div>
        <label class="field"><span>Quanto</span><input class="input input-eur" name="importo" inputmode="decimal" required value="${b.importo ? (b.importo / 100).toFixed(2).replace('.', ',') : ''}" placeholder="0,00 €" autocomplete="off"></label>
        <p class="g-lbl">Si divide tra</p>
        <div class="gsr-opts pk">${IDS.map(p => `<label class="gsr-o"><input type="checkbox" name="tra" value="${p}" checked><span>${esc(nick(p))}</span></label>`).join('')}</div>
        <p class="bp-each" id="bpEach" aria-live="polite"></p>
        <p class="login-err" id="bpErr" role="alert"></p>
        <button class="btn btn-block" type="submit">${icon('check')}Pagata, metti nei Conti</button>
      </form>`);
    bpEach();
  }
  function bpEach() {
    const f = $('#sheet [data-form="billpay"]');
    if (!f) return;
    const n = f.querySelectorAll('[name="tra"]:checked').length, c = parseCents(f.importo.value);
    $('#bpEach').innerHTML = n && c > 0 ? `<b>${euro(c / n)}</b> a testa` : '';
  }
  document.addEventListener('input', e => { if (e.target.closest?.('[data-form="billpay"]')) bpEach(); });
  const thumbs = (ids, cls = '') => (ids || []).length ? `<div class="doc-ph ${cls}">${ids.map(id => photoHtml(id, Date.now())).join('')}</div>` : '';
  // le bollette stanno nei Conti: prima quelle da pagare, le altre a richiesta
  function bolletteHtml() {
    const inf = infoOf(), mgr = !lim && isManager(me()), forn = ordered(inf.forn);
    const bills = ordered(inf.bollette).sort((a, b) => String(b.a || b.da || '').localeCompare(String(a.a || a.da || '')) || (b.at || 0) - (a.at || 0));
    const todo = bills.filter(b => !b.pagata), old = bills.filter(b => b.pagata);
    const fornOf = id => forn.find(f => f.id === id);
    const billRow = b => {
      const f = fornOf(b.forn);
      const cosa = f ? f.cosa : b.cosa;
      const late = !b.pagata && b.scad && Date.parse(b.scad + 'T23:59') < Date.now();
      return `<div class="bl-row ${b.pagata ? 'is-paid' : late ? 'is-late' : ''}">
        <div class="bl-top"><span class="bl-uts">${utilChips(cosa)}</span>${mgr ? `<button class="in-edit" data-ibill="${b.id}" type="button" aria-label="Modifica">${icon('matita')}</button>` : ''}</div>
        <div class="bl-mid"><span class="bl-who"><b>${esc(f ? f.nome : periodLbl(b))}</b>${f ? `<small>${periodLbl(b)}</small>` : ''}<small>${b.scad ? `${b.pagata ? 'scadeva' : 'scade'} il ${new Date(b.scad + 'T12:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}` : ''}</small></span>
          <span class="bl-eur">${b.importo ? `<b>${euro(b.importo)}</b><small>${euro(b.importo / IDS.length)} a testa</small>` : ''}</span></div>
        ${b.pagata || late ? `<span class="bl-st">${b.pagata ? `${icon('check')}Pagata${billPay(b.id) ? ` da ${billPay(b.id).by === me() ? 'te' : esc(nick(billPay(b.id).by))}, nei Conti` : ''}` : `${icon('alert')}Scaduta`}</span>` : ''}
        ${thumbs(b.fotos)}
        ${mgr && !b.pagata ? `<button class="act act-primary bl-pay" data-billpay="${b.id}" type="button">${icon('check')}<span>Segna pagata</span></button>` : ''}
      </div>`;
    };
    if (!bills.length && !mgr) return '';
    return `<section class="conti in-card">
      <div class="in-head"><span class="in-ic in-ic-blue">${icon('fiamma')}</span><span class="in-t"><small>Bollette</small><b>${todo.length ? `${todo.length} da pagare` : 'Niente da pagare'}</b></span>${mgr ? `<button class="mini-btn" data-ibill="new" type="button">${icon('plus')}Aggiungi</button>` : ''}</div>
      ${todo.length ? `<div class="bl-list bl-first">${todo.map(billRow).join('')}</div>` : ''}
      ${old.length ? `<button class="btn-text st-all bl-old" data-billold="1" type="button" aria-expanded="${billsOpen}">${billsOpen ? 'Nascondi le pagate' : `Già pagate (${old.length})`}</button>${billsOpen ? `<div class="bl-list">${old.map(billRow).join('')}</div>` : ''}` : ''}
    </section>`;
  }
  function renderInfo() {
    const inf = infoOf(), mgr = !lim && isManager(me());
    const edit = (k, extra = '') => mgr ? `<button class="in-edit" data-iedit="${k}" ${extra} type="button" aria-label="Modifica">${icon('matita')}</button>` : '';
    const nums = ordered(inf.numeri);
    const forn = ordered(inf.forn);
    const con = inf.contratto || {};
    return `<div class="screen info">
      ${pageHead('info', 'Info casa', inf.indirizzo ? esc(inf.indirizzo.split(',')[0]) : 'Tutto quello che serve sapere')}
      ${lim ? netNote('Qui restano indirizzo, wifi e numeri. Il resto torna con la rete.') : ''}
      <section class="in-card">
        <div class="in-head"><span class="in-ic in-ic-purple">${icon('wifi')}</span><span class="in-t"><small>Wifi</small><b>${inf.wifiNome ? esc(inf.wifiNome) : 'Non ancora scritto'}</b></span>${edit('casa')}</div>
        ${inf.wifiPass ? `<div class="wf-pass"><code data-wfpass="${esc(inf.wifiPass)}">••••••••</code><button class="in-btn" data-wfshow="1" type="button">${icon('eye')}Mostra</button><button class="in-btn" data-icopy="${esc(inf.wifiPass)}" type="button">${icon('copia')}Copia</button></div>` : ''}
      </section>
      <section class="in-card">
        <div class="in-head"><span class="in-ic in-ic-green">${icon('mappa')}</span><span class="in-t"><small>Indirizzo</small><b>${inf.indirizzo ? esc(inf.indirizzo) : 'Non ancora scritto'}</b></span>${edit('casa')}</div>
        ${inf.indirizzo ? `<div class="in-btns"><a class="in-btn" href="https://maps.google.com/?q=${encodeURIComponent(inf.indirizzo)}" target="_blank" rel="noopener">${icon('mappa')}Apri in Mappe</a><button class="in-btn" data-icopy="${esc(inf.indirizzo)}" type="button">${icon('copia')}Copia</button></div>` : ''}
      </section>
      <section class="in-card">
        <div class="in-head"><span class="in-ic in-ic-red">${icon('telefono')}</span><span class="in-t"><small>Numeri utili</small><b>${nums.length ? `${nums.length} numer${nums.length === 1 ? 'o' : 'i'}` : 'Ancora nessuno'}</b></span>${mgr ? `<button class="mini-btn" data-inum="new" type="button">${icon('plus')}Aggiungi</button>` : ''}</div>
        <div class="nu-list">${nums.map(n => `<div class="nu-row"><span class="nu-t"><b>${esc(n.nome)}</b><small>${esc(n.tel)}</small></span><a class="fo-tel" href="tel:${esc(String(n.tel).replace(/[^\d+]/g, ''))}" aria-label="Chiama ${esc(n.nome)}">${icon('telefono')}</a>${mgr ? `<button class="in-edit" data-inum="${n.id}" type="button" aria-label="Modifica">${icon('matita')}</button>` : ''}</div>`).join('')}</div>
      </section>
      ${lim ? '' : `<section class="in-card in-con">
        <div class="in-head"><span class="in-ic">${icon('doc')}</span><span class="in-t"><small>Affitto e scadenza</small><b>Contratto</b></span>${edit('contratto')}</div>
        ${con.note || con.scad || con.affitto ? `<div class="con-facts">${con.affitto ? `<span><small>Affitto</small><b>${euro(con.affitto)}</b><em>${euro(con.affitto / IDS.length)} a testa</em></span>` : ''}${con.scad ? `<span><small>Scade</small><b>${new Date(con.scad + 'T12:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' })}</b></span>` : ''}</div>${con.note ? `<p class="con-note">${esc(con.note)}</p>` : ''}` : `<p class="in-empty">${mgr ? 'Carica le foto delle pagine e scrivi scadenza e affitto.' : 'Il gestore non l\'ha ancora caricato.'}</p>`}
        ${thumbs(con.fotos, 'con-ph')}
      </section>
      ${forn.length || mgr ? `<section class="in-card"><div class="in-head"><span class="in-ic in-ic-blue">${icon('fiamma')}</span><span class="in-t"><small>Fornitori</small><b>Luce, gas, acqua, fibra</b></span></div>
        <div class="fo-list">${forn.map(f => `<div class="fo-row"><span class="fo-t"><b>${esc(f.nome)}</b><span class="bl-uts">${utilChips(f.cosa)}</span>${f.codice ? `<small>Cliente ${esc(f.codice)}</small>` : ''}</span>${f.tel ? `<a class="fo-tel" href="tel:${esc(f.tel.replace(/[^\d+]/g, ''))}" aria-label="Chiama ${esc(f.nome)}">${icon('telefono')}</a>` : ''}${mgr ? `<button class="in-edit" data-iforn="${f.id}" type="button" aria-label="Modifica">${icon('matita')}</button>` : ''}</div>`).join('')}</div>
        ${mgr ? `<button class="g-add" data-iforn="new" type="button">${icon('plus')}Aggiungi un fornitore</button>` : ''}</section>` : ''}
      <button class="tw-manage" data-go="conti" type="button">${icon('fiamma')}Le bollette sono nei Conti<span class="tn-chev">${icon('right')}</span></button>`}
      ${mgr || lim ? '' : '<p class="g-hint g-hint-low in-foot">Solo i gestori possono cambiare queste informazioni.</p>'}
    </div>`;
  }
  // foto dei documenti: più grandi delle altre e senza scadenza (non vanno in fotoidx)
  async function shrinkDoc(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
      for (const [max, q] of [[1700, 0.7], [1500, 0.62], [1300, 0.55], [1000, 0.5]]) {
        const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        const data = c.toDataURL('image/jpeg', q);
        if (data.length < 420000) return data;
      }
      throw new Error('troppo grande');
    } finally { URL.revokeObjectURL(url); }
  }
  let docFotos = [];
  const docIn = document.createElement('input');
  docIn.type = 'file'; docIn.accept = 'image/*'; docIn.multiple = true; docIn.hidden = true;
  document.body.appendChild(docIn);
  docIn.addEventListener('change', async () => {
    const files = [...docIn.files].slice(0, 12 - docFotos.length);
    docIn.value = '';
    for (const file of files) {
      try {
        const data = await shrinkDoc(file);
        const id = uid();
        photoCache[id] = data;
        await setPath(`foto/${id}`, { by: me(), at: Date.now(), scope: 'casa', data }, true);
        docFotos.push(id);
        drawDocThumbs();
      } catch (e) { toast('Questa foto non riesco a caricarla', 'alert', 'err'); }
    }
  });
  function drawDocThumbs() {
    const box = $('#docThumbs');
    if (!box) return;
    box.innerHTML = docFotos.map((id, i) => `<span class="dt-it">${photoHtml(id, Date.now())}<button class="dt-x" data-docdel="${i}" type="button" aria-label="Togli la foto">${icon('x')}</button></span>`).join('') + (docFotos.length < 12 ? `<button class="dt-add" data-docadd="1" type="button">${icon('camera')}<span>${docFotos.length ? 'Altra pagina' : 'Aggiungi foto'}</span></button>` : '');
    fillPhotos();
  }
  const docField = label => `<p class="g-lbl">${label}</p><div class="dt-grid" id="docThumbs"></div><p class="field-help" style="text-align:left">Foto o screenshot, anche più pagine. Il PDF fotografalo o fai uno screenshot.</p>`;
  function openInfoSheet(kind, id) {
    if (!isManager(me())) return;
    const inf = infoOf();
    $('#sheet').dataset.locked = '0';
    if (kind === 'casa') return openSheet(`${sheetHead('Casa e wifi')}
      <form class="sheet-form" data-form="icasa">
        <label class="field"><span>Indirizzo</span><input class="input" name="indirizzo" maxlength="90" value="${esc(inf.indirizzo || '')}" placeholder="Es. Via Roma 12, Sassari" autocomplete="off"></label>
        <label class="field"><span>Nome del wifi</span><input class="input" name="wifiNome" maxlength="40" value="${esc(inf.wifiNome || '')}" placeholder="Es. DEMK-house" autocomplete="off"></label>
        <label class="field"><span>Password del wifi</span><input class="input" name="wifiPass" maxlength="63" value="${esc(inf.wifiPass || '')}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
        <p class="field-help">La vedono solo i coinquilini, dentro l'app.</p>
        <button class="btn btn-block" type="submit">${icon('check')}Salva</button>
      </form>`);
    if (kind === 'num') {
      const n = id === 'new' ? {} : (inf.numeri || {})[id] || {};
      return openSheet(`${sheetHead(id === 'new' ? 'Nuovo numero' : 'Numero utile')}
      <form class="sheet-form" data-form="inum" data-id="${id}">
        <label class="field"><span>Chi è</span><input class="input" name="nome" maxlength="40" required value="${esc(n.nome || '')}" placeholder="Es. Tecnico caldaia, Padrone di casa" autocomplete="off"></label>
        <div class="chips">${['Padrone di casa', 'Tecnico caldaia', 'Guasti gas', 'Assistenza fibra', 'Idraulico', 'Elettricista'].map(t => `<button class="chip" data-fill="nome" data-val="${t}" type="button">${t}</button>`).join('')}</div>
        <label class="field"><span>Numero</span><input class="input" name="tel" type="tel" maxlength="24" required value="${esc(n.tel || '')}" placeholder="Es. 800 900 999" autocomplete="off"></label>
        <button class="btn btn-block" type="submit">${icon('check')}Salva</button>
        ${id === 'new' ? '' : `<button class="btn-text g-kdel" data-idel="numeri/${id}" type="button">${icon('trash')}Togli questo numero</button>`}
      </form>`);
    }
    if (kind === 'forn') {
      const f = id === 'new' ? { cosa: [] } : (inf.forn || {})[id] || { cosa: [] };
      return openSheet(`${sheetHead(id === 'new' ? 'Nuovo fornitore' : 'Fornitore')}
      <form class="sheet-form" data-form="iforn" data-id="${id}">
        <label class="field"><span>Nome</span><input class="input" name="nome" maxlength="30" required value="${esc(f.nome || '')}" placeholder="Es. Enel, Abbanoa, TIM" autocomplete="off"></label>
        <p class="g-lbl">Cosa c'è in questa bolletta</p>
        <div class="chips ut-pick">${Object.entries(UTILS).map(([k, [l]]) => `<button class="chip ${(f.cosa || []).includes(k) ? 'on' : ''}" data-utpick="${k}" type="button" aria-pressed="${(f.cosa || []).includes(k)}">${l}</button>`).join('')}</div>
        <p class="field-help" style="text-align:left">Se gas e luce arrivano insieme, scegli tutti e due.</p>
        <label class="field"><span>Numero assistenza <em>se vuoi</em></span><input class="input" name="tel" type="tel" maxlength="24" value="${esc(f.tel || '')}" autocomplete="off"></label>
        <label class="field"><span>Codice cliente <em>se vuoi</em></span><input class="input" name="codice" maxlength="30" value="${esc(f.codice || '')}" autocomplete="off"></label>
        <p class="login-err" id="ifErr" role="alert"></p>
        <button class="btn btn-block" type="submit">${icon('check')}Salva</button>
        ${id === 'new' ? '' : `<button class="btn-text g-kdel" data-idel="forn/${id}" type="button">${icon('trash')}Togli questo fornitore</button>`}
      </form>`);
    }
    if (kind === 'contratto') {
      const c = inf.contratto || {};
      docFotos = [...(c.fotos || [])];
      openSheet(`${sheetHead('Contratto')}
      <form class="sheet-form" data-form="icon">
        ${docField('Pagine del contratto')}
        <div class="field-row">
          <label class="field"><span>Affitto al mese</span><input class="input input-eur" name="affitto" inputmode="decimal" value="${c.affitto ? (c.affitto / 100).toFixed(2).replace('.', ',') : ''}" placeholder="0,00 €" autocomplete="off"></label>
          <label class="field"><span>Scade il</span><input class="input" name="scad" type="date" value="${esc(c.scad || '')}"></label>
        </div>
        <label class="field"><span>Note <em>se vuoi</em></span><input class="input" name="note" maxlength="120" value="${esc(c.note || '')}" placeholder="Es. 4+4, disdetta 6 mesi prima" autocomplete="off"></label>
        <button class="btn btn-block" type="submit">${icon('check')}Salva</button>
      </form>`);
      return drawDocThumbs();
    }
    if (kind === 'bill') {
      const b = id === 'new' ? {} : (inf.bollette || {})[id] || {};
      const forn = ordered(inf.forn);
      docFotos = [...(b.fotos || [])];
      const ym = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const now = new Date(), prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      openSheet(`${sheetHead(id === 'new' ? 'Nuova bolletta' : 'Bolletta')}
      <form class="sheet-form" data-form="ibill" data-id="${id}">
        <p class="g-lbl">Di cosa è</p>
        ${forn.length ? `<div class="chips bl-pick">${forn.map(f => `<button class="chip ${b.forn === f.id ? 'on' : ''}" data-blforn="${f.id}" type="button">${esc(f.nome)} · ${(f.cosa || []).map(k => UTILS[k] ? UTILS[k][0] : '').join(' + ')}</button>`).join('')}</div>` : ''}
        <div class="chips ut-pick ${forn.length ? 'is-alt' : ''}">${Object.entries(UTILS).map(([k, [l]]) => `<button class="chip ${!b.forn && (b.cosa || []).includes(k) ? 'on' : ''}" data-utpick="${k}" type="button">${l}</button>`).join('')}</div>
        ${forn.length ? '<p class="field-help" style="text-align:left">Scegli un fornitore, oppure solo cosa c\'è dentro.</p>' : ''}
        ${docField('Foto della bolletta')}
        <div class="field-row">
          <label class="field"><span>Periodo dal mese</span><input class="input" name="da" type="month" value="${esc(b.da || ym(prev))}"></label>
          <label class="field"><span>al mese</span><input class="input" name="a" type="month" value="${esc(b.a || ym(now))}"></label>
        </div>
        <div class="field-row">
          <label class="field"><span>Importo</span><input class="input input-eur" name="importo" inputmode="decimal" ${billPay(id) ? 'readonly' : ''} value="${b.importo ? (b.importo / 100).toFixed(2).replace('.', ',') : ''}" placeholder="0,00 €" autocomplete="off"></label>
          <label class="field"><span>Scadenza</span><input class="input" name="scad" type="date" value="${esc(b.scad || '')}"></label>
        </div>
        ${billPay(id) ? `<div class="bp-done">${icon('check')}<span>Pagata da ${esc(nick(billPay(id).by))} e divisa nei Conti</span><button class="act" data-billundo="${id}" type="button"><span>Togli</span></button></div>` : `<label class="check-row"><input type="checkbox" name="pagata" ${b.pagata ? 'checked' : ''}><span>Già pagata e già divisa tra voi</span></label>`}
        <p class="login-err" id="ibErr" role="alert"></p>
        <button class="btn btn-block" type="submit">${icon('check')}Salva</button>
        ${id === 'new' ? '' : `<button class="btn-text g-kdel" data-idel="bollette/${id}" type="button">${icon('trash')}Togli questa bolletta</button>`}
      </form>`);
      return drawDocThumbs();
    }
  }
  const SCREENS = { info: renderInfo, oggi: renderOggi, turni: renderTurni, spesa: renderSpesa, bacheca: renderBacheca, gestione: renderGestione, chat: renderChat };
  let chatWith = null;
  let lastScreen = null;
  const waitHtml = () => `<div class="screen waiting-data"><div class="card empty">${icon('clock', 'ic-xl')}<p><b>Mi sto collegando alla casa…</b><br><small>Se ci mette troppo, controlla la connessione.</small></p></div></div>`;
  const ORDER = ['oggi', 'turni', 'spesa', 'bacheca', 'chat'];
  let justDone = false;

  let keptDrafts = {};
  let lastSig = '', pendingRender = false, chatCount = 0;
  function render() {
    if (!me()) { const g = $('#gate'); if (!g || g.hidden) openGate('who'); return; }
    const id = me();
    refreshSheet();
    $('#meChip').innerHTML = `${av(id)}<span>${nick(id)}</span>`;
    const drafts = { ...keptDrafts };
    document.querySelectorAll('main form [name]').forEach(el => { if (el.value) drafts[`${el.form.dataset.form}|${el.form.dataset.id || ''}|${el.name}`] = el.value; });
    if (lim) keptDrafts = drafts; // senza rete la pagina cambia: quello che stavi scrivendo torna dopo
    const fEl = document.activeElement?.closest?.('main form');
    const focusKey = fEl ? `${fEl.dataset.form}|${fEl.dataset.id || ''}|${document.activeElement.name}` : null;
    const view = $('#view');
    // mentre la home si "spacchetta" non si ridisegna niente: i dati nuovi arrivano subito dopo, senza far ripartire le animazioni
    if (document.body.classList.contains('unboxing') && lastScreen === screen) { pendingRender = true; return; }
    const html = lim ? limHtml() : ready ? SCREENS[screen]() : waitHtml();
    // se non è cambiato niente (Firebase manda spesso gli stessi dati) la pagina resta com'è
    const sig = html.replace(/<span class="cd-u">[\s\S]*?<\/small><\/span>/g, '');
    if (sig === lastSig && lastScreen === screen && view.firstElementChild) return;
    lastSig = sig;
    view.innerHTML = html;
    const sc = view.querySelector('.screen');
    if (lastScreen === screen) sc?.classList.add('no-anim');
    else if (lastScreen) sc?.classList.add(ORDER.indexOf(screen) > ORDER.indexOf(lastScreen) ? 'from-right' : 'from-left');
    const screenChanged = lastScreen !== screen;
    lastScreen = screen;
    document.body.classList.toggle('on-home', screen === 'oggi');
    document.body.classList.add('has-head');
    updateDock();
    // cambiando pagina il colore della barra cambia subito (la dissolvenza è solo scorrendo)
    if (screenChanged) { document.body.classList.add('top-swap'); setTimeout(() => document.body.classList.remove('top-swap'), 120); }
    onScroll();
    if (justDone) { view.querySelector('#today')?.classList.add('just-done'); justDone = false; }
    document.querySelectorAll('main form [name]').forEach(el => {
      const k = `${el.form.dataset.form}|${el.form.dataset.id || ''}|${el.name}`;
      if (drafts[k]) { el.value = drafts[k]; delete keptDrafts[k]; }
      if (k === focusKey) el.focus({ preventScroll: true });
    });
    // piccole animazioni dopo un'azione
    // messaggi lunghi: "Leggi tutto" solo se il testo è davvero tagliato
    view.querySelectorAll('.post-text.clamp').forEach(el => {
      if (el.scrollHeight > el.clientHeight + 2) el.insertAdjacentHTML('afterend', `<button class="read-more" data-moretext="${el.dataset.tid}" type="button">Leggi tutto</button>`);
      else el.classList.remove('clamp');
    });
    fillPhotos();
    updateSirio();
    if (screen === 'chat') { const n = view.querySelectorAll('.msg').length; if (screenChanged || n !== chatCount) window.scrollTo({ top: document.body.scrollHeight }); chatCount = n; }
    if (poppedReact) { document.querySelector(`[data-react="${poppedReact[0]}"][data-r="${CSS.escape(poppedReact[1])}"]`)?.classList.add('pop'); document.querySelector(`[data-whoreact="${poppedReact[0]}"]`)?.classList.add('pop'); poppedReact = null; }
    if (justDoneTask) { document.querySelectorAll(`[data-done="${justDoneTask}"]`).forEach(el => el.closest('.task')?.classList.add('just-done-row')); justDoneTask = null; }
    justReplied = null;
    document.querySelectorAll('.nav-item[data-go]').forEach(b => {
      const on = b.dataset.go === (screen === 'chat' ? 'bacheca' : screen);
      const was = b.classList.contains('active');
      b.classList.toggle('active', on);
      if (on && !was && !calm()) { b.classList.remove('tap'); void b.offsetWidth; b.classList.add('tap'); }
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    const n = openMisses().length;
    const badge = $('#spesaBadge');
    bump(badge, n);
    const seen = Number(localStorage.getItem(LS_SEEN) || 0);
    const unread = (screen === 'bacheca' ? 0 : posts().filter(p => p.type !== 'manca' && !LIVE_TYPES.includes(p.type) && p.author !== id && p.at > seen).length) + dmUnread();
    bump($('#bachecaBadge'), unread);
    // numero sull'icona dell'app: cose da comprare + messaggi non letti
    if (!lim && 'setAppBadge' in navigator) { const tot = n + unread; (tot ? navigator.setAppBadge(tot) : navigator.clearAppBadge()).catch(() => {}); }
  }
  // esplosione di emoji, caotica come su Instagram
  function emoBurst(from, e) {
    if (calm() || !from) return;
    const r = from.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    for (let i = 0; i < 14; i++) {
      const s = document.createElement('i');
      s.className = 'emo-fly';
      s.textContent = e;
      s.style.left = x + 'px'; s.style.top = y + 'px';
      document.body.appendChild(s);
      const dx = (Math.random() - .5) * 220, dy = -80 - Math.random() * 260, rot = (Math.random() - .5) * 120, sc = .7 + Math.random() * 1.1;
      s.animate([
        { transform: 'translate(-50%,-50%) scale(.2) rotate(0deg)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx * .6}px), calc(-50% + ${dy * .6}px)) scale(${sc}) rotate(${rot * .6}deg)`, opacity: 1, offset: .55 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(${sc * .8}) rotate(${rot}deg)`, opacity: 0 }
      ], { duration: 700 + Math.random() * 500, delay: Math.random() * 120, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' }).onfinish = () => s.remove();
    }
  }
  // tutte le emoji: una griglia e, sotto, un campo per sceglierla dalla tastiera
  function openEmojiSheet(id) {
    const mineE = emo(((state.posts[id] || {}).reacts || {})[me()] || '');
    openSheet(`${sheetHead('Reagisci')}
      <div class="emo-grid">${EMO_ALL.map(e => `<button class="react emo-b ${mineE === e ? 'on' : ''}" data-react="${id}" data-r="${e}" type="button" aria-label="${e}">${e}</button>`).join('')}</div>
      <label class="emo-kb">${icon('chat')}<input class="emo-in" data-emoin="${id}" type="text" maxlength="16" autocomplete="off" placeholder="Altra emoji? Scrivila dalla tastiera" aria-label="Scrivi un'emoji dalla tastiera"></label>`);
  }
  document.addEventListener('input', e => {
    const inp = e.target.closest('[data-emoin]');
    if (!inp) return;
    const em = firstEmoji(inp.value);
    if (!em) { if (inp.value.trim()) inp.value = ''; return; }
    const id = inp.dataset.emoin;
    if (!state.posts[id]) return;
    poppedReact = [id, em];
    inp.blur();
    closeSheet();
    setTimeout(() => emoBurst(document.querySelector(`[data-emopick="${id}"]`), em), 250);
    setPath(`posts/${id}/reacts/${me()}`, em);
  });
  // ---------- tenendo premuta una reazione si vede chi l'ha messa ----------
  let pressT = null, pressFired = false;
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('.react[data-react]');
    pressFired = false;
    if (!b) return;
    clearTimeout(pressT);
    pressT = setTimeout(() => {
      const p = state.posts[b.dataset.react];
      const who = Object.keys((p && p.reacts) || {}).filter(u => emo(p.reacts[u]) === b.dataset.r && PEOPLE[u]);
      pressFired = true;
      navigator.vibrate?.(10);
      toast(who.length ? `${b.dataset.r} ${who.map(nick).join(', ')}` : `${b.dataset.r} ancora nessuno`, 'chat', 'info');
    }, 450);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => document.addEventListener(t, () => clearTimeout(pressT), true));
  document.addEventListener('click', e => { if (pressFired && e.target.closest('.react[data-react]')) { e.stopPropagation(); e.preventDefault(); pressFired = false; } }, true);
  document.addEventListener('contextmenu', e => { if (e.target.closest('.react[data-react]')) e.preventDefault(); });

  // ---------- tasto fluttuante di Spesa e Bacheca, fratello di quello del Sirio ----------
  const fabEl = document.createElement('button');
  fabEl.id = 'fab'; fabEl.type = 'button'; fabEl.hidden = true;
  document.body.appendChild(fabEl);
  let fabKind = '';
  function updateFab() {
    const k = !me() || !ready || lim ? '' : screen === 'spesa' ? (spTab === 'conti' ? 'paga' : 'lista') : screen === 'bacheca' ? 'post' : '';
    fabEl.hidden = !k;
    document.body.classList.toggle('has-fab', !!k);
    if (!k) { fabKind = ''; return; }
    const nav = document.querySelector('.nav');
    fabEl.style.bottom = (nav ? window.innerHeight - nav.getBoundingClientRect().top + 12 : 100) + 'px';
    if (k !== fabKind) {
      fabKind = k;
      const [attr, ic, t] = { lista: ['spadd', 'plus', 'Aggiungi'], paga: ['pay', 'plus', 'Ho pagato io'], post: ['write', 'matita', 'Scrivi'] }[k];
      delete fabEl.dataset.spadd; delete fabEl.dataset.pay; delete fabEl.dataset.write;
      fabEl.dataset[attr] = attr === 'pay' ? 'new' : '1';
      fabEl.className = 'fab-' + k;
      fabEl.innerHTML = `<span class="fab-ic">${icon(ic)}</span><b>${t}</b>`;
    }
    fabLate();
  }
  // in Bacheca in alto c'è già "Che succede in casa?": il tasto arriva quando quello esce dallo schermo
  function fabLate() {
    const c = fabKind === 'post' && document.querySelector('.composer');
    fabEl.classList.toggle('off', !!c && c.getBoundingClientRect().bottom > 90);
  }
  window.addEventListener('scroll', fabLate, { passive: true });
  window.addEventListener('resize', updateFab);

  // ---------- riga per scrivere, fissa sopra la barra in basso (chat private) ----------
  let dockMode = null;
  let dockKeep = null; // testo scritto quando è caduta la rete
  function updateDock() {
    const mode = me() && !lim && screen === 'chat' ? 'dm:' + chatWith : ''; // la riga per scrivere resta solo nelle chat private
    updateFab();
    const d = $('#dock');
    if (!d || mode === dockMode) return placeDock();
    const inp = d.querySelector('.dock-in');
    if (lim && dockMode && inp && inp.value) dockKeep = { mode: dockMode, v: inp.value };
    dockMode = mode;
    d.hidden = !mode;
    document.body.classList.toggle('has-dock', !!mode);
    d.dataset.form = mode.startsWith('dm:') ? 'dm' : mode;
    d.innerHTML = mode.startsWith('dm:')
      ? `<button class="dock-side dock-cam" data-pickphoto="${chatWith}" type="button" aria-label="Manda una foto">${icon('camera')}</button><textarea class="dock-in" name="text" rows="1" maxlength="1000" placeholder="Scrivi a ${esc(nick(chatWith))}…" aria-label="Scrivi a ${esc(nick(chatWith))}" enterkeyhint="send"></textarea>
         <button class="dock-send" type="submit" aria-label="Invia">${icon('send')}</button>`
      : '';
    if (mode && dockKeep && dockKeep.mode === mode) { const i2 = d.querySelector('.dock-in'); i2.value = dockKeep.v; dockKeep = null; i2.dispatchEvent(new Event('input', { bubbles: true })); }
    placeDock();
  }
  // sopra la barra in basso; con la tastiera aperta, appena sopra la tastiera
  function placeDock() {
    const d = $('#dock');
    if (!d || d.hidden) return;
    const vv = window.visualViewport;
    let b;
    if (document.body.classList.contains('typing') && vv) b = Math.max(8, window.innerHeight - (vv.offsetTop + vv.height) + 8);
    else { const nav = document.querySelector('.nav'); b = nav ? window.innerHeight - nav.getBoundingClientRect().top + 10 : 90; }
    d.style.bottom = b + 'px';
  }
  window.visualViewport?.addEventListener('resize', placeDock);
  window.visualViewport?.addEventListener('scroll', placeDock);
  window.addEventListener('resize', placeDock);
  // scrivendo in un altro campo (es. Rispondi) la riga in basso si fa da parte: un solo campo sopra la tastiera
  document.addEventListener('focusin', e => { document.body.classList.toggle('dock-away', isField(e.target) && !e.target.closest('#dock')); setTimeout(placeDock, 80); });
  document.addEventListener('focusout', () => setTimeout(() => { if (!isField(document.activeElement)) document.body.classList.remove('dock-away'); }, 60));
  document.addEventListener('focusout', () => setTimeout(placeDock, 140));
  document.addEventListener('input', e => {
    if (e.target.matches?.('textarea') && e.target.form?.querySelector('[data-smart]')) updateSmart(e.target);
    if (e.target.matches?.('#dock textarea')) { const t = e.target; t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 120) + 'px'; }
    if (e.target.closest?.('#dock')) $('#dock').classList.toggle('has-text', !!e.target.value.trim());
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && e.target.matches?.('#dock textarea')) { e.preventDefault(); $('#dock').requestSubmit(); }
  });

  // Home: il riquadro di oggi si rimpicciolisce scorrendo e diventa una barretta in alto
  let scrollTick = false;
  function onScroll(e) {
    if (!e) return updateTop(); // dopo un render: subito, senza aspettare il fotogramma
    if (scrollTick) return;
    scrollTick = true;
    requestAnimationFrame(() => { scrollTick = false; updateTop(); });
  }
  function updateTop() {
    {
      const y = window.scrollY;
      const top = document.querySelector('.top');
      const th = top ? top.offsetHeight : 60;
      document.documentElement.style.setProperty('--top-h', th + 'px');
      // la barra prende il colore della testata finché la testata le passa sotto
      const head = document.querySelector('.screen > .today, .screen > .phead');
      const hero = document.getElementById('today');
      let under = false, mini = false;
      if (head) {
        const hb = head.getBoundingClientRect().bottom;
        under = hb > th + 2;
        document.documentElement.style.setProperty('--top-col', getComputedStyle(head).backgroundColor);
        // Home: quando il riquadro di oggi è passato, la barretta esce da sotto la barra
        if (hero === head) mini = hb < th + 30;
      }
      document.body.classList.toggle('scrolled', head ? !under && !mini : y > 4);
      document.body.classList.toggle('mini-on', mini);
    }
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
    s = toScreen(s);
    if (!SCREENS[s]) return;
    if (!ready) { startPage = ''; startChat = null; } // ha già scelto dove andare: la notifica non lo sposta più
    screen = s;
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
  let sheetTimer = null, sheetDrafts = {};
  const sheetFields = () => [...document.querySelectorAll('#sheet form [name]')].filter(el => el.form && /^(post|poll|miss|evento|swap)$/.test(el.form.dataset.form) && !el.readOnly && el.type !== 'hidden' && el.type !== 'checkbox' && el.type !== 'date' && el.type !== 'time');
  let sheetSeq = 0;
  function openSheet(html) {
    clearTimeout(sheetTimer);
    // le bozze scritte in un foglio restano se si passa a un altro e si torna
    sheetFields().forEach(el => { sheetDrafts[`${el.form.dataset.form}|${el.name}`] = el.value; });
    if (!$('#sheet').classList.contains('open')) lastFocus = document.activeElement;
    const sh = $('#sheet');
    const wasOpen = sh.classList.contains('open') && !sh.hidden;
    const prevKind = sh.dataset.kind || '';
    const oldH = wasOpen ? sh.offsetHeight : 0;
    sh.innerHTML = `<div class="sheet-grip"></div>${html}`;
    sh.dataset.kind = (html.match(/class="nh" data-kind="(\w+)"/) || [])[1] || (html.includes('class="new-head"') ? 'menu' : '');
    const order = ['menu', 'manca', 'post', 'evento', 'cambio'];
    const ni = order.indexOf(sh.dataset.kind), oi = order.indexOf(prevKind);
    // passando da un foglio all'altro: il contenuto scivola dal lato giusto e l'altezza cambia morbida
    sh.classList.remove('nk-r', 'nk-l');
    if (wasOpen && ni >= 0 && oi >= 0 && ni !== oi) {
      void sh.offsetWidth;
      sh.classList.add(ni > oi ? 'nk-r' : 'nk-l');
      const newH = sh.offsetHeight;
      if (Math.abs(newH - oldH) > 4 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        sh.style.height = oldH + 'px';
        void sh.offsetHeight;
        sh.style.transition = 'height .32s cubic-bezier(.2, .8, .2, 1), transform .4s var(--spring)';
        sh.style.height = newH + 'px';
        clearTimeout(sh._hT);
        sh._hT = setTimeout(() => { sh.style.height = ''; sh.style.transition = ''; }, 340);
      }
    }
    sheetFields().forEach(el => { const v = sheetDrafts[`${el.form.dataset.form}|${el.name}`]; if (v && !el.value) el.value = v; });
    sh.hidden = false;
    const seq = ++sheetSeq;
    requestAnimationFrame(() => { if (seq !== sheetSeq || sh.hidden) return; sh.classList.add('open'); $('#backdrop').classList.add('open'); });
    document.body.classList.add('sheet-open');
    setTimeout(() => sh.querySelector('button, input')?.focus({ preventScroll: true }), 50);
  }
  function closeSheet() {
    const sh = $('#sheet');
    if (sh.hidden || sh.dataset.locked === '1') return;
    sheetSeq++;
    sh.classList.remove('open');
    $('#backdrop').classList.remove('open');
    document.body.classList.remove('sheet-open');
    sheetTimer = setTimeout(() => { sh.hidden = true; }, 300);
    $('#meChip').setAttribute('aria-expanded', 'false');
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
    g.dataset.stage = stage;
    g.classList.remove('leaving');
    document.body.classList.add('gate-open');
    const body = $('#gateBody');
    if (stage === 'splash') {
      g.classList.add('splash');
      body.innerHTML = '';
      return;
    }
    g.classList.remove('splash');
    // nella password il colore della persona riempie lo schermo
    IDS.forEach(p => g.classList.remove('p-' + p));
    g.classList.toggle('is-person', stage === 'login');
    if (stage === 'login') g.classList.add('p-' + id);
    const cur = me();
    if (stage === 'who') {
      body.innerHTML = `<div class="gate-step" key="who">
        <h1 class="gate-title">Chi sei?</h1>
        <p class="gate-sub">Scegli il tuo profilo per entrare in casa.</p>
        <div class="who-grid">${IDS.map((p, i) => `<button class="who p-${p}" style="--i:${i}" data-me="${p}" type="button">
          <span class="who-ini">${PEOPLE[p].ini}</span><b>${nick(p)}</b>${PEOPLE[p].real ? `<small>${PEOPLE[p].real}</small>` : ''}</button>`).join('')}</div>
        ${cur ? `<button class="text-btn text-muted" data-gate="cancel" type="button">${icon('left')}Torna a ${nick(cur)}</button>` : ''}
      </div>`;
      setTimeout(() => body.querySelector('.who')?.focus({ preventScroll: true }), 400);
    } else {
      body.innerHTML = `<div class="gate-step">
        <button class="gate-back" data-gate="who" type="button">${icon('left')}<span>Cambia profilo</span></button>
        <div class="login-who p-${id}">${av(id)}<b>Ciao ${nick(id)}</b><small>Scrivi la tua password</small></div>
        <form data-form="login" data-id="${id}" class="gate-form" action="#" method="post">
          <input class="sr-only" type="email" name="username" autocomplete="username" value="${emailOf(id)}" readonly tabindex="-1" aria-hidden="true">
          <label class="pin-wrap"><input class="input pin" name="pin" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false" maxlength="20" placeholder="••••••••" aria-label="Password di ${nick(id)}"><button class="pin-eye" type="button" data-eye="1" aria-label="Mostra la password">${icon('eye')}</button></label>
          <p class="login-err" id="loginErr" role="alert"></p>
          <button class="btn btn-block login-go" type="submit"><span>Entra</span></button>
          <p class="login-hint">${icon('lock')}Con Face ID il Portachiavi la scrive da solo</p>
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
    if (ready && openStart()) { setTimeout(maybeNews, 1200); return; }
    if (lim) { screen = 'turni'; document.body.classList.remove('logo-flown'); render(); return; }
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
    setTimeout(maybeNews, calm() ? 300 : 2700);
  }
  // aperta da una notifica di chat privata (?chat=nome): dopo l'apertura si va dritti in quella chat
  let startChat = new URLSearchParams(location.search).get('chat');
  if (startChat) history.replaceState(null, '', location.pathname);
  // aperta da una notifica: Spesa o chat (serve che i dati ci siano già)
  function openStart() {
    if (startPage && me()) { screen = toScreen(startPage); startPage = ''; startChat = null; render(); return true; }
    return openChatAtStart();
  }
  function openChatAtStart() {
    const c = startChat;
    startChat = null;
    if (!c || !chatsOn() || !PEOPLE[c] || !me() || c === me()) return false;
    chatWith = c; screen = 'chat'; render();
    return true;
  }
  function boot() {
    if (calm()) { me() ? unbox() : openGate('who'); return; }
    openGate('splash');
    const t0 = Date.now(), min = me() ? 1800 : 1600;
    // il logo resta finché arrivano i dati, al massimo 6 secondi (o finché si tocca)
    const go2 = e => {
      if (!e && me() && !ready && !lim && Date.now() - t0 < 6000) return;
      onReady = null;
      clearTimeout(timer); clearTimeout(late);
      gateEl().removeEventListener('click', go2);
      if (!gateEl().classList.contains('splash')) return; // nel frattempo si è aperta la password
      if (me()) leaveGate(); else openGate('who');
    };
    const timer = setTimeout(go2, min), late = setTimeout(go2, 6000);
    onReady = () => { if (!gateEl().classList.contains('splash')) { onReady = null; if (lim) { if ($('#gate')?.hidden !== false) { screen = 'turni'; render(); } return; } return firstData(); } if (Date.now() - t0 >= min) go2(); };
    gateEl().addEventListener('click', go2);
  }

  function logout() {
    localStorage.removeItem(LS_ME);
    clearTimeout(copyT); localStorage.removeItem(LS_COPY); localStorage.removeItem(LS_COPYAT);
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
  // righe delle impostazioni: icona, nome, valore
  const setGrp = (t, rows) => `<section class="set">${t ? `<p class="sp-kick">${t}</p>` : ''}<div class="set-card">${rows}</div></section>`;
  const setRow = (attr, col, ic, t, val = '', cls = '') => `<button class="set-row ${cls}" ${attr} type="button"><span class="set-ic sc-${col}">${icon(ic)}</span><span class="set-t">${t}</span>${val ? `<small>${val}</small>` : ''}${icon('right')}</button>`;
  function profileA() {
    const { id, t, st, aw, ps, day, isCalm } = profCommon();
    if (!id) return '';
    return `<div class="prof prof-b">
      <div class="pa-card p-${id}">
        <div class="pa-top">${av(id, 'pr-av')}<div class="pr-who"><b>${nick(id)}</b><small>${MONTHS_LONG[new Date(t).getUTCMonth()]} in casa DEMK</small></div>
          <button class="x-btn pr-x" data-close type="button" aria-label="Chiudi">${icon('x')}</button></div>
        <div class="pa-stats"><span><b>${st.turni}</b>turni</span><span><b>${lim && !ready ? '–' : st.spesa}</b>spesa</span><span><b>${st.cambi}</b>cambi</span></div>
      </div>
      ${setGrp('In casa',
        setRow('data-menu="away"', 'blue', 'valigia', 'Fuori casa', aw ? `fino a ${DOW_LONG[dowOf(aw.to)]} ${fmt(aw.to)}` : 'No') +
        setRow('data-menu="info"', 'yellow', 'casa', 'Info casa', 'Wifi e numeri') +
        (isManager(id) ? setRow('data-menu="gestione"', 'purple', 'utenti', 'Gestione casa', 'Gestore') : ''))}
      ${setGrp('Questo telefono',
        (ps === 'off' ? '' : setRow('data-menu="push"', 'red', 'alert', 'Notifiche', ps === 'granted' ? (myPrefs().zitto?.on ? `Silenzio ${esc(myPrefs().zitto.da)}–${esc(myPrefs().zitto.a)}` : 'Attive') : ps === 'denied' ? 'Bloccate' : 'Spente')) +
        `<div class="set-row"><span class="set-ic sc-orange">${icon(day ? 'sole' : 'luna')}</span><span class="set-t">Tema</span><span class="set-seg"><button class="${day ? 'on' : ''}" data-menu="${day ? 'fermo' : 'theme'}" data-val="day" type="button" aria-pressed="${day}">Giorno</button><button class="${day ? '' : 'on'}" data-menu="${day ? 'theme' : 'fermo'}" data-val="night" type="button" aria-pressed="${!day}">Notte</button></span></div>` +
        `<button class="set-row" data-menu="calm" type="button" role="switch" aria-checked="${!isCalm}"><span class="set-ic sc-green">${icon('stella')}</span><span class="set-t">Animazioni</span><span class="set-sw ${isCalm ? '' : 'on'}"><i></i></span></button>`)}
      ${setGrp('',
        setRow('data-menu="news"', 'orange', 'fiamma', 'Novità', 'Cosa è cambiato') +
        setRow('data-menu="account"', 'grey', 'lock', 'Account', 'Password, uscita'))}
      <p class="menu-foot"><span class="dot ${db && !lim ? 'on' : ''}"></span>${lim ? netTitle() : ready ? 'Sincronizzato con la casa' : 'Mi sto collegando…'}</p>
    </div>`;
  }
  function openAccount() {
    $('#sheet').dataset.locked = '0';
    openSheet(`${sheetHead('Account', 'data-menu="profile"')}${setGrp('',
      (FB_ON ? setRow('data-menu="pass"', 'blue', 'lock', 'Cambia password') : '') +
      setRow('data-menu="who"', 'purple', 'swap', 'Cambia utente') +
      setRow('data-menu="logout"', 'red', 'logout', 'Esci', '', 'is-danger'))}`);
  }
  // quali notifiche ricevere (casa/prefs/{persona}): le legge il "postino" prima di mandarle
  const NTF = [['turni', 'Turni e faccende', 'Promemoria, cambi, richiami'], ['spesa', 'Spesa', 'Cosa manca, chi è al super'], ['bacheca', 'Bacheca', 'Messaggi, eventi, sondaggi, ospiti'], ['chat', 'Chat private', 'Chi ti scrive in privato'], ['bollette', 'Bollette', 'Quando arrivano e prima che scadano']];
  const myPrefs = () => (state.prefs || {})[me()] || {};
  function ntfInner() {
    const p = myPrefs(), z = p.zitto || {}, ps = pushState();
    const tog = (k, on, t, sub) => `<button class="g-tog ${on ? 'on' : ''}" data-ntf="${k}" type="button" role="switch" aria-checked="${on}"><span class="gs-txt"><b>${t}</b><small>${sub}</small></span><span class="gs-knob" aria-hidden="true"><i></i></span></button>`;
    return `<div class="ntf">
      ${ps === 'granted' ? '' : `<div class="ntf-off"><p>${ps === 'denied' ? 'Su questo telefono le notifiche sono bloccate: riattivale nelle impostazioni del telefono.' : ps === 'install' ? 'Su iPhone: Condividi → Aggiungi alla schermata Home, poi apri l\'app da lì.' : ps === 'no' ? 'Questo telefono non supporta le notifiche.' : 'Su questo telefono le notifiche sono spente.'}</p>${ps === 'default' ? `<button class="btn btn-block" data-ntfon="1" type="button">${icon('alert')}Attivale</button>` : ''}</div>`}
      <p class="sp-kick">Cosa vuoi ricevere</p>
      ${NTF.filter(([k]) => k !== 'chat' || chatsOn()).map(([k, t, sub]) => tog(k, p[k] !== false, t, sub)).join('')}
      <p class="sp-kick">Silenzio</p>
      ${tog('zitto', !!z.on, 'Orario di silenzio', z.on ? 'Quello che arriva te lo dico dopo' : 'Per esempio di notte')}
      ${z.on ? `<div class="field-row"><label class="field"><span>Dalle</span><input class="input" type="time" data-ntfora="da" value="${esc(z.da)}"></label><label class="field"><span>Alle</span><input class="input" type="time" data-ntfora="a" value="${esc(z.a)}"></label></div>` : ''}
      <p class="g-hint">Vale per tutti i tuoi telefoni. L'avviso della tua lavatrice arriva sempre, tranne durante il silenzio.</p></div>`;
  }
  function openNtf() { $('#sheet').dataset.locked = '0'; openSheet(`${sheetHead('Notifiche')}${ntfInner()}`); }
  document.addEventListener('change', e => {
    const k = e.target.dataset?.ntfora;
    if (!k || !e.target.value) return;
    if (!ready || lim) return waitToast();
    setPath(`prefs/${me()}/zitto/${k}`, e.target.value).then(() => toast('Salvato', 'check')).catch(() => {});
  });
  // fogli aperti che seguono i dati: storico e notifiche
  function refreshSheet() {
    const sh = $('#sheet');
    if (sh.hidden) return;
    const st = sh.querySelector('.sto'), nt = sh.querySelector('.ntf');
    const ev = sh.querySelector('.evs');
    const put = (el, html) => { if (el._h !== html) { el.outerHTML = html; const n = sh.querySelector('.' + el.className); if (n) n._h = html; } };
    if (ev) { if (evLive((state.posts || {})[ev.dataset.id])) put(ev, evInner(ev.dataset.id)); else closeSheet(); }
    if (st) put(st, storicoInner());
    if (nt && !nt.contains(document.activeElement?.closest?.('input'))) put(nt, ntfInner());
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
  // testata comune dei fogli: indietro (se si arriva dal "+"), titolo, chiudi
  // ---------- Novità: slide da scorrere, compaiono una volta dopo un aggiornamento ----------
  // Per un nuovo giro: alza NEWS_VER e metti un gruppo nuovo in cima a DECKS (all'aggiornamento si apre solo il primo). Ogni slide è { t: titolo, s: una riga, m: pezzi del disegno }.
  // Un pezzo è [colore, prima, dopo, scritta, scritta dopo, icona]; "prima" e "dopo" sono [x, y, larghezza, altezza] in %,
  // null se quel pezzo non c'era o non c'è più. Colori: r b s y t p g o, n grigio, w carta, k solo testo.
  const NEWS_VER = 5;
  const LS_NEWS = 'casaDemk.newsSeen';
  const FULL = (y, h) => [0, y, 100, h];
  // un errore sistemato: era rosso, diventa verde
  const fixed = l => l.flatMap(([a, b], k) => { const y = k * 26; return [['r', FULL(y, 22), [0, y, 100, 22, 0], a, '', 'x'], ['g', null, FULL(y, 22), b, '', 'check']]; });
  const DECKS = [
  { t: 'Ultime novità', ic: 'stella', col: 'orange', n: [
    { t: 'Un tasto, una domanda', s: 'In Spesa tocca "Aggiungi": è da comprare o l\'hai comprato?', m: [
      ['n', FULL(0, 40), [0, 0, 100, 26], 'La tua lista'],
      ['n', FULL(80, 20), [25, 34, 50, 18], 'Cosa manca?', 'Aggiungi', '', 'plus'],
      ['r', null, [0, 60, 49, 40], 'È da comprare', '', 'cart'], ['g', null, [51, 60, 49, 40], 'L\'ho comprato', '', 'check']] },
    { t: 'Spesa a colpo d\'occhio', s: 'In alto leggi subito cosa manca e quanto devi.', m: [
      ['p', [0, 0, 49, 18], [0, 0, 49, 34], 'Lista', 'Lista: 2 cose', '', 'cart'], ['p', [51, 0, 49, 18], [51, 0, 49, 34], 'Conti', 'Devi 7,20 €', '', 'grafico'],
      ['n', FULL(24, 22), [0, 40, 100, 0, 0], 'Ho pagato io'], ['r', null, [0, 42, 49, 26], 'Devi'], ['g', null, [51, 42, 49, 26], 'Ti devono'],
      ['w', FULL(52, 48), FULL(75, 25), 'Chi deve a chi']] },
    { t: 'Bacheca più social', s: 'Scrivi in alto, metti un cuore con due tocchi, rispondi sotto.', m: [
      ['n', FULL(82, 18), FULL(0, 20), 'Scrivi alla casa…', 'Che succede in casa?'],
      ['w', FULL(0, 24), FULL(26, 44), 'Marco: arrivo tardi'], ['w', FULL(28, 24), [0, 74, 100, 0, 0], 'Leryn: chi cucina?'], ['w', FULL(56, 20), [0, 80, 100, 0, 0], 'Davide: ok'],
      ['r', null, [0, 76, 24, 24], '', '', 'cuore'], ['b', null, [27, 76, 24, 24], '3', '', 'chat'], ['n', null, [54, 76, 46, 24], 'Rispondi…']] },
    { t: 'Rispondi dalla Bacheca', s: 'Eventi, pulizie e cambi hanno i pulsanti dentro il messaggio.', m: [
      ['o', FULL(12, 26), FULL(4, 92), '', '', ''], ['k', FULL(12, 26), FULL(12, 26), 'Cena stasera', '', 'cena'],
      ['n', FULL(48, 26), [6, 62, 88, 26, 0], 'Apri per rispondere'], ['w', null, [6, 60, 43, 28], 'Ci sono'], ['n', null, [51, 60, 43, 28], 'Non posso']] },
    { t: 'Impostazioni in ordine', s: 'Righe chiare: a sinistra cosa, a destra com\'è adesso.', m: [
      ['b', [0, 0, 49, 32], FULL(0, 18), 'Fuori casa', 'Fuori casa: no', 'valigia'], ['r', [51, 0, 49, 32], FULL(41, 18), 'Notifiche', 'Notifiche: attive', 'alert'],
      ['p', [0, 36, 49, 32], FULL(61.5, 18), 'Tema', 'Giorno | Notte', 'luna'], ['o', [51, 36, 49, 32], FULL(82, 18), 'Animazioni', 'Animazioni: sì', 'stella'],
      ['y', FULL(74, 26), FULL(20.5, 18), 'Info casa', '', 'casa']] }] },
  { t: 'Schermate più semplici', ic: 'casa', col: 'blue', n: [
    { t: 'Menù aggiornato', s: 'Il "+" passa da undici scelte a sei.', m: [
      ['r', [0, 0, 49, 17], [0, 0, 49, 31], 'Manca qualcosa', '', 'carta'], ['b', [51, 0, 49, 17], [51, 0, 49, 31], 'Scrivi alla casa', '', 'chat'],
      ['s', [0, 53, 49, 17], [0, 34.5, 49, 31], 'Lavatrice', '', 'bolle'], ['y', [51, 53, 49, 17], [51, 34.5, 49, 31], 'Sono al super', '', 'cart'],
      ['t', [0, 38, 100, 13], [0, 69, 49, 31], 'Chiedi a tutti', 'Proponi a tutti', 'festa'], ['p', [51, 72, 49, 13], [51, 69, 49, 31], 'Ospiti', 'Ospiti o fuori', 'valigia'],
      ['o', [0, 19, 49, 17], [0, 69, 49, 31, 0], 'Organizza'], ['g', [51, 19, 49, 17], [51, 100, 49, 10, 0], 'Cambio turno'],
      ['n', [0, 72, 49, 13], [0, 69, 49, 31, 0], 'Cena stasera?'], ['n', [0, 87, 49, 13], [0, 69, 49, 31, 0], 'Sondaggio'], ['n', [51, 87, 49, 13], [51, 69, 49, 31, 0], 'Fuori casa']] },
    { t: 'Spesa divisa in due', s: 'Lista per comprare, Conti per soldi e bollette.', m: [
      ['p', [0, 0, 100, 14], [0, 0, 49, 17], 'Spesa', 'Lista'], ['p', null, [51, 0, 49, 17], 'Conti'],
      ['w', [0, 18, 100, 30], [0, 21, 49, 79], 'Da comprare', '', 'cart'],
      ['g', [0, 52, 100, 22], [51, 21, 49, 24], 'Chi deve a chi'], ['o', null, [51, 48.5, 49, 24], 'Bollette', '', 'fiamma'], ['n', [0, 78, 100, 22], [51, 76, 49, 24], 'Movimenti']] },
    { t: 'Preso con un tocco', s: 'Prezzo e foto dello scontrino li aggiungi dopo, se vuoi.', m: [
      ['w l', [0, 0, 100, 21], [0, 0, 100, 21], 'Carta igienica'], ['w l', [0, 25, 100, 21], [0, 25, 100, 21], 'Olio'], ['w l', [0, 50, 100, 21], [0, 50, 100, 21], 'Sapone'],
      ['p', [70, 4, 26, 13], [4, 4, 11, 13], 'Preso', ' ', '', 'check'], ['p', [70, 29, 26, 13], [4, 29, 11, 13], 'Preso', ' ', '', 'check'], ['p', [70, 54, 26, 13], [4, 54, 11, 13], 'Preso', ' ', '', 'check'],
      ['n', [0, 77, 100, 23], [0, 77, 100, 23, 0], 'Poi altri tre passaggi'], ['g', null, [0, 77, 100, 23], 'Preso! Metti il prezzo?']] },
    { t: 'Home più ordinata', s: 'Tutto quello a cui rispondere è in "Aspettano te".', m: [
      ['k', null, [0, 0, 100, 13], 'Aspettano te'],
      ['s', [0, 0, 100, 15], [0, 16, 100, 21], 'Cambio turno', '', 'swap'], ['y', [0, 18, 100, 15], [0, 87, 100, 13], 'Mancano 2 cose'],
      ['t', [0, 36, 100, 30], [0, 39.5, 100, 21], 'Puliamo la cucina', '', 'spugna'], ['o', [0, 69, 100, 31], [0, 63, 100, 21], 'Cena stasera', '', 'cena']] },
    { t: 'Turni più chiari', s: 'Tocca un giorno e vedi chi pulisce.', m: [
      ...[0, 1, 2, 3].flatMap(y => 'LMMGVSD'.split('').map((d, x) => [y === 0 && x === 1 ? 'b' : ['p1', 'o1', 'g4', 's3', 'p4', 's5', 'g5'].includes('spog'[y] + x) ? 'spog'[y] : 'n', [x * 14.4, y * 25.5, 13.4, 23.5], y ? [x * 14.4, 42, 13.4, 28, 0] : [x * 14.4, 0, 13.4, 36], '', y ? '' : d])),
      ['b', null, [0, 42, 100, 30], 'Martedì: Davide e Marco', '', 'scopa'], ['n', null, [0, 78, 100, 22], 'Tutta la settimana', '', 'calendario']] }
  ] },
  { t: 'Sirio e senza internet', ic: 'tram', col: 'red', n: [
    { t: 'Sirio, tutte le fermate', s: 'Scegli la tua fermata e la direzione: vedi i prossimi tram.', m: [
      ['o', FULL(0, 26), [0, 0, 49, 22], 'Sant\'Anna', 'Emiciclo', 'tram'], ['o', null, [51, 0, 49, 22], 'S. Maria', '', 'tram'],
      ...['S. Maria', 'Stazione', 'Utzeri', 'S. Anna', 'Cliniche', 'V.le Italia', 'P. Marconi', 'Emiciclo'].map((x, k) => [k === 3 ? 'b' : 'n', [0, 30, 100, 0], [(k % 4) * 25.5, 28 + (k > 3 ? 21 : 0), 23.5, 18], '', x]),
      ['w', FULL(32, 68), FULL(74, 26), 'Orari di una sola fermata', '15:06 · 15:21 · 15:48']] },
    { t: 'Domeniche, feste e scioperi', s: 'Il Sirio conosce i giorni speciali e te lo dice.', m: [
      ['o', FULL(0, 40), FULL(0, 40), 'Sirio, sempre lo stesso orario', 'Prossimo: lunedì', 'tram'], ['y', null, FULL(48, 24), 'Oggi è festa', '', 'calendario'], ['n', null, FULL(76, 24), 'Gli scioperi li scrive il gestore']] },
    { t: 'Funziona senza internet', s: 'Turni, orari del Sirio, wifi e numeri restano sul telefono.', m: [
      ['n', FULL(0, 100), FULL(0, 20), 'Nessuna connessione', '', 'nowifi'], ['g', null, FULL(24, 22), 'I turni', '', 'calendario'], ['o', null, FULL(50, 22), 'Il Sirio', '', 'tram'], ['p', null, FULL(76, 24), 'Wifi e numeri', '', 'wifi']] }] },
  { t: 'Vita in casa', ic: 'bolle', col: 'green', n: [
    { t: 'Lavatrice con il timer', s: 'Scegli quanto dura: lo vedono tutti in Home, con l\'avviso alla fine.', m: [
      ['n', FULL(20, 60), [0, 0, 100, 20], 'Chi sta usando la lavatrice?', 'Lavatrice di Marco'], ['s', null, FULL(26, 44), '24:51', '', 'bolle'], ['g', null, FULL(76, 24), 'Finita: da stendere', '', 'check']] },
    { t: 'Sono al super', s: 'Dici dove sei e gli altri ti chiedono cosa serve.', m: [
      ['n', FULL(0, 100), FULL(0, 20), 'Ti serve qualcosa?', 'Davide è da Conad'], ['y', null, FULL(26, 22), 'Latte, per Kiril', '', 'cart'], ['y', null, FULL(52, 22), 'Pane, per Leryn', '', 'cart'], ['g', null, FULL(78, 22), 'Preso! Prezzo nei Conti']] },
    { t: 'Una pulizia insieme', s: 'Proponi una cosa da fare tutti: ognuno risponde con un tocco.', m: [
      ['n', FULL(0, 40), FULL(0, 30), 'Chi pulisce la cucina?', 'Puliamo la cucina, oggi'], ['g', null, [0, 38, 49, 26], 'Ci sto', '', 'check'], ['n', null, [51, 38, 49, 26], 'Non posso'], ['t', null, FULL(72, 28), 'Fatto insieme!', '', 'spugna']] },
    { t: 'Faccende che si ripetono', s: 'Tornano da sole, a turno, con il promemoria.', m: [
      ['n', FULL(0, 45), FULL(0, 30), 'A chi tocca la carta?', 'La carta: tocca a Davide'], ['n', FULL(52, 48), FULL(35, 30), 'E il frigo?', 'Il frigo: tocca a Leryn'], ['g', null, FULL(70, 30), 'Fatto: passa al prossimo', '', 'check']] },
    { t: 'Info casa', s: 'Wifi, indirizzo, numeri utili e contratto, sempre a portata.', m: [
      ['n', FULL(0, 100), [0, 0, 100, 20, 0], 'Qual è la password del wifi?'], ['p', null, FULL(0, 22), 'Wifi', '', 'wifi'], ['g', null, FULL(26, 22), 'Indirizzo', '', 'mappa'], ['r', null, FULL(52, 22), 'Numeri utili', '', 'telefono'], ['y', null, FULL(78, 22), 'Contratto', '', 'doc']] },
    { t: 'Conto alla rovescia', s: 'Il gestore sceglie data, nome e colore.', m: [
      ['n', FULL(20, 60), FULL(0, 24), 'Quanto manca?', 'Capodanno', '', 'fuochi'], ...['9 giorni', '8 ore', '41 min'].map((x, k) => ['b', null, [k * 34, 32, 32, 68], x])] }] },
  { t: 'Soldi e bollette', ic: 'grafico', col: 'purple', n: [
    { t: 'Bollette nei Conti', s: 'Il gestore segna chi ha pagato e la spesa si divide da sola.', m: [
      ['n', FULL(0, 46), FULL(0, 28), 'Bolletta luce: 60 €', '', 'lampadina'], ['n', FULL(52, 48), [0, 60, 100, 10, 0], 'Conti da fare a mano'], ...['Marco', 'Davide', 'Kiril', 'Leryn'].map((x, k) => [['p', 'o', 'b', 'g'][k], null, [k % 2 * 51, 34 + (k > 1 ? 35 : 0), 49, 31], x + ' 15 €'])] },
    { t: 'Avviso prima che scada', s: 'Arriva una notifica quando c\'è una bolletta e prima della scadenza.', m: [
      ['r', FULL(20, 60), FULL(70, 30), 'Bolletta scaduta', 'Scade il 26', 'fiamma'], ['y', null, FULL(0, 28), 'Nuova bolletta', '', 'alert'], ['y', null, FULL(34, 28), 'Tra poco scade', '', 'clock']] },
    { t: 'Storico mese per mese', s: 'Nei Conti tocca "Vedi tutti" per rivedere ogni spesa.', m: [
      ['n', FULL(0, 30), FULL(35, 18), 'Spesa Lidl'], ['n', FULL(35, 30), FULL(57, 18), 'Detersivi'], ['n', FULL(70, 30), FULL(79, 18), 'Latte'], ['p', null, FULL(0, 28), 'Dicembre: 79,50 €', '', 'calendario']] }] },
  { t: 'Notifiche e password', ic: 'alert', col: 'blue', n: [
    { t: 'Scegli le notifiche', s: 'Accendi solo quelle che ti servono.', m: [
      ['r', FULL(0, 100), FULL(0, 0), '', '', ''], ['k', FULL(0, 100), [0, 0, 100, 10, 0], 'Tutte o nessuna'], ['g', null, FULL(0, 22), 'Turni', '', 'check'], ['g', null, FULL(26, 22), 'Spesa', '', 'check'], ['n', null, FULL(52, 22), 'Bacheca', '', 'x'], ['g', null, FULL(78, 22), 'Bollette', '', 'check']] },
    { t: 'Ore di silenzio', s: 'Di notte non suona niente: gli avvisi arrivano la mattina.', m: [
      ['r', FULL(0, 30), FULL(70, 30), '23:40 Manca il latte', '8:00 Manca il latte', 'alert'], ['n', FULL(36, 64), FULL(0, 62), 'Stavi dormendo', 'Silenzio', '', 'luna']] },
    { t: 'La tua password', s: 'La scegli al primo ingresso e la cambi quando vuoi da Account.', m: [
      ['n', FULL(10, 34), [0, 0, 100, 10, 0], 'Password data da altri', '', 'lock'], ['b', FULL(56, 34), FULL(20, 60), 'Entra', 'Scelta da te', '', 'lock']] }] },
  { t: 'Errori sistemati', ic: 'check', col: 'green', n: [
    { t: 'Turni e avvisi', s: 'Piccole cose che non tornavano, ora a posto.', m: fixed([['Assente ma "saltato"', 'Fuori casa non conta'], ['Numerino sbagliato', 'Numerino giusto'], ['Cambio irreversibile', '"Non posso più"'], ['Avvio senza dati', 'Aspetta i dati']]) },
    { t: 'Conti più sicuri', s: 'Prima di segnare un pagamento ti chiede conferma.', m: fixed([['Pagato per sbaglio', 'Chiede conferma'], ['Vecchie spese ricalcolate', 'Diviso tra chi c\'era'], ['Prezzi mescolati', 'Ognuno il suo prezzo']]) },
    { t: 'Annulla, quasi ovunque', s: 'Hai sbagliato? Per cinque secondi puoi tornare indietro.', m: [
      ['n', FULL(0, 46), FULL(0, 46), 'Tolto dalla lista', 'È tornato in lista'], ['b', null, FULL(60, 40), 'Annulla', '', 'left']] }] }
  ];
  let NEWS = DECKS[0].n, nvFrom = false;
  const nvBox = b => b ? `left:${b[0]}%;top:${b[1]}%;width:${b[2]}%;height:${b[3]}%` : '';
  function nvPiece([c, a, b, t, t2, ic, ic2]) {
    // chi compare parte un po' più in basso, chi sparisce va a finire dentro il pezzo nuovo
    const from = a || [b[0], b[1] + 8, b[2], b[3]];
    return `<span class="nv-p ${c.split(' ').map(x => 'nc-' + x).join(' ')} ${a ? '' : 'nv-in'} ${b[4] === 0 ? 'nv-out' : ''}" style="${nvBox(from)}" data-a="${nvBox(from)}" data-b="${nvBox(b)}">${ic ? icon(ic) : ''}${ic2 ? `<i class="nv-t2">${icon(ic2)}</i>` : ''}<i class="${t2 ? 'nv-t1' : ''}">${t}</i>${t2 ? `<i class="nv-t2">${t2}</i>` : ''}</span>`;
  }
  let nvT = null, nvAt = -1;
  // mostra com'era e poi, da solo, com'è adesso
  function nvPlay(i, now) {
    clearTimeout(nvT);
    const st = document.querySelectorAll('#sheet .nv-stage')[i];
    if (!st) return;
    const set = on => {
      st.classList.toggle('on', on);
      st.querySelectorAll('.nv-p').forEach(p => { p.style.cssText = on ? p.dataset.b : p.dataset.a; });
      st.setAttribute('aria-pressed', on);
    };
    if (now !== undefined) return set(now);
    set(false);
    nvT = setTimeout(() => set(true), calm() ? 1600 : 1300);
  }
  function nvMove(i) {
    if (i === nvAt) return;
    nvAt = i;
    document.querySelectorAll('#sheet .nv-dots i').forEach((d, k) => d.classList.toggle('on', k === i));
    const last = i === NEWS.length - 1, b = $('#nvNext');
    $('#nvAll').classList.toggle('on', last && !nvFrom);
    b.innerHTML = last ? `${icon('check')}${nvFrom ? 'Fatto' : 'Ho capito'}` : `Avanti${icon('right')}`;
    $('#nvN').textContent = `${i + 1} di ${NEWS.length}`;
    document.querySelectorAll('#sheet .nv-s').forEach((x, k) => { x.inert = k !== i; });
    nvPlay(i);
  }
  // dal Profilo: tutte le novità, per argomento
  function openNewsIndex() {
    localStorage.setItem(LS_NEWS, String(NEWS_VER));
    $('#sheet').dataset.locked = '0';
    openSheet(`${sheetHead('Novità', 'data-menu="profile"')}${setGrp('', DECKS.map((k, i) => setRow(`data-deck="${i}"`, k.col, k.ic, k.t, String(k.n.length))).join(''))}`);
  }
  function openNewsSheet(k = 0, from = false) {
    NEWS = DECKS[k].n; nvFrom = from;
    localStorage.setItem(LS_NEWS, String(NEWS_VER));
    $('#sheet').dataset.locked = '0';
    openSheet(`<div class="sheet-head">${from ? backBtn('data-menu="news"') : ''}<h2 id="sheetTitle" class="nv-h">${from ? DECKS[k].t : 'Novità'} <span id="nvN" aria-live="polite"></span></h2><button class="x-btn" data-close type="button" aria-label="Chiudi">${icon('x')}</button></div>
      <div class="nv-track">${NEWS.map(n => `<section class="nv-s"><h3>${n.t}</h3><button class="nv-stage" data-nvtap="1" type="button" aria-label="${esc(n.t)}: tocca per vedere com'era e com'è"><span class="nv-tag"><b>Prima</b><b>Ora</b></span><span class="nv-area" aria-hidden="true">${n.m.map(nvPiece).join('')}</span></button><p>${n.s}</p></section>`).join('')}</div>
      <div class="nv-dots" aria-hidden="true">${NEWS.map(() => '<i></i>').join('')}</div>
      <button class="btn btn-block" id="nvNext" data-nvnext="1" type="button"></button>
      <button class="btn-text" id="nvAll" data-menu="news" type="button">Rivedi anche quelle di prima</button>`);
    const tr = $('#sheet .nv-track');
    nvAt = -1;
    nvMove(0);
    tr.addEventListener('scroll', () => nvMove(Math.max(0, Math.min(NEWS.length - 1, Math.round(tr.scrollLeft / tr.clientWidth)))), { passive: true });
  }
  function maybeNews() {
    if (!me() || !ready || lim || $('#gate')?.hidden === false) return;
    // al primo ingresso (e a ogni apertura finché non è fatto) si sceglie la propria password
    if (needPass() && !passAsked && !$('#sheet').classList.contains('open')) { passAsked = true; return openPassSheet(true); }
    if (passAsked || Number(localStorage.getItem(LS_NEWS) || 0) >= NEWS_VER) return;
    if ($('#sheet').classList.contains('open')) return;
    openNewsSheet();
  }

  // back: dove porta la freccia, es. 'data-new="back"'
  const backBtn = b => b ? `<button class="x-btn" ${b} type="button" aria-label="Indietro">${icon('left')}</button>` : '';
  function sheetHead(title, back) {
    return `<div class="sheet-head">${backBtn(back)}<h2 id="sheetTitle">${title}</h2><button class="x-btn" data-close type="button" aria-label="Chiudi">${icon('x')}</button></div>`;
  }
  function newHead(kind, title, back = 'data-new="back"') {
    return `<div class="nh" data-kind="${kind}"><div class="nh-row">${backBtn(back)}<h2 id="sheetTitle">${title}</h2><button class="x-btn" data-close type="button" aria-label="Chiudi">${icon('x')}</button></div></div>`;
  }
  function openNewSheet() {
    $('#sheet').dataset.locked = '0';
    const n = openMisses().length;
    const todo = tasksOn(todayUtc()).filter(x => x.who === me() && !state.done[x.id]);
    const myLav = lavatrici().find(p => p.author === me()), atShop = liveSuper().some(p => p.author === me());
    const tile = (attr, cls, ic, t, sub) => `<button class="nb ${cls}" ${attr} type="button"><span class="nb-ic">${icon(ic)}</span><span class="nb-t"><b>${t}</b><small>${sub}</small></span></button>`;
    openSheet(`<div class="new-head"><div><h2 id="sheetTitle">Che si fa, ${nick(me())}?</h2></div><button class="x-btn" data-close type="button" aria-label="Chiudi">${icon('x')}</button></div>
      <div class="nt-big2">
        ${todo[0] ? tile(`data-done="${todo[0].id}"`, 'nb-wide nb-done', 'check', `Ho fatto: ${KINDS[todo[0].kind].label.toLowerCase()}`, 'Il tuo turno di oggi') : ''}
        ${tile('data-new="manca"', 'nb-manca', 'carta', 'Manca qualcosa', n ? `${n} già in lista` : 'Carta, olio, Scottex…')}
        ${tile('data-new="post"', 'nb-post', 'chat', 'Scrivi alla casa', 'Un avviso in Bacheca')}
        ${tile('data-lav="open"', `nb-lav ${myLav ? 'is-on' : ''}`, 'bolle', 'Lavatrice', myLav ? (Date.now() >= myLav.fine ? 'Finita: da stendere' : `Finisce alle ${hm(myLav.fine)}`) : lavatrici().length ? 'Occupata da ' + nick(lavatrici()[0].author) : 'Ti avviso quando finisce')}
        ${tile('data-super="1"', `nb-super ${atShop ? 'is-on' : ''}`, 'cart', 'Sono al super', atShop ? 'Gli altri lo sanno' : 'Serve qualcosa?')}
        ${tile('data-plus="proponi"', 'nb-prop', 'festa', 'Proponi a tutti', 'Cena, pulizia, voto')}
        ${tile('data-plus="fuori"', 'nb-fuori', 'valigia', 'Ospiti o fuori', 'Avvisa la casa')}
      </div>`);
  }
  // secondo passo del "+": poche righe tra cui scegliere
  function openPlusList(k) {
    $('#sheet').dataset.locked = '0';
    const row = (attr, ic, t, sub) => `<button class="pm-row" ${attr} type="button"><span class="pm-ic">${icon(ic)}</span><span><b>${t}</b><small>${sub}</small></span></button>`;
    openSheet(k === 'proponi' ? `${sheetHead('Proponi a tutti', 'data-new="back"')}<div class="pm-list">
        ${row('data-new="evento"', 'festa', 'Una cena o un evento', 'Cena, film, festa, partita')}
        ${row('data-insieme="1"', 'spugna', 'Una pulizia insieme', 'La cucina, le scale, il frigo')}
        ${row('data-poll="1"', 'grafico', 'Un sondaggio', 'Pizza o sushi?')}</div>`
      : `${sheetHead('Avvisa la casa', 'data-new="back"')}<div class="pm-list">
        ${row('data-ospiti="1"', 'utenti', 'Ho ospiti', 'A cena, a dormire, per il weekend')}
        ${row('data-menu="away"', 'valigia', 'Sono fuori casa', 'I tuoi turni cercano un cambio')}</div>`);
  }
  // Scrivi alla casa: un foglio vero, con qualche idea pronta
  const POST_IDEAS = ['È arrivato un pacco', 'Chi ha visto le chiavi?', 'Stasera torno tardi', 'Qualcuno a casa alle 18?', 'Grazie a tutti!'];
  const POLL_PRESETS = [['Pizza o sushi?', ['Pizza', 'Sushi']], ['A che ora si cena?', ['19:30', '20:30', '21:30']], ['Che film stasera?', []], ['Pulizie grosse quando?', ['Sabato', 'Domenica']]];
  // "Pizza o sushi?" → domanda + opzioni
  function pollFrom(text) {
    const q = String(text || '').trim();
    const parts = q.replace(/\?+\s*$/, '').split(/\s+o\s+|\s*,\s*/i).map(x => x.trim()).filter(Boolean);
    const ok = parts.length >= 2 && parts.length <= 4 && parts.every(x => x.length <= 30);
    return [q, ok ? parts.map(cap) : []];
  }
  function openPostSheet(mode = 'msg', prefill = '', back) {
    $('#sheet').dataset.locked = '0';
    const others = IDS.filter(p => p !== me());
    const [pq, po] = mode === 'poll' ? pollFrom(prefill) : ['', []];
    const opts = [...po, '', ''].slice(0, Math.max(2, po.length));
    const body = mode === 'poll'
      ? `<form class="sheet-form" data-form="poll">
          <div class="chips">${POLL_PRESETS.map(([t], k) => `<button class="chip" data-pollpreset="${k}" type="button">${esc(t)}</button>`).join('')}</div>
          <label class="field"><span>La domanda</span><input class="input" name="q" maxlength="90" required placeholder="Es. Pizza o sushi?" value="${esc(pq)}" autocomplete="off"></label>
          <div class="poll-opts">${opts.map((o, k) => `<input class="input" name="o${k}" maxlength="30" placeholder="Opzione ${k + 1}" value="${esc(o)}" autocomplete="off">`).join('')}</div>
          <button class="btn-text poll-add" data-addopt="1" type="button" ${opts.length >= 4 ? 'hidden' : ''}>${icon('plus')}Aggiungi un'opzione</button>
          <p class="login-err" id="pollErr" role="alert"></p>
          <button class="btn btn-block" type="submit">${icon('grafico')}Pubblica il sondaggio</button>
        </form>`
      : `<form class="sheet-form" data-form="post">
          <div class="chips">${POST_IDEAS.map(t => `<button class="chip" data-fill="text" data-val="${esc(t)}" type="button">${esc(t)}</button>`).join('')}</div>
          <textarea class="textarea" name="text" maxlength="500" rows="4" placeholder="Scrivi qui… usa @ per chiamare qualcuno" aria-label="Messaggio per la casa">${esc(prefill)}</textarea>
          <div class="m-row">${others.map(p => `<button class="m-chip p-${p}" data-mention="${p}" type="button">${av(p, 'av-xs')}@${nick(p)}</button>`).join('')}</div>
          <div class="smart" data-smart></div>
          <button class="btn-text add-photo" data-pickphoto="casa" type="button">${icon('camera')}Aggiungi una foto</button>
          <p class="field-help"><span data-count>${prefill.length}</span>/500 · lo vedono tutti in Bacheca</p>
          <button class="btn btn-block" type="submit">${icon('send')}Pubblica</button>
        </form>`;
    openSheet(`${mode === 'poll' ? newHead('post', 'Fai un sondaggio', 'data-plus="proponi"') : newHead('post', 'Scrivi alla casa', back)}${body}`);
    setTimeout(() => { const f = $('#sheet [name="q"]') || $('#sheet textarea'); if (f && !f.value) f.focus(); else updateSmart($('#sheet textarea')); }, 350);
  }
  // ---------- menzioni e suggerimenti mentre scrivi ----------
  // "@Nome": vale il soprannome, il nome vero o l'id di chi abita in casa
  const nameKeys = () => Object.fromEntries(Object.entries(PEOPLE).flatMap(([id, v]) => [[id, id], [String(v.nick || '').toLowerCase(), id], ...(v.real ? [[v.real.toLowerCase(), id]] : [])]).filter(([k]) => /^[\wà-ù]+$/i.test(k)));
  const nameRe = () => new RegExp(`@(${Object.keys(nameKeys()).sort((a, b) => b.length - a.length).join('|') || 'zzz'})\\b`, 'gi');
  const idOfName = n => nameKeys()[n.toLowerCase()] || null;
  const mentionsIn = t => [...new Set([...String(t || '').matchAll(nameRe())].map(m => idOfName(m[1])).filter(Boolean))];
  const richText = t => esc(t).replace(nameRe(), (m, n) => `<b class="mention ${idOfName(n) === me() ? 'is-me' : ''}">@${nick(idOfName(n))}</b>`);
  function smartFor(text) {
    const t = String(text || ''), out = [];
    const m = /\b(?:manca|mancano|è finit[oaie]|sono finit[ie]|finit[oaie]|serve|servono|da comprare|comprare)\s+(?:(?:il|lo|la|i|gli|le|un|una|del|dello|della|dei|degli|delle|ancora|di nuovo)\s+)?(?:l')?([a-zà-ù][a-zà-ù' ]{1,24}?)(?=[.,!?;\n]|\s+(?:e|per|che|da|in|a)\b|$)/i.exec(t);
    if (m && !/^(niente|nulla|qualcosa|tempo)$/i.test(m[1].trim())) {
      // se nel testo c'è una cosa della lista pronta (es. "detersivo per i piatti"), si usa quel nome
      const low = t.toLowerCase();
      const known = ITEMS.map(([n]) => n).filter(n => n.toLowerCase().split(' ').every(wd => new RegExp(`(^|[^a-zà-ù])${wd.replace(/[oaie]$/, '')}`).test(low))).sort((x, y) => y.length - x.length)[0];
      const item = known || cap(m[1].trim());
      if (!openMisses().some(x => x.item.toLowerCase() === item.toLowerCase())) out.push(`<button class="sm-chip sm-m" data-smartmiss="${esc(item)}" type="button">${icon('cart')}Aggiungi «${esc(item)}» alla Spesa</button>`);
    }
    if (/\b(cena|pizza|film|festa|aperitivo|partita|serata|grigliata)\b/i.test(t) && /\b(stasera|domani|sabato|domenica|venerdì|chi c'?è|chi viene|ci sta|ci stiamo|facciamo)\b/i.test(t))
      out.push(`<button class="sm-chip sm-d" data-new="evento" type="button">${icon('festa')}Fallo diventare un evento</button>`);
    if (/\?\s*$/.test(t) && pollFrom(t)[1].length) out.push(`<button class="sm-chip sm-k" data-poll="${esc(t.trim())}" type="button">${icon('grafico')}Fai un sondaggio</button>`);
    return out.join('');
  }
  function updateSmart(ta) {
    if (!ta) return;
    const box = ta.form && ta.form.querySelector('[data-smart]');
    if (!box) return;
    // dopo una @ a metà parola: i nomi da scegliere
    const before = ta.value.slice(0, ta.selectionStart ?? ta.value.length);
    const at = /(^|\s)@(\w*)$/.exec(before);
    if (at) {
      const q = at[2].toLowerCase();
      const list = IDS.filter(p => p !== me() && (nick(p).toLowerCase().startsWith(q) || p.startsWith(q)));
      box.innerHTML = list.map(p => `<button class="sm-chip m-chip p-${p}" data-mention="${p}" data-replace="1" type="button">${av(p, 'av-xs')}@${nick(p)}</button>`).join('');
    } else box.innerHTML = smartFor(ta.value);
    box.classList.toggle('on', !!box.innerHTML);
  }
  function insertMention(ta, id, replace) {
    if (!ta) return;
    const pos = ta.selectionStart ?? ta.value.length;
    let before = ta.value.slice(0, pos);
    const after = ta.value.slice(pos);
    if (replace) before = before.replace(/@\w*$/, '');
    else if (before && !/\s$/.test(before)) before += ' ';
    const ins = `@${nick(id)} `;
    ta.value = before + ins + after;
    const c = before.length + ins.length;
    ta.focus(); ta.setSelectionRange(c, c);
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const SWAP_WHY = ['Sono fuori casa', 'Ho un impegno', 'Non sto bene', 'Poi ti ricambio'];
  function openSwapSheet(pre) {
    $('#sheet').dataset.locked = '0';
    const t0 = todayUtc();
    const list = [];
    for (let i = 0; i < 21 && list.length < 5; i++) {
      tasksOn(t0 + i * DAY).filter(x => x.who === me() && !state.done[x.id]).forEach(x => list.push(x));
    }
    if (!list.length) {
      openSheet(`${newHead('cambio', 'Cambio turno', '')}
        <div class="card empty">${icon('check', 'ic-xl')}<p>Non hai turni nelle prossime tre settimane.</p></div>`);
      return;
    }
    const first = pre && list.find(x => x.id === pre && !pendingSwap(x.id)) ? pre : '';
    openSheet(`${newHead('cambio', 'Cambio turno', '')}
      <form class="sheet-form swap-form wz" data-form="swap" data-step="0">
        <div class="wz-step" data-need="turno">
          <p class="wz-q">Quale turno vuoi cambiare?</p>
          <div class="sw-list">${list.map((x, i) => {
            const pend = pendingSwap(x.id);
            const wk = weekOf(x.t) - weekOf(t0);
            const head = i === 0 || weekOf(list[i - 1].t) !== weekOf(x.t) ? `<p class="nl-week">${wk === 0 ? 'Questa settimana' : wk === 1 ? 'Settimana prossima' : `Tra ${wk} settimane`}</p>` : '';
            const dd = Math.round((x.t - t0) / DAY);
            return `${head}<label class="sw ${pend ? 'is-pending' : ''}"><input type="radio" name="turno" value="${x.id}" ${pend ? 'disabled' : ''} ${x.id === first ? 'checked' : ''}>
              <span class="sw-ic k-${x.kind} kind-ic" aria-hidden="true">${icon(KINDS[x.kind].icon)}</span>
              <span class="sw-txt"><b>${KINDS[x.kind].label}</b><small>${cap(DOW_LONG[dowOf(x.t)])} ${fmt(x.t)}</small></span>
              <span class="sw-when ${dd <= 1 ? 'is-soon' : ''}">${pend ? `${icon('clock')}già chiesto` : dd === 0 ? 'oggi' : dd === 1 ? 'domani' : `tra ${dd} g`}</span>
            </label>`;
          }).join('')}</div>
        </div>
        <div class="wz-step" hidden>
          <p class="wz-q">A chi lo chiedi?</p>
          <div class="sw-to" data-swto></div>
          <p class="tk-lbl sw-why-lbl">Perché? <small>· se vuoi</small></p>
          <div class="chips">${SWAP_WHY.map(t => `<button class="chip" data-fill="nota" data-val="${t}" type="button">${t}</button>`).join('')}</div>
          <input type="hidden" name="nota" value="">
        </div>
        ${wzFoot(2, 'Chiedi a tutti', 'btn-blue')}
      </form>`);
    if (first) setTimeout(() => wzGo($('#sheet [data-form="swap"]'), 1), 60);
  }
  // passo 2: chi è libero quel giorno
  function updateSwapTo(f) {
    const task = findTask((f.querySelector('input[name="turno"]:checked') || {}).value);
    const box = f.querySelector('[data-swto]');
    if (!task || !box) return;
    const cur = (f.querySelector('input[name="to"]:checked') || {}).value || '';
    const st = p => {
      if (isAway(p, task.t)) return [2, 'fuori casa quel giorno'];
      const has = tasksOn(task.t).filter(x => x.who === p);
      return has.length ? [1, `ha già ${has.map(x => KINDS[x.kind].label.toLowerCase()).join(' e ')}`] : [0, 'libero quel giorno'];
    };
    const others = IDS.filter(p => p !== me()).map(p => [p, ...st(p)]).sort((a, b) => a[1] - b[1]);
    box.innerHTML = `<label class="swt swt-all"><input type="radio" name="to" value="" ${cur ? '' : 'checked'}><span class="swt-av">${icon('utenti')}</span><span class="swt-txt"><b>A tutti</b><small>Chi può, preme “Lo faccio io”</small></span></label>
      ${others.map(([p, lvl, txt]) => `<label class="swt p-${p} lvl-${lvl}"><input type="radio" name="to" value="${p}" ${cur === p ? 'checked' : ''}>${av(p)}<span class="swt-txt"><b>${nick(p)}</b><small>${txt}</small></span></label>`).join('')}`;
    updateSwapBtn(f);
  }
  function updateSwapBtn(f) {
    const to = (f.querySelector('input[name="to"]:checked') || {}).value || '';
    const lbl = f.querySelector('[data-wzgo]');
    if (lbl) lbl.textContent = to ? `Chiedi a ${nick(to)}` : 'Chiedi a tutti';
  }
  document.addEventListener('change', e => {
    const f = e.target.closest?.('[data-form="swap"]');
    if (!f) return;
    if (e.target.name === 'turno') setTimeout(() => wzGo(f, 1), 160);
    if (e.target.name === 'to') updateSwapBtn(f);
  });
  document.addEventListener('wzstep', e => { if (e.target.dataset.form === 'swap') updateSwapTo(e.target); });

  function openMissSheet(back) {
    $('#sheet').dataset.locked = '0';
    openSheet(`${newHead('manca', 'Cosa manca?', back)}
      <form class="custom-row custom-top" data-form="miss">
        <input class="input" name="item" maxlength="40" placeholder="Scrivi cosa manca…" aria-label="Cosa manca" autocomplete="off">
        <button class="btn btn-alert" type="submit">${icon('plus')}Aggiungi</button>
      </form>
      <p class="field-help">Oppure tocca una cosa qui sotto</p>
      ${quickGrid(true)}`);
  }

  // nella chat: toccando un proprio messaggio recente compare la X per cancellarlo
  document.addEventListener('click', e => {
    if (e.target.closest('button')) return;
    const m = e.target.closest('.msg.mine');
    document.querySelectorAll('.msg.show-del').forEach(x => { if (x !== m) x.classList.remove('show-del'); });
    if (m && m.querySelector('.msg-del')) m.classList.toggle('show-del');
  });
  // ---------- Sirio: il tram sotto casa, con tutte le fermate ----------
  // orari da Sant'Anna (quadro orario ARST, app.arstspa.it/quadri/MSS.html, controllato il 22 dicembre 2026)
  const SIRIO = {
    emi: '6:42 6:57 7:24 7:39 8:06 8:21 8:48 9:03 9:30 9:45 10:12 10:27 10:54 11:09 11:36 11:51 12:18 12:33 13:00 13:15 13:42 13:57 14:24 14:39 15:06 15:21 15:48 16:03 16:30 16:45 17:12 17:27 17:54 18:09 18:36 18:51 19:18 19:33 20:00 20:15 20:42 20:57'.split(' '),
    smp: '7:01 7:16 7:43 7:58 8:25 8:40 9:07 9:22 9:49 10:04 10:31 10:46 11:13 11:28 11:55 12:10 12:37 12:52 13:19 13:34 14:01 14:16 14:43 14:58 15:25 15:40 16:07 16:22 16:49 17:04 17:31 17:46 18:13 18:28 18:55 19:10 19:37 19:52 20:19 20:34 21:01 21:16'.split(' ')
  };
  // fermate in ordine: [nome, nome corto, minuti rispetto a Sant'Anna andando verso l'Emiciclo] (al ritorno è il contrario)
  const SIRIO_ST = {
    smp: ['Santa Maria di Pisa', 'S. Maria', -9], fs: ['Stazione FS', 'Stazione', -4], utz: ['Porta Utzeri', 'Utzeri', -2], ann: ['Sant\'Anna', 'Sant\'Anna', 0],
    cli: ['Cliniche Universitarie', 'Cliniche', 2], ita: ['Viale Italia', 'V.le Italia', 4], mar: ['Piazza Marconi', 'P. Marconi', 6], emi: ['Emiciclo Garibaldi', 'Emiciclo', 8]
  };
  const SIRIO_DIR = { emi: ['Emiciclo', 'Verso Emiciclo Garibaldi'], smp: ['S. Maria', 'Verso Santa Maria di Pisa'] };
  const sMin = t => { const [h, m] = t.split(':'); return h * 60 + Number(m); };
  const sTxt = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
  // partenze da una fermata: [{ t, note }]. Dal capolinea d'arrivo non si parte.
  function sirioTimes(dir, st) {
    if (dir === st) return [];
    const last = dir === 'smp' ? 2 : 0; // le ultime due verso S. Maria si fermano alla Stazione
    return SIRIO[dir].map((t, i, all) => {
      const short = dir === 'emi' ? i === 0 : i >= all.length - last;
      if (short && (dir === 'emi' ? st === 'smp' : st === 'fs')) return null;
      return { t: sTxt(sMin(t) + SIRIO_ST[st][2] * (dir === 'emi' ? 1 : -1)), note: !short ? '' : dir === 'smp' ? 'arriva solo alla Stazione FS' : '' };
    }).filter(Boolean);
  }
  const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  const ymdOf = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  function isFesta(d) {
    const md = ymdOf(d).slice(5), y = d.getFullYear();
    if (['01-01', '01-06', '04-25', '05-01', '06-02', '08-15', '11-01', '12-08', '12-25', '12-26'].includes(md) || (md === '10-04' && y >= 2026)) return true;
    // Pasquetta
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30,
      l = (32 + 2 * e + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), q = h + l - 7 * m + 114;
    const p = new Date(y, Math.floor(q / 31) - 1, q % 31 + 1); p.setDate(p.getDate() + 1);
    return ymdOf(p) === ymdOf(d);
  }
  // com'è il servizio in un giorno: { off, why, bands } (i giorni speciali li scrive il gestore)
  const sirioSpecials = () => (state.config && state.config.sirio) || {};
  function sirioDay(d) {
    const sp = sirioSpecials()[ymdOf(d)];
    if (sp && sp.off) return { off: true, why: sp.nota || 'non passa', sp: true };
    if (sp && sp.da) return { off: false, bands: [[sMin(sp.da), sMin(sp.a)], ...(sp.da2 && sp.a2 ? [[sMin(sp.da2), sMin(sp.a2)]] : [])], nota: sp.nota || '', sp: true };
    if (d.getDay() === 0) return { off: true, why: 'La domenica il Sirio non passa' };
    if (isFesta(d)) return { off: true, why: 'Nei giorni di festa il Sirio non passa' };
    return { off: false };
  }
  const inBands = (s, m) => !s.bands || s.bands.some(([a, b]) => m >= a && m <= b);
  const bandsTxt = s => s.bands.map(([a, b]) => `${sTxt(a)}–${sTxt(b)}`).join(' e ');
  // il prossimo Sirio da adesso: { t, k (giorni da oggi), wait (minuti, solo oggi), after (quello dopo) }
  function sirioNext(dir, st = 'ann', now = new Date()) {
    const nowM = now.getHours() * 60 + now.getMinutes();
    for (let k = 0; k < 15; k++) {
      const d = new Date(now); d.setDate(d.getDate() + k);
      const s = sirioDay(d);
      if (s.off) continue;
      const list = sirioTimes(dir, st).filter(x => inBands(s, sMin(x.t))), i = list.findIndex(x => k > 0 || sMin(x.t) >= nowM);
      if (i < 0) continue;
      return { t: list[i].t, note: list[i].note, k, day: d.getDay(), date: d, wait: k === 0 ? sMin(list[i].t) - nowM : null, after: list[i + 1] ? list[i + 1].t : null };
    }
    return null;
  }
  const sirioWhen = n => n.k === 0 ? `alle ${n.t}` : n.k === 1 ? `domani alle ${n.t}` : `${GIORNI[n.day]} alle ${n.t}`;
  const sirioWait = n => n.k !== 0 ? '' : n.wait <= 0 ? 'adesso' : n.wait < 60 ? `tra ${n.wait} min` : `tra ${Math.floor(n.wait / 60)} h ${n.wait % 60 ? `${n.wait % 60} min` : ''}`.trim();
  const sirioEl = document.createElement('button');
  sirioEl.id = 'sirio'; sirioEl.type = 'button'; sirioEl.hidden = true; sirioEl.dataset.sirio = 'emi';
  document.body.appendChild(sirioEl);
  let sirioSig = '';
  // in cima alla Home è intero; appena si scorre resta solo l'icona, così non copre i riquadri
  const miniSirio = () => sirioEl.classList.toggle('mini', window.scrollY > 24);
  window.addEventListener('scroll', miniSirio, { passive: true });
  function updateSirio() {
    const n = !!me() && screen === 'oggi' && !lim && homeOn('sirio') ? sirioNext('emi') : null; // durante l'ingresso lo nasconde il CSS (gate-open)
    sirioEl.hidden = !n;
    document.body.classList.toggle('has-sirio', !!n);
    if (!n) return;
    miniSirio();
    const nav = document.querySelector('.nav');
    sirioEl.style.bottom = (nav ? window.innerHeight - nav.getBoundingClientRect().top + 12 : 100) + 'px';
    const soon = n.k === 0 && n.wait <= 3;
    const sig = `${n.t}|${n.k}|${sirioWait(n)}`;
    if (sig === sirioSig) return;
    const changed = sirioSig && sirioSig.split('|')[0] !== n.t;
    sirioSig = sig;
    sirioEl.classList.toggle('soon', soon);
    sirioEl.setAttribute('aria-label', `Sirio verso Emiciclo ${sirioWhen(n)}${sirioWait(n) ? ', ' + sirioWait(n) : ''}. Tocca per tutti gli orari`);
    sirioEl.innerHTML = `<span class="sr-ic">${icon('tram')}</span><span class="sr-txt"><b>Sirio ${sirioWhen(n)}</b>${sirioWait(n) ? `<small>${sirioWait(n)}</small>` : '<small>verso Emiciclo</small>'}</span>`;
    if (changed && !calm()) { sirioEl.classList.remove('flip'); void sirioEl.offsetWidth; sirioEl.classList.add('flip'); }
  }
  setInterval(() => { if (!document.hidden) updateSirio(); }, 15000);
  window.addEventListener('resize', () => { sirioSig = ''; updateSirio(); });
  function openSirioSheet(dir = 'emi', st = 'ann') {
    $('#sheet').dataset.locked = '0';
    if (dir === st) dir = dir === 'emi' ? 'smp' : 'emi'; // dal capolinea si parte solo dall'altra parte
    const oldX = $('#sheet .sr-stops')?.scrollLeft;
    const now = new Date(), nowM = now.getHours() * 60 + now.getMinutes();
    const n = sirioNext(dir, st, now), svc = sirioDay(now), today = !svc.off;
    const list = sirioTimes(dir, st).filter(x => !today || inBands(svc, sMin(x.t)));
    const hours = {};
    list.forEach(x => { const h = x.t.split(':')[0]; (hours[h] = hours[h] || []).push(x); });
    const why = !today ? (svc.sp ? `Oggi il Sirio non passa${svc.why !== 'non passa' ? `: ${svc.why}` : ''}` : svc.why) : 'Per oggi le corse sono finite';
    const only = SIRIO_ST[st] && (st === 'emi' || st === 'smp');
    openSheet(`${sheetHead('Sirio')}
      <p class="sp-kick sr-kick sr-kick-1">Da che fermata parti?</p>
      <div class="sr-stops">${Object.entries(SIRIO_ST).map(([k, [, short]]) => `<button class="sr-stop ${k === st ? 'on' : ''}" data-sirio="${dir}" data-st="${k}" type="button" aria-pressed="${k === st}">${k === 'ann' ? icon('casa') : ''}${short}</button>`).join('')}</div>
      ${only ? '' : `<div class="seg" role="tablist">${Object.entries(SIRIO_DIR).map(([k, [short]]) => `<button class="seg-b ${k === dir ? 'on' : ''}" data-sirio="${k}" data-st="${st}" type="button" role="tab" aria-selected="${k === dir}">${icon(k === 'emi' ? 'right' : 'left')}${short}</button>`).join('')}</div>`}
      <div class="sr-hero">
        <span class="sr-hero-ic">${icon('tram')}</span>
        <div><small>${SIRIO_DIR[dir][1]}</small>${n ? `<b>${n.k === 0 ? n.t : cap(sirioWhen(n))}</b>
        <span>${n.k === 0 ? `${sirioWait(n)}${n.after ? ` · poi alle ${n.after}` : ' · è l\'ultimo di oggi'}` : esc(why)}</span>${n.note ? `<em>Questa corsa ${n.note}</em>` : ''}` : `<b>Nessuna corsa</b><span>${esc(why)}</span>`}</div>
      </div>
      ${today && svc.bands ? `<p class="sr-warn">${icon('alert')}Oggi passa solo ${bandsTxt(svc)}${svc.nota ? `: ${esc(svc.nota)}` : ''}</p>` : ''}
      <p class="sp-kick sr-kick">Tutti gli orari da ${SIRIO_ST[st][0]}</p>
      <div class="sr-list">${Object.entries(hours).map(([h, ts]) => `<div class="sr-row"><span class="sr-h">${h}</span>${ts.map(x => {
        const past = today && sMin(x.t) < nowM, next = !!n && n.k === 0 && x.t === n.t;
        return `<span class="sr-t ${past ? 'past' : ''} ${next ? 'next' : ''}">:${x.t.split(':')[1]}${x.note ? '<i>*</i>' : ''}</span>`;
      }).join('')}</div>`).join('')}</div>
      <p class="sr-foot">Dal lunedì al sabato: domeniche e feste non passa.${list.some(x => x.note) ? ' * Arriva solo alla Stazione FS.' : ''} Orari ARST di dicembre 2026.</p>`);
    const row = $('#sheet .sr-stops'), on = row && row.querySelector('.on');
    if (on) { if (oldX !== undefined) row.scrollLeft = oldX; row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: oldX === undefined || calm() ? 'auto' : 'smooth' }); }
    setTimeout(() => { const l = $('#sheet .sr-list'), t = l && l.querySelector('.sr-t.next'); if (t) l.scrollTo({ top: t.offsetTop - l.offsetTop - l.clientHeight / 2 + 20, behavior: calm() ? 'auto' : 'smooth' }); }, 380);
  }
  // giorni speciali (scioperi, feste con corse ridotte, domeniche con servizio): li scrive il gestore
  function openSirioDaySheet(ymd) {
    const v = sirioSpecials()[ymd] || {}, isNew = !sirioSpecials()[ymd];
    $('#sheet').dataset.locked = '0';
    openSheet(`${sheetHead(isNew ? 'Giorno speciale' : 'Modifica giorno')}
      <form class="sheet-form gsr" data-form="gsirio" data-old="${isNew ? '' : ymd}">
        <label class="field"><span>Che giorno</span><input class="input" name="day" type="date" required min="${ymdOf(new Date())}" value="${isNew ? ymdOf(new Date()) : ymd}"></label>
        <p class="g-lbl">Il Sirio quel giorno</p>
        <div class="gsr-opts"><label class="gsr-o"><input type="radio" name="tipo" value="off" ${v.da ? '' : 'checked'}><span>Non passa</span></label><label class="gsr-o"><input type="radio" name="tipo" value="fasce" ${v.da ? 'checked' : ''}><span>Solo in certi orari</span></label></div>
        <div class="gsr-fasce">
          <div class="field-row"><label class="field"><span>Dalle</span><input class="input" name="da" type="time" value="${v.da || '06:30'}"></label><label class="field"><span>Alle</span><input class="input" name="a" type="time" value="${v.a || '09:30'}"></label></div>
          <div class="field-row"><label class="field"><span>E poi dalle <em>se serve</em></span><input class="input" name="da2" type="time" value="${v.da2 || ''}"></label><label class="field"><span>Alle</span><input class="input" name="a2" type="time" value="${v.a2 || ''}"></label></div>
          <p class="field-help">In quelle ore mostro le corse normali.</p>
        </div>
        <label class="field"><span>Motivo <em>se vuoi</em></span><input class="input" name="nota" maxlength="40" value="${esc(v.nota || '')}" placeholder="Es. Sciopero" autocomplete="off"></label>
        <p class="login-err" id="gsrErr" role="alert"></p>
        <button class="btn btn-block" type="submit">${icon('check')}Salva</button>
        ${isNew ? '' : `<button class="btn-text g-kdel" data-gsirdel="${ymd}" type="button">${icon('trash')}Togli questo giorno</button>`}
      </form>`);
  }

  // una bolletta torna da pagare e la sua spesa esce dai Conti
  function billUnpay(id, importo) {
    const pay = `pays/bol_${id}`, flag = `config/info/bollette/${id}/pagata`, old = copyOf(billPay(id) || null);
    return setPath(pay, null).then(() => setPath(flag, false)).then(() => importo !== undefined ? setPath(`config/info/bollette/${id}/importo`, importo) : null)
      .then(() => { render(); toast('Bolletta di nuovo da pagare', 'clock', 'ok', old && importo === undefined ? () => setPath(pay, old).then(() => setPath(flag, true)).then(() => { render(); toast('Rimesso com\'era', 'check'); }).catch(() => {}) : null); }).catch(() => {});
  }

  // ---------- Azioni ----------
  // finché non ci sono i dati: quello che si scrive resta nel campo e niente si salva a metà
  const hold = e => { e.preventDefault(); e.stopImmediatePropagation(); waitToast(); };
  document.addEventListener('submit', e => { if ((!ready || lim) && !['login', 'pass'].includes(e.target.dataset.form)) hold(e); }, true);
  // senza rete si può solo guardare: turni, Sirio, info casa, tema
  const LIM_OK = '[data-go], [data-week], [data-sel], [data-tgrid], [data-sirio], [data-close], #meChip, [data-icopy], [data-wfshow], [data-netretry], .lb-x, [data-menu="theme"], [data-menu="calm"], [data-menu="info"], [data-menu="news"]';
  document.addEventListener('click', e => { const b = lim && e.target.closest('button'); if (b && !b.closest('#gate') && !b.matches(LIM_OK)) hold(e); }, true);
  document.addEventListener('click', e => { if (!ready && !lim && e.target.closest('#plusBtn, [data-new], [data-pickphoto], [data-super], [data-plus], [data-insieme], [data-lav], [data-poll], [data-smartmiss], [data-menu="away"], [data-menu="gestione"]')) hold(e); }, true);
  document.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) { if (e.target.id === 'backdrop') closeSheet(); return; }
    const d = b.dataset;

    if (d.undo) { const fn = undoFn; undoFn = null; $('#toast').classList.remove('show'); if (fn) fn(); return; }
    if (d.netretry) return retryNet(b);
    if (d.go) {
      go(d.go, d.day ? Number(d.day) : undefined);
      if (d.post) document.getElementById('post-' + d.post)?.scrollIntoView({ block: 'center' });
      return;
    }
    if (d.sirio) return openSirioSheet(d.sirio, d.st);
    if (d.gsir) { if (isManager(me())) openSirioDaySheet(d.gsir); return; }
    if (d.gsirdel) {
      if (!isManager(me())) return;
      const old = copyOf(sirioSpecials()[d.gsirdel] || null), p = `config/sirio/${d.gsirdel}`;
      closeSheet(); setPath(p, null).then(() => toast('Giorno tolto', 'trash', 'ok', putBack(p, old))).catch(() => {});
      return;
    }
    if (d.storico) return openStorico();
    if (d.evopen) return openEvSheet(d.evopen);
    if (d.plus) return openPlusList(d.plus);
    if (d.insieme) return openInsSheet();
    if (d.insdone || d.insundo) {
      const id = d.insdone || d.insundo, p = state.posts[id];
      if (!p) return;
      const undo = () => setPath(`posts/${id}/solvedAt`, null).then(() => setPath(`posts/${id}/solvedBy`, null)).then(() => toast('Di nuovo da fare', 'clock')).catch(() => {});
      if (d.insundo) { if (p.solvedBy === me()) undo(); return; }
      if (p.solvedBy) { toast('Già segnato', 'check'); return; }
      setPath(`posts/${id}/solvedBy`, me()).then(() => setPath(`posts/${id}/solvedAt`, Date.now())).then(() => { confetti(); toast('Fatto, bravi tutti!', 'check', 'ok', undo); }).catch(() => {});
      return;
    }
    if (d.ntfon) return enablePush(false);
    if (d.ntf) {
      const p = myPrefs(), k = d.ntf;
      setPath(`prefs/${me()}/${k}`, k === 'zitto' ? { on: !(p.zitto || {}).on, da: (p.zitto || {}).da || '23:00', a: (p.zitto || {}).a || '08:00' } : p[k] === false ? null : false).catch(() => {});
      return;
    }
    if (d.fatta) {
      const f = faccende().find(x => x.id === d.fatta);
      if (!f || !f.due) { toast('Già segnata', 'check'); return; }
      const path = `done/f_${f.id}_${keyOf(f.t)}`;
      setPath(path, { by: me(), who: f.who, at: Date.now() }).then(() => toast(`Fatto: ${f.c.nome}`, 'check', 'ok', () => setPath(path, null).then(() => toast('Di nuovo da fare', 'clock')).catch(() => {}))).catch(() => {});
      return;
    }
    if (d.gfac) return openFacSheet(d.gfac);
    if (d.gfacdel) {
      if (!isManager(me())) return;
      const path = `config/faccende/${d.gfacdel}`, old = copyOf(((state.config || {}).faccende || {})[d.gfacdel] || null);
      closeSheet(); setPath(path, null).then(() => { render(); toast('Faccenda tolta', 'trash', 'ok', putBack(path, old)); }).catch(() => {});
      return;
    }
    if (d.billpay) return openBillPay(d.billpay);
    if (d.billundo) {
      const x = billPay(d.billundo);
      if (!x || !isManager(me())) return;
      if (x.by !== me() && x.addedBy !== me()) { toast(`L'ha segnata ${nick(x.addedBy || x.by)}: chiedi di toglierla dai Conti`, 'lock'); return; }
      closeSheet(); billUnpay(d.billundo);
      return;
    }
    if (d.deck) return openNewsSheet(Number(d.deck), true);
    if (d.nvtap) return nvPlay(nvAt, !b.classList.contains('on'));
    if (d.nvnext) {
      if (nvAt >= NEWS.length - 1) return nvFrom ? openNewsIndex() : closeSheet();
      const tr = $('#sheet .nv-track');
      return tr.scrollTo({ left: (nvAt + 1) * tr.clientWidth, behavior: calm() ? 'auto' : 'smooth' });
    }
    if (d.gtab === 'info') return go('info');
    if ('gtab' in d) { gTab = d.gtab || null; window.scrollTo({ top: 0 }); return render(); }
    if (d.ghome) { if (!isManager(me())) return; const cur = homeOn(d.ghome); setPath(`config/home/${d.ghome}`, !cur).then(() => { render(); updateSirio(); }).catch(() => {}); return; }
    if (d.gcd) {
      if (!isManager(me())) return;
      const cd = cdBase();
      if (!cd || !cd.countdownTo) return openCdSheet();
      setPath('config/countdown', { on: !cd.on, titolo: cd.titolo, sub: cd.sottotitolo || '', to: cd.countdownTo, fine: cd.fineTesto || '', col: cd.col || 'notte' }).then(render).catch(() => {});
      return;
    }
    if (d.gcdedit) return openCdSheet();
    if (d.iedit) return openInfoSheet(d.iedit);
    if (d.inum) return openInfoSheet('num', d.inum);
    if (d.iforn) return openInfoSheet('forn', d.iforn);
    if (d.ibill) return openInfoSheet('bill', d.ibill);
    if (d.docadd) return docIn.click();
    if (d.docdel) { docFotos.splice(+d.docdel, 1); return drawDocThumbs(); }
    if (d.utpick) {
      const on = !b.classList.contains('on');
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
      if (on) b.closest('form').querySelectorAll('[data-blforn].on').forEach(x => x.classList.remove('on'));
      return;
    }
    if (d.blforn) {
      const on = !b.classList.contains('on');
      b.parentElement.querySelectorAll('[data-blforn]').forEach(x => x.classList.remove('on'));
      b.classList.toggle('on', on);
      if (on) b.closest('form').querySelectorAll('[data-utpick].on').forEach(x => x.classList.remove('on'));
      return;
    }
    if (d.idel) { if (!isManager(me()) || !confirm(/^bollette/.test(d.idel) && billPay(d.idel.split('/')[1]) ? 'Togliere la bolletta? La spesa nei Conti resta.' : 'Togliere davvero?')) return; setPath(`config/info/${d.idel}`, null).then(() => { closeSheet(); render(); }).catch(() => {}); return; }
    if (d.icopy) { navigator.clipboard?.writeText(d.icopy).then(() => toast('Copiato', 'copia', 'ok')).catch(() => toast('Non riesco a copiare', 'alert', 'err')); return; }
    if (d.wfshow) { const c = $('[data-wfpass]'); const hid = c.textContent.startsWith('•'); c.textContent = hid ? c.dataset.wfpass : '••••••••'; b.innerHTML = icon(hid ? 'eyeoff' : 'eye') + (hid ? 'Nascondi' : 'Mostra'); return; }
    if (d.gcddel) { if (!isManager(me()) || !confirm('Togliere il conto alla rovescia dalla Home?')) return; setPath('config/countdown', { on: false, titolo: '', to: '' }).then(() => { closeSheet(); render(); }).catch(() => {}); return; }
    if (d.gchats) {
      if (!isManager(me())) return;
      const on = !chatsOn();
      setPath('config/chats', on).then(() => { toast(on ? 'Chat private accese' : 'Chat private spente', 'chat', 'ok'); render(); }).catch(() => {});
      return;
    }
    if (d.chat) { if (!chatsOn()) return; chatWith = d.chat; return go('chat'); }
    if (d.pinopen) { openPins.add(d.pinopen); return render(); }
    if (d.pickphoto) return pickPhoto(d.pickphoto);
    if (d.photo) return openPhoto(d.photo);
    if (d.dmdel) {
      const pair = pairOf(me(), chatWith), m = chatOf(pair).find(x => x.id === d.dmdel), path = `dm/${pair}/${d.dmdel}`;
      if (!m || m.by !== me()) return;
      const old = copyOf(m); delete old.id;
      // la foto si cancella davvero solo quando non si può più annullare
      const drop = m.foto && setTimeout(() => { setPath(`foto/${m.foto}`, null, true).catch(() => {}); setPath(`fotoidx/${m.foto}`, null, true).catch(() => {}); }, 5500);
      setPath(path, null, true).then(() => toast('Messaggio eliminato', 'trash', 'ok', () => { clearTimeout(drop); putBack(path, old, true)(); })).catch(() => {});
      return;
    }

    if (d.nudge) {
      const task = findTask(d.nudge);
      if (!task || (state.nudges || {})[d.nudge]) return;
      setPath(`nudges/${d.nudge}`, { by: me(), to: task.who, kindLabel: KINDS[task.kind].label, dayLabel: dayLabel(task.t), at: Date.now() });
      toast(`Ho ricordato a ${nick(task.who)}`, 'alert');
      return;
    }
    if (d.pay === 'new') return openPaySheet();
    if (d.write) return openPostSheet('msg', '', '');
    if (d.spadd) return d.spadd === 'manca' ? openMissSheet('data-spadd="1"') : d.spadd === 'preso' ? openBought() : openSpAdd();
    if (d.pay === 'took') return openPaySheet(tookList().map(p => p.id));
    if (d.tookx) { justTook = []; return render(); }
    if (d.payfoto) { if (d.payfoto === 'del') { payFoto = null; return drawPayFoto(); } return payIn.click(); }
    if (d.scontrino) return openScontrino(d.scontrino);
    if (d.sptab) { spTab = d.sptab; lastScreen = null; render(); window.scrollTo({ top: 0 }); return; }
    if (d.billold) { billsOpen = !billsOpen; return render(); }
    if (d.super) {
      if (liveSuper().some(p => p.author === me())) { if (b.closest('#sheet')) closeSheet(); return go('spesa'); }
      return openSuperSheet();
    }
    if (d.superat) return startSuper(d.superat);
    if (d.superend) {
      const path = `posts/${d.superend}/comments/${uid()}`;
      setPath(path, { author: me(), end: true, text: '', at: Date.now() }).then(() => toast('Bentornato a casa!', 'casa', 'ok', () => setPath(path, null).then(() => toast('Ok, sei ancora al super', 'cart')).catch(() => {}))).catch(() => {});
      return;
    }
    if (d.ask) return openAskSheet(d.ask);
    if (d.askopt) {
      const on = !b.classList.contains('on');
      if (on && (d.askopt === 'cash' || d.askopt === 'card')) b.parentElement.querySelectorAll('[data-askopt="cash"],[data-askopt="card"]').forEach(x => x.classList.remove('on'));
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
      return;
    }
    if (d.sagot) return openGotSheet(d.sagot, d.c);
    if (d.samiss) {
      const path = `posts/${d.samiss}/comments/${uid()}`;
      setPath(path, { author: me(), re: d.c, miss: true, text: '', at: Date.now() }).then(() => toast('Ok, gli ho detto che non c\'era', 'cart', 'ok', () => setPath(path, null).catch(() => {}))).catch(() => {});
      return;
    }
    if (d.sathx) {
      setPath(`posts/${d.sathx}/comments/${uid()}`, { author: me(), re: d.c, thanks: true, text: '', at: Date.now() }).then(() => toast('Grazie mandato!', 'cuore', 'ok')).catch(() => {});
      return;
    }
    if (d.lav === 'open') return openLavSheet();
    if (d.lavstep) {
      const box = b.closest('.lv-step'), m = Math.max(10, Math.min(300, +box.dataset.min + Number(d.lavstep)));
      box.dataset.min = m; $('#lvVal').textContent = lvDur(m); $('#lvEnd').textContent = 'finisce alle ' + hm(Date.now() + m * 60000);
      return;
    }
    if (d.lavmore) {
      const p = state.posts[d.lavmore];
      if (!p || p.author !== me()) return;
      const fine = Math.max(p.fine, Date.now()) + 10 * 60000;
      setPath(`posts/${uid()}`, { type: 'lavatrice', author: me(), at: p.at, fine }).then(() => setPath(`posts/${d.lavmore}`, null)).then(() => { toast(`Ok, ti avviso alle ${hm(fine)}`, 'bolle'); if (!$('#sheet').hidden) openLavSheet(); }).catch(() => {});
      return;
    }
    if (d.lav || d.lavgo) {
      const m = d.lavgo ? +b.closest('.lv-step').dataset.min : Number(d.lav), now = Date.now();
      try { localStorage.setItem('casaDemk.lastLav', m); } catch (e) {}
      setPath(`posts/${uid()}`, { type: 'lavatrice', author: me(), at: now, fine: now + m * 60000 }).then(() => toast(`Ti avviso alle ${hm(now + m * 60000)}`, 'bolle')).catch(() => {});
      closeSheet(); go('oggi');
      return;
    }
    if (d.ospiti) return openOspitiSheet();
    if (d.delpost) {
      const p = state.posts[d.delpost];
      if (!p || p.author !== me()) return;
      const old = copyOf(p); delete old.id;
      if (d.closeafter) closeSheet();
      setPath(`posts/${d.delpost}`, null).then(() => toast(p.type === 'lavatrice' ? 'Lavatrice tolta' : 'Tolto', p.type === 'lavatrice' ? 'bolle' : 'trash', 'ok', putBack(`posts/${d.delpost}`, old))).catch(() => {});
      return;
    }
    if (d.delpay) {
      const x = (state.pays || {})[d.delpay];
      if (!x || (x.by !== me() && x.addedBy !== me())) return;
      if (d.delpay.startsWith('bol_') && (infoOf().bollette || {})[d.delpay.slice(4)]) {
        if (!isManager(me())) { toast('È una bolletta: chiedi a un gestore di toglierla', 'lock'); return; }
        return billUnpay(d.delpay.slice(4));
      }
      const old = copyOf(x);
      setPath(`pays/${d.delpay}`, null).then(() => {
        // lo scontrino si cancella davvero solo quando non si può più annullare
        const drop = x.foto && (x.addedBy || x.by) === me() && setTimeout(() => setPath(`foto/${x.foto}`, null, true).catch(() => {}), 5500);
        toast(x.type === 'saldo' ? 'Pagamento annullato' : 'Spesa tolta', 'trash', 'ok', () => { clearTimeout(drop); putBack(`pays/${d.delpay}`, old)(); });
      }).catch(() => {});
      return;
    }
    if (d.settle) {
      const v = balances()[d.settle] || 0;
      if (Math.abs(v) < 1) return;
      const amount = Math.round(Math.abs(v));
      if (!confirm(v > 0 ? `${nick(d.settle)} ti ha dato ${euro(amount)}? Il conto torna a zero.` : `Hai dato ${euro(amount)} a ${nick(d.settle)}? Il conto torna a zero.`)) return;
      const pid = uid();
      setPath(`pays/${pid}`, v > 0 ? { type: 'saldo', by: me(), from: d.settle, to: me(), amount, at: Date.now() } : { type: 'saldo', by: me(), from: me(), to: d.settle, amount, at: Date.now() })
        .then(() => toast(`Pari con ${nick(d.settle)}`, 'check', 'ok', () => setPath(`pays/${pid}`, null).then(() => toast('Pagamento annullato', 'check')).catch(() => {}))).catch(() => {});
      return;
    }
    if (d.awayclear) {
      // tornato prima: i giorni già passati fuori restano segnati
      const aw = awayOf(me()), ieri = todayUtc() - DAY;
      setPath(`away/${me()}`, aw && aw.from <= ieri ? { from: aw.from, to: Math.min(aw.to, ieri) } : null).catch(() => {});
      if (!$('#sheet').hidden) closeSheet();
      toast('Bentornato!', 'check');
      return;
    }
    if (d.sel) { daySel = Number(d.sel); render(); if (b.closest('.grid')) window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); return; }
    if (d.tgrid) { localStorage.setItem(LS_GRID, localStorage.getItem(LS_GRID) === '1' ? '0' : '1'); return render(); }
    if (b.id === 'plusBtn') { if (!calm()) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); } return openNewSheet(); }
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
      if (q.toDateString() !== now.toDateString()) { closeSheet(); toast('È un po\' tardi per la cena: proponila per domani', 'clock', 'info'); return; }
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

    if (d.poll) {
      const txt = d.poll === '1' ? '' : d.poll;
      if (b.closest('#dock')) { const t = $('#dock textarea'); if (t) { t.value = ''; t.style.height = ''; } const sb = $('#dock [data-smart]'); sb.innerHTML = ''; sb.classList.remove('on'); $('#dock').classList.remove('has-text'); }
      return openPostSheet('poll', txt);
    }
    if (d.pollpreset) {
      const [q, o] = POLL_PRESETS[Number(d.pollpreset)];
      const f = b.closest('form');
      f.q.value = q;
      const box = f.querySelector('.poll-opts');
      const n = Math.max(2, o.length);
      box.innerHTML = Array.from({ length: n }, (_, k) => `<input class="input" name="o${k}" maxlength="30" placeholder="Opzione ${k + 1}" value="${esc(o[k] || '')}" autocomplete="off">`).join('');
      f.querySelector('.poll-add').hidden = n >= 4;
      (o.length ? f.q : box.querySelector('input'))?.focus();
      return;
    }
    if (d.addopt) {
      const box = b.closest('form').querySelector('.poll-opts');
      const k = box.children.length;
      if (k >= 4) return;
      box.insertAdjacentHTML('beforeend', `<input class="input" name="o${k}" maxlength="30" placeholder="Opzione ${k + 1}" autocomplete="off">`);
      box.lastElementChild.focus();
      b.hidden = k + 1 >= 4;
      return;
    }
    if (d.mention) return insertMention(b.closest('form')?.querySelector('textarea'), d.mention, !!d.replace);
    if (d.smartmiss) { reportMissing(d.smartmiss); b.remove(); return; }
    if (d.vote) {
      const p = state.posts[d.vote];
      if (!p) return;
      const cur = (p.votes || {})[me()];
      const o = Number(d.o);
      setPath(`posts/${d.vote}/votes/${me()}`, cur === o ? null : o);
      return;
    }
    if (d.fill) {
      const f = b.closest('form');
      const el = f && f.elements[d.fill];
      if (!el) return;
      if (el.type === 'hidden' && b.classList.contains('on')) { el.value = ''; b.classList.remove('on'); return; }
      el.value = d.val;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      b.parentElement.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c === b));
      if (d.wznext) { wzGo(f, Number(f.dataset.step || 0) + 1); return; }
      if (d.fill === 'text' || d.fill === 'titolo') el.focus();
      return;
    }
    if (b.id === 'meChip') return openProfile();
    if (d.menu) {
      const a = d.menu;
      if (a === 'fermo') return;
      if (a === 'theme') return switchTheme(d.val, b);
      if (a === 'push') return openNtf();
      if (a === 'calm') { localStorage.setItem(LS_CALM, localStorage.getItem(LS_CALM) === '1' ? '0' : '1'); applyPrefs(); return renderMenu(); }
      $('#meChip').setAttribute('aria-expanded', 'false');
      if (a === 'away') return openAwaySheet();
      if (a === 'news') return openNewsIndex();
      if (a === 'pass') return openPassSheet();
      if (a === 'account') return openAccount();
      if (a === 'profile') return openProfile();
      closeSheet();
      if (a === 'who') return openGate('who');
      if (a === 'gestione') { gDraft = null; gTab = null; return go('gestione'); }
      if (a === 'info') return go('info');
      if (a === 'logout') return logout();
      return;
    }
    if ('close' in d) return closeSheet();

    if (d.me) return openGate('login', d.me);
    if (d.eye) { const inp = b.parentElement.querySelector('.pin'); const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; b.innerHTML = icon(show ? 'eyeoff' : 'eye'); b.setAttribute('aria-label', show ? 'Nascondi la password' : 'Mostra la password'); inp.focus(); return; }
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
      // pulsante "Fatto" rimasto indietro: il turno è già segnato, non va tolto
      if (state.done[d.done] && b.getAttribute('aria-pressed') !== 'true') { toast('Già segnato', 'check'); lastSig = ''; return render(); }
      if (state.done[d.done]) {
        if (state.done[d.done].by !== me()) { toast(`L'ha segnato ${nick(state.done[d.done].by)}: solo lui può toglierlo`, 'lock'); return; }
        const old = copyOf(state.done[d.done]);
        setPath(`done/${d.done}`, null).then(() => toast('Segnato come non fatto', 'x', 'info', putBack(`done/${d.done}`, old))).catch(() => {});
      } else if (task && task.who !== me()) {
        toast(`È il turno di ${nick(task.who)}: lo segna lui`, 'lock');
      } else if (task) {
        justDone = true;
        justDoneTask = d.done;
        setPath(`done/${d.done}`, { who: task.who, by: me(), at: Date.now() });
        toast(CHEERS[Math.floor(Math.random() * CHEERS.length)], 'stella', 'ok', () => setPath(`done/${d.done}`, null).then(() => toast('Ok, non è più segnato', 'check')).catch(() => {}));
        confetti();
      }
      return;
    }
    if (d.giveback) { const task = findTask(d.giveback); if (canGiveBack(task)) giveBack(task); return; }
    if (d.askswap) return openSwapSheet(d.askswap);
    if (d.swapall) {
      const p = state.posts[d.swapall];
      if (!p || p.author !== me() || p.acceptedBy) return;
      const { to, ...rest } = p;
      delete rest.id;
      setPath(`posts/${d.swapall}`, null)
        .then(() => setPath(`posts/${uid()}`, { ...rest, at: Date.now() }))
        .then(() => toast('Ora lo chiedi a tutti', 'swap')).catch(() => {});
      return;
    }
    if (d.cancelswap) {
      const p = state.posts[d.cancelswap];
      if (!p || p.author !== me() || p.acceptedBy) return;
      const old = copyOf(p); delete old.id;
      setPath(`posts/${d.cancelswap}`, null).then(() => toast('Richiesta tolta', 'trash', 'ok', putBack(`posts/${d.cancelswap}`, old))).catch(() => {});
      return;
    }
    if (d.accept) {
      const p = state.posts[d.accept];
      if (!p || p.acceptedBy) return;
      if (p.author === me() || (state.swaps || {})[p.taskId]) return;
      if (p.to && p.to !== me()) { toast(`L'ha chiesto a ${nick(p.to)}`, 'swap', 'info'); return; }
      if (((findTask(p.taskId) || {}).t || 0) < todayUtc()) { toast('Questo turno è già passato', 'clock', 'info'); return; }
      setPath(`swaps/${p.taskId}`, { from: p.author, to: me(), at: Date.now() });
      setPath(`posts/${d.accept}/acceptedAt`, Date.now());
      setPath(`posts/${d.accept}/acceptedBy`, me());
      // ripreso dopo un "non posso più": il postino avvisa una volta sola per l'accettazione, quindi lo dice una risposta
      if (Object.values(p.comments || {}).some(c => c && c.back)) setPath(`posts/${d.accept}/comments/${uid()}`, { author: me(), text: 'Lo faccio io', at: Date.now() }).catch(() => {});
      toast(`Fatto: ${p.kindLabel.toLowerCase()} di ${p.dayLabel} è tuo`, 'swap');
      return;
    }
    if (d.miss) {
      reportMissing(d.miss);
      if (!$('#sheet').hidden) closeSheet();
      return;
    }
    if (d.gday) {
      const v = gDraft.kinds[d.gday], dd = Number(d.d);
      v.days = v.days.includes(dd) ? v.days.filter(x => x !== dd) : [...v.days, dd].sort();
      gDraft.grid = genGrid(gDraft); gDraft.dirty = true; return render();
    }
    if (d.gppl) {
      const p = d.gppl, pp = gDraft.people;
      gDraft.people = pp.includes(p) ? pp.filter(x => x !== p) : IDS.filter(x => pp.includes(x) || x === p);
      gDraft.grid = genGrid(gDraft); gDraft.dirty = true; return render();
    }
    if (d.gweeks) { gDraft.weeks = Math.max(1, Math.min(8, gDraft.weeks + Number(d.gweeks))); gDraft.grid = genGrid(gDraft); gDraft.dirty = true; return render(); }
    if (d.gfrom) { gDraft.from = Number(d.gfrom); gDraft.dirty = true; return render(); }
    if (d.ggen) { gDraft.grid = genGrid(gDraft); gDraft.dirty = true; toast('Rotazione rifatta: controlla e ritocca', 'swap'); return render(); }
    if (d.gcell) {
      const c = gDraft.grid[d.gcell][Number(d.i)];
      const pp = gDraft.people;
      c[1] = pp[(pp.indexOf(c[1]) + 1) % pp.length];
      gDraft.dirty = true; return render();
    }
    if (d.gkedit) return openKindSheet(d.gkedit);
    if (d.gperson) return openPersonSheet(d.gperson);
    if (d.gpdel) return removePerson(d.gpdel);
    if (d.gkdel) {
      if (Object.keys(gDraft.kinds).length <= 1) { toast('Serve almeno un tipo di turno', 'alert', 'err'); return; }
      delete gDraft.kinds[d.gkdel]; gDraft.grid = genGrid(gDraft); gDraft.dirty = true; closeSheet(); return render();
    }
    if (d.gsave) return saveDraft();
    if (d.greset) { gDraft = null; return render(); }
    if (d.wkday) {
      const dd = Number(d.wkday);
      peekDay = peekDay === dd ? null : dd;
      render();
      return;
    }
    if (d.wz) { const f = b.closest('form'); return wzGo(f, Number(f.dataset.step || 0) + (d.wz === 'next' ? 1 : -1)); }
    if (d.solve) {
      return takeItems(d.solve === '*' ? openMisses().map(m => m.id) : [d.solve]);
    }
    if (d.replies) {
      if (openReplies.has(d.replies)) openReplies.delete(d.replies); else openReplies.add(d.replies);
      render();
      if (openReplies.has(d.replies)) setTimeout(() => document.querySelector(`[data-form="reply"][data-id="${d.replies}"] input`)?.focus(), 60);
      return;
    }
    if (d.delreply) {
      const c = state.posts[d.delreply]?.comments?.[d.c];
      if (c && c.author === me()) { const old = copyOf(c), path = `posts/${d.delreply}/comments/${d.c}`; setPath(path, null).then(() => toast(c.ask ? 'Richiesta tolta' : 'Risposta eliminata', 'trash', 'ok', putBack(path, old))).catch(() => {}); }
      return;
    }
    if (d.ics) return addToCalendar(state.posts[d.ics]);
    if (d.postmenu) return openPostMenu(d.postmenu);
    if (d.editpost) return openEditSheet(d.editpost);
    if (d.pin) {
      const p = state.posts[d.pin];
      if (!p || p.author !== me()) return;
      closeSheet();
      setPath(`posts/${d.pin}/pinned`, p.pinned ? null : true).then(() => toast(p.pinned ? 'Tolto dai fissati' : 'Fissato in cima alla Bacheca', 'check')).catch(() => {});
      return;
    }
    if (d.moretext) { openTexts.add(d.moretext); render(); return; }
    if (d.pick) { pickFor = pickFor === d.pick ? null : d.pick; render(); return; }
    if (d.emopick) return openEmojiSheet(d.emopick);
    if (d.whoreact) {
      const rs = (state.posts[d.whoreact] || {}).reacts || {};
      const by = {};
      Object.entries(rs).forEach(([u, v]) => { if (PEOPLE[u] && v) (by[emo(v)] = by[emo(v)] || []).push(u === me() ? 'tu' : nick(u)); });
      emoBurst(b, Object.keys(by)[0]);
      return toast(Object.entries(by).map(([e, w]) => `${e} ${w.join(', ')}`).join('  ·  '), 'chat', 'info');
    }
    if (d.react) {
      pickFor = null;
      if (!state.posts[d.react]) return;
      const cur = emo((state.posts[d.react].reacts || {})[me()] || '');
      if (cur !== d.r) { poppedReact = [d.react, d.r]; emoBurst(b.closest('#sheet') ? document.querySelector(`[data-emopick="${d.react}"]`) : b, d.r); navigator.vibrate?.(12); }
      if (b.closest('#sheet')) closeSheet();
      setPath(`posts/${d.react}/reacts/${me()}`, cur === d.r ? null : d.r);
      return;
    }
    if (d.unsolve) {
      const p = state.posts[d.unsolve];
      if (!p) return;
      if (p.solvedBy !== me() && p.markedBy !== me()) return;
      // se nel frattempo qualcuno l'ha già risegnalata, non creo un doppione
      const twin = openMisses().find(m => m.item.toLowerCase() === p.item.toLowerCase());
      if (twin && p.author === me()) setPath(`posts/${d.unsolve}`, null);
      else setPath(`posts/${d.unsolve}/solvedAt`, null).then(() => setPath(`posts/${d.unsolve}/solvedBy`, null)).then(() => p.markedBy ? setPath(`posts/${d.unsolve}/markedBy`, null) : null).catch(() => {});
      justTook = justTook.filter(x => x !== d.unsolve);
      toast(`${p.item}: di nuovo da comprare`, 'cart');
      return;
    }
    if (d.delmiss) {
      const p = state.posts[d.delmiss];
      if (p && p.author === me()) { const old = copyOf(p); delete old.id; setPath(`posts/${d.delmiss}`, null).then(() => toast(`${p.item}: tolto dalla lista`, 'trash', 'ok', putBack(`posts/${d.delmiss}`, old))).catch(() => {}); }
      return;
    }
    if (d.del) {
      const p = state.posts[d.del];
      if (!p || p.author !== me()) return;
      const old = copyOf(p); delete old.id;
      if (b.closest('#sheet')) closeSheet();
      setPath(`posts/${d.del}`, null).then(() => toast('Post eliminato', 'trash', 'ok', putBack(`posts/${d.del}`, old))).catch(() => {});
    }
  });

  document.addEventListener('submit', e => {
    const f = e.target;
    e.preventDefault();
    if (f.classList.contains('wz')) {
      const n = f.querySelectorAll('.wz-step').length, cur = Number(f.dataset.step || 0);
      if (cur < n - 1) return wzGo(f, cur + 1);
    }
    if (f.closest('#sheet')) sheetDrafts = {};
    if (f.dataset.form === 'login') {
      const id = f.dataset.id;
      const err = $('#loginErr');
      const pin = f.pin.value.trim();
      const fail = msg => {
        err.innerHTML = `${icon(/connessione/.test(msg) ? 'clock' : 'alert')}<span>${msg}</span>`;
        err.classList.add('on');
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
        f.classList.add('busy'); err.classList.remove('on'); err.textContent = '';
        fbAuth.signInWithEmailAndPassword(emailOf(id), pin)
          .then(ok)
          .catch(e2 => fail(e2 && e2.code === 'auth/network-request-failed' ? 'Niente connessione, riprova' : 'Password sbagliata, riprova'))
          .finally(() => { const bt = f.querySelector('button[type="submit"]'); if (bt) bt.disabled = false; f.classList.remove('busy'); });
        return;
      }
      fail('Accesso non disponibile: manca Firebase');
      return;
    }
    if (f.dataset.form === 'pass') return void changePass(f);
    if (f.dataset.form === 'gperson') return savePerson(f);
    if (f.dataset.form === 'gkind') {
      const label = f.label.value.trim();
      if (!label) { $('#gkErr').textContent = 'Scrivi il nome'; return; }
      let k = f.dataset.k;
      if (k === 'new') { k = 'k' + Date.now().toString(36); gDraft.kinds[k] = { days: [] }; }
      Object.assign(gDraft.kinds[k], { label: label.slice(0, 24), help: f.help.value.trim().slice(0, 90), icon: (f.querySelector('input[name="icon"]:checked') || {}).value || 'scopa', col: (f.querySelector('input[name="col"]:checked') || {}).value || 'green' });
      gDraft.dirty = true;
      closeSheet(); render();
      if (f.dataset.k === 'new') toast('Ora scegli i giorni del nuovo turno', 'calendario');
      return;
    }
    if (f.dataset.form === 'swap') {
      const task = findTask((f.querySelector('input[name="turno"]:checked') || {}).value);
      if (!task) return wzGo(f, 0);
      if (pendingSwap(task.id)) { toast('Hai già chiesto un cambio per questo turno', 'clock', 'info'); return; }
      const to = (f.querySelector('input[name="to"]:checked') || {}).value || '';
      const nota = f.nota.value.trim().slice(0, 80);
      setPath(`posts/${uid()}`, { type: 'cambio', taskId: task.id, kindLabel: KINDS[task.kind].label, dayLabel: dayLabel(task.t), author: me(), at: Date.now(), ...(to ? { to } : {}), ...(nota ? { nota } : {}) })
        .then(() => toast(to ? `Ho chiesto a ${nick(to)}` : 'Richiesta mandata a tutti', 'swap')).catch(() => {});
      closeSheet();
      return;
    }
    if (/^i(casa|num|forn|con|bill)$/.test(f.dataset.form)) {
      if (!isManager(me())) return;
      const k = f.dataset.form, id = f.dataset.id === 'new' ? uid() : f.dataset.id;
      const v = x => (f[x] ? f[x].value.trim() : '');
      let path, val;
      if (k === 'icasa') { path = 'config/info'; val = null; Promise.all([setPath('config/info/indirizzo', v('indirizzo').slice(0, 90)), setPath('config/info/wifiNome', v('wifiNome').slice(0, 40)), setPath('config/info/wifiPass', v('wifiPass').slice(0, 63))]).then(() => { toast('Salvato', 'check', 'ok'); render(); }).catch(() => {}); closeSheet(); return; }
      if (k === 'inum') { path = `config/info/numeri/${id}`; val = { nome: v('nome').slice(0, 40), tel: v('tel').slice(0, 24) }; }
      if (k === 'iforn') {
        const cosa = [...f.querySelectorAll('[data-utpick].on')].map(x => x.dataset.utpick);
        if (!cosa.length) { $('#ifErr').textContent = 'Scegli almeno gas, luce, acqua o fibra'; return; }
        path = `config/info/forn/${id}`; val = { nome: v('nome').slice(0, 30), cosa, tel: v('tel').slice(0, 24), codice: v('codice').slice(0, 30) };
      }
      if (k === 'icon') { path = 'config/info/contratto'; val = { fotos: docFotos.slice(0, 12), affitto: parseCents(v('affitto')) || 0, scad: v('scad'), note: v('note').slice(0, 120), at: Date.now(), by: me() }; }
      if (k === 'ibill') {
        const fo = f.querySelector('[data-blforn].on');
        const cosa = [...f.querySelectorAll('[data-utpick].on')].map(x => x.dataset.utpick);
        if (!fo && !cosa.length) { $('#ibErr').textContent = 'Scegli di cosa è la bolletta'; return; }
        path = `config/info/bollette/${id}`; val = { forn: fo ? fo.dataset.blforn : '', cosa: fo ? [] : cosa, fotos: docFotos.slice(0, 12), da: v('da'), a: v('a') || v('da'), importo: parseCents(v('importo')) || 0, scad: v('scad'), pagata: !!billPay(id) || !!(f.pagata && f.pagata.checked), at: Date.now(), by: me() };
      }
      // la bolletta nuova si annuncia a tutti, le correzioni no
      setPath(path, val, false, f.dataset.id !== 'new' || val.pagata).then(() => { toast(k === 'ibill' && f.dataset.id === 'new' && !val.pagata ? 'Salvata: avviso gli altri' : 'Salvato', 'check', 'ok'); render(); }).catch(() => {});
      closeSheet();
      return;
    }
    if (f.dataset.form === 'billpay') {
      if (!isManager(me())) return;
      const id = f.dataset.id, b = (infoOf().bollette || {})[id], cents = parseCents(f.importo.value), err = $('#bpErr');
      const tra = [...f.querySelectorAll('[name="tra"]:checked')].map(x => x.value), who = (f.querySelector('[name="chi"]:checked') || {}).value;
      if (!b) return closeSheet();
      if (!(cents > 0)) { err.textContent = 'Scrivi una cifra, es. 84,20'; return; }
      if (cents > 100000) { err.textContent = 'Nei Conti entrano al massimo 1.000 € per volta'; return; }
      if (!tra.length || !who) { err.textContent = 'Scegli chi divide la spesa'; return; }
      const oldImp = b.importo || 0;
      closeSheet();
      // prima la spesa: se qualcuno l'ha appena segnata, il database rifiuta e la bolletta non cambia
      setPath(`pays/bol_${id}`, { type: 'spesa', tra, by: who, amount: cents, what: `Bolletta ${billCosa(b).toLowerCase()}`.trim().slice(0, 40), at: Date.now(), ...(who !== me() ? { addedBy: me() } : {}) })
        .then(() => Promise.all([setPath(`config/info/bollette/${id}/pagata`, true), cents !== oldImp ? setPath(`config/info/bollette/${id}/importo`, cents) : null]))
        .then(() => { render(); toast(`Pagata: ${euro(cents / tra.length)} a testa nei Conti`, 'check', 'ok', () => billUnpay(id, oldImp)); }).catch(() => {});
      return;
    }
    if (f.dataset.form === 'gfac') {
      if (!isManager(me())) return;
      const err = $('#gfacErr'), nome = f.nome.value.trim().slice(0, 40), ogni = Number(f.ogni.value), primo = f.primo.value;
      const chi = [...f.querySelectorAll('[name="chi"]:checked')].map(x => x.value), i = chi.indexOf(primo);
      if (!nome) { err.textContent = 'Scrivi cosa c\'è da fare'; return; }
      if (!Number.isInteger(ogni) || ogni < 1 || ogni > 60) { err.textContent = 'Scrivi un numero da 1 a 60'; return; }
      if (!f.da.value) { err.textContent = 'Scegli il giorno'; return; }
      if (!chi.length) { err.textContent = 'Scegli almeno una persona'; return; }
      if (i < 0) { err.textContent = `${nick(primo)} comincia, ma non è tra chi la fa`; return; }
      setPath(`config/faccende/${f.dataset.id === 'new' ? uid() : f.dataset.id}`, { nome, ogni, unita: f.unita.value, da: f.da.value, chi: [...chi.slice(i), ...chi.slice(0, i)] })
        .then(() => { toast('Faccenda salvata', 'swap', 'ok'); render(); }).catch(() => {});
      closeSheet();
      return;
    }
    if (f.dataset.form === 'gcd') {
      if (!isManager(me())) return;
      const to = `${f.day.value}T${f.time.value || '00:00'}:00`;
      if (!f.titolo.value.trim() || isNaN(Date.parse(to))) { $('#gcdErr').textContent = 'Scrivi titolo, giorno e ora'; return; }
      setPath('config/countdown', { on: true, titolo: f.titolo.value.trim().slice(0, 30), sub: f.sub.value.trim().slice(0, 60), to, fine: f.fine.value.trim().slice(0, 40), col: (f.querySelector('[name=col]:checked') || {}).value || 'notte' })
        .then(() => { toast('Conto alla rovescia salvato', 'clock', 'ok'); render(); }).catch(() => {});
      closeSheet();
      return;
    }
    if (f.dataset.form === 'gsirio') {
      if (!isManager(me())) return;
      const day = f.day.value, fasce = f.tipo.value === 'fasce', err = $('#gsrErr'), nota = f.nota.value.trim().slice(0, 40);
      if (!day || day < ymdOf(new Date())) { err.textContent = 'Scegli un giorno da oggi in poi'; return; }
      if (fasce && (!f.da.value || !f.a.value || f.a.value <= f.da.value)) { err.textContent = 'Controlla gli orari: "alle" viene dopo "dalle"'; return; }
      if (fasce && (f.da2.value || f.a2.value) && (!f.da2.value || !f.a2.value || f.a2.value <= f.da2.value || f.da2.value < f.a.value)) { err.textContent = 'Controlla la seconda fascia: viene dopo la prima'; return; }
      const val = { ...(fasce ? { da: f.da.value, a: f.a.value, ...(f.da2.value ? { da2: f.da2.value, a2: f.a2.value } : {}) } : { off: true }), ...(nota ? { nota } : {}) };
      const next = Object.fromEntries(Object.entries(sirioSpecials()).filter(([k]) => k >= ymdOf(new Date()) && k !== f.dataset.old)); // i giorni passati si puliscono da soli
      next[day] = val;
      setPath('config/sirio', next).then(() => { toast('Sirio aggiornato per tutti', 'tram', 'ok'); sirioSig = ''; render(); }).catch(() => {});
      closeSheet();
      return;
    }
    if (f.dataset.form === 'superat') {
      const v = f.shop.value.trim();
      if (!v) { f.shop.focus(); return; }
      return startSuper(v);
    }
    if (f.dataset.form === 'ask') {
      const text = f.text.value.trim();
      if (!text) { $('#askErr').textContent = 'Scrivi cosa ti serve'; return; }
      const opts = [...f.querySelectorAll('[data-askopt].on')].map(x => x.dataset.askopt);
      const pid = f.dataset.pid, p = state.posts[pid];
      setPath(`posts/${pid}/comments/${uid()}`, { author: me(), ask: true, text: text.slice(0, 40), opts, at: Date.now() })
        .then(() => toast(`Chiesto a ${nick(p.author)}`, 'send', 'ok')).catch(() => {});
      closeSheet();
      return;
    }
    if (f.dataset.form === 'got') {
      const cents = parseCents(f.amount.value);
      if (!(cents > 0) || cents > 100000) { $('#gotErr').textContent = 'Scrivi una cifra, es. 2,10'; return; }
      const pid = f.dataset.pid, cid = f.dataset.c, a = state.posts[pid]?.comments?.[cid];
      if (!a) return closeSheet();
      const payId = a.author !== me() ? uid() : '', gotPath = `posts/${pid}/comments/${uid()}`;
      if (payId) setPath(`pays/${payId}`, { type: 'per', by: me(), for: a.author, amount: cents, what: `${a.text || 'Spesa'} per ${nick(a.author)}`.slice(0, 40), at: Date.now() });
      setPath(gotPath, { author: me(), re: cid, price: cents, text: '', at: Date.now() })
        .then(() => toast(`Avvisato ${nick(a.author)}: ti deve ${euro(cents)}`, 'cart', 'ok', () => { setPath(gotPath, null).catch(() => {}); if (payId) setPath(`pays/${payId}`, null).catch(() => {}); toast('Ok, non è più segnato', 'cart'); })).catch(() => {});
      closeSheet();
      return;
    }
    if (f.dataset.form === 'pay') {
      const cents = parseCents(f.amount.value), typed = f.amount.value.trim(), who = (f.querySelector('[name="chi"]:checked') || {}).value || me();
      const ids = (f.dataset.ids || '').split(',').filter(id => id && (state.posts[id] || {}).solvedBy === me());
      const move = ids.length && who !== me(); // le ha prese un altro: passano a lui
      if (typed || !move ? !(cents > 0) || cents > 100000 : false) { $('#payErr').textContent = cents > 100000 ? 'Al massimo 1.000 € per volta' : 'Scrivi una cifra, es. 4,50'; f.amount.focus(); return; }
      const what = f.what.value.trim().slice(0, 40) || 'Spesa', foto = payFoto, pid = uid(), at = Date.now();
      payFoto = null;
      justTook = justTook.filter(x => !ids.includes(x));
      closeSheet();
      if (move) ids.forEach(id => setPath(`posts/${id}/solvedAt`, null).then(() => setPath(`posts/${id}/solvedBy`, null)).then(() => setPath(`posts/${id}/markedBy`, me())).then(() => setPath(`posts/${id}/solvedBy`, who)).then(() => setPath(`posts/${id}/solvedAt`, at)).catch(() => {}));
      if (!(cents > 0)) { render(); toast(`Segnato: le ha prese ${nick(who)}`, 'check'); return; }
      if (foto) toast('Salvo lo scontrino…', 'camera', 'info');
      let fid = '';
      Promise.resolve(foto).then(data => {
        if (!data) return;
        const id = uid();
        return setPath(`foto/${id}`, { by: me(), at, scope: 'casa', data }, true).then(() => { photoCache[id] = data; fid = id; });
      }).catch(() => 'senza').then(ko => setPath(`pays/${pid}`, { type: 'spesa', tra: [...IDS], by: who, amount: cents, what, at, ...(fid ? { foto: fid } : {}), ...(who !== me() ? { addedBy: me() } : {}) }).then(() => {
        render();
        toast(`${ko ? 'Foto non salvata, cifra sì' : 'Segnato'}: ${euro(cents)}, ${euro(cents / IDS.length)} a testa`, 'cart', 'ok', () => { setPath(`pays/${pid}`, null).then(() => toast('Spesa tolta', 'trash')).catch(() => {}); if (fid) setPath(`foto/${fid}`, null, true).catch(() => {}); });
      })).catch(() => {});
      return;
    }
    if (f.dataset.form === 'insieme') {
      const titolo = f.cosa.value.trim().slice(0, 60), [y, mo, da] = (f.day.value || '').split('-').map(Number), err = $('#insErr');
      if (!titolo) { err.textContent = 'Scegli o scrivi cosa c\'è da fare'; return; }
      if (!y) { err.textContent = 'Scegli il giorno'; return; }
      const [h, m] = f.ora.value ? f.ora.value.split(':').map(Number) : [12, 0], quando = new Date(y, mo - 1, da, h, m).getTime();
      if (f.ora.value ? quando < Date.now() - 6e4 : endOfDay(quando) < Date.now()) { err.textContent = 'Questo momento è già passato'; return; }
      setPath(`posts/${uid()}`, { type: 'insieme', titolo, quando, tuttoIlGiorno: !f.ora.value, going: { [me()]: true }, author: me(), at: Date.now() })
        .then(() => toast('Chiesto a tutta la casa', 'spugna', 'ok')).catch(() => {});
      closeSheet(); go('oggi');
      return;
    }
    if (f.dataset.form === 'ospiti') {
      const text = f.text.value.trim();
      const [y, mo, da] = (f.day.value || '').split('-').map(Number);
      if (!text) { $('#ospErr').textContent = 'Scegli una frase o scrivi tu'; return; }
      if (!y) { $('#ospErr').textContent = 'Scegli il giorno'; return; }
      setPath(`posts/${uid()}`, { type: 'ospiti', text: text.slice(0, 80), quando: new Date(y, mo - 1, da, 12).getTime(), author: me(), at: Date.now() })
        .then(() => toast('Ho avvisato la casa', 'utenti')).catch(() => {});
      closeSheet(); go('oggi');
      return;
    }
    if (f.dataset.form === 'poll') {
      const q = f.q.value.trim();
      const opts = [...f.querySelectorAll('.poll-opts input')].map(x => x.value.trim()).filter(Boolean);
      if (!q) { $('#pollErr').textContent = 'Scrivi la domanda'; return; }
      if (opts.length < 2) { $('#pollErr').textContent = 'Servono almeno due opzioni'; return; }
      if (new Set(opts.map(o => o.toLowerCase())).size !== opts.length) { $('#pollErr').textContent = 'Due opzioni sono uguali'; return; }
      setPath(`posts/${uid()}`, { type: 'sondaggio', domanda: q.slice(0, 90), opzioni: opts.slice(0, 4), author: me(), at: Date.now() })
        .then(() => toast('Sondaggio pubblicato', 'grafico')).catch(() => {});
      closeSheet();
      if (screen !== 'bacheca') go('bacheca');
      return;
    }
    if (f.dataset.form === 'editpost') {
      const v = f.text.value.trim(), id = f.dataset.id;
      if (!v || !canEdit(state.posts[id])) return closeSheet();
      closeSheet();
      setPath(`posts/${id}/text`, v).then(() => setPath(`posts/${id}/editedAt`, Date.now())).then(() => toast('Modificato', 'check')).catch(() => {});
      return;
    }
    if (f.dataset.form === 'away') {
      const toUtc = s2 => { const [y, mo, da] = (s2 || '').split('-').map(Number); return y ? Date.UTC(y, mo - 1, da) : NaN; };
      const from = toUtc(f.from.value), to = toUtc(f.to.value);
      const err = $('#awayErr');
      const curAway = awayOf(me());
      if (!(from >= todayUtc()) && !(curAway && from === curAway.from)) { err.textContent = 'Scegli un giorno da oggi in poi'; return; }
      if (!(to >= from)) { err.textContent = 'Il ritorno è prima della partenza'; return; }
      if (to - from > 60 * DAY) { err.textContent = 'Massimo due mesi'; return; }
      setPath(`away/${me()}`, { from, to });
      let n = 0;
      if (f.swap.checked) for (let t = from; t <= to; t += DAY) {
        tasksOn(t).filter(x => x.who === me() && x.orig === x.who && !state.done[x.id] && !pendingSwap(x.id)).forEach(task => {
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
      if (f.id !== 'dock') f.item.blur();
      f.classList.remove('has-text');
      reportMissing(v);
      f.querySelector('[data-smart]') && (f.querySelector('[data-smart]').innerHTML = '');
      if (!$('#sheet').hidden) closeSheet();
    }
    if (f.dataset.form === 'bought') {
      const ids = [...f.querySelectorAll('[name="it"]:checked')].map(x => x.value).filter(id => state.posts[id] && !state.posts[id].solvedBy);
      if (ids.length) takeItems(ids);
      if (e.submitter && e.submitter.value === 'solo') { justTook = justTook.filter(x => !ids.includes(x)); closeSheet(); return render(); }
      // il prezzo si apre appena le cose risultano prese da me
      return openPaySheet(ids);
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
    if (f.dataset.form === 'photo') {
      if (!pendingPhoto) return;
      const v = f.text.value.trim(), data = pendingPhoto;
      f.querySelector('[type="submit"]').disabled = true;
      savePhoto(data, 'casa').then(fid => setPath(`posts/${uid()}`, { type: 'post', ...(v ? { text: v } : {}), foto: fid, author: me(), at: Date.now() }))
        .then(() => { pendingPhoto = null; photoText = ''; const dt = $('#dock textarea'); if (dt && screen === 'bacheca') { dt.value = ''; dt.style.height = ''; $('#dock').classList.remove('has-text'); } closeSheet(); if (screen !== 'bacheca') go('bacheca'); toast('Foto pubblicata in Bacheca', 'camera'); })
        .catch(() => { f.querySelector('[type="submit"]').disabled = false; toast('Foto non pubblicata, riprova', 'alert', 'err'); });
      return;
    }
    if (f.dataset.form === 'dm') {
      const v = f.text.value.trim();
      if (!v || !chatWith) return;
      f.text.value = ''; f.text.style.height = ''; f.classList.remove('has-text');
      sendDm(chatWith, v);
      return;
    }
    if (f.dataset.form === 'post') {
      const v = f.text.value.trim();
      if (!v) return;
      f.text.value = '';
      f.text.blur();
      f.text.style.height = '';
      f.classList.remove('has-text');
      const sb = f.querySelector('[data-smart]'); if (sb) { sb.innerHTML = ''; sb.classList.remove('on'); }
      setPath(`posts/${uid()}`, { type: 'post', text: v, author: me(), at: Date.now() });
      if (f.id !== 'dock') toast('Pubblicato in Bacheca', 'send');
      if (f.closest('#sheet')) { closeSheet(); if (screen !== 'bacheca') go('bacheca'); }
    }
  });

  // contatore dei caratteri nel foglio "Scrivi alla casa"
  document.addEventListener('input', e => {
    const c = e.target.form?.querySelector('[data-count]');
    if (c && e.target.name === 'text') c.textContent = e.target.value.length;
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { document.querySelector('.burst')?.click(); closeSheet(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
  // ogni minuto: lavatrice, supermercato e orari "da X min" restano aggiornati (la pagina cambia solo se serve)
  setInterval(() => { if (!document.hidden && me() && $('#gate')?.hidden !== false) render(); }, 60000);

  // tiene sul telefono tutti i file che servono per aprirsi senza rete, e butta le versioni vecchie
  async function keepFiles() {
    if (!('caches' in window) || lim || navigator.onLine === false) return;
    try {
      const ca = await caches.open('demk-v2'), page = location.origin + location.pathname;
      const has = u => ca.match(u, { ignoreVary: true });
      if (!(await has(page))) { const r = await fetch(page, { cache: 'no-cache' }); if (r.ok) await ca.put(page, r); }
      const html = await (await has(page)).text();
      const mine = [...html.matchAll(/(?:src|href)="([^"]+\?v=\d+)"/g)].map(m => new URL(m[1], page).href);
      const libs = performance.getEntriesByType('resource').map(x => x.name).filter(u => /^https:\/\/(www\.gstatic\.com\/firebasejs|fonts\.googleapis\.com|fonts\.gstatic\.com)\//.test(u));
      for (const u of new Set([...mine, ...libs, new URL('manifest.webmanifest', page).href])) {
        if (await has(u)) continue;
        const r = await fetch(u);
        if (!r.ok) return;
        await ca.put(u, r);
      }
      for (const k of await ca.keys()) { const u = new URL(k.url); if (u.origin === location.origin && /^\?v=/.test(u.search) && !mine.includes(k.url)) await ca.delete(k); }
    } catch (e) { /* si riprova alla prossima apertura */ }
  }

  boot();
  startFirebase();
  planCheck(navigator.onLine === false ? 300 : 3500);
  navigator.serviceWorker?.addEventListener('message', e => {
    if (!ready) { const q = new URLSearchParams((e.data && e.data.page) || ''); startPage = goPage(e.data && e.data.page); startChat = q.get('chat'); return; }
    const g = goPage(e.data && e.data.page);
    if (g && me()) { closeSheet(); go(g); return; }
    const c = new URLSearchParams((e.data && e.data.page) || '').get('chat');
    if (c && chatsOn() && PEOPLE[c] && c !== me()) { closeSheet(); chatWith = c; go('chat'); }
  });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('firebase-messaging-sw.js').catch(() => {}));
    setTimeout(keepFiles, 9000);
  }
})();

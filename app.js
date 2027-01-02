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
    if (c && c.managers) try { localStorage.setItem('casaDemk.gestori', Object.keys(c.managers).filter(k => c.managers[k]).join(',')); } catch (e) {} // serve a "Password dimenticata", prima di entrare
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
      if (value !== null && !quiet && NOTIFY_URL && (raw ? /^dm\/[\w-]+\/[\w-]+$/.test(path) : (/^posts\/[\w-]+(\/acceptedBy|\/comments\/[\w-]+)?$/.test(path) || (/^posts\/[\w-]+\/(marked|solved)By$/.test(path) && (state.posts[path.split('/')[1]] || {}).type === 'guasto') || /^(nudges|config\/info\/bollette)\/[\w-]+$/.test(path) || /^pays\/[\w-]+(\/ok)?$/.test(path)))) {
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
          if (g && !g.hidden && g.dataset.stage === 'who') { openGate(g._chi ? 'login' : 'who', g._chi); } else if (me()) render();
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
    const mio = pairOf(me(), me()), rm = db.ref('dm/' + mio);
    rm.on('value', sn => { dmState[mio] = sn.val() || {}; updateFab(); }, () => {});
    dmRefs.push(rm);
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
  // la lista della spesa personale è una chat con me stesso (dm/{io}_{io}): le regole del database la aprono solo a me
  const miaDove = () => `dm/${pairOf(me(), me())}`, mia = () => chatOf(pairOf(me(), me()));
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
  async function shrinkPhoto(file, lato = 1280) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
      for (const [max, q] of [[1280, 0.72], [1024, 0.6], [800, 0.5]].filter(l => l[0] <= lato)) {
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
    adRiempi();
    document.querySelectorAll('img[data-fid]:not([src])').forEach(img => {
      const id = img.dataset.fid;
      if (photoCache[id] === 'x') { img.closest('.photo, .rq-f')?.classList.add('gone'); return; }
      if (photoCache[id] instanceof Promise) return;
      const done = v => { photoCache[id] = v || 'x'; document.querySelectorAll(`img[data-fid="${id}"]`).forEach(el => { if (v) { el.src = v; el.closest('.photo')?.classList.add('ok'); } else el.closest('.photo, .rq-f')?.classList.add('gone'); }); };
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
    try { data = await shrinkPhoto(file, photoFor === 'griq' ? 1024 : 1280); } catch (e) { return toast('Questa foto non riesco ad aprirla', 'alert', 'err'); }
    if (photoFor === 'griq') return riqFoto(uid(), data);
    pendingPhoto = data;
    if (photoFor === 'guasto') { if (mk && mk.t === 'guasto') { mk.foto = data; mkPaint('foto'); } }
    else if (photoFor === 'casa') openPhotoSheet();
    else if (photoFor) sendDm(photoFor, '', data);
  });
  function pickPhoto(target) {
    photoFor = target;
    const t = document.querySelector('#sheet textarea[name="text"]');
    if (target === 'casa' && t && t.value.trim()) photoText = t.value.trim();
    photoIn.click();
  }
  function openPhotoSheet() {
    $('#sheet').dataset.locked = '0';
    openSheet(`${newHead('post', 'Foto per la casa', 'data-new="post"')}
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
    } catch (e) {
      const t = $('#dock textarea');
      if (text && t && screen === 'chat' && chatWith === to && !t.value) { t.value = text; t.dispatchEvent(new Event('input', { bubbles: true })); }
      toast('Messaggio non inviato, riprova', 'alert', 'err');
    }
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
  // La barra sparisce solo con la tastiera davvero aperta: un campo può restare attivo anche dopo che si è chiusa
  // (succede dopo aver mandato una risposta), e su iPhone un campo tolto dalla pagina non avvisa di aver perso il fuoco.
  const altezze = {}; // la più alta vista per ogni larghezza: è lo schermo senza tastiera
  function tastieraAperta() {
    const vv = window.visualViewport, w = window.innerWidth;
    altezze[w] = Math.max(altezze[w] || 0, window.innerHeight);
    return !vv || altezze[w] - vv.height * vv.scale > 120;
  }
  let tastT = null;
  function guardaTastiera() {
    const on = isField(document.activeElement) && tastieraAperta();
    if (on === document.body.classList.contains('typing')) return;
    document.body.classList.toggle('typing', on);
    placeDock(); mettiFoglio(); if (aperto) mettiAperto();
  }
  const riguarda = ms => { clearTimeout(tastT); tastT = setTimeout(guardaTastiera, ms); };
  tastieraAperta();
  document.addEventListener('focusin', e => { if (!isField(e.target)) return; document.body.classList.add('typing'); riguarda(700); }); // il tempo che la tastiera salga
  document.addEventListener('focusout', () => riguarda(60));
  window.visualViewport?.addEventListener('resize', () => riguarda(120));

  // ---------- Notifiche push ----------
  const VAPID = (window.CASA_CONFIG || {}).vapidKey || '';
  const NOTIFY_URL = (window.CASA_CONFIG || {}).notifyUrl || '';
  const isIos = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1 && !/Android/.test(navigator.userAgent));
  const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  // ---------- Installare l'app dal browser ----------
  // Chrome, Edge e simili dicono quando si può: si tiene da parte e parte dal nostro tasto. Gli altri hanno i passi da seguire
  const LS_INST = 'casaDemk.noInst', isAndroid = /Android/.test(navigator.userAgent);
  let instEv = null;
  const instVedi = () => { if (['oggi', 'profilo'].includes(screen) && !document.body.classList.contains('gate-open')) { lastSig = ''; render(); } };
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); instEv = e; instVedi(); });
  window.addEventListener('appinstalled', () => { instEv = null; try { localStorage.setItem(LS_INST, '1'); } catch (e) {} closeSheet(); instVedi(); toast('Installata: la trovi tra le tue app', 'check', 'ok'); });
  function instTipo() {
    const u = navigator.userAgent;
    if (isInstalled()) return '';
    if (instEv) return 'subito';
    if (/FBA[NV]|Instagram|; wv\)/.test(u) || (isIos && !/Safari\//.test(u))) return 'dentro'; // aperta dentro un'altra app: da lì non si può
    return isIos ? 'ios' : isAndroid ? 'android' : /Firefox\//.test(u) ? 'firefox' : /Safari\//.test(u) && !/Chrom|Edg/.test(u) ? 'mac' : 'pc';
  }
  // sulla Home solo nei telefoni dove si può fare, e finché non lo si chiude
  const instCard = () => localStorage.getItem(LS_INST) || !((isIos || isAndroid) && ['subito', 'ios'].includes(instTipo())) ? '' : `<div class="alert al-ask alert-blue al-inst"><span class="alert-ic">${icon('scarica')}</span>
      <div class="alert-body"><b>Metti l'app sul telefono</b><small>Si apre dalla sua icona, senza browser</small></div>
      <button class="act" data-inst="1" type="button"><span>${instEv ? 'Installa' : 'Come si fa'}</span></button><button class="act act-x" data-instno="1" type="button"><span>Non ora</span></button></div>`;
  const INST = {
    ios: [['condividi', 'Tocca Condividi', 'Il quadrato con la freccia in su. Se non lo vedi, tocca prima i tre puntini.'], ['plus', 'Aggiungi alla schermata Home', 'Scorri l\'elenco verso il basso. Se chiede di aprirla come app, lascia acceso.'], ['casa', 'Aprila dalla nuova icona', 'Entra con la tua password e accendi le notifiche.']],
    android: [['more', 'Apri il menu del browser', 'Di solito sono i tre puntini, in alto o in basso a destra.'], ['scarica', 'Tocca Installa app', 'In certi telefoni si chiama Aggiungi a schermata Home.'], ['casa', 'Aprila dalla nuova icona', 'Se l\'icona c\'è già, usa quella.']],
    mac: [['doc', 'Apri il menu File', 'In alto a sinistra, con Safari aperto.'], ['plus', 'Aggiungi al Dock', 'Poi conferma con Aggiungi.'], ['casa', 'Aprila dal Dock', 'Entra con la tua password.']],
    pc: [['scarica', 'Guarda nella barra dell\'indirizzo', 'A destra c\'è l\'icona di uno schermo con la freccia.'], ['check', 'Tocca Installa', 'Se non la vedi, cercala nel menu del browser.'], ['casa', 'Aprila dalla sua icona', 'Se è già installata, la trovi tra le app del computer.']],
    firefox: [['send', 'Apri il sito con Chrome o Edge', 'Da Firefox sul computer non sempre si può.'], ['scarica', 'Torna qui e tocca Installa', 'È nel Profilo, tra le impostazioni.']],
    dentro: [['more', 'Apri il sito nel browser', 'Sei dentro un\'altra app. Dal menu scegli Apri nel browser, oppure copia il link.'], ['scarica', 'Poi tocca Installa l\'app', 'La trovi nel Profilo, tra le impostazioni.']]
  };
  const instPassi = () => { const k = instTipo(); return `<ol class="gx-passi is-inst">${(INST[k] || INST.pc).map(([ic, t, sub], i) => `<li><i>${i + 1}</i><span><b>${t}</b><small>${sub}</small></span><em>${icon(ic)}</em></li>`).join('')}</ol>${/dentro|firefox/.test(k) ? `<button class="mk-go" data-icopy="${esc(location.origin + location.pathname)}" type="button">${icon('copia')}<span>Copia il link</span></button>` : ''}`; };
  async function installa() {
    const g = $('#gate'), fuori = g && !g.hidden && document.body.classList.contains('gate-open');
    if (isInstalled()) return;
    if (instEv) { const e = instEv; instEv = null; try { e.prompt(); await e.userChoice; } catch (x) {} return instVedi(); } // vale una volta sola: se dice di no, restano i passi
    if (fuori) {
      $('#gateHi').innerHTML = '<h1>Installa l\'app</h1><p>Bastano pochi tocchi</p>';
      g.classList.add('solo');
      $('#gatePan').innerHTML = `${instPassi()}<button class="gx-link" data-instno="gate" type="button">${icon('left')}Torna indietro</button>`;
      return;
    }
    $('#sheet').dataset.locked = '0';
    openSheet(`${foglio('installa', 'Installa l\'app')}${instPassi()}`);
  }
  const pushSupported = () => 'serviceWorker' in navigator && 'Notification' in window && 'PushManager' in window;
  const pushState = () => {
    if (!FB_ON || !VAPID || !NOTIFY_URL) return 'off';
    if (isIos && !isInstalled()) return 'install';
    if (!pushSupported()) return 'no';
    return Notification.permission; // granted | denied | default
  };
  let pushBusy = false;
  // chi esce, o lascia il telefono a un altro, non riceve più qui le sue notifiche (al massimo due secondi, poi si va avanti)
  const LS_TOK = 'casaDemk.tok';
  function dropToken() {
    const tok = localStorage.getItem(LS_TOK);
    if (!tok || !db || !fbAuth || !fbAuth.currentUser || tok.split('/')[1] !== idOfEmail(fbAuth.currentUser.email)) return Promise.resolve();
    localStorage.removeItem(LS_TOK);
    return Promise.race([db.ref(tok).set(null).catch(() => {}), new Promise(ok => setTimeout(ok, 2000))]);
  }
  async function enablePush(silent) {
    if (pushBusy || !db || !me()) return;
    const st = pushState();
    if (st === 'install') { if (!silent) installa(); return; }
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
      const tok = `tokens/${me()}/${token.replace(/[^A-Za-z0-9_-]/g, '_').slice(-120)}`;
      await db.ref(tok).set({ token, at: Date.now() });
      try { localStorage.setItem(LS_TOK, tok); } catch (e) {}
      if (!msg._demkOn) { msg._demkOn = true; msg.onMessage(m => m.notification && avviso(m.notification.title, m.notification.body, (m.data || {}).page)); }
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
    const d = Math.max(1, Math.round((new Date().setHours(0, 0, 0, 0) - new Date(ts).setHours(0, 0, 0, 0)) / 864e5));
    return d === 1 ? 'ieri' : `${d} giorni fa`;
  }

  // Messaggi dell'app: un foglietto bianco in alto. Verde: fatto. Blu: da sapere. Rosso: solo quando qualcosa non è riuscito.
  let toastTimer;
  let undoFn = null; // "Annulla" nel messaggio: resta 5 secondi
  function toast(msg, ic = 'check', kind, undo, tasto = 'Annulla') {
    const el = $('#toast');
    undoFn = undo || null;
    kind = kind || (ic === 'alert' ? 'err' : /^(x|lock)$/.test(ic) ? 'info' : 'ok');
    el.className = `toast t-${kind}`;
    el.innerHTML = `<span class="t-ic">${icon(ic)}</span><span class="t-tx">${esc(msg)}</span>${undo ? '<button class="t-undo" data-undo="1" type="button">' + tasto + '</button><i class="t-tempo"></i>' : ''}`;
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.classList.remove('show'); undoFn = null; }, undo ? 5000 : Math.max(kind === 'err' ? 3800 : 2600, Math.min(5000, String(msg).length * 65))); // il tempo di leggerlo
  }
  // Una notifica arrivata mentre l'app è aperta: chi è, cosa dice, e toccandola si va lì
  let avvTimer, avvDove = null;
  const avvEl = document.createElement('div');
  avvEl.id = 'avviso'; avvEl.className = 'avv'; avvEl.setAttribute('role', 'status');
  document.body.appendChild(avvEl);
  const avvVia = () => { clearTimeout(avvTimer); avvEl.classList.remove('show'); document.body.classList.remove('ha-avviso'); };
  // il "postino" dice chi è solo nel testo: da lì si trova la persona, e il suo ultimo messaggio
  function avvDi(titolo, testo, page) {
    const c = t => IDS.find(p => p !== me() && new RegExp(`(^|[^\\wà-ù])${nick(p).replace(/[^\wà-ù ]/gi, '\\$&')}($|[^\\wà-ù])`, 'i').test(t || ''));
    const chi = c(titolo) || c(testo), t = `${titolo} ${testo}`, da = Date.now() - 10 * 6e4, g = new URLSearchParams(page || '').get('go');
    const cat = g === 'spesa' ? ['cart', 'viola'] : g ? ['euro', 'viola'] : /lavatrice/i.test(t) ? ['bolle', 'cielo'] : /password/i.test(titolo) ? ['lock', 'blu'] : /cambio|un turno|premi Fatto|tocca a te|Ti manca/i.test(t) ? ['scopa', 'verde'] : null;
    let post = '', risp = false;
    if (!page && chi && !/^Cambio accettato|un turno/i.test(titolo) && !(cat && cat[0] === 'bolle')) {
      const l = posts(), cm = /ha risposto|ti ha menzionato/.test(titolo) && l.map(p => [p.id, Math.max(0, ...Object.values(p.comments || {}).filter(x => x && x.author === chi).map(x => x.at || 0))]).sort((a, b) => b[1] - a[1])[0];
      const p = l.find(x => x.author === chi && x.at > da && !['manca', 'lavatrice', 'super'].includes(x.type));
      if (cm && cm[1] > da) { post = cm[0]; risp = true; } else if (p) post = p.id;
    }
    return { chi, post, risp, ic: (cat || ['chat', 'blu'])[0], col: (cat || ['chat', 'blu'])[1] };
  }
  function avviso(titolo, testo = '', page = '') {
    if (!me() || !titolo) return;
    const { chi, ic, col } = avvDi(titolo, testo, page);
    avvDove = { titolo, testo, page };
    avvEl.className = `avv av-${col}`;
    avvEl.innerHTML = `<button class="avv-b" data-avvapri="1" type="button">${chi ? `<span class="avv-chi">${av(chi)}<i>${icon(ic)}</i></span>` : `<span class="t-ic">${icon(ic)}</span>`}<span class="avv-t"><b>${esc(titolo)}</b>${testo ? `<small>${esc(testo)}</small>` : ''}</span></button><button class="avv-x" data-avvx="1" type="button" aria-label="Chiudi l'avviso">${icon('x')}</button>`;
    void avvEl.offsetWidth;
    avvEl.classList.add('show'); document.body.classList.add('ha-avviso');
    document.body.style.setProperty('--avv-h', avvEl.offsetHeight + 'px');
    clearTimeout(avvTimer);
    avvTimer = setTimeout(avvVia, 7000);
  }
  function avvApri() {
    const a = avvDove; avvVia();
    if (!a || !ready) return;
    const x = avvDi(a.titolo, a.testo, a.page); // si cerca adesso: il messaggio può essere arrivato dopo la notifica
    if (apriDa(a.page)) return;
    closeSheet();
    if (x.post) return vaiPost(x.post, x.risp);
    go(/^Cambio accettato/i.test(a.titolo) ? 'turni' : x.col === 'verde' || x.col === 'cielo' ? 'oggi' : 'bacheca'); // in Oggi ci sono i tasti per rispondere
  }
  // si manda via anche spingendola in su
  let avvY = null;
  avvEl.addEventListener('pointerdown', e => { avvY = e.clientY; });
  avvEl.addEventListener('pointermove', e => { if (avvY !== null && avvY - e.clientY > 18) { avvY = null; avvVia(); } });
  ['pointerup', 'pointercancel'].forEach(ev => avvEl.addEventListener(ev, () => { avvY = null; }));
  const PARTY = { bagno: ['🛁', '🧽', '🫧', '🚿', '✨', '🧼'], scopa: ['🧹', '✨', '💨', '🕺', '🌟', '🏠'], mocio: ['🪣', '🧹', '💦', '🫧', '✨', '🕺'], trash: ['🗑️', '♻️', '💪', '✨', '🙌', '🦝'], altro: ['🥳', '🎉', '✨', '💪', '🙌', '💖'] };
  const partyFor = kind => PARTY[(KINDS[kind] || {}).icon] || PARTY.altro;
  function emojiParty(list) {
    if (calm()) return;
    const W = innerWidth, H = innerHeight, cols = 4, rows = 4, n = cols * rows;
    for (let i = 0; i < n; i++) {
      const s = document.createElement('i');
      s.className = 'emo-fly';
      s.textContent = i % 5 === 4 ? '🥳' : list[i % list.length];
      s.style.fontSize = `${Math.round(38 + Math.random() * 50)}px`;
      s.style.left = `${((i % cols) + .2 + Math.random() * .6) * W / cols}px`;
      s.style.top = `${(.12 + (Math.floor(i / cols) + .2 + Math.random() * .6) / rows * .72) * H}px`;
      document.body.appendChild(s);
      const a = (Math.random() - .5) * 60, c = 'translate(-50%, -50%)';
      s.animate([
        { transform: `${c} scale(0) rotate(${a * 2}deg)`, opacity: 1, easing: 'cubic-bezier(.3, 1.8, .5, 1)' },
        { transform: `${c} scale(1) rotate(${a}deg)`, opacity: 1, offset: .22 },
        { transform: `${c} scale(1.06) rotate(${a - 12}deg)`, opacity: 1, offset: .45 },
        { transform: `${c} scale(1) rotate(${a + 8}deg)`, opacity: 1, offset: .68, easing: 'ease-in' },
        { transform: `translate(-50%, ${H * .6}px) scale(.9) rotate(${a * 3}deg)`, opacity: 0 }
      ], { duration: 1700, delay: Math.random() * 260, fill: 'both' }).onfinish = () => s.remove();
    }
  }
  // turno finito: la tua lettera esulta in mezzo allo schermo, mai due volte di fila allo stesso modo
  const ESULTA = {
    salto: [[0, 'translateY(60vh) scale(.6)'], [.24, 'translateY(-12vh) scale(1, 1.08) rotate(-6deg)'], [.38, 'translateY(0) scale(1.22, .78)'], [.52, 'translateY(-9vh) scale(.96, 1.08) rotate(8deg)'], [.66, 'translateY(0) scale(1.14, .86)'], [.76, 'none'], [.88, 'none'], [1, 'translateY(70vh) scale(.7)']],
    giro: [[0, 'scale(0) rotate(-540deg)'], [.36, 'scale(1.15) rotate(0deg)'], [.5, 'scale(1)'], [.6, 'rotate(-14deg)'], [.84, 'rotate(720deg) scale(1.05)'], [1, 'rotate(1080deg) scale(0)']],
    corona: [[0, 'scale(0)'], [.18, 'scale(1.1)'], [.26, 'none'], [.42, 'none'], [.48, 'scale(1.14, .84) translateY(8px)'], [.58, 'none'], [.68, 'rotate(-7deg)'], [.78, 'rotate(7deg)'], [.86, 'none'], [1, 'scale(0)']],
    ballo: [[0, 'translateX(-90vw) rotate(-90deg)'], [.26, 'translateX(0) rotate(12deg)'], [.38, 'translateX(-26px) rotate(-16deg) scale(1, 1.08)'], [.5, 'translateX(26px) rotate(16deg) scale(1.08, 1)'], [.62, 'translateX(-26px) rotate(-16deg) scale(1, 1.08)'], [.74, 'translateX(26px) rotate(16deg) scale(1.08, 1)'], [.82, 'none'], [1, 'translateX(90vw) rotate(180deg)']],
    razzo: [[0, 'scale(0)'], [.2, 'scale(1)'], [.32, 'translateY(16px) scale(1.18, .8)'], [.4, 'translateY(18px) scale(1.2, .78) rotate(-3deg)'], [.48, 'translateY(18px) scale(1.2, .78) rotate(3deg)'], [.56, 'translateY(18px) scale(1.22, .76) rotate(-3deg)'], [.86, 'translateY(-110vh) scale(.8, 1.3)'], [1, 'translateY(-110vh) scale(.8, 1.3)']],
    gonfia: [[0, 'scale(0)'], [.2, 'scale(.8)'], [.3, 'scale(1.1)'], [.38, 'scale(1)'], [.48, 'scale(1.5)'], [.56, 'scale(1.36)'], [.68, 'scale(2.1) rotate(-4deg)'], [.76, 'scale(2) rotate(4deg)'], [.84, 'scale(2.3)'], [1, 'scale(0) rotate(90deg)']]
  };
  let esuUlt = '';
  function esulta(id) {
    if (!moto()) return;
    document.querySelector('.esu')?.remove();
    const l = Object.keys(ESULTA).filter(k => k !== esuUlt), k = esuUlt = l[Math.floor(Math.random() * l.length)], el = document.createElement('div');
    el.className = 'esu'; el.setAttribute('aria-hidden', 'true'); el.innerHTML = `<div>${av(id)}${k === 'corona' ? icon('corona') : ''}</div>`;
    document.body.append(el);
    const D = 1900, a = el.firstChild.animate(ESULTA[k].map(([offset, transform]) => ({ offset, transform, easing: 'cubic-bezier(.35, 0, .3, 1)' })), { duration: D, fill: 'both' });
    el.querySelector('.ic')?.animate([{ transform: 'translateY(-60vh) rotate(-40deg)', opacity: 1, offset: 0 }, { transform: 'translateY(-60vh) rotate(-40deg)', offset: .3, easing: 'cubic-bezier(.5, 0, .8, .6)' }, { transform: 'translateY(6px) rotate(-10deg)', offset: .47 }, { transform: 'rotate(-10deg)', offset: .56 }, { transform: 'rotate(-10deg)', offset: 1 }], { duration: D, fill: 'both' });
    a.onfinish = () => el.remove();
  }
  // ---------- Risposte ai tasti: ogni cosa che si preme lascia un segno ----------
  const SOLDI = ['#2b8000', '#6fd63a', '#ffd21f'];
  const VIVI = ['#ffd21f', '#d6247a', '#2f63d8', '#b4ec51', '#e8441f', '#8a4be0'];
  const riqDi = x => !x ? { left: innerWidth / 2, top: innerHeight * .42, width: 0, height: 0 } : x.getBoundingClientRect ? x.getBoundingClientRect() : x;
  // coriandoli di carta che saltano fuori dal punto toccato
  function coriandoli(da, n = 16, col = VIVI) {
    if (!moto()) return;
    const q = riqDi(da), x = q.left + q.width / 2, y = q.top + q.height / 2;
    for (let i = 0; i < n; i++) {
      const s = document.createElement('i'), a = -Math.PI / 2 + (i / (n - 1 || 1) - .5) * 2.9, v = 70 + Math.random() * 110, g = Math.random() * 720 - 360, l = 7 + Math.random() * 7;
      s.className = 'cori'; s.setAttribute('aria-hidden', 'true');
      s.style.cssText = `left:${x + Math.cos(a) * q.width * .3}px;top:${y}px;width:${l}px;height:${i % 3 ? l * .55 : l}px;background:${col[i % col.length]};border-radius:${i % 3 ? 2 : 50}${i % 3 ? 'px' : '%'}`;
      document.body.append(s);
      s.animate([{ transform: 'scale(.3)', opacity: 1, easing: 'cubic-bezier(.1, .7, .4, 1)' }, { transform: `translate(${Math.cos(a) * v}px, ${Math.sin(a) * v}px) rotate(${g * .5}deg)`, opacity: 1, offset: .38, easing: 'cubic-bezier(.5, 0, .9, .6)' }, { transform: `translate(${Math.cos(a) * v * 1.35}px, ${Math.sin(a) * v + 190}px) rotate(${g}deg)`, opacity: 0 }], { duration: 850 + Math.random() * 350, fill: 'both' }).onfinish = () => s.remove();
    }
  }
  // un adesivo che si stampa dove hai premuto e poi cade. tipo: si, no, giallo, viola
  function timbra(da, testo, tipo = 'si', ic = 'check') {
    if (!moto()) return;
    document.querySelectorAll('.tim').forEach(x => x.remove());
    const q = riqDi(da), el = document.createElement('div'), g = (Math.random() < .5 ? -1 : 1) * (4 + Math.random() * 5);
    el.className = `tim tim-${tipo} ${da ? '' : 'tim-g'}`; el.setAttribute('aria-hidden', 'true'); el.innerHTML = `${ic ? icon(ic) : ''}<b>${esc(testo)}</b>`;
    document.body.append(el);
    const w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = Math.max(12, Math.min(innerWidth - w - 12, q.left + q.width / 2 - w / 2)) + 'px';
    el.style.top = Math.max(90, q.top + q.height / 2 - h / 2 - (da ? 10 : 0)) + 'px';
    el.animate([{ transform: `scale(2.3) rotate(${g * 3}deg)`, opacity: 0, easing: 'cubic-bezier(.5, 0, .9, .5)' }, { transform: `scale(.88) rotate(${g}deg)`, opacity: 1, offset: .13 }, { transform: `scale(1.07) rotate(${g}deg)`, offset: .22 }, { transform: `scale(1) rotate(${g}deg)`, offset: .3 }, { transform: `rotate(${g}deg)`, opacity: 1, offset: .74, easing: 'cubic-bezier(.5, 0, .9, .6)' }, { transform: `translateY(70px) rotate(${g * 3}deg)`, opacity: 0 }], { duration: da ? 1250 : 1700, fill: 'both' }).onfinish = () => el.remove();
    navigator.vibrate?.(tipo === 'no' ? 8 : 16);
  }
  const colpo = (da, testo, ic, n = 14, col) => { const q = riqDi(da); timbra(da && q, testo, 'si', ic); coriandoli(q, n, col); };
  // la mia lettera parte dal tasto e va a mettersi tra le facce di chi c'è
  function facciaVola(da, id) {
    if (!moto()) return;
    const q = riqDi(da);
    setTimeout(() => {
      const t = [...document.querySelectorAll(`#aperto .lo-f .si .av, #post-${CSS.escape(id)} .lo-f .si .av, .imp[data-imp="${CSS.escape(id)}"] .imp-n .av`)].find(x => x.classList.contains('p-' + me()) && x.offsetWidth);
      if (!t) return;
      const z = t.getBoundingClientRect(), v = t.cloneNode(true), dx = q.left + q.width / 2 - z.left - z.width / 2, dy = q.top + q.height / 2 - z.top - z.height / 2;
      v.style.cssText = `position:fixed;z-index:9999;margin:0;left:${z.left}px;top:${z.top}px;width:${z.width}px;height:${z.height}px;pointer-events:none`;
      document.body.append(v); t.style.visibility = 'hidden';
      v.animate([{ transform: `translate(${dx}px, ${dy}px) scale(.4)`, opacity: .4 }, { transform: `translate(${dx * .5}px, ${dy * .5 - 46}px) scale(1.7) rotate(-14deg)`, opacity: 1, offset: .5 }, { transform: 'scale(.86)', offset: .82 }, { transform: 'none' }], { duration: 620, easing: 'ease-in-out' }).onfinish = () => { v.remove(); t.style.visibility = ''; };
    }, 420);
  }
  // il disegno della cosa salta dentro il carrello in basso
  function nelCarrello(da, ic) {
    const n = document.querySelector('.nav-item[data-go="spesa"]');
    if (!moto() || !n || !da) return;
    const q = riqDi(da), z = n.getBoundingClientRect(), s = document.createElement('i'), x = q.left + Math.min(q.width / 2, 40), y = q.top + q.height / 2, dx = z.left + z.width / 2 - x, dy = z.top + z.height / 2 - 8 - y;
    s.className = 'nelc'; s.innerHTML = icon(ic); s.style.left = x + 'px'; s.style.top = y + 'px'; s.setAttribute('aria-hidden', 'true');
    document.body.append(s);
    s.animate([{ transform: 'translate(-50%, -50%) scale(.6)' }, { transform: `translate(calc(-50% + ${dx * .35}px), calc(-50% + ${Math.min(dy * .3, 0) - 90}px)) scale(1.35) rotate(-20deg)`, offset: .42 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.35) rotate(30deg)` }], { duration: 640, easing: 'cubic-bezier(.45, 0, .55, 1)' }).onfinish = () => {
      s.remove();
      n.querySelector('svg')?.animate([{ transform: 'none' }, { transform: 'translateY(4px) scale(1.25, .8)', offset: .3 }, { transform: 'translateY(-6px) scale(.95, 1.1)', offset: .6 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
    };
  }
  // una scheda di Oggi che non serve più vola via, e quelle sotto salgono al suo posto
  function butta(b) {
    const el = b.closest('.imp'), box = el && el.parentElement;
    if (!el || !moto()) return;
    const q = el.getBoundingClientRect(), v = el.cloneNode(true), lato = Math.random() < .5 ? -1 : 1;
    const sotto = () => [...document.querySelectorAll('.imps > .imp')], era = Object.fromEntries(sotto().map(x => [x.dataset.imp, x.getBoundingClientRect().top + scrollY])), dopo = box.nextElementSibling, y0 = dopo && dopo.getBoundingClientRect().top + scrollY;
    v.inert = true; v.setAttribute('aria-hidden', 'true');
    v.style.cssText += `;position:fixed;z-index:60;margin:0;left:${el.offsetLeft}px;width:${el.offsetWidth}px;pointer-events:none`;
    v.style.left = q.left + (q.width - el.offsetWidth) / 2 + 'px'; v.style.top = q.top + (q.height - el.offsetHeight) / 2 + 'px';
    document.body.append(v);
    v.animate([{ transform: 'none' }, { transform: `translate(${-lato * 14}px, -10px) rotate(${-lato * 3}deg) scale(1.03)`, offset: .25, easing: 'cubic-bezier(.5, 0, .9, .5)' }, { transform: `translate(${lato * 120}vw, 60px) rotate(${lato * 28}deg)` }], { duration: 560, fill: 'both' }).onfinish = () => v.remove();
    setTimeout(() => {
      sotto().forEach(x => { const a = era[x.dataset.imp], d = a === undefined ? 0 : a - x.getBoundingClientRect().top - scrollY; if (d) x.animate([{ translate: `0 ${d}px` }, { translate: '0 0' }], { duration: 420, delay: 120, easing: MOTO, fill: 'backwards' }); });
      const b2 = document.querySelector('.imps'), d = b2 && y0 != null && b2.nextElementSibling ? y0 - b2.nextElementSibling.getBoundingClientRect().top - scrollY : 0;
      if (d > 0) for (let x = b2.nextElementSibling; x; x = x.nextElementSibling) x.animate([{ translate: `0 ${d}px` }, { translate: '0 0' }], { duration: 420, delay: 120, easing: MOTO, fill: 'backwards' });
    }, 60);
  }
  // le barre del sondaggio crescono da dov'erano
  function barreVoto(id) {
    if (!moto()) return;
    const l = () => [...document.querySelectorAll(`[data-vote="${CSS.escape(id)}"]`)].filter(x => x.offsetWidth), era = l().map(x => x.querySelector('i').style.width || '0%');
    setTimeout(() => l().forEach((x, k) => {
      const i = x.querySelector('i');
      if (era[k] !== i.style.width) i.animate([{ width: era[k] || '0%' }, { width: i.style.width }], { duration: 560, easing: MOTO });
      if (x.classList.contains('is-mine')) { x.animate([{ scale: 1 }, { scale: .96, offset: .3 }, { scale: 1.03, offset: .65 }, { scale: 1 }], { duration: 380 }); x.querySelector('.ic')?.animate([{ transform: 'scale(0) rotate(-60deg)' }, { transform: 'scale(1.5)', offset: .6 }, { transform: 'none' }], { duration: 420 }); }
    }), 60);
  }
  // ho finito tutti i turni della settimana?
  const settimanaFatta = ora => { const m = mondayOf(weekOf(todayUtc())), l = Array.from({ length: 7 }, (_, i) => tasksOn(m + i * DAY)).flat().filter(x => x.who === me()); return l.length > 1 && l.some(x => x.id === ora) && l.every(x => x.id === ora || state.done[x.id]); };
  const CHEERS = ['Casa splendente', 'Che profumino', 'Leggenda del mocio', 'Il bagno ti ringrazia', 'Pulito come mai', 'Grazie capo'];

  // ---------- Cose che mancano ----------
  const ITEMS = [
    ['Carta igienica', 'carta'], ['Scottex', 'scottex'], ['Olio', 'olio'],
    ['Detersivo piatti', 'piatti'], ['Sacchi spazzatura', 'sacchi'], ['Sapone mani', 'sapone'],
    ['Candeggina', 'candeggina'], ['Sale', 'sale'], ['Caffè', 'caffe'],
    ['Spugne', 'spugna'], ['Detersivo lavatrice', 'bucato'], ['Pasta', 'pasta']
  ];
  const iconFor = name => (ITEMS.find(([n]) => n.toLowerCase() === String(name).toLowerCase()) || COSE.find(([re]) => re.test(String(name).toLowerCase())) || [0, 'busta'])[1];
  // cosa c'è scritto → il disegno giusto
  const COSE = [[/shampoo|balsamo|bagnos|docciaschiuma|bagnoschiuma|crema|struccant/, 'shampoo'], [/spazzolin|dentifr|collutt|filo interd/, 'spazzolino'], [/lamett|rasoi|barba/, 'rasoio'], [/deodor|lacca|profum|spray|insettic/, 'spray'], [/sapon/, 'sapone'], [/detersiv|ammorbid|smacchia|sgrassa/, 'piatti'], [/pastigli.*lav|lavastov/, 'piatti'], [/spugn|panni\b/, 'spugna'], [/carta igien/, 'carta'], [/scottex|tovagliol|fazzolett/, 'scottex'], [/sacch|spazzatur/, 'sacchi'],
    [/gatt|\bcane\b|crocchett|lettiera/, 'zampa'], [/medicin|tachipir|aspirin|moment|cerott|vitamin|farmac/, 'medicina'], [/calz[ie]/, 'calzino'], [/\bpil[ae]\b|batteri/, 'pila'], [/lampad/, 'lampadina'], [/regal/, 'regalo'],
    [/cereal|biscott|ciocc|merend|nutell|brioche|cornett|cookie|snack|barrett/, 'biscotto'], [/patatin|chips|popcorn|nachos/, 'patatine'], [/gelat|ghiacciol/, 'gelato'], [/pizz/, 'pizza'], [/caff|(^|\s)th?[eè](\s|$)|tisan|ginseng/, 'caffe'], [/birr/, 'birra'], [/\bvin[oi]\b|spritz|prosecc|aperol|\bgin\b|vodka|\brum\b|amaro/, 'vino'], [/\blatte\b|yogurt|panna/, 'latte'], [/acqua|succ[ho]|\bcola\b|coca|fanta|bibit|estath|energy|monster/, 'acqua'],
    [/\bpan[ei]\b|panin|piadin|toast|cracker|grissin|focacci|farin/, 'pane'], [/past[ae]\b|spaghett|penne|\bris[oi]\b|gnocch|lasagn|cous/, 'pasta'], [/\buov/, 'uovo'], [/formagg|mozzarell|parmig|grana|\bburro\b|ricott|stracchin|philadelph/, 'formaggio'], [/tonn|pesc[ei]\b|salmon|gamber|sushi/, 'pesce'], [/\bcarn|\bpoll|hamburg|salsicc|bistecc|prosciutt|salam|bresaol|wurstel|macinat|pancett|tacchin/, 'coscia'],
    [/carot|insalat|verdur|zucchin|pomodor|patat[ae]\b|cipoll|\bagli|melanzan|peperon|broccol|spinac|legum|fagiol|ceci/, 'carota'], [/\bmel[ae]\b|frutt|banan|aranc|limon|\bper[ae]\b|fragol|\buva\b|kiwi|mandarin|avocado|ananas/, 'mela'], [/\bsale\b|zuccher|spezi|\bpepe\b/, 'sale'], [/\boli[oi]\b|aceto/, 'olio']];
  // ogni famiglia ha il suo colore, uguale nella lista di tutti e nella mia
  const COL_COSE = { '#c01f6c': ['shampoo', 'spray', 'rasoio', 'sapone', 'regalo'], '#0b71aa': ['spazzolino', 'latte', 'acqua', 'pesce', 'bucato', 'piatti', 'candeggina', 'spugna'], '#cf3a1a': ['mela', 'pizza', 'coscia', 'medicina'], '#a85a00': ['biscotto', 'pane', 'caffe', 'uovo', 'pasta', 'birra', 'patatine', 'formaggio', 'olio', 'lampadina'], '#2b8000': ['carota', 'pila', 'sacchi'], '#8a4be0': ['vino', 'gelato', 'calzino', 'carta', 'scottex'] };
  const colCosa = name => { const ic = iconFor(name); return (Object.entries(COL_COSE).find(([, l]) => l.includes(ic)) || ['#46506b'])[0]; };
  // un'inclinazione sempre uguale per la stessa cosa: disordine sì, ma che non balla a ogni aggiornamento
  const caso = id => { let h = [...String(id)].reduce((a, x) => Math.imul(a ^ x.charCodeAt(0), 16777619), 2166136261); h = Math.imul(h ^ h >>> 15, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return (h ^ h >>> 16) >>> 0; };

  const nascosti = () => ((state.config && state.config.bacheca) || {}).via || {}; // quelli che il gestore ha nascosto a tutti
  const posts = () => Object.entries(state.posts || {}).filter(([id]) => !nascosti()[id]).map(([id, p]) => ({ id, ...p })).sort((a, b) => b.at - a.at);
  const openMisses = () => posts().filter(p => p.type === 'manca' && !p.solvedBy);
  // fuori casa: { from, to, by, daOra?, aOra? } in giorni (UTC); lo può segnare chiunque per chiunque
  const awayOf = p => (state.away || {})[p];
  const isAway = (p, t) => { const a = awayOf(p); return !!a && t >= a.from && t <= a.to; };
  const viaNow = () => IDS.filter(p => isAway(p, todayUtc()));
  // ---------- Casa vuota ----------
  // un giorno in cui sono via tutti: turni e faccende si fermano
  const vuotaIl = t => IDS.length > 1 && IDS.every(p => isAway(p, t));
  const oraDi = ms => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  // già uscito e non ancora tornato, guardando anche gli orari se ci sono
  const giaFuori = p => { const a = awayOf(p), t = todayUtc(), h = oraDi(Date.now()); return isAway(p, t) && !(a.from === t && a.daOra && h < a.daOra) && !(a.to === t && a.aOra && h >= a.aOra); };
  const casaVuota = () => IDS.length > 1 && IDS.every(giaFuori);
  // quando è uscito: il giorno, poi l'ora scritta o quella in cui l'ha segnato
  const uscitaDi = p => { const a = awayOf(p); return `${a.from}|${a.daOra || (a.at && utcOf(new Date(a.at)) === a.from ? oraDi(a.at) : '00:00')}|${a.at || 0}`; };
  // l'ultimo a uscire, se oggi non resta nessuno
  const ultimoFuori = () => vuotaIl(todayUtc()) ? [...IDS].sort((a, b) => uscitaDi(a) < uscitaDi(b) ? 1 : -1)[0] : '';
  // quello che ha segnato chi ha chiuso casa: post { type:'uscita', fatte, resta, nota, text }; solvedBy = chi è tornato ha visto
  const ultimaUscita = () => posts().find(p => p.type === 'uscita' && PEOPLE[p.author]);
  const uscitaOra = () => { const p = ultimaUscita(); return p && vuotaIl(todayUtc()) && utcOf(new Date(p.at)) >= Math.max(...IDS.map(x => awayOf(x).from)) ? p : null; };
  const listaDi = x => Object.values(x || {}).filter(Boolean);
  // il turno di chi è fuori casa lo può segnare chi è rimasto: "L'ho fatto io"
  const canCover = x => !!x && !lim && x.who !== me() && x.t <= todayUtc() && !state.done[x.id] && isAway(x.who, x.t) && !isAway(me(), todayUtc());
  const coverBtn = x => `<button class="act act-primary" data-done="${x.id}" type="button" aria-pressed="false" aria-label="${KINDS[x.kind].label} al posto di ${esc(nick(x.who))}: l'ho fatto io">${icon('check')}<span>L'ho fatto io</span></button>`;
  // soldi: in centesimi; net[p] > 0 vuol dire che p deve dei soldi a me
  const euro = c => ((Math.round(c) || 0) / 100).toLocaleString('it-IT', { style: 'currency', currency: 'EUR' });
  // "4,50" "4.50" "1.200" "12 €" → centesimi
  function parseCents(txt) {
    let raw = String(txt || '').replace(/[^\d,.]/g, '');
    if (raw.includes(',')) raw = raw.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(raw)) raw = raw.replace(/\./g, '');
    return Math.round(parseFloat(raw) * 100);
  }
  // "Ho pagato" vale solo quando chi riceve conferma: fino ad allora il saldo è in attesa e il debito resta
  const inAttesa = x => !!x && x.type === 'saldo' && x.attesa === true && !x.ok;
  const attese = () => Object.entries(state.pays || {}).filter(([, x]) => inAttesa(x) && (x.from === me() || x.to === me())).map(([pid, x]) => ({ pid, ...x })).sort((a, b) => b.at - a.at);
  // chi divide una spesa (quelle vecchie non lo dicono: erano i primi quattro) e quanto tocca a ognuno
  const traDi = x => Array.isArray(x.tra) && x.tra.length ? x.tra : Object.keys(DEFAULT_PEOPLE);
  const amiciDi = x => Object.values((x && x.ospiti) || {}).filter(o => o && o.n && o.c > 0); // amici fuori casa: la loro parte non entra nei Conti
  const conAmici = x => { const n = amiciDi(x).length; return n ? `, con ${n === 1 ? 'un amico' : `${n} amici`}` : ''; };
  const quotaDi = (x, p) => x.quote ? Number(x.quote[p]) || 0 : traDi(x).includes(p) ? x.amount / traDi(x).length : 0;
  // quanto sposta un movimento tra me e p: più = mi deve, meno = devo io
  function effetto(x, p, id = me()) {
    if (!x || !(x.amount > 0) || x.type === 'pari' || x.type === 'quota' || inAttesa(x)) return 0;
    if (x.type === 'saldo') return x.from === id && x.to === p ? x.amount : x.to === id && x.from === p ? -x.amount : 0;
    if (x.type === 'per') return x.by === id && x.for === p ? x.amount : x.for === id && x.by === p ? -x.amount : 0;
    return x.by === id ? quotaDi(x, p) : x.by === p ? -quotaDi(x, id) : 0;
  }
  function balances() {
    // anche chi è uscito di casa: i suoi conti restano finché non sono pari
    const l = Object.values(state.pays || {});
    return Object.fromEntries(Object.keys(PEOPLE).filter(p => p !== me()).map(p => [p, l.reduce((a, x) => a + effetto(x, p), 0)]));
  }
  // cambio che avevo accettato e che posso ancora restituire
  const canGiveBack = task => !!task && task.who === me() && task.orig !== me() && task.t >= todayUtc() && !state.done[task.id];
  const gaveBack = p => Object.values(p.comments || {}).some(c => c && c.back && c.author === me());
  async function giveBack(task) {
    const p = posts().find(x => x.type === 'cambio' && x.taskId === task.id && x.acceptedBy === me());
    if (!(await conferma({ ic: 'swap', f: 'blu', t: 'Non puoi più farlo?', s: `${esc(KINDS[task.kind].label)} di ${dayLabel(task.t)} torna a ${esc(nick(task.orig))}.`, si: 'Ridai il turno', no: 'Lo faccio io' })) || !canGiveBack(findTask(task.id))) return;
    try {
      await setPath(`swaps/${task.id}`, null);
      if (p) {
        await setPath(`posts/${p.id}/comments/${uid()}`, { author: me(), back: true, text: 'Non riesco più a farlo: il turno torna a te', at: Date.now() });
        await setPath(`posts/${p.id}/acceptedAt`, null);
        await setPath(`posts/${p.id}/acceptedBy`, null);
      }
      toast(p ? `Il turno torna a ${nick(task.orig)}: avviso mandato` : `Il turno torna a ${nick(task.orig)}: faglielo sapere tu`, 'swap', 'ok');
    } catch (e) { render(); }
  }
  // Ricambiare: chi ha pulito al posto mio negli ultimi 60 giorni e non è ancora stato ricambiato. Se tocca a lui
  // entro tre giorni (e io quel giorno sono libero) lo propongo, un turno alla volta. "Stavolta no" azzera tutto con quella persona.
  function daRicambiare() {
    if (lim || !ready) return null;
    const id = me(), t = todayUtc(), no = myPrefs().ricambi || {}, done = state.done || {}, swaps = state.swaps || {}, bal = {};
    const conta = (p, n, at) => { if (IDS.includes(p) && p !== id && at > (no[p] || 0)) bal[p] = (bal[p] || 0) + n; };
    const turno = k => /^\d{4}-\d\d-\d\d_\d+$/.test(k) ? findTask(k) : null;
    Object.entries(done).forEach(([k, v]) => {
      const x = v && Date.now() - v.at < 60 * DAY ? turno(k) : null;
      if (!x) return;
      const chi = v.who || x.who, per = chi !== x.who ? x.who : x.orig; // fatto da chi, al posto di chi
      if (chi === per) return;
      if (per === id) conta(chi, 1, v.at); else if (chi === id) conta(per, -1, v.at);
    });
    // i turni suoi che ho già preso e devo ancora fare valgono come ricambiati
    Object.entries(swaps).forEach(([k, w]) => { const x = w && w.to === id && !done[k] ? turno(k) : null; if (x && x.t >= t) conta(x.orig, -1, w.at || Date.now()); });
    for (let d = t; d <= t + 3 * DAY; d += DAY) {
      const l = tasksOn(d);
      if (isAway(id, d) || l.some(x => x.who === id)) continue;
      const x = l.find(y => bal[y.who] > 0 && !swaps[y.id] && !done[y.id] && !isAway(y.who, d) && !pendingSwap(y.id));
      if (x) return x;
    }
    return null;
  }
  const quando = t => t === todayUtc() ? 'oggi' : t === todayUtc() + DAY ? 'domani' : DOW_LONG[dowOf(t)];
  // i miei turni che qualcuno ha preso per ricambiare, finché non dico "Grazie"
  const ricambiati = () => lim ? [] : Object.entries(state.swaps || {}).filter(([k, w]) => w && w.grazie && !state.done[k] && !(myPrefs().visti || {})[k]).map(([k]) => findTask(k)).filter(x => x && x.orig === me() && x.who !== me() && x.t >= todayUtc());
  // una richiesta vale finché il turno non è passato, non è già fatto e nessuno l'ha preso
  const cambioVivo = p => { const x = findTask(p.taskId); return !p.acceptedBy && !!x && x.t >= todayUtc() && !state.done[x.id] && !(state.swaps || {})[x.id]; };
  const pendingSwap = taskId => posts().find(p => p.type === 'cambio' && p.taskId === taskId && !p.acceptedBy);

  function reportMissing(item, da) {
    item = item.trim();
    if (!item) return;
    const existing = openMisses().find(p => p.item.toLowerCase() === item.toLowerCase());
    if (existing) {
      if (existing.author === me() || (existing.plus || {})[me()]) { toast(`${item}: già in lista`, 'cart', 'info'); return; }
      setPath(`posts/${existing.id}/plus/${me()}`, true).then(() => toast(`+1 su ${item}`)).catch(() => {});
      return;
    }
    if (ready && !lim) nelCarrello(da, iconFor(item));
    setPath(`posts/${uid()}`, { type: 'manca', item, author: me(), at: Date.now() })
      .then(() => toast(`In lista: ${item.toLowerCase()}`, 'cart')).catch(() => {});
  }

  // ---------- Pezzi comuni ----------
  let screen = 'oggi';
  // aperta da una notifica del supermercato (?go=spesa)
  let startPage = '';
  // le bollette ora stanno nei Conti: le notifiche che dicono "info" portano lì
  const goPage = q => { const g = new URLSearchParams(q || '').get('go'); return g === 'info' ? 'conti' : ['spesa', 'conti', 'turni'].includes(g) ? g : ''; };
  startPage = goPage(location.search);
  // aperta da una notifica della Bacheca (?post=...): si va dritti a quel messaggio (r=1: alle risposte)
  const postDi = q => { const g = new URLSearchParams(q || ''); return [/^[\w-]+$/.test(g.get('post') || '') ? g.get('post') : '', g.get('r') === '1']; };
  let [startPost, startRisp] = postDi(location.search);
  if (startPage || startPost) history.replaceState(null, '', location.pathname);
  let weekShown = weekOf(todayUtc()), weekNow = weekShown;
  // prima del primo piano dei turni non c'è niente da vedere
  const weekMin = () => Math.min(weekOf(todayUtc()), ...PLANS.map(p => weekOf(p.fromT)));
  let poppedReact = null, justDoneTask = null;
  let seenMark = 0;
  let spTab = 'lista', justTook = [], billsOpen = false; // Spesa: Lista o Conti; cose appena prese, ancora senza prezzo
  const toScreen = s => { if (s === 'lista') { spTab = 'lista'; return 'spesa'; } if (s === 'conti' || s === 'spesa') { spTab = s === 'conti' ? 'conti' : 'lista'; return 'spesa'; } return s; };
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
  // come ognuno vuole la sua Home (casa/prefs/{persona}/home): in alto i turni o semplice; "no" = cose nascoste
  const HOME_TOP = [['turni', 'La settimana'], ['semplice', 'Semplice']];
  // una copia resta sul telefono: vale mentre si collega e quando non c'è rete
  const LS_HOME = 'casaDemk.home';
  function homePrefs() {
    try {
      if (!ready || lim) { const c = JSON.parse(localStorage.getItem(LS_HOME) || 'null'); return c && c.chi === me() ? c.h || {} : {}; }
      const h = myPrefs().home || {}, txt = JSON.stringify({ chi: me(), h });
      if (localStorage.getItem(LS_HOME) !== txt) localStorage.setItem(LS_HOME, txt);
      return h;
    } catch (e) { return myPrefs().home || {}; }
  }
  const homeTop = () => { const t = homePrefs().top; return HOME_TOP.some(([k]) => k === t) ? t : 'turni'; };
  const mioNo = k => !!((state.config && state.config.homeNo) || {})[k]; // tolto a tutti dal gestore
  const mio = k => !mioNo(k) && !(homePrefs().no || {})[k];
  const HOME_TILES = [['spesa', 'Spesa'], ['conti', 'Conti'], ['lav', 'Lavatrice'], ['bacheca', 'Bacheca']];
  // la settimana: solo i miei turni, con il disegno (chi pulisce oggi sta sotto, gli altri giorni in Turni); un tocco apre quel giorno in Turni
  function myStrip(t) {
    const mon = mondayOf(weekOf(t));
    return `<div class="week-strip week-tiles in-hero" role="group" aria-label="La settimana delle pulizie">${DOW.map((l, i) => {
      const dd = mon + i * DAY, all = tasksOn(dd), my = all.filter(x => x.who === me()), ok = my.length && my.every(x => state.done[x.id]);
      return `<button class="wk ${my.length ? `k-${my[0].kind} has` : ''} ${dd === t ? 'is-today' : ''} ${ok ? 'is-done' : ''}" data-go="turni" data-day="${dd}" type="button" aria-label="${DOW_LONG[i]} ${dnum(dd)}: ${all.length ? all.map(x => `${x.who === me() ? 'tu' : nick(x.who)}, ${KINDS[x.kind].label}`).join('; ') : 'nessun turno'}"><span class="wk-d">${l.charAt(0)}</span><span class="wk-n">${dnum(dd)}</span>${my.length ? `<span class="wk-i">${icon(ok ? 'check' : KINDS[my[0].kind].icon)}</span>` : ''}</button>`;
    }).join('')}</div>`;
  }
  // "Oggi puliscono": le letterine a sinistra; la freccia apre l'elenco e le letterine scendono al loro posto
  let odOpen = false;
  function altriOggi(list) {
    if (!list.length) return '';
    const who = [...new Set(list.map(x => x.who))], undone = list.filter(x => !state.done[x.id]), via = undone.filter(x => isAway(x.who, x.t)).length;
    const sub = !undone.length ? 'Tutto fatto' : via ? `${via === undone.length ? 'Fuori casa: ' : ''}${via} ${via === 1 ? 'turno scoperto' : 'turni scoperti'}` : list.length > 1 ? `${list.length - undone.length} di ${list.length} fatti` : 'Ancora da fare';
    return `<div class="od ${odOpen ? 'open' : ''}">
      <button class="od-c" data-od="1" type="button" aria-expanded="${odOpen}"><span class="od-m" aria-hidden="true">${who.map(p => `<span class="od-p" data-fl="${p}">${av(p)}${list.every(x => x.who !== p || state.done[x.id]) ? `<i>${icon('check')}</i>` : ''}</span>`).join('')}</span><span class="od-h"><b>${who.length > 1 ? 'Oggi puliscono' : 'Oggi pulisce'} ${esc(listNames(who))}</b><small>${sub}</small></span><span class="od-v">${icon('right')}</span></button>
      <div class="od-b" ${odOpen ? '' : 'inert'}><div class="od-d">${list.map(x => {
        const d = state.done[x.id], sw = pendingSwap(x.id), fuori = isAway(x.who, x.t), chi = d && d.who && d.who !== x.who ? ` da ${d.who === me() ? 'te' : esc(nick(d.who))}` : '';
        return `<div class="od-r"><span class="od-p" data-to="${x.who}">${av(x.who)}${d ? `<i>${icon('check')}</i>` : ''}</span><span class="od-t"><b>${KINDS[x.kind].label}</b><small>${esc(nick(x.who))} · ${d ? `fatto${chi} ${ago(d.at)}` : fuori ? 'fuori casa' : sw ? 'cerca un cambio' : 'da fare'}</small></span>${d ? '' : canCover(x) ? coverBtn(x) : nudgeHtml(x)}</div>`;
      }).join('')}</div></div></div>`;
  }
  // apre e chiude senza ridisegnare la pagina: ogni letterina parte da dov'era e arriva al suo nuovo posto
  function odToggle(el) {
    const top = [...el.querySelectorAll('[data-fl]')], low = [...el.querySelectorAll('[data-to]')], txt = el.querySelector('.od-h');
    const at = n => { const q = n.getBoundingClientRect(); return [q.left, q.top]; };
    const was = new Map([...top, ...low, txt].map(n => [n, at(n)]));
    odOpen = !odOpen;
    el.classList.toggle('open', odOpen);
    el.querySelector('.od-c').setAttribute('aria-expanded', odOpen);
    el.querySelector('.od-b').inert = !odOpen;
    if (calm() || matchMedia('(prefers-reduced-motion: reduce)').matches || !el.animate) return;
    const move = (n, from, i = 0) => { const to = at(n); n.animate([{ transform: `translate(${from[0] - to[0]}px, ${from[1] - to[1]}px)` }, { transform: 'none' }], { duration: 420, delay: i * 35, easing: 'cubic-bezier(.3, 1.25, .45, 1)', fill: 'backwards' }); };
    move(txt, was.get(txt));
    if (odOpen) low.forEach((n, i) => { const f = top.find(x => x.dataset.fl === n.dataset.to); if (f) move(n, was.get(f), i); });
    else top.forEach((n, i) => { const f = low.find(x => x.dataset.to === n.dataset.fl); if (f) move(n, was.get(f), i); });
  }
  let alAll = false; // "Aspettano te" aperto per intero
  // la casa in breve: una riga per sezione, a destra quello che conta; si spegne quando è tutto a posto
  function homeTiles() {
    const tile = (go, col, ic, on, k, b, sub, more = '') => `<button class="ht ht-${col} ${on ? 'on' : ''}" ${go} type="button"><span class="ht-ic">${icon(ic)}</span><span class="ht-t"><b>${k}</b><small>${sub}</small></span><span class="ht-v" ${more ? 'data-lvclock' : ''}>${b}</span></button>`;
    const miss = openMisses(), c = sumConti(), lav = homeLav(), end = lav && Date.now() >= lav.fine;
    const seen = Number(localStorage.getItem(LS_SEEN) || 0);
    const nuovi = posts().filter(p => !['manca', ...LIVE_TYPES].includes(p.type) && p.author !== me() && p.at > seen);
    const risp = rispNuove(seen), rr = risp[0] && (!nuovi[0] || risp[0].at > nuovi[0].at) ? risp[0] : null, nn = nuovi.length + risp.length; // l'ultima cosa è una risposta
    const last = nuovi[0], txt = last && mio('lastmsg') ? last.text || last.titolo || last.domanda || (last.type === 'cambio' ? 'cerca un cambio' : 'una foto') : '';
    const dm = dmUnread(), msg = `${dm} ${dm === 1 ? 'messaggio' : 'messaggi'}`; // stesso conto del numerino in basso
    const all = {
      spesa: tile('data-go="lista"', 'purple', 'cart', miss.length, 'Spesa', miss.length ? `${miss.length} ${miss.length === 1 ? 'cosa' : 'cose'}` : 'A posto', miss.length ? miss.map(m => esc(m.item)).join(', ') : 'Non manca nulla'),
      conti: tile('data-go="conti"', 'purple', 'grafico', c.devi || c.avere, 'Conti', Math.abs(c.avere - c.devi) >= 1 ? `<i class="${c.avere > c.devi ? 'mv-si' : 'mv-no'}">${segno(c.avere - c.devi)}</i>` : 'Pari', c.avere - c.devi >= 1 ? 'In tutto ti devono' : c.devi - c.avere >= 1 ? 'In tutto devi' : 'Nessun debito'),
      lav: tile(`data-lav="open" ${lav && !end ? `data-lvat="${lav.at}" data-lvfine="${lav.fine}"` : ''}`, 'sky', 'bolle', lav, 'Lavatrice', !lav ? 'Libera' : end ? 'Finita' : lvClock(lav.fine - Date.now()), !lav ? 'Tocca per avviarla' : `${lav.author === me() ? 'La tua' : `Di ${esc(nick(lav.author))}`}, ${hm(lav.fine)}`, lav && !end ? '1' : ''),
      bacheca: tile(rr ? `data-go="bacheca" data-post="${rr.p.id}" data-risp="1"` : 'data-go="bacheca"', 'blue', 'chat', nn || dm, 'Bacheca', nn ? `${nn} ${nn === 1 ? (rr ? 'nuova' : 'nuovo') : 'nuovi'}` : dm ? msg : 'Letto', rr ? `${esc(nick(rr.author))} ${rr.p.author === me() ? 'ti ha risposto' : 'ha risposto'}${mio('lastmsg') ? `: ${esc(rr.text)}` : ''}` : last ? (dm ? `${msg} in chat` : `${esc(nick(last.author))}${txt ? `: ${esc(txt)}` : ''}`) : dm ? 'In chat' : 'Niente di nuovo'),
    };
    const l = HOME_TILES.filter(([k]) => mio(k)).map(([k]) => all[k]);
    return l.length ? `<div class="ht-grid">${l.join('')}</div>` : '';
  }
  // la lavatrice della riga: la mia se gira, altrimenti la prima degli altri
  const homeLav = () => { const l = lavatrici(); return l.find(p => p.author === me() && Date.now() < p.fine) || l.find(p => p.author !== me()); };
  let daySel = null; // giorno aperto in Turni


  // "Ricorda": una volta al giorno per ogni turno, da oggi in poi
  const nudgeKey = task => { const g = Math.round((todayUtc() - task.t) / DAY); return g > 0 ? `${task.id}-g${g}` : task.id; };
  function nudgeHtml(task) {
    if (lim || state.done[task.id] || task.who === me() || task.t > todayUtc() || isAway(task.who, task.t) || !IDS.includes(task.who)) return '';
    const nd = (state.nudges || {})[nudgeKey(task)];
    return nd ? `<span class="nudged" title="Ricordato da ${nick(nd.by)}">${icon('check')}Ricordato</span>`
      : `<button class="act act-ghost act-nudge" data-nudge="${task.id}" type="button" aria-label="Ricorda a ${nick(task.who)}: ${KINDS[task.kind].label}">${icon('alert')}<span>Ricorda</span></button>`;
  }
  // un turno su una riga: lo stesso quadratino della tabella, chi e cosa, un solo tasto a destra
  function taskHtml(task) {
    const d = state.done[task.id];
    const k = KINDS[task.kind];
    const today = todayUtc();
    const mine = task.who === me();
    const swap = task.t >= today ? pendingSwap(task.id) : null; // una richiesta per un giorno passato non serve più
    const canTake = swap && !mine && (!swap.to || swap.to === me()); // chiesto a uno solo: lo può prendere solo lui
    let action = '', status = '';
    if (d) {
      // "Fatto" lo può togliere solo chi l'ha segnato
      action = d.by === me()
        ? `<button class="pill pill-done" data-done="${task.id}" type="button" aria-pressed="true" title="Tocca per annullare">${icon('check')}<span>Fatto</span></button>`
        : `<span class="pill pill-done is-static">${icon('check')}<span>Fatto</span></span>`;
    } else if (task.t <= today) {
      if (task.t < today && task.t >= LAUNCH && !isAway(task.who, task.t)) status = 'late';
      if (canCover(task)) action = coverBtn(task);
      else if (mine) action = `<button class="act act-primary" data-done="${task.id}" type="button" aria-pressed="false">${icon('check')}<span>Fatto</span></button>`;
      else if (task.t === today) { status = 'todo'; if (canTake) action = `<button class="act act-blue" data-accept="${swap.id}" type="button">${icon('swap')}<span>Lo faccio io</span></button>`; }
    } else if (mine && !swap && task.orig === task.who) {
      action = `<button class="act act-ghost" data-askswap="${task.id}" type="button">${icon('swap')}<span>Cambio</span></button>`;
    } else if (canGiveBack(task)) {
      action = `<button class="act act-ghost" data-giveback="${task.id}" type="button">${icon('x')}<span>Non posso più</span></button>`;
    } else if (mine && swap) {
      action = `<button class="act act-ghost is-on" data-cancelswap="${swap.id}" type="button" title="Tocca per annullare">${icon('clock')}<span>Chiesto</span></button>`;
    } else if (canTake) {
      action = `<button class="act act-blue" data-accept="${swap.id}" type="button">${icon('swap')}<span>Lo faccio io</span></button>`;
    }
    const notes = [];
    if (status === 'late') notes.push('<span class="note-late">In ritardo</span>');
    if (d) notes.push(`${d.who && d.who !== task.who ? `fatto da ${d.who === me() ? 'te' : esc(nick(d.who))} · ` : d.by !== task.who ? `segnato da ${esc(nick(d.by))} · ` : ''}${ago(d.at)}`);
    if (task.orig !== task.who) notes.push(`al posto di ${nick(task.orig)}`);
    if (swap && !mine) { const chi = swap.author === task.who ? '' : `${esc(nick(swap.author))} `; notes.push(swap.to ? `${chi}chiede un cambio a ${swap.to === me() ? 'te' : esc(nick(swap.to))}` : `${chi}cerca un cambio`); }
    if (!d && isAway(task.who, task.t)) notes.push('fuori casa');
    const nudge = (status === 'late' || status === 'todo') && !mine ? nudgeHtml(task) : '';
    return `<div class="task k-${task.kind} p-${task.who} ${d ? 'is-done' : ''} ${mine ? 'is-mine' : ''}">
      <span class="task-ic">${icon(k.icon)}</span>
      <span class="task-t"><b>${mine ? 'Tu' : esc(nick(task.who))}</b><small>${[k.label, ...notes].join(' · ')}</small></span>
      ${action || nudge}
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
    // se quel giorno non c'era nessuno, tocca a chi è tornato
    for (const g of vuotaIl(t) && todayUtc() > t ? [todayUtc()] : [t]) for (let i = 0; i < all.length; i++) { const p = all[(n + i) % all.length]; if (!isAway(p, g)) return p; }
    return all[n % all.length];
  }
  function faccende() {
    const today = todayUtc();
    return Object.entries((state.config || {}).faccende || {}).filter(([, c]) => c && c.nome && c.da && c.ogni > 0).map(([id, c]) => {
      c = { ...c, chi: Object.values(c.chi || {}) };
      const last = facLast(c, today);
      const due = last >= 0 && !state.done[`f_${id}_${keyOf(facOcc(c, last))}`];
      const n = due ? last : last + 1, t = facOcc(c, n), pausa = due && vuotaIl(today);
      let late = 0;
      if (due && !pausa) for (let g = t; g < today; g += DAY) if (!vuotaIl(g)) late++; // i giorni a casa vuota non contano
      return { id, c, due, n, t, who: facWho(c, n), late, pausa };
    }).sort((a, b) => a.t - b.t);
  }
  const facIcon = n => /carta|plastica|vetro|umido|spazzatura|rifiut|secco|sacch|indifferenz/i.test(n) ? 'trash' : /filtro|acqua|piant|innaffi/i.test(n) ? 'goccia' : /lenzuol|bucato|asciugaman|tovagli/i.test(n) ? 'bucato' : /caldaia|gas/i.test(n) ? 'fiamma' : /frigo|forno|cucina|puli/i.test(n) ? 'spugna' : 'swap';
  const facEvery = c => c.unita === 's' ? (c.ogni === 1 ? `ogni ${DOW_LONG[dowOf(utcKey(c.da))]}` : `ogni ${c.ogni} settimane`) : c.unita === 'm' ? (c.ogni === 1 ? 'ogni mese' : `ogni ${c.ogni} mesi`) : c.ogni === 1 ? 'ogni giorno' : `ogni ${c.ogni} giorni`;
  const utcKey = k => Date.UTC(...k.split('-').map((x, i) => i === 1 ? x - 1 : +x));
  const facWhen = f => f.pausa ? 'al rientro' : f.due ? (f.late ? 'in ritardo' : 'oggi') : f.t === todayUtc() + DAY ? 'domani' : `${DOW_LONG[dowOf(f.t)]} ${fmt(f.t)}`;
  const facBtn = (f, cls) => `<button class="act ${cls}" data-fatta="${f.id}" type="button" aria-label="Fatto: ${esc(f.c.nome)}">${icon('check')}<span>Fatto</span></button>`;
  function faccendeHtml() {
    const l = faccende();
    if (!l.length) return '';
    return `<section class="tsel fac-card"><header class="tsel-head"><small>Si ripetono</small><b>Faccende</b></header>
      ${l.map(f => `<div class="fac-row ${f.late ? 'is-late' : ''}"><span class="fac-ic">${icon(facIcon(f.c.nome))}</span>
        <span class="now-t"><b>${esc(f.c.nome)}</b><small>${f.pausa ? 'In pausa' : f.who === me() ? 'Tocca a te' : esc(nick(f.who))} · ${facWhen(f)}</small></span>
        ${f.due && !f.pausa ? facBtn(f, f.who === me() ? 'act-primary' : 'act-ghost') : av(f.who, 'av-sm')}</div>`).join('')}
    </section>`;
  }
  function openFacSheet(id, idea = '') {
    if (!isManager(me())) return;
    const f = faccende().find(x => x.id === id), c = f ? f.c : { nome: idea, ogni: 1, unita: 's', chi: [...IDS] };
    const chi = c.chi.filter(p => IDS.includes(p));
    $('#sheet').dataset.locked = '0';
    openSheet(`${foglio('faccenda', f ? 'Modifica faccenda' : 'Nuova faccenda')}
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
      const mine = tasksOn(t).filter(x => x.who === id && !state.done[x.id] && !isAway(id, t));
      if (mine.length) return { t, tasks: mine, inDays: i };
    }
    return null;
  }

  // motivo a righe oblique con l'icona, solo dentro la card in alto

  // ---------- Oggi ----------
  function renderOggi() {
    const t = todayUtc();
    const id = me();
    const tasks = tasksOn(t);
    const mine = tasks.filter(x => x.who === id);
    const undone = mine.filter(x => !state.done[x.id]);
    const others = tasks.filter(x => x.who !== id);

    let mode, title, sub, ic, btn = '';
    const fuori = giaFuori(id), vuota = casaVuota();
    if (fuori) { const a = awayOf(id); ic = 'valigia'; title = vuota ? 'La casa è vuota' : `Fino a ${a.to === t ? 'oggi' : a.to === t + DAY ? 'domani' : a.to < t + 7 * DAY ? DOW_LONG[dowOf(a.to)] : fmt(a.to)}`; sub = vuota ? 'Turni e faccende sono in pausa' : ''; btn = `<button class="btn btn-white tt-go" data-awayclear="${id}" type="button">${icon('casa')}Sono tornato</button>`; }
    else if (!tasks.length) { mode = 'free'; ic = 'divano'; title = 'Giorno libero'; sub = FREE_LINES[Math.floor(t / DAY) % FREE_LINES.length]; }
    else if (!mine.length) { mode = 'rest'; ic = 'bolle'; title = 'Oggi sei libero'; sub = ''; }
    else if (!undone.length) { mode = 'done'; ic = 'stella'; title = 'Fatto, grande!'; sub = ''; }
    else {
      const k = KINDS[undone[0].kind];
      mode = undone[0].kind; ic = k.icon; title = k.label; sub = '';
      btn = `<button class="btn btn-white tt-go" data-done="${undone[0].id}" type="button">${icon('check')}Fatto</button>`;
    }
    const dt = new Date(t);

    const nx = nextTaskFor(id);

    // "Aspettano te": tutto quello a cui devi rispondere, in un posto solo
    // il numero dice quanto è urgente: sotto zero è in ritardo, 0 è oggi, 1 domani e così via
    const avvisi = [], avv = (u, h) => avvisi.push([u, h]), traGg = ms => Math.max(0, Math.round((new Date(ms).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / DAY));
    const missed = [];
    for (let i = 3; i >= 1; i--) {
      const dd = t - i * DAY;
      if (dd < LAUNCH) continue;
      tasksOn(dd).filter(x => x.who === id && !state.done[x.id] && !isAway(id, x.t)).forEach(x => missed.push(x));
    }
    missed.forEach(x => avv(-3, `<div class="alert alert-red"><span class="alert-ic">${icon(KINDS[x.kind].icon)}</span>
        <div class="alert-body"><b>${KINDS[x.kind].label} di ${t - x.t === DAY ? 'ieri' : DOW_LONG[dowOf(x.t)]}</b><small>Non ancora segnato</small></div>
        <button class="act act-primary" data-done="${x.id}" type="button">${icon('check')}<span>Fatto</span></button></div>`));
    posts().filter(p => p.type === 'cambio' && !p.acceptedBy && p.author !== id && (!p.to || p.to === id) && !gaveBack(p)).forEach(p => {
      if (!cambioVivo(p)) return;
      avv((findTask(p.taskId).t - t) / DAY, `<div class="alert alert-blue"><span class="alert-ic">${icon('swap')}</span>
        <div class="alert-body"><b>${nick(p.author)} ${p.to ? 'chiede a te un cambio' : 'cerca un cambio'}</b><small>${esc(p.kindLabel)} · ${esc(p.dayLabel)}${p.nota ? ` · “${esc(p.nota)}”` : ''}</small></div>
        <button class="act act-blue" data-accept="${p.id}" type="button"><span>Lo faccio io</span></button></div>`);
    });
    // soldi che qualcuno dice di avermi dato, e bollette scadute (per chi le segna pagate)
    attese().filter(x => x.to === id).forEach(x => avv(1.5, `<div class="alert al-ask alert-yellow"><span class="alert-ic">${icon('grafico')}</span>
        <button class="alert-body al-open" data-go="conti" type="button"><b>${esc(nick(x.from))} ti ha dato ${euro(x.amount)}</b><small>Sono arrivati?</small></button>
        <button class="act act-si" data-payok="${x.pid}" type="button"><span>Sì, arrivati</span></button><button class="act act-x" data-payno="${x.pid}" type="button"><span>No</span></button></div>`));
    if (isManager(id)) ordered(infoOf().bollette).filter(b => !b.pagata && b.scad && b.scad <= keyOf(t)).forEach(b => avv(b.scad < keyOf(t) ? -2 : 0, `<button class="alert alert-${b.scad < keyOf(t) ? 'red' : 'yellow'}" data-go="conti" data-blgo="${b.id}" type="button"><span class="alert-ic">${icon(billIc(b))}</span>
        <span class="alert-body"><b>Bolletta ${esc(billCosa(b).toLowerCase())}</b><small>${b.scad < keyOf(t) ? `Scaduta il ${new Date(b.scad + 'T12:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long' })}` : 'Scade oggi'}${b.importo ? `, ${euro(b.importo)}` : ''}</small></span><span class="alert-go">${icon('right')}</span></button>`));
    faccende().filter(f => f.due && !f.pausa && f.who === id && !isAway(id, t)).forEach(f => avv(f.late ? -2 : 0, `<div class="alert alert-${f.late ? 'red' : 'blue'}"><span class="alert-ic">${icon(facIcon(f.c.nome))}</span>
        <div class="alert-body"><b>${esc(f.c.nome)}</b><small>${f.late ? `In ritardo di ${f.late === 1 ? '1 giorno' : `${f.late} giorni`}` : 'Oggi tocca a te'}</small></div>
        ${facBtn(f, 'act-primary')}</div>`));
    // affitto e simili, ognuno il suo: da tre giorni prima finché non dico che ho pagato
    fisse().forEach(x => { const q = fisQuote(x); if (!q || !q.io || q.mio || q.g - t > 3 * DAY) return; const n = (q.g - t) / DAY;
      avv(n < 0 ? -2 : n, `<div class="alert al-ask alert-${n < 0 ? 'red' : 'yellow'}"><span class="alert-ic">${icon(fisIc(x.nome))}</span>
        <button class="alert-body al-open" data-go="conti" type="button"><b>${esc(x.nome)}: ${euro(quotaDi(x, id))}</b><small>${n < 0 ? `Era per il ${fmt(q.g)}` : n === 0 ? 'È oggi' : n === 1 ? 'È domani' : `Tra ${n} giorni`}</small></button>
        <button class="act act-si" data-quosi="${x.id}" type="button"><span>Ho pagato</span></button></div>`); });
    // soldi che qualcuno mi ha ricordato, e chi chiede di pareggiare
    const saldi = balances();
    Object.keys(saldi).forEach(p => { const k = contoCon(p); if (k.rich && k.rich.x.to === id && !attese().some(x => x.to === p || x.from === p)) avv(2.5, `<button class="alert alert-yellow" data-contocon="${p}" type="button"><span class="alert-ic">${icon('swap')}</span>
        <span class="alert-body"><b>${esc(nick(p))} chiede di pareggiare</b><small>Resta la differenza: ${euro(Math.abs(k.v))}</small></span><span class="alert-go">${icon('right')}</span></button>`); });
    Object.keys(saldi).filter(p => saldi[p] <= -1 && (contoCon(p).rich || { x: {} }).x.to !== id && !attese().some(x => x.to === p || x.from === p)).forEach(p => { const n = soldiNudge(p, id); if (n) avv(2, `<button class="alert alert-red" data-contocon="${p}" type="button"><span class="alert-ic">${icon('euro')}</span>
        <span class="alert-body"><b>Devi ${euro(-saldi[p])} a ${esc(nick(p))}</b><small>Promemoria di ${giorniFa(n.at)}</small></span><span class="alert-go">${icon('right')}</span></button>`); });
    const ric = daRicambiare();
    if (ric) avv(4, `<div class="alert al-ask al-ric alert-blue"><span class="alert-ic">${icon('swap')}</span>
        <button class="alert-body al-open" data-go="turni" data-day="${ric.t}" type="button"><b>${cap(quando(ric.t))} tocca a ${esc(nick(ric.who))}: ${esc(KINDS[ric.kind].label.toLowerCase())}</b><small>L'ultima volta ha pulito per te. Ti va di ricambiare?</small></button>
        <button class="act" data-ricsi="${ric.id}" type="button"><span>Ci penso io</span></button><button class="act act-x" data-ricno="${ric.who}" type="button"><span>Stavolta no</span></button></div>`);
    const presi = ricambiati().map(x => `<div class="alert alert-green al-ric"><span class="alert-ic">${icon('cuore')}</span>
      <div class="alert-body"><b>${cap(quando(x.t))} pulisce ${esc(nick(x.who))} per te</b><small>${esc(KINDS[x.kind].label)}, per ricambiare</small></div>
      <button class="act" data-ricvisto="${x.id}" type="button"><span>Grazie!</span></button></div>`).join('');
    let awayCard = '';
    const myAway = awayOf(id);
    if (myAway && myAway.to >= t && (!fuori || (myAway.by && myAway.by !== id))) awayCard = `<div class="alert alert-blue"><span class="alert-ic">${icon('valigia')}</span>
      <button class="alert-body al-open" data-menu="away" type="button"><b>${myAway.from > t ? `Sarai fuori da ${DOW[dowOf(myAway.from)].toLowerCase()} ${fmt(myAway.from)}` : !fuori && myAway.from === t && myAway.daOra > oraDi(Date.now()) ? `Esci oggi alle ${esc(myAway.daOra)}` : 'Sei fuori casa'}</b><small>Fino a ${DOW_LONG[dowOf(myAway.to)]} ${fmt(myAway.to)}${myAway.aOra ? `, ${esc(myAway.aOra)}` : ''}${myAway.by && myAway.by !== id ? ` · l'ha segnato ${esc(nick(myAway.by))}` : ''}</small></button>
      ${fuori ? '' : `<button class="act" data-awayclear="${id}" type="button"><span>${myAway.from > t || myAway.daOra > oraDi(Date.now()) ? 'Annulla' : 'Sono tornato'}</span></button>`}</div>`;
    // proposte e sondaggi a cui non ho ancora risposto: appena rispondo escono da qui
    const answer = (p, col, ic, yes, sub) => avv(traGg(p.quando), `<div class="alert al-ask alert-${col}"><span class="alert-ic">${icon(ic)}</span>
        <button class="alert-body al-open" data-evopen="${p.id}" type="button"><b>${esc(p.titolo)}</b><small>${sub}</small></button>
        <button class="act" data-rsvp="${p.id}" data-v="si" type="button"><span>${yes}</span></button><button class="act act-x" data-rsvp="${p.id}" data-v="no" type="button"><span>Non posso</span></button></div>`);
    upcomingEvents().filter(waitsForMe).forEach(p => answer(p, 'orange', evtTheme(p.titolo)[1], 'Ci sono', `${esc(nick(p.author))} · ${whenLabel(p.quando, p.tuttoIlGiorno)}`));
    insList().filter(waitsForMe).forEach(p => answer(p, 'teal', 'spugna', 'Ci sto', `${esc(nick(p.author))} lo chiede · ${whenLabel(p.quando, p.tuttoIlGiorno)}`));
    posts().filter(p => p.type === 'sondaggio' && waitsForMe(p)).forEach(p => avv(p.fine ? traGg(p.fine) : 3, `<button class="alert alert-blue" data-go="bacheca" data-post="${p.id}" type="button"><span class="alert-ic">${icon('grafico')}</span>
      <span class="alert-body"><b>${esc(p.domanda)}</b><small>${esc(nick(p.author))} chiede${p.fine ? `, si vota ${finoA(p.fine)}` : ': tocca per votare'}</small></span><span class="alert-go">${icon('right')}</span></button>`));
    const alerts = avvisi.map(([u, h], n) => [u, n, h]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x, i) => !i && x[0] <= 0 ? x[2].replace('class="alert ', 'class="alert al-ora ') : x[2]), alN = alerts.length > 3 ? 2 : 3;

    const heroCls = 'hero-home'; // sempre arancione: i colori delle persone stanno solo sulle letterine

    return `<div class="screen home">
      <section class="today ${heroCls}" id="today">
        <div class="today-in">
          <div class="hh hh-1">
            <div class="today-txt">
              ${homeTop() === 'turni' ? '' : `<p class="today-date">${cap(DOW_LONG[dowOf(t)])} ${dt.getUTCDate()} ${MONTHS_LONG[dt.getUTCMonth()]}</p>`}
              <div class="today-task ${mio('icona') ? 'has-ic' : ''}">
                ${mio('icona') ? `<span class="today-ic">${icon(ic)}</span>` : ''}
                <div class="tt-txt"><p class="hero-kicker">${fuori ? (vuota ? 'Tutti fuori' : 'Sei fuori casa') : btn ? 'Oggi tocca a te' : `${helloWord()}, ${esc(nick(id))}`}</p>
                <h1 class="hero-title">${title}</h1></div>
                ${btn}
              </div>
            </div>
          </div>
          ${sub ? `<div class="hero-sub hero-sub-txt">${sub}</div>` : ''}
          ${homeTop() === 'turni' ? myStrip(t) : ''}
          ${mio('altri') && !vuota ? altriOggi(others) : ''}
          ${nx && nx.inDays > 0 && mio('prossimo') && !(homeTop() === 'turni' && weekOf(nx.t) === weekOf(t)) ? `<button class="who-line nx-line" data-go="turni" data-day="${nx.t}" type="button"><span class="nx-ic">${icon(KINDS[nx.tasks[0].kind].icon)}</span><span class="wl-t"><b>Il tuo prossimo turno</b><small>${nx.tasks.map(x => KINDS[x.kind].label).join(' + ')}, ${nx.inDays === 1 ? 'domani' : `${DOW_LONG[dowOf(nx.t)]} ${dnum(nx.t)}`}</small></span>${icon('right')}</button>` : ''}
        </div>
      </section>
      <div class="today-mini ${heroCls}" aria-hidden="true">
        <span class="today-ic">${icon(ic)}</span>
        <span class="tm-txt"><b>${title}</b><small>${btn && !fuori ? 'Oggi tocca a te' : cap(DOW_LONG[dowOf(t)]) + ' ' + dt.getUTCDate()}</small></span>
        ${btn && !fuori ? `<button class="tm-done" data-done="${undone[0].id}" type="button" tabindex="-1">${icon('check')}<span>Fatto</span></button>` : ''}
      </div>

      ${riqHome('cima')}
      ${awayCard || presi || instCard() ? `<div class="alerts al-away">${instCard()}${awayCard}${presi}</div>` : ''}
      ${vuotaHtml()}
      ${sapereHtml()}
      ${riqHome('alto')}
      ${alerts.length ? `<h2 class="section-title">Aspettano te <span class="count">${alerts.length}</span></h2><div class="alerts">${(alAll ? alerts : alerts.slice(0, alN)).join('')}${alerts.length > alN ? `<button class="al-more" data-alall type="button" aria-expanded="${alAll}">${alAll ? 'Mostra meno' : `Vedi le altre ${alerts.length - alN}`}</button>` : ''}</div>` : ''}

      ${lavatrici().filter(p => p.author === me() && Date.now() >= p.fine).map(lavHomeHtml).join('')}
      ${mio('adesso') ? nowHtml() : ''}
      ${mio('breve') && homeTiles() ? `<h2 class="section-title">La casa in breve</h2>${homeTiles()}` : ''}

      ${riqHome('fondo')}

      ${eventsHtml()}

      ${syncNote()}
    </div>`;
  }

  // "Stasera ci sono / No": uno per riga, si azzera ogni giorno
  // ---------- I riquadri della Home: li fa il gestore, li vedono tutti ----------
  // config/riquadri/{id} = { on, tipo: 'conto' | 'passati' | 'cartello', titolo, sub, to, da, rec, fine, col, ad, dritto, su, at, foto, fby, sf, cen, gr }.
  // su: 'cima' (sopra tutto), true (in alto) o false (in fondo). foto sta in foto/{id}, fby chi l'ha messa, sf se fa da sfondo, cen testo al centro, gr testo grande
  // Il primo conto alla rovescia sta in config/countdown (id 'cd'): se non c'è vale quello di config.js. ad è l'adesivo: 't:parola' oppure 'f:foto'
  const CD_COLS = [['notte', 'Notte'], ['blu', 'Blu'], ['viola', 'Viola'], ['rosa', 'Rosa'], ['rosso', 'Rosso'], ['arancio', 'Arancio'], ['giallo', 'Giallo'], ['verde', 'Verde']];
  const RIQ_TIPI = { conto: ['clock', 'Conto alla rovescia', 'Quanto manca a una festa, un viaggio, un esame'], passati: ['calendario', 'Da quanto tempo', 'Es. giorni senza rompere un bicchiere, col record'], cartello: ['matita', 'Cartello', 'Una scritta per tutti, grande e colorata'] };
  function riquadri() {
    const c = state.config || {}, e = !c.countdown && (window.CASA_EVENTS || []).find(x => x && x.tema === 'stelle');
    const cd = c.countdown ? { ...c.countdown } : e ? { on: e.active !== false, titolo: e.titolo, to: e.countdownTo, fine: e.fineTesto } : null;
    return [...(cd && cd.to ? [{ ...cd, id: 'cd', tipo: 'conto', at: 0 }] : []), ...Object.entries(c.riquadri || {}).filter(([, x]) => x && RIQ_TIPI[x.tipo]).map(([id, x]) => ({ ...x, id }))].sort((a, z) => (a.ord ?? a.at ?? 0) - (z.ord ?? z.at ?? 0));
  }
  const riqPath = id => id === 'cd' ? 'config/countdown' : `config/riquadri/${id}`;
  const riqFine = x => x.tipo === 'conto' ? Date.parse(x.to) + DAY : x.tipo === 'cartello' && x.to ? Date.parse(x.to + 'T23:59:59') : Infinity;
  const riqVivo = x => x.on !== false && !(x.tipo === 'conto' && isNaN(Date.parse(x.to))) && Date.now() < riqFine(x);
  const giorniDa = ymd => Math.max(0, Math.round((todayUtc() - ymdToUtc(ymd)) / DAY));
  const riqDove = x => x.su === 'cima' ? 'cima' : x.su ? 'alto' : 'fondo';
  const riqHome = dove => { const l = riquadri().filter(x => riqVivo(x) && riqDove(x) === dove && (dove === 'cima' || x.tipo === 'cartello' || mio('conto'))); return l.length ? `<div class="rqs">${l.map(x => riqHtml(x)).join('')}</div>` : ''; };
  function riqAdesivo(ad, dentro) {
    const v = String(ad || '').slice(2), foto = /^f:\w+$/.test(ad || '');
    if (!v || (!foto && !/^t:/.test(ad))) return '';
    return `<span class="ad ${adTipo(v, foto ? v : '')} ${dentro || ''}">${adDentro(v, foto ? v : '')}</span>`;
  }
  // la pazzia del riquadro: la sceglie il gestore (x.fx)
  const RIQ_FX = [['', 'Tranquillo'], ['festa', 'Coriandoli'], ['neve', 'Neve'], ['stelle', 'Stelle'], ['matto', 'Bolle'], ['disco', 'Disco'], ['fuochi', 'Fuochi']];
  const RIQ_FORZA = [['piano', 'Piano'], ['', 'Normale'], ['tanto', 'Esagerato']];
  function riqFx(x) {
    const base = { festa: 20, neve: 22, stelle: 12, matto: 10, disco: 5, fuochi: 3 }[x.fx], k = x.forza === 'piano' ? .5 : x.forza === 'tanto' ? 2 : 1;
    const n = base ? Math.round(base * (x.fx === 'fuochi' ? (k === 2 ? 1.67 : k === .5 ? .67 : 1) : k)) : 0, cosa = x.fx === 'festa' ? [...new Intl.Segmenter().segment(String(x.piove || '').replace(/\s/g, ''))].slice(0, 4).map(p => p.segment) : [];
    return (n ? `<span class="rq-fx ${cosa.length ? 'rq-emo' : ''}" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i style="--i:${i};--x:${(i * 37 + 7) % 100}%;--y:${x.fx === 'fuochi' ? 22 + (i * 29) % 48 : 6 + (i * 41) % 86}%;--z:${(i * 7) % 5}">${cosa.length ? esc(cosa[i % cosa.length]) : x.fx === 'fuochi' ? '<s></s>'.repeat(12) : ''}</i>`).join('')}</span>` : '')
      + (x.luci ? `<span class="rq-luci" aria-hidden="true">${'<i></i>'.repeat(11)}</span>` : '');
  }
  // ogni pezzo del riquadro si può spostare, ingrandire o togliere: x.el[k] = { x, y (in % della larghezza), s (grandezza), no }
  const RIQ_EL = { disegno: 'Disegno', titolo: 'Titolo', ver: 'Tasselli', data: 'Data', sotto: 'Sottotitolo', chips: 'Etichette', testo: 'Testo', conto: 'Numeri', ad: 'Adesivo' };
  const RIQ_BG = [['', 'Liscio'], ['sfuma', 'Sfumato'], ['pois', 'Pois'], ['righe', 'Righe'], ['onde', 'Onde'], ['eco', 'Adesivo']];
  const riqElNum = (v, min, max, d) => Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.min(max, Math.max(min, Number(v))) : d;
  const riqElSt = (x, k) => { const e = (x.el || {})[k] || {}; return `${k === 'ad' ? `--ex:${riqElNum(e.x, -100, 100, 0)}` : `--px:${riqElNum(e.x, 0, 100, 0)}`};--ey:${riqElNum(e.y, -100, 100, 0)};--es:${riqElNum(e.s, .6, 2.2, 1)}`; };
  // x, per i testi, è il posto tra il bordo sinistro (0) e il destro (100): così non escono mai dalla casella
  function riqEl(x, k, dentro) {
    return dentro && !((x.el || {})[k] || {}).no ? `<span class="rq-el el-${k} ${riqElNum(((x.el || {})[k] || {}).x, 0, 100, null) === null ? '' : 'px'}" data-el="${k}" style="${riqElSt(x, k)}">${dentro}</span>` : '';
  }
  function riqHtml(x, prova) {
    const col = CD_COLS.some(([k]) => k === x.col) ? x.col : 'notte', ad = ((x.el || {}).ad || {}).no ? '' : riqAdesivo(x.ad), bg = RIQ_BG.some(([k]) => k && k === x.bg) ? x.bg : '', g = !x.storto ? 0 : (seme(x.id + x.titolo) % 2 ? 1 : -1) * 1.1;
    const end = x.tipo === 'conto' ? Date.parse(x.to) : 0, manca = end - Date.now(), d = new Date(end - 1), n = x.tipo === 'passati' ? giorniDa(x.da || ymdOf(new Date())) : 0, rec = Math.max(Number(x.rec) || 0, n);
    const foto = /^\w+$/.test(x.foto || '') ? x.foto : '', src = photoCache[foto], img = foto && `<img data-fid="${foto}" alt="" ${typeof src === 'string' && src !== 'x' ? `src="${src}"` : ''}>`;
    return `<article class="cdy rq rq-${x.tipo} cdy-${col} ${x.storto ? '' : 'dritto'} ${ad ? 'ha-ad' : ''} ${foto ? x.sf ? 'con-sf' : 'con-fo' : ''} ${x.cen ? 'cen' : ''} ${x.gr ? 'gr' : ''} ${RIQ_FX.some(([k]) => k && k === x.fx) ? 'fx-' + x.fx : ''} ${x.forza === 'piano' || x.forza === 'tanto' ? 'fz-' + x.forza : ''} ${x.luci ? 'con-luci' : ''} ${bg ? 'bg-' + bg : ''} ${end && manca > 0 && manca < 7 * DAY ? 'is-near' : ''} ${end && manca > 0 && manca < DAY ? 'is-ora' : ''}" style="--g:${g}deg" aria-label="${esc(x.titolo)}">
      ${bg === 'eco' && ad ? `<span class="rq-eco" aria-hidden="true">${`<i>${riqAdesivo(x.ad)}</i>`.repeat(6)}</span>` : ''}
      ${riqFx(x)}
      ${!foto ? '' : x.sf ? `<div class="rq-f">${img}</div>` : `<button class="rq-f" ${prova ? 'tabindex="-1"' : `data-photo="${foto}"`} type="button" aria-label="Apri la foto">${img}</button>`}
      <div class="cdy-head"><span class="cdy-t">${riqEl(x, 'titolo', x.titolo || prova && !foto ? `<b>${esc(x.titolo || 'Senza titolo')}</b>` : '')}</span>${x.tipo === 'conto' ? riqEl(x, 'data', `<span class="cdy-date">${['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'][d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}</span>`) : ''}</div>
      ${riqEl(x, 'testo', x.sub ? `<p class="cdy-sub">${richText(x.sub)}</p>` : '')}
      ${riqEl(x, 'conto', x.tipo === 'conto' ? cdTimerHtml({ countdownTo: x.to, fineTesto: x.fine }) : x.tipo === 'passati' ? `<div class="rq-n"><b>${n}</b><span>${n === 1 ? 'giorno' : 'giorni'}<small>${n >= rec && n > 0 ? 'È il record!' : `Record: ${rec}`}</small></span>${rec > 0 ? `<i class="rq-prog ${n >= rec ? 'top' : ''}" aria-hidden="true"><i style="width:${Math.round(100 * n / rec)}%"></i></i>` : ''}</div>` : '')}
      ${ad ? `<button class="rq-ad" data-el="ad" style="${riqElSt(x, 'ad')}" data-riqad="${esc(x.id)}" type="button" aria-label="Fai festa">${ad}</button>` : ''}
      ${isManager(me()) && !prova ? `<button class="rq-m" data-griq="${esc(x.id)}" type="button" aria-label="Modifica ${esc(x.titolo)}">${icon('matita')}</button>` : ''}
    </article>`;
  }
  // toccando l'adesivo del riquadro: fa una capriola e riempie la pagina
  function riqTocca(b) {
    const t = b.textContent.trim(), e = firstEmoji(t);
    navigator.vibrate?.(12);
    if (moto()) b.firstElementChild.animate([{ transform: 'none' }, { transform: 'rotate(200deg) scale(1.5)', offset: .45 }, { transform: 'rotate(360deg)' }], { duration: 700, easing: MOTO });
    emoBurst(b, e || '🎉');
  }
  // quando un conto arriva a zero si festeggia, una volta sola per telefono
  function riqFesta() {
    if (screen !== 'oggi' || !ready || lim || document.hidden) return;
    const x = riquadri().find(y => y.tipo === 'conto' && riqVivo(y) && Date.now() > Date.parse(y.to) && localStorage.getItem('casaDemk.festa.' + y.id) !== y.to);
    if (!x) return;
    localStorage.setItem('casaDemk.festa.' + x.id, x.to);
    const e = /^t:/.test(x.ad || '') && firstEmoji(x.ad.slice(2));
    setTimeout(() => { if (screen === 'oggi') emojiParty(e ? [e, ...PARTY.altro] : PARTY.altro); }, 900);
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
    buys().filter(b => (b.k === 'spesa' || b.k === 'presa') && b.who === id && keyOf(utcOf(new Date(b.at))).startsWith(month)).forEach(b => { st.spesa += b.items.length; }); // come nei Conti
    return st;
  }

  // ---------- I premi del mese ----------
  // Il primo del mese chi apre l'app per primo li scrive in Bacheca, da soli: posts/premi-2026-12 = { type:'premi', mese, lista:[{ n, ic, chi, v }] }.
  // Quali premi ci sono lo decide il gestore: config/premi/{id} = { n: nome, ic, dato, verso: 'piu' | 'meno', off }
  const PREMI_IC = ['corona', 'bagno', 'scopa', 'fantasma', 'valigia', 'euro', 'cart', 'chat', 'cuore', 'stella', 'fiamma', 'divano', 'film', 'festa', 'palla', 'luna', 'attrezzi', 'adesivo'];
  const PREMI_BASE = {
    bagno: { n: 'Re del bagno', ic: 'corona', dato: 'k:B', verso: 'piu' },
    fantasma: { n: 'Fantasma della spesa', ic: 'fantasma', dato: 'spesa', verso: 'meno' },
    fuori: { n: 'Sempre fuori', ic: 'valigia', dato: 'fuori', verso: 'piu' },
    banca: { n: 'Bancomat di casa', ic: 'euro', dato: 'soldi', verso: 'piu' },
    radio: { n: 'Radio DEMK', ic: 'chat', dato: 'parole', verso: 'piu' }
  };
  const premi = () => Object.entries({ ...PREMI_BASE, ...((state.config || {}).premi || {}) }).filter(([, x]) => x && x.n && x.dato).map(([id, x]) => ({ id, ...x }));
  const inMese = (ms, mese) => !!ms && keyOf(utcOf(new Date(ms))).startsWith(mese);
  // i dati che un premio può guardare: [nome per il gestore, una, tante, conto(persona, mese)]
  function premiDati() {
    const L = () => bachecaPosts().filter(p => p.type !== 'premi'), giorni = m => { const [a, b] = m.split('-').map(Number), n = new Date(Date.UTC(a, b, 0)).getUTCDate(); return Array.from({ length: n }, (_, i) => Date.UTC(a, b - 1, i + 1)); };
    const turni = (p, m, k) => Object.entries(state.done || {}).filter(([id, v]) => id.startsWith(m) && v && v.who === p && (!k || (findTask(id) || {}).kind === k)).length;
    return {
      turni: ['Turni fatti', 'turno', 'turni', (p, m) => turni(p, m)],
      ...Object.fromEntries(Object.entries(KINDS).filter(([, v]) => !v.off).map(([k, v]) => ['k:' + k, [`Turni di ${v.label}`, 'volta', 'volte', (p, m) => turni(p, m, k)]])),
      saltati: ['Turni saltati', 'turno saltato', 'turni saltati', (p, m) => { const da = Object.keys(state.done || {}).sort()[0]; return da ? giorni(m).filter(t => t < todayUtc() && keyOf(t) >= da.slice(0, 10)).flatMap(tasksOn).filter(x => x.who === p && !(state.done || {})[x.id] && !isAway(p, x.t)).length : 0; }],
      cambi: ['Turni fatti al posto di altri', 'turno', 'turni', (p, m) => myStats(p, m).cambi],
      spesa: ['Cose comprate', 'cosa comprata', 'cose comprate', (p, m) => myStats(p, m).spesa],
      lista: ['Cose messe in lista', 'cosa in lista', 'cose in lista', (p, m) => posts().filter(x => x.type === 'manca' && x.author === p && inMese(x.at, m)).length],
      soldi: ['Soldi anticipati', '€', '€', (p, m) => Math.round(Object.values(state.pays || {}).filter(x => x && x.type === 'spesa' && x.by === p && inMese(x.at, m)).reduce((a, x) => a + (x.amount || 0), 0) / 100)],
      fuori: ['Giorni fuori casa', 'giorno fuori', 'giorni fuori', (p, m) => { const l = new Set(viaDi(p, m)), a = awayOf(p); if (a) giorni(m).forEach(t => { if (t >= a.from && t <= a.to && t <= todayUtc()) l.add(String(dnum(t))); }); return l.size; }],
      parole: ['Post e commenti scritti', 'messaggio', 'messaggi', (p, m) => L().reduce((n, x) => n + (x.author === p && inMese(x.at, m) ? 1 : 0) + Object.values(x.comments || {}).filter(c => c && c.author === p && inMese(c.at, m)).length, 0)],
      foto: ['Foto in Bacheca', 'foto', 'foto', (p, m) => L().filter(x => x.author === p && x.foto && inMese(x.at, m)).length],
      reaz: ['Reazioni ricevute', 'reazione', 'reazioni', (p, m) => L().filter(x => x.author === p && inMese(x.at, m)).reduce((n, x) => n + Object.keys(x.reacts || {}).filter(u => u !== p && PEOPLE[u]).length, 0)],
      adesivi: ['Adesivi attaccati', 'adesivo', 'adesivi', (p, m) => bachecaPosts().reduce((n, x) => n + adDi(x).filter(a => a.u === p && inMese(a.at, m)).length, 0)],
      riparati: ['Cose aggiustate', 'cosa aggiustata', 'cose aggiustate', (p, m) => posts().filter(x => x.type === 'guasto' && x.solvedBy === p && inMese(x.solvedAt, m)).length],
      eventi: ['Cene e serate organizzate', 'serata', 'serate', (p, m) => posts().filter(x => x.type === 'evento' && x.author === p && inMese(x.at, m)).length]
    };
  }
  const premioVal = (d, v) => d[1] === '€' ? `${v} €` : `${v} ${v === 1 ? d[1] : d[2]}`;
  // chi vince: con il "più" serve almeno uno, con il "meno" qualcuno deve aver fatto di più. In più di due a pari merito non vince nessuno
  function premioChi(x, mese, dati = premiDati()) {
    const d = dati[x.dato];
    if (!d || IDS.length < 2) return null;
    const v = Object.fromEntries(IDS.map(p => [p, d[3](p, mese)])), n = Object.values(v), top = x.verso === 'meno' ? Math.min(...n) : Math.max(...n), chi = IDS.filter(p => v[p] === top);
    return Math.max(...n) === Math.min(...n) || chi.length > 2 ? null : { chi, v: premioVal(d, top) };
  }
  // i giorni fuori: il viaggio vecchio sparisce quando ne segni un altro, quindi ognuno tiene i suoi (casa/prefs/{persona}/via/{mese} = "3,4,5")
  const viaDi = (p, m) => String((((state.prefs || {})[p] || {}).via || {})[m] || '').split(',').filter(Boolean);
  let ogniTanto = '';
  function contiDelMese() {
    if (!ready || lim || !me() || !IDS.includes(me())) return;
    const t = todayUtc(), a = awayOf(me());
    if (a) { // questo mese e quello prima
      const per = {};
      for (let g = Math.max(a.from, t - 45 * DAY); g <= Math.min(a.to, t); g += DAY) (per[keyOf(g).slice(0, 7)] = per[keyOf(g).slice(0, 7)] || []).push(String(dnum(g)));
      Object.entries(per).forEach(([m, l]) => {
        const era = viaDi(me(), m), ora = [...new Set([...era, ...l])].sort((x, y) => x - y).join(','), k = `${m}:${ora}`;
        if (ora !== era.join(',') && ogniTanto !== k) { ogniTanto = k; setPath(`prefs/${me()}/via/${m}`, ora, false, true).catch(() => {}); }
      });
    }
    if (dnum(t) > 7 || !premiOn()) return;
    const mese = keyOf(t - dnum(t) * DAY).slice(0, 7), id = `premi-${mese}`;
    if (state.posts[id] || premiFatti === id) return;
    premiFatti = id;
    const dati = premiDati(), lista = premi().filter(x => !x.off).map(x => { const w = premioChi(x, mese, dati); return w && { n: x.n, ic: x.ic || 'stella', chi: w.chi, v: w.v }; }).filter(Boolean);
    if (!lista.length) return;
    const p = { type: 'premi', author: me(), at: Date.now(), mese, text: `I premi di ${MONTHS_LONG[Number(mese.slice(5)) - 1]}`, lista };
    if (db) db.ref(`casa/posts/${id}`).set(p).catch(() => {}); // se due aprono insieme vale il primo, senza dire niente
    else setPath(`posts/${id}`, p, false, true);
  }
  let premiFatti = '';
  const premiHtml = p => `<h2 class="pr-t">${icon('corona')}${esc(p.text || 'I premi del mese')}</h2><ol class="pr-l">${Object.values(p.lista || {}).filter(x => x && x.n).map(x => { const chi = Object.values(x.chi || {}).filter(u => PEOPLE[u]); return `<li class="${chi.includes(me()) ? 'mio' : ''}"><span class="pr-ic">${icon(ICONS[x.ic] ? x.ic : 'stella')}</span><span class="pr-n"><b>${esc(x.n)}</b><small>${chi.map(u => u === me() ? 'Tu' : esc(nick(u))).join(' e ')}, ${esc(x.v)}</small></span><span class="pr-a">${chi.map(u => av(u)).join('')}</span></li>`; }).join('')}</ol>`;

  // ---------- Eventi della casa (li crea chiunque dal "+") ----------
  const EVT_DAYS = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  function whenLabel(ms, allDay) {
    const d = new Date(ms);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const day0 = new Date(d); day0.setHours(0, 0, 0, 0);
    const diff = Math.round((day0 - today) / 864e5);
    const giorno = diff === 0 ? 'oggi' : diff === 1 ? 'domani' : `${EVT_DAYS[d.getDay()].slice(0, 3)} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
    return allDay ? giorno : `${giorno} alle ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  const listNames = l => { const n = l.map(nick); return n.length > 1 ? `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}` : n[0]; };
  function whenFull(p) {
    const w = cap(whenLabel(p.quando, p.tuttoIlGiorno));
    if (p.quando <= Date.now() || /^(Domani|Oggi)$/.test(w) || /^Domani/.test(w)) return w;
    return `${w} · ${untilLabel(p.quando)}`;
  }
  // ultimo messaggio nuovo in Bacheca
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
      <div class="su-head"><span class="su-ic">${icon('cart')}</span><span class="su-t"><b>${head}</b><span>${sub}</span></span>${!mine && live ? `<button class="su-ask" data-ask="${p.id}" type="button">Chiedi</button>` : ''}</div>
      ${asks.length ? `<div class="sa-list">${asks.map(row).join('')}</div>` : ''}
      ${mine ? `<button class="su-btn su-end" data-superend="${p.id}" type="button">${icon('check')}Ho finito, torno a casa</button>` : ''}
    </section>`;
  }
  const lavatrici = () => posts().filter(p => p.type === 'lavatrice' && !p.tolta && Date.now() < p.fine + 6 * 3600000);
  const lavCoda = p => IDS.filter(u => u !== p.author && (p.going || {})[u] === true); // chi aspetta che si liberi
  const ospitiList = () => posts().filter(p => p.type === 'ospiti' && Date.now() < endOfDay(p.fino || p.quando)).sort((a, b) => a.quando - b.quando);
  const hm = ms => new Date(ms).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  function dayWord(ms) {
    const d = new Date(ms), n = new Date();
    const diff = Math.round((new Date(d.toDateString()) - new Date(n.toDateString())) / DAY);
    return diff === 0 ? 'oggi' : diff === 1 ? 'domani' : `${DOW_LONG[(d.getDay() + 6) % 7]} ${d.getDate()}`;
  }
  // in Spesa: il riquadro intero di chi è al super
  const liveHtml = () => superCards().map(superCardHtml).join('');
  // in Home: quello che succede e non sta nelle quattro righe, una riga per cosa
  // le cose che tutta la casa deve sapere subito: avvisi importanti e guasti
  // Casa vuota in Home: cosa ha fatto l'ultimo che è uscito e quando si torna; a chi rientra resta il riepilogo
  const usciHtml = p => { const f = listaDi(p.fatte), r = listaDi(p.resta); return `${f.length ? `<ul class="us-l">${f.map(x => `<li>${icon('check')}${esc(x)}</li>`).join('')}</ul>` : ''}${p.nota ? `<p class="us-n">${richText(p.nota)}</p>` : ''}${r.length ? `<p class="us-r"><b>Non segnato:</b> ${r.map(esc).join(', ')}</p>` : ''}`; };
  function vuotaHtml() {
    if (lim || !ready) return '';
    const t = todayUtc(), io = me(), ora = oraDi(Date.now()), u = IDS.some(p => isAway(p, t) && awayOf(p).to === t && awayOf(p).aOra && awayOf(p).aOra <= ora) ? '' : ultimoFuori(), fatto = uscitaOra(), old = ultimaUscita();
    const scheda = (p, tasto) => `<section class="us"><div class="us-h">${av(p.author)}<span><b>${p.author === io ? 'Hai chiuso casa tu' : `${esc(nick(p.author))} ha chiuso casa`}</b><small>${ago(p.at)}</small></span></div>${usciHtml(p)}${tasto}</section>`;
    // qualcuno è tornato
    if (!u) return old && !old.solvedBy && !giaFuori(io) && Date.now() - old.at < 60 * DAY ? `<h2 class="section-title">Prima di uscire</h2>${scheda(old, `<button class="us-b" data-uscivisto="${old.id}" type="button">${icon('check')}Visto, tutto a posto</button>`)}` : '';
    const vuota = casaVuota();
    if (!vuota && u !== io) return '';
    const chiudi = fatto ? scheda(fatto, fatto.author === io ? `<button class="us-b is-2" data-uscita="1" type="button">${icon('matita')}Cambia</button>` : '')
      : u === io ? `<section class="us is-io"><div class="us-h"><span class="us-i">${icon('porta')}</span><span><b>Sei l'ultimo a uscire</b><small>Segna cosa hai fatto in casa, così gli altri stanno tranquilli.</small></span></div><button class="us-b" data-uscita="1" type="button">${icon('check')}Segna cosa hai fatto</button></section>`
      : `<section class="us"><div class="us-h">${av(u)}<span><b>${esc(nick(u))} è uscito per ultimo</b><small>Non ha ancora segnato cosa ha fatto</small></span></div><button class="us-b is-2" data-uscita="1" type="button">${icon('porta')}L'ultimo sono io</button></section>`;
    if (!vuota) return `<h2 class="section-title">Prima di uscire</h2>${chiudi}`;
    const l = [...IDS].sort((a, b) => awayOf(a).to - awayOf(b).to || (awayOf(a).aOra || '99').localeCompare(awayOf(b).aOra || '99'));
    return `<h2 class="section-title">Prima di uscire</h2>${chiudi}
      <h2 class="section-title">Chi torna prima</h2><div class="now-card">${l.map(p => { const a = awayOf(p); return `<button class="now-row us-t" data-menu="away" data-p="${p}" type="button">${av(p)}<span class="now-t"><b>${p === io ? 'Tu' : esc(nick(p))}</b><small>Fuori fino a ${a.to === t ? 'oggi' : giorno(a.to)}${a.aOra ? `, torna alle ${esc(a.aOra)}` : ''}</small></span>${icon('right')}</button>`; }).join('')}</div>`;
  }
  // il foglio di chi chiude casa: turni e faccende ancora aperti, poi il giro di controllo
  const USCITA = [['Piatti lavati', 'piatti'], ['Spazzatura buttata', 'trash'], ['Frigo controllato', 'spugna'], ['Lavatrice vuota', 'bolle'], ['Finestre chiuse', 'casa'], ['Luci spente', 'lampadina'], ['Gas chiuso', 'fiamma'], ['Porta chiusa a chiave', 'lock']];
  const daChiudere = () => { const t = todayUtc(); return tasksOn(t).filter(x => !state.done[x.id]).map(x => ({ k: `t:${x.id}`, n: KINDS[x.kind].label, ic: KINDS[x.kind].icon, chi: x.who, path: `done/${x.id}`, who: me() }))
    .concat(faccende().filter(f => f.due).map(f => ({ k: `f:${f.id}`, n: f.c.nome, ic: facIcon(f.c.nome), chi: f.who, path: `done/f_${f.id}_${keyOf(f.t)}`, who: me() }))); };
  function openUscita() {
    const old = uscitaOra(), mio = old && old.author === me() ? old : null, gia = mio ? listaDi(mio.fatte) : [], aperti = daChiudere();
    if (old && !mio) return toast(`${nick(old.author)} ha già segnato tutto`, 'check');
    const voce = (v, n, ic, sub, on) => `<label class="us-v"><input type="checkbox" name="fa" value="${esc(v)}" ${on ? 'checked' : ''}><span class="us-vi">${icon(ic)}</span><span class="us-vt"><b>${esc(n)}</b>${sub ? `<small>${sub}</small>` : ''}</span><i>${icon('check')}</i></label>`;
    $('#sheet').dataset.locked = '0';
    openSheet(`${newHead('uscita', 'Prima di uscire', '')}
      <form class="sheet-form us-f" data-form="uscita" data-id="${mio ? mio.id : ''}">
        ${aperti.length ? `${shKick('Faccende di oggi')}<div class="us-g is-1">${aperti.map(x => voce(x.k, x.n, x.ic, x.chi === me() ? 'Tocca a te' : `Al posto di ${esc(nick(x.chi))}`)).join('')}</div>` : ''}
        ${shKick('Il giro di casa')}
        <div class="us-g">${USCITA.map(([n, ic]) => voce(n, n, ic, '', gia.includes(n))).join('')}</div>
        <label class="field"><span>Altro da dire?</span><input class="input" name="nota" maxlength="200" value="${esc(mio && mio.nota || '')}" placeholder="Es. Le chiavi sono dal vicino" autocomplete="off"></label>
        <p class="login-err" id="usErr" role="alert"></p>
        <button class="mk-go" type="submit">${icon('check')}<span>Casa chiusa</span></button>
      </form>`);
  }
  // Da sapere: avvisi, guasti e le serate di oggi e domani. Riquadri grandi, storti, con l'adesivo che esce dal bordo
  let sapTutti = false;
  const presto = p => p.quando < endOfDay(Date.now() + DAY);
  const impHtml = o => `<article class="imp ${o.cls}" data-imp="${o.id}" style="--g:${((seme(o.id) % 2 ? 1 : -1) * (.7 + seme(o.id) % 3 * .25)).toFixed(2)}deg"><i class="imp-f" aria-hidden="true">${icon(o.ic)}</i><span class="imp-s" aria-hidden="true">${icon(o.ic)}</span>
      <button class="imp-t" ${o.apri} type="button"><b class="${o.t.length > 46 ? 'lunga' : ''}">${esc(o.t)}</b><span class="imp-c">${o.chi}</span></button>
      ${o.act || o.tag ? `<div class="imp-b">${o.act || ''}${o.tag || ''}</div>` : ''}</article>`;
  const serateVicine = () => mio('eventi') ? upcomingEvents().filter(p => !waitsForMe(p) && presto(p)) : [];
  const eAnn = p => p.avviso && /^v\d+$/.test(p.id); // l'annuncio di una versione nuova
  function sapereHtml() {
    const da = p => `${av(p.author)}<span>${p.author === me() ? 'Tu' : esc(nick(p.author))}, ${ago(p.at)}</span>`;
    const rows = avvList().map(p => [p.at, { id: p.id, cls: p.avviso ? 'imp-avv' : `imp-dice p-${p.author}`, ic: Object.values(AVK).find(x => x[2] && (p.text || '').startsWith(x[2]))?.[1] || (eAnn(p) ? 'festa' : p.avviso ? 'alert' : 'pin'), t: p.text || 'Una foto da vedere', chi: da(p), apri: `data-go="bacheca" data-post="${p.id}"`, act: `${eAnn(p) ? '<button class="imp-a" data-menu="news" type="button">Fammi vedere</button>' : ''}${!eAnn(p) || p.author === me() ? `<button class="imp-a" data-passato="${p.id}" type="button">${eAnn(p) ? 'Togli' : `${icon('check')}È passato`}</button>` : ''}` }])
      .concat(guaList().filter(guaSu).map(p => { const g = Math.floor((Date.now() - p.at) / DAY), io = p.markedBy === me(); return [p.at + (p.markedBy ? 0 : 1e13), { id: p.id, cls: p.markedBy ? 'imp-preso' : 'imp-gua', ic: guaIc(p), t: p.titolo, chi: da(p), apri: `data-evopen="${p.id}"`,
        act: !p.markedBy ? `<button class="imp-a" data-guachi="${p.id}" type="button">Ci penso io</button>` : io ? `<button class="imp-a" data-guafatto="${p.id}" type="button">${icon('check')}Aggiustato</button>` : '',
        tag: p.markedBy ? `<span class="imp-n">${av(p.markedBy)}${io ? 'Ci pensi tu' : `Ci pensa ${esc(nick(p.markedBy))}`}</span>` : `<span class="imp-g">${g ? `rotto da ${g === 1 ? 'ieri' : `${g} giorni`}` : 'chi ci pensa?'}</span>` }]; }))
      .concat(serateVicine().map(p => { const y = IDS.filter(u => (p.going || {})[u] === true); return [2e13 - p.quando, { id: p.id, cls: `imp-ev lo-${evtTheme(p.titolo)[0]}`, ic: evtTheme(p.titolo)[1], t: p.titolo, chi: `<span>${cap(whenLabel(p.quando, p.tuttoIlGiorno))}</span>`, apri: `data-evopen="${p.id}"`, tag: y.length ? `<span class="imp-n is-v">${y.map(u => av(u)).join('')}${y.length === IDS.length ? 'Ci siete tutti' : y.length === 1 ? (y[0] === me() ? 'Per ora solo tu' : `C'è ${esc(nick(y[0]))}`) : `${y.length} ci sono`}</span>` : '' }]; }))
      .sort((a, b) => b[0] - a[0]).map(x => impHtml(x[1]));
    const n = rows.length > 4 && !sapTutti ? 3 : rows.length;
    return rows.length ? `<h2 class="section-title">Da sapere</h2><div class="imps">${rows.slice(0, n).join('')}</div>${n < rows.length ? `<button class="btn-text st-all" data-saptutti="1" type="button">Vedi gli altri ${rows.length - n}</button>` : ''}` : '';
  }
  function nowHtml() {
    const lavs = lavatrici(), rows = [];
    const row = (o) => `<${o.go ? 'button type="button"' : 'div'} class="now-row ${o.cls || ''}" ${o.go || ''}><span class="pr-ic pr-${o.col}">${icon(o.ic)}</span>${o.open ? `<button class="now-t now-open" data-evopen="${o.open}" type="button">` : '<span class="now-t">'}<b>${o.b}</b><small>${o.s}</small>${o.open ? '</button>' : '</span>'}${o.act || (o.go ? icon('right') : '')}</${o.go ? 'button' : 'div'}>`;
    const inTile = mio('breve') && mio('lav') ? homeLav() : null;
    lavs.filter(p => p.author !== me() && p !== inTile && p.id !== (inTile || {}).id).forEach(p => {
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
    guaList().filter(p => !guaSu(p)).forEach(p => rows.push(row({ open: p.id, col: 'teal', ic: guaIc(p), b: esc(p.titolo), s: guaChi(p), act: !p.markedBy ? `<button class="now-act now-gu" data-guachi="${p.id}" type="button">Ci penso io</button>` : p.markedBy === me() ? `<button class="now-act now-ok" data-guafatto="${p.id}" type="button">Fatto</button>` : '' })));
    insList().filter(p => !waitsForMe(p)).forEach(p => rows.push(row({ open: p.id, col: 'green', ic: 'spugna', b: esc(p.titolo), s: `${cap(whenLabel(p.quando, p.tuttoIlGiorno))} · ${ci(p, ['ci sta', 'ci stanno', 'ci stai'])}`, act: (p.going || {})[me()] === true ? `<button class="now-act now-ok" data-insdone="${p.id}" type="button">Fatto</button>` : '' })));
    if (mio('eventi')) upcomingEvents().filter(p => !waitsForMe(p) && !presto(p)).slice(0, 3).forEach(p => rows.push(row({ go: `data-evopen="${p.id}"`, col: 'orange', ic: evtTheme(p.titolo)[1], b: esc(p.titolo), s: `${cap(whenLabel(p.quando, p.tuttoIlGiorno))} · ${ci(p, ['c\'è', 'ci sono', 'ci sei'])}` })));
    // voti chiusi da meno di un giorno: chi ha vinto
    posts().filter(p => p.type === 'sondaggio' && votoChiuso(p) && Date.now() - p.fine < DAY && votoEsito(p)[1]).slice(0, 2).forEach(p => rows.push(row({ go: `data-go="bacheca" data-post="${p.id}"`, col: 'blue', ic: 'grafico', b: esc(p.domanda), s: `<span class="os-wrap">${esc(votoEsito(p)[0])}</span>` })));
    ospitiList().forEach(p => {
      const mine = p.author === me();
      rows.push(row({ col: 'orange', ic: 'utenti', b: `${mine ? 'I tuoi ospiti' : `Ospiti di ${esc(nick(p.author))}`} · ${ospQuando(p)}`, s: `<span class="os-wrap">${ospChi(p)}</span>`,
        act: mine ? `<button class="x-btn live-x" data-delpost="${p.id}" type="button" aria-label="Togli">${icon('x')}</button>` : '' }));
    });
    return (rows.length ? `<h2 class="section-title">In casa adesso</h2><div class="now-card">${rows.join('')}</div>` : '');
  }
  // ---------- timer della lavatrice in Home: grande per chi l'ha messa, piccolo per gli altri ----------
  const lvClock = ms => { const t = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), x = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(x).padStart(2, '0'); };
  function lavHomeHtml(p) {
    const mine = p.author === me(), now = Date.now(), doneL = now >= p.fine;
    const pct = Math.min(100, Math.max(0, (now - p.at) / (p.fine - p.at) * 100));
    if (mine) return `<section class="lvh is-mine ${doneL ? 'is-done' : ''}" data-lvat="${p.at}" data-lvfine="${p.fine}">
        <div class="lvh-ring" style="--p:${pct.toFixed(1)}"><span class="lvh-drum">${icon('bolle')}</span></div>
        <div class="lvh-txt"><small>${doneL ? 'Lavatrice finita' : 'La tua lavatrice'}${lavName(p.prog) ? ` · ${lavName(p.prog)}` : ''}</small>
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
    });
    if (ended && !$('#sheet:not([hidden])')) render();
  }, 1000);
  // programmi della lavatrice (dal libretto): nome, gradi, chili, giri, descrizione, minuti di partenza (0: non scritti sul libretto)
  // i minuti li cambia il gestore: config/lavatrice/{id}
  const LAV_PROG = [
    ['rapido', 'Rapido', '30°', '1 kg', '800 giri', 'Piccoli carichi poco sporchi', 0],
    ['speciale', 'Speciale 39\u2019', '30°', '1 kg', '800 giri', 'Tessuti leggermente sporchi', 39],
    ['cotone', 'Cotone', '30°', '7 kg', '1200 giri', 'Capi in cotone, anche colorati', 0],
    ['eco', 'Eco 40-60', '40°', '7 kg', '1200 giri', 'Cotone normalmente sporco, da 40° e 60° insieme', 0],
    ['sintetici', 'Sintetici', '40°', '3,5 kg', '1200 giri', 'Tessuti e colori diversi insieme', 0],
    ['freddo', 'A freddo 20°', '20°', '7 kg', '1000 giri', 'Tessuti e colori diversi, a bassa temperatura', 0],
    ['delicati', 'Delicati', '30°', '1,5 kg', '400 giri', 'Capi delicati', 0],
    ['igiene', 'Igiene + 59\u2019', '60°', '1,5 kg', '1200 giri', 'Cotone da igienizzare, con vapore', 59],
    ['vapore', 'Vapore fresco', '', '1 kg', '', 'Toglie pieghe e odori, senza detersivo', 0],
    ['risciacquo', 'Risciacquo', '', '7 kg', '1000 giri', 'Solo risciacquo, per qualsiasi tessuto', 0],
    ['centrifuga', 'Scarico e centrifuga', '', '7 kg', '1000 giri', 'Scarica l\u2019acqua e centrifuga', 0],
    ['cestello', 'Pulizia cestello', '90°', '', '', 'Ogni 50 lavaggi, a cestello vuoto e senza detersivo', 0],
  ];
  const lavMin = p => +((cfg().lavatrice || {})[p[0]]) || p[6];
  let lavEdit = false, lavSel = ''; // il gestore sta cambiando i tempi; programma scelto
  const lavInfo = p => [p[2], p[3] && `max ${p[3]}`, p[4]].filter(Boolean).map((x, i) => `<i style="--i:${i}">${x}</i>`).join('');
  const lavName = id => (LAV_PROG.find(x => x[0] === id) || [])[1] || '';
  // il riquadro del programma scelto: cosa lava, quanto dura, Avvia
  function lavPick(id) {
    const p = LAV_PROG.find(x => x[0] === id), set = lavMin(p), m = set || 60;
    return `<div class="lvs"><div class="lvs-top"><span class="lv-drum">${icon('lv_' + id)}</span><span class="lv-txt"><b>${p[1]}</b><span>${p[5]}</span></span></div>
      <div class="lvs-chips">${lavInfo(p)}</div>
      <div class="lv-step" data-min="${m}">
        <button class="lv-pm" data-lavstep="-5" type="button" aria-label="Meno 5 minuti">−</button>
        <span class="lv-val"><b id="lvVal">${lvDur(m)}</b><small id="lvEnd">fino alle ${hm(Date.now() + m * 60000)}</small></span>
        <button class="lv-pm" data-lavstep="5" type="button" aria-label="Più 5 minuti">+</button>
        <button class="lv-go" data-lavgo="1" data-prog="${id}" type="button">${icon('check')}Avvia</button>
      </div>${set ? '' : '<p class="lvs-hint">Tempo non ancora impostato: regolalo con − e +.</p>'}</div>`;
  }
  function lavAvvia(m, prog) {
    const now = Date.now(), lid = uid();
    try { localStorage.setItem('casaDemk.lastProg', prog || ''); } catch (e) {}
    setPath(`posts/${lid}`, { type: 'lavatrice', author: me(), at: now, fine: now + m * 60000, ...(prog ? { prog } : {}) }).then(() => toast(`Ti avviso alle ${hm(now + m * 60000)}`, 'bolle', 'ok', () => setPath(`posts/${lid}`, null).then(() => toast('Lavatrice tolta', 'check')).catch(() => {}))).catch(() => {});
    closeSheet(); go('oggi');
  }
  function openLavSheet() {
    $('#sheet').dataset.locked = '0';
    const now = Date.now();
    const cur = lavatrici()[0];
    const coda = cur ? lavCoda(cur) : [], aspetto = coda.includes(me());
    let hero = '';
    if (cur) {
      const mine = cur.author === me(), doneL = now >= cur.fine;
      const pct = Math.min(100, Math.round((now - cur.at) / (cur.fine - cur.at) * 100));
      const left = Math.max(1, Math.round((cur.fine - now) / 60000));
      hero = `<div class="lv-hero ${doneL ? 'is-done' : 'is-run'}">
        <span class="lv-drum">${icon('bolle')}</span>
        <div class="lv-txt"><small>${doneL ? 'Finita' : 'In corso'}${lavName(cur.prog) ? ` · ${lavName(cur.prog)}` : ''}</small><b>${doneL ? (mine ? 'È ora di stendere' : `Da stendere: è di ${esc(nick(cur.author))}`) : mine ? 'La tua lavatrice' : `Lavatrice di ${esc(nick(cur.author))}`}</b>
          <span>${doneL ? `Finita alle ${hm(cur.fine)}` : `Finisce alle ${hm(cur.fine)} · tra ${left < 60 ? left + ' min' : Math.floor(left / 60) + ' h ' + String(left % 60).padStart(2, '0')}`}</span></div>
        ${doneL ? '' : `<span class="lv-bar"><i style="--w:${pct}%"></i></span>`}
        ${mine ? `<div class="lv-acts">${doneL ? '' : `<button class="lv-act lv-more" data-lavmore="${cur.id}" type="button">${icon('plus')}10 min</button>`}<button class="lv-act" data-delpost="${cur.id}" data-closeafter="1" type="button">${icon('check')}${doneL ? 'Stesa' : 'Tolgo'}</button></div>${coda.length ? `<p class="lv-coda">${esc(listNames(coda))} ${coda.length === 1 ? 'aspetta' : 'aspettano'} che si liberi</p>` : ''}` : doneL ? '' : `<div class="lv-acts"><button class="lv-act ${aspetto ? 'is-on' : ''}" data-lavavv="${cur.id}" type="button" aria-pressed="${aspetto}">${icon(aspetto ? 'check' : 'alert')}${aspetto ? 'Ti avviso io' : 'Avvisami quando è libera'}</button></div>`}
      </div>`;
    }
    let lastP = '';
    try { lastP = localStorage.getItem('casaDemk.lastProg') || ''; } catch (e) {}
    lavSel = LAV_PROG.some(p => p[0] === lastP) ? lastP : 'cotone';
    const mgr = isManager(me()); if (!mgr) lavEdit = false;
    const progs = lavEdit
      ? `<div class="lvp-list">${LAV_PROG.map(p => `<label class="lvp"><span class="lvp-ic">${icon('lv_' + p[0])}</span><b>${p[1]}</b><input class="lvp-in" type="number" inputmode="numeric" min="1" max="300" data-lavt="${p[0]}" value="${lavMin(p) || ''}" placeholder="–"><small>min</small></label>`).join('')}</div>`
      : (() => {
        const tile = (p, i) => { const m = lavMin(p), on = p[0] === lavSel; return `<button class="lvg-t lvg-${p[0]} ${on ? 'on' : ''}" style="--i:${i}" data-lavsel="${p[0]}" type="button" aria-pressed="${on}">${p[0] === lastP ? '<em class="lv-last">Ultima</em>' : ''}${icon('lv_' + p[0])}<span class="lv-name">${p[1]}</span>${m ? `<b>${m < 60 ? `${m}<em>min</em>` : `${Math.floor(m / 60)}${m % 60 ? ':' + String(m % 60).padStart(2, '0') : ''}<em>${m < 120 && !(m % 60) ? 'ora' : 'ore'}</em>`}</b><small>fino alle ${hm(now + m * 60000)}</small>` : '<b class="lvg-no">–</b><small>da impostare</small>'}</button>`; };
        const extra = ['risciacquo', 'centrifuga', 'cestello'];
        return `<div class="lvg">${LAV_PROG.filter(p => !extra.includes(p[0])).map(tile).join('')}</div><p class="sp-kick lv-kick">Solo funzioni</p><div class="lvg">${LAV_PROG.filter(p => extra.includes(p[0])).map((p, i) => tile(p, i + 9)).join('')}</div>`;
      })();
    openSheet(`${newHead('lav', 'Lavatrice')}
      ${hero || `<div class="lv-hero is-free"><span class="lv-drum">${icon('bolle')}</span><div class="lv-txt"><small>Libera</small><b>Puoi metterla adesso</b></div></div>`}
      ${lavEdit ? `${shKick('Minuti di ogni programma')}${progs}<button class="lv-go lvp-btn" data-lavsave="1" type="button">${icon('check')}Salva i tempi</button>` : cur && cur.author === me() ? '' : `${shKick(!cur ? 'Scegli il programma' : now < cur.fine ? 'Ne metti un\'altra?' : 'Metti la tua')}
      ${progs}
      <div id="lvPick">${lavPick(lavSel)}</div>`}
      ${mgr && !lavEdit ? `<button class="lv-act lvp-btn" data-lavedit="1" type="button">${icon('clock')}Cambia i tempi</button>` : ''}
      <p class="lv-foot">${icon('clock')}${cur && cur.author === me() ? 'Ti arriva una notifica quando finisce.' : 'Quando ha finito ti arriva una notifica.'}</p>`);
  }
  const lvDur = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} h`;
  // Ospiti: post { type:'ospiti', chi, n, che, quando, fino, text }. "fino" è l'ultimo giorno: l'avviso resta in Home fino a lì
  // (gli avvisi vecchi non ce l'hanno e valgono un giorno solo). "text" è la frase intera, per la notifica.
  const OSP = { cena: ['A cena', 'cena', 'a cena'], dorme: ['A dormire', 'luna', 'a dormire'], weekend: ['Weekend', 'calendario', 'per il weekend'], giorni: ['Più giorni', 'valigia', 'per qualche giorno'] };
  const noon = (ms, n = 0) => { const d = new Date(ms); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12).getTime(); };
  const gg = ms => new Date(ms).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric' });
  const ggs = ms => new Date(ms).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric' });
  const ospQuando = p => {
    const oggi = noon(Date.now()), f = p.fino || p.quando;
    if (noon(p.quando) > oggi) return dayWord(p.quando);
    return noon(f) === oggi ? (p.fino && p.che !== 'cena' ? 'ultimo giorno' : 'oggi') : noon(f) === noon(oggi, 1) ? 'fino a domani' : `fino a ${gg(f)}`;
  };
  const ospChi = p => esc(p.chi && OSP[p.che] ? `${p.chi}, ${OSP[p.che][2]}` : p.text || '');

  // I fogli di "Che si fa?" seguono tutti la Lavatrice: un colore solo, riquadro pieno in alto con la situazione, titoletti,
  // tasti chiari con sotto cosa succede, barra "un altro…" e una riga in fondo.
  const shHero = (ic, kick, t, sub = '', attr = '') => `<${attr ? `button type="button" ${attr}` : 'div'} class="lv-hero mk-hero"><span class="lv-drum">${icon(ic)}</span><span class="lv-txt"><small>${kick}</small><b>${t}</b>${sub ? `<span>${sub}</span>` : ''}</span></${attr ? 'button' : 'div'}>`;
  const shFoot = (ic, t, no) => `<p class="lv-foot mk-nota ${no ? 'is-no' : ''}">${icon(ic)}<span>${t}</span></p>`;
  const shKick = t => `<p class="sp-kick lv-kick">${t}</p>`;
  const shTile = (attr, ic, t, sub, i, cls = '') => `<button class="mk-t ${cls}" ${attr} type="button" style="--i:${i}"><span class="mk-ic">${icon(ic)}</span><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</button>`;

  // ---------- "Ho ospiti", "Cena o evento", "Pulizia insieme": prima solo i tasti colorati, poi solo le righe che servono a quello scelto ----------
  const EVK = { // [nome, disegno, titolo, orari pronti, orario di partenza, subito oggi?]
    cena: ['Cena', 'cena', 'Cena insieme', ['19:30', '20:30'], '20:30', 1], film: ['Film', 'film', 'Serata film', ['21:00', '22:00'], '21:00', 1],
    festa: ['Festa', 'festa', 'Festa', ['21:00', '22:00'], '21:00'], partita: ['Partita', 'palla', 'Partita', ['18:30', '20:45'], '20:45'],
    compleanno: ['Compleanno', 'fuochi', 'Compleanno', ['19:30', '21:00'], ''], gita: ['Gita', 'mappa', 'Gita', ['9:00', '15:00'], ''],
    altro: ['Altro', 'plus', '', ['18:00', '21:00'], ''] };
  const INK = { // come EVK; il titolo è quello che leggono gli altri
    cucina: ['Cucina', 'piatti', 'Puliamo la cucina'], bagno: ['Bagno', 'bagno', 'Puliamo il bagno'], scale: ['Scale', 'scopa', 'Puliamo le scale'],
    salotto: ['Salotto', 'divano', 'Sistemiamo il salotto'], frigo: ['Frigo', 'cena', 'Svuotiamo il frigo'], spazza: ['Spazzatura', 'trash', 'Buttiamo la spazzatura'], altro: ['Altro', 'plus', ''] };
  Object.values(INK).forEach(x => x.push(['10:00', '18:00'], '', 1));
  const VOK = { // [domanda, disegno, domanda, risposte pronte, fino a quando si vota]
    mangia: ['Cosa mangiamo?', 'cena', 'Cosa mangiamo?', ['Pizza', 'Sushi', 'Pasta', 'Burger'], 'sera'], ore: ['A che ora?', 'clock', 'A che ora?', ['19:30', '20:30', '21:30'], 'sera'],
    filmv: ['Che film?', 'film', 'Che film guardiamo?', [], 'sera'], giorno: ['Che giorno?', 'calendario', 'Che giorno?', ['Venerdì', 'Sabato', 'Domenica'], 'domani'],
    altro: ['La tua domanda', 'grafico', '', [], 'domani'] };
  const PSK = { // Scrivi a tutti: [tasto, disegno, titolo, cosa si sceglie dopo]
    pacco: ['Un pacco', 'pacco', '', 'di chi è?'], tardi: ['Torno tardi', 'luna', '', 'a che ora?'], casa: ['Chi è a casa?', 'casa', '', 'adesso o dopo'],
    perso: ['Ho perso…', 'eye', '', 'chiavi, forbici…'], grazie: ['Grazie!', 'cuore', '', 'a chi?'], foto: ['Una foto', 'camera', '', 'scatta e manda'] };
  // Avviso importante: post { type:'post', avviso:true, pinned:true }; solvedBy = chi ha segnato che è passato
  const AVK = { acqua: ['Manca l\'acqua', 'goccia', 'Manca l\'acqua', 'in casa o nel palazzo'], luce: ['Manca la luce', 'lampadina', 'Manca la luce', 'in casa o nel palazzo'],
    gas: ['Manca il gas', 'fiamma', 'Manca il gas', 'niente fornelli'], tecnico: ['Viene qualcuno', 'attrezzi', 'Viene il tecnico', 'tecnico, amministratore'], altro: ['Altro', 'alert', '', ''] };
  // il gestore può fissare o togliere i messaggi di chiunque: config/bacheca/fissi/{id} = { at, fino } (fino 0: finché non lo toglie) oppure { no: true }
  const cfg = () => state.config || {};
  const premiOn = () => cfg().premiNo === false; // nascosti finché un gestore non li accende
  const cfgBa = () => (state.config && state.config.bacheca) || {};
  const cfgAd = () => (state.config && state.config.ades) || {};
  const fissoG = id => (cfgBa().fissi || {})[id];
  const fissato = p => { const g = fissoG(p.id); return !p.solvedBy && (g ? !g.no && (!g.fino || Date.now() < g.fino) : !!p.pinned); };
  const nomePost = p => String(p.text || p.titolo || p.domanda || p.cosa || (p.foto ? 'Foto' : p.type === 'premi' ? 'I premi del mese' : 'Un messaggio')).slice(0, 80);
  // in Home: gli avvisi finché non passano (al massimo due settimane), i messaggi fissati per tre giorni
  const avvList = () => posts().filter(p => p.type === 'post' && fissato(p) && (fissoG(p.id) || Date.now() - p.at < (p.avviso ? Number(cfgBa().avvG) || 14 : 3) * DAY)).sort((a, b) => b.at - a.at);
  const guaSu = p => !p.markedBy || p.markedBy === me() || Date.now() - p.at < DAY; // un guasto sta in cima finché nessuno ci pensa, a chi ci pensa finché non è aggiustato, e a tutti il primo giorno
  const PERSI = ['le chiavi', 'le forbici', 'il caricatore'];
  // Cambio turno: i tasti sono i miei prossimi turni
  function cambioK() {
    const o = {}, t0 = todayUtc();
    for (let i = 0; i < 28 && Object.keys(o).length < 6; i++) tasksOn(t0 + i * DAY).filter(x => x.who === me() && x.orig === x.who && !state.done[x.id]).forEach(x => { o[x.id] = [KINDS[x.kind].label, KINDS[x.kind].icon, KINDS[x.kind].label, x]; });
    return Object.fromEntries(Object.entries(o).slice(0, 6));
  }
  // Si è rotto qualcosa: post { type:'guasto', che, titolo, nota, foto }; markedBy = chi se ne occupa, solvedBy = chi l'ha segnato aggiustato
  const GUK = { // [nome, disegno, titolo, sotto il tasto, si chiede dove?]
    acqua: ['Perde acqua', 'goccia', 'Perde acqua', 'tubi, scarichi', 1], luce: ['Luce', 'lampadina', 'Non va la luce', 'lampade, prese', 1],
    caldaia: ['Caldaia', 'fiamma', 'La caldaia non va', 'acqua fredda'], elettro: ['Forno o frigo', 'bolle', 'Elettrodomestico rotto', 'o la lavatrice', 1],
    porta: ['Porta', 'porta', 'Porta o finestra rotta', 'anche finestre', 1], wifi: ['Wi-Fi', 'nowifi', 'Non va il Wi-Fi', 'internet giù'], altro: ['Altro', 'attrezzi', '', '', 1] };
  const DOVE = [['in cucina', 'Cucina'], ['in bagno', 'Bagno'], ['in salotto', 'Salotto']];
  const guaOpen = p => !!p && p.type === 'guasto' && !p.solvedBy;
  const guaList = () => posts().filter(guaOpen).sort((a, b) => b.at - a.at);
  const guaIc = p => (GUK[p.che] || GUK.altro)[1];
  const guaChi = p => p.solvedBy ? `Aggiustato, l'ha segnato ${p.solvedBy === me() ? 'tu' : esc(nick(p.solvedBy))}`.replace("l'ha segnato tu", "l'hai segnato tu") : p.markedBy ? (p.markedBy === me() ? 'Te ne occupi tu' : `Se ne occupa ${esc(nick(p.markedBy))}`) : 'Ancora nessuno ci pensa';
  function guaCard(p) {
    const mio = p.markedBy === me(), num = ordered(infoOf().numeri).filter(n => n.tel);
    return `${shHero(guaIc(p), `${p.author === me() ? 'L\'hai segnato tu' : esc(nick(p.author))} · ${ago(p.at)}`, esc(p.titolo), guaChi(p))}
      ${p.nota ? `<p class="es-txt">${richText(p.nota)}</p>` : ''}${p.foto ? `<div class="gu-foto">${photoHtml(p.foto, p.at)}</div>` : ''}
      ${!p.markedBy ? `<button class="mk-go" data-guachi="${p.id}" type="button">${icon('check')}<span>Ci penso io</span></button><button class="es-no" data-guafatto="${p.id}" type="button">È già aggiustato</button>`
        : `<button class="mk-go" data-guafatto="${p.id}" type="button">${icon('check')}<span>Aggiustato</span></button>${mio ? `<button class="es-no" data-gualascia="${p.id}" type="button">Non posso più</button>` : ''}`}
      ${num.length ? `${shKick('Chi chiamare')}<div class="gu-num">${num.slice(0, 4).map(n => `<a href="tel:${esc(n.tel.replace(/[^+\d]/g, ''))}"><i>${icon('telefono')}</i><span><b>${esc(n.nome)}</b><small>${esc(n.tel)}</small></span></a>`).join('')}</div>` : ''}`;
  }
  const MKL = { avviso: AVK, guasto: GUK, ospiti: OSP, evento: EVK, insieme: INK, voto: VOK, post: PSK, get cambio() { return cambioK(); } };
  const alle = (o, a, b) => /^0?1:/.test(o) ? `${b}'${o.replace(/^0/, '')}` : `${a} ${o.replace(/^0/, '')}`;
  // la frase che leggeranno gli altri
  function postTesto() {
    const a = mk.chi ? `@${nick(mk.chi)}` : '', t = mk.txt.trim(), x = t.charAt(0).toLowerCase() + t.slice(1);
    if (mk.k === 'pacco') return a ? `È arrivato un pacco per ${a}` : 'È arrivato un pacco: di chi è?';
    if (mk.k === 'tardi') return `Stasera torno tardi${mk.ora === 'notte' ? ', dopo mezzanotte' : mk.ora ? `, verso ${alle(mk.ora, 'le', 'l')}` : ''}`;
    if (mk.k === 'casa') return mk.ora ? `Chi è a casa ${alle(mk.ora, 'alle', 'all')}?` : 'Chi è a casa adesso?';
    if (mk.k === 'perso') return x ? `Avete visto ${x.replace(/\?+$/, '')}?` : 'Avete visto…?';
    return `Grazie ${a || 'a tutti'}${x ? ` per ${x.replace(/^per\s+/, '').replace(/!+$/, '')}` : ''}!`;
  }
  // quando si chiude il voto: tra un'ora, alle 20 (se è già tardi, a mezzanotte), domani alle 20; senza niente non si chiude
  function votoFine(k) {
    const d = new Date(), ora = Date.now();
    if (k === 'ora') return Math.ceil((ora + 36e5) / 3e5) * 3e5;
    if (k === 'sera') return d.getHours() < 19 ? conOra(noon(ora), '20:00') : endOfDay(ora);
    return k === 'domani' ? conOra(noon(ora, 1), '20:00') : 0;
  }
  const finoA = ms => { const w = whenLabel(ms, false); return /23:59$/.test(w) ? (w.startsWith('oggi') ? 'fino a mezzanotte' : `fino a tutto ${whenLabel(ms, true)}`) : w.startsWith('oggi') ? `fino alle ${hm(ms)}` : `fino a ${w}`; };
  const votoChiuso = p => !!p.fine && Date.now() >= p.fine;
  // chi è in testa: [scritta, quanti hanno votato]
  function votoEsito(p) {
    const v = Object.entries(p.votes || {}).filter(([u]) => PEOPLE[u]).map(([, x]) => x), o = Object.values(p.opzioni || {}), c = o.map((_, k) => v.filter(x => x === k).length), max = Math.max(0, ...c), top = o.filter((_, k) => c[k] === max);
    return [!v.length ? 'Nessun voto' : top.length > 1 ? `Parità tra ${top.slice(0, -1).join(', ')} e ${top[top.length - 1]}` : `Ha vinto ${top[0]}`, v.length];
  }
  const votoOpz = () => { const l = mk.opz.filter(x => x[1]).map(x => x[0]), a = cap(mk.agg.trim()); return a && !l.some(x => x.toLowerCase() === a.toLowerCase()) ? [...l, a] : l; };
  function votoAggiungi() {
    const a = cap(mk.agg.trim()), gia = mk.opz.find(x => x[0].toLowerCase() === a.toLowerCase());
    if (!a) return $('#mkAgg')?.focus();
    if (gia) gia[1] = true; else if (mk.opz.length < 6) mk.opz.push([a, true]);
    mk.agg = '';
    mkPaint('opz');
    $('#mkAgg')?.focus({ preventScroll: true });
  }
  let mk = null; // il foglio aperto: { t: 'ospiti'|'evento'|'insieme', k: tasto scelto, da, sett, n, notti, ora, txt }
  const mkInfo = () => MKL[mk.t][mk.k];
  const venerdi = () => { const o = noon(Date.now()), g = new Date(o).getDay(); return g === 5 || g === 6 ? o : noon(o, (5 - g + 7) % 7); };
  const domenica = v => noon(v, (7 - new Date(v).getDay()) % 7);
  const conOra = (da, ora) => { const d = new Date(da), [h, m] = ora.split(':').map(Number); return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m).getTime(); };
  const passata = ora => !!ora && mk.k !== 'tardi' && conOra(mk.da, ora) < Date.now() - 6e4;
  function mkDate() { // [primo giorno, ultimo giorno] degli ospiti
    if (mk.k === 'weekend') { const v = venerdi(), da = mk.sett ? noon(domenica(v), 5) : v; return [da, domenica(da)]; }
    return [mk.da, mk.k === 'cena' ? mk.da : noon(mk.da, mk.k === 'dorme' ? 1 : mk.notti)];
  }
  function mkSub() {
    if (mk.t === 'voto') return mk.fine ? `Si vota ${finoA(votoFine(mk.fine))}` : 'Si vota senza scadenza';
    if (mk.t === 'post') return 'Lo leggono tutti in Bacheca';
    if (mk.t === 'avviso') return 'In cima alla Home di tutti';
    if (mk.t === 'guasto') return mk.chi ? 'Te ne occupi tu' : 'Lo vedono tutti in Home';
    if (mk.t === 'cambio') { const x = mkInfo()[3]; return `${cap(DOW_LONG[dowOf(x.t)])} ${fmt(x.t)}${x.t - todayUtc() > DAY ? ` · tra ${Math.round((x.t - todayUtc()) / DAY)} giorni` : ''}`; }
    if (mk.t !== 'ospiti') return cap(whenLabel(mk.ora ? conOra(mk.da, mk.ora) : mk.da, !mk.ora));
    const [da, f] = mkDate(), oggi = noon(Date.now()), g = x => x === noon(oggi, 1) ? 'domani' : gg(x);
    return mk.k === 'cena' ? (da === oggi ? 'Stasera' : cap(g(da))) : da === oggi ? `Fino a ${g(f)}` : `Da ${g(da)} a ${g(f)}`;
  }
  // [titoletto, titolo] del riquadro in alto
  const mkTesta = () => ({ avviso: ['Avviso importante', esc(mkTitolo()) || 'Il tuo avviso'], guasto: ['Da aggiustare', esc(mkTitolo()) || 'Cosa si è rotto'], ospiti: ['Ospiti', mkInfo()[0]], evento: ['Invito', esc(mkTitolo()) || 'Il tuo evento'], insieme: ['Facciamolo insieme', esc(mkTitolo()) || 'La tua idea'], voto: ['Sondaggio', esc(mkTitolo()) || 'La tua domanda'], post: ['Il messaggio', mk.t === 'post' ? esc(postTesto()) : ''], cambio: ['Il tuo turno', mkInfo()[0]] }[mk.t]);
  // sotto ogni tasto: cosa succede se lo tocchi
  function mkPiu(k) {
    const prima = mk;
    mk = { ...mk, k }; mkParti();
    const x = mkInfo(), o = mk.t === 'evento' ? `${mk.da === noon(Date.now()) ? 'oggi' : ggs(mk.da)}${mk.ora ? `, ${mk.ora}` : ''}` : mk.t === 'voto' ? (mk.opz.length ? `${mk.opz.slice(0, 2).map(y => y[0]).join(', ')}…` : 'scrivi i titoli')
      : ['post', 'guasto', 'avviso'].includes(mk.t) ? x[3] : mk.t === 'cambio' ? (pendingSwap(k) ? 'già chiesto' : giorno(x[3].t)) : mk.t === 'ospiti' ? (k === 'giorni' ? 'scegli quanti' : mkSub().replace(/^./, c => c.toLowerCase()).replace(/(lun|mar|mer|gio|ven|sab|dom(?!ani))[a-zì]+/g, k === 'weekend' ? '$1' : '$&')) : '';
    mk = prima;
    return o;
  }
  const mkTitolo = () => mk.t === 'guasto' ? [mk.k === 'altro' ? cap(mk.txt.trim()) : mkInfo()[2], (mk.k !== 'altro' || mk.txt.trim()) && mk.dove].filter(Boolean).join(' ') : mk.k === 'altro' ? cap(mk.txt.trim()) : mk.k === 'compleanno' && mk.txt.trim() ? `Compleanno di ${cap(mk.txt.trim())}` : mkInfo()[2];
  const mkRow = (id, t, html) => `<div class="mk-r" data-r="${id}"><p class="sp-kick">${t}</p><div>${html}</div></div>`;
  const mkStep = (id, t, meno, piu) => `<button class="mk-pm" data-mkstep="${id}:-1" type="button" aria-label="Meno" ${meno ? '' : 'disabled'}>−</button><b>${t}</b><button class="mk-pm" data-mkstep="${id}:1" type="button" aria-label="Più" ${piu ? '' : 'disabled'}>+</button>`;
  // la stessa pulizia già chiesta per quel giorno
  const mkDoppia = () => mk.t === 'insieme' && insList().find(p => noon(p.quando) === mk.da && p.titolo.toLowerCase() === mkTitolo().toLowerCase());
  // una riga piccola solo quando c'è qualcosa da sapere
  function mkNota() {
    if (mk.t !== 'ospiti' && passata(mk.ora)) return ['alert', 'Quest\'ora è già passata'];
    if (mk.t === 'voto') return votoOpz().length < 2 ? ['grafico', votoOpz().length ? 'Serve ancora una risposta' : 'Servono almeno due risposte'] : null;
    if (mk.t === 'guasto') { const x = guaList().find(p => p.che === mk.k && mk.k !== 'altro' && p.titolo === mkTitolo()); return x ? ['attrezzi', `${x.author === me() ? 'L\'hai già segnato' : `L'ha già segnato ${nick(x.author)}`}, ${ago(x.at)}`] : null; }
    if (mk.t === 'ospiti' || mk.t === 'cambio' || mk.t === 'avviso' || (mk.t === 'post' && mk.k !== 'casa')) return null;
    if (mk.t === 'insieme') {
      const doppia = mkDoppia(), g = cap(quando(utcOf(new Date(mk.da))));
      if (doppia) return ['spugna', doppia.author === me() ? `${g}: l'hai già chiesto` : `${g}: l'ha già chiesto ${nick(doppia.author)}`];
      const x = mk.k === 'bagno' && tasksOn(utcOf(new Date(mk.da))).find(y => KINDS[y.kind].icon === 'bagno' && !state.done[y.id]);
      if (x) return ['bagno', x.who === me() ? `${g} il bagno è il tuo turno` : `${g} il bagno è il turno di ${nick(x.who)}`];
    }
    const stesso = mk.t === 'evento' && upcomingEvents().find(e => noon(e.quando) === mk.da);
    if (stesso) return ['calendario', `Quel giorno c'è già: ${stesso.titolo}`];
    const via = IDS.filter(p => p !== me() && isAway(p, utcOf(new Date(mk.da))));
    return via.length ? ['valigia', `${listNames(via)} ${via.length > 1 ? 'sono' : 'è'} fuori casa`] : null;
  }
  function mkHtml() {
    if (!mk.k) {
      const gia = (mk.t === 'ospiti' ? ospitiList() : mk.t === 'evento' ? upcomingEvents() : mk.t === 'insieme' ? insList() : mk.t === 'guasto' ? guaList() : [])[0];
      const l = Object.entries(MKL[mk.t]).filter(([k]) => k !== 'altro');
      if (!l.length) return shHero('check', 'Tutto a posto', 'Non hai turni in arrivo');
      const altro = { avviso: ['Qualcos\'altro', 'Es. Ascensore fermo'], guasto: ['Qualcos\'altro', 'Es. La tapparella'], evento: ['Qualcos\'altro', 'Es. Aperitivo'], insieme: ['Qualcos\'altro', 'Es. Puliamo il balcone'], voto: ['Un\'altra domanda', 'Es. Mare o montagna?'] }[mk.t];
      return `${shKick({ avviso: 'Cosa succede?', guasto: 'Cosa si è rotto?', ospiti: 'Quanto restano?', evento: 'Cosa facciamo?', insieme: 'Cosa puliamo?', voto: 'Cosa decidiamo?', post: 'Cosa vuoi dire?', cambio: 'Quale turno vuoi cambiare?' }[mk.t])}
        <div class="mk-grid ${l.length > 4 ? 'is-3' : ''}">${l.map(([k, [t, ic]], i) => shTile(k === 'foto' ? 'data-pickphoto="casa"' : `data-mk="${k}" ${mk.t === 'cambio' && pendingSwap(k) ? 'disabled' : ''}`, ic, t, mkPiu(k), i)).join('')}${mk.t === 'evento' ? shTile('data-insieme="1"', 'spugna', 'Pulizia insieme', 'Cucina, bagno, scale…', l.length, 'mk-riga') : ''}</div>
        ${altro ? `${shKick(altro[0])}<div class="lv-step mk-bar"><input class="mk-in" id="mkTxt" maxlength="60" placeholder="${altro[1]}" value="${esc(mk.txt)}" autocomplete="off" enterkeyhint="next" aria-label="${altro[0]}"><button class="lv-go" data-mkaltro="1" type="button">Avanti${icon('right')}</button></div>`
        : mk.t === 'post' ? `${shKick('Con parole tue')}<button class="lv-step mk-bar mk-scrivi" data-write="menu" type="button"><span>Scrivi un messaggio…</span><i class="lv-go">${icon('matita')}Scrivi</i></button>` : ''}
        ${gia ? shFoot(mk.t === 'guasto' ? 'attrezzi' : 'calendario', mk.t === 'guasto' ? `Già segnato: ${esc(gia.titolo)}` : mk.t === 'ospiti' ? `Ospiti di ${gia.author === me() ? 'te' : esc(nick(gia.author))}: ${ospQuando(gia)}` : `Già in programma: ${esc(gia.titolo)}, ${whenLabel(gia.quando, true)}`)
        : shFoot(mk.t === 'post' ? 'chat' : 'clock', { avviso: 'Resta in Home finché non è passato', guasto: 'Resta in Home finché non è aggiustato', ospiti: 'Resta in Home finché ci sono gli ospiti', evento: 'Arriva l\'invito a tutti', insieme: 'Chi ci sta risponde dalla Home', voto: 'Votano tutti dalla Bacheca', post: 'Lo leggono tutti in Bacheca', cambio: 'Se nessuno può, il turno resta tuo' }[mk.t])}`;
    }
    const [t, ic] = mkInfo(), oggi = noon(Date.now()), rows = [], alt = mk.da > noon(oggi, 1), n = mkNota();
    const testo = (lbl, ph, max) => mkRow('txt', lbl, `<input class="mk-in is-box" id="mkTxt" maxlength="${max}" placeholder="${ph}" value="${esc(mk.txt)}" autocomplete="off" enterkeyhint="done" aria-label="${lbl.replace(/<.*/, '')}">`);
    if (mk.t === 'voto') {
      if (mk.k === 'altro') rows.push(testo('Domanda', 'Es. Mare o montagna?', 90));
      rows.push(`<div class="mk-r" data-r="opz"><p class="sp-kick">Risposte <em>tocca per togliere</em></p><div class="mk-opz">${mk.opz.map(([x, su], i) => `<button class="mk-c ${su ? 'on' : ''}" data-mkopz="${i}" type="button" aria-pressed="${su}">${esc(x)}</button>`).join('')}
        ${mk.opz.length < 6 ? `<div class="lv-step mk-bar"><input class="mk-in" id="mkAgg" maxlength="30" placeholder="${mk.opz.length ? 'Aggiungi una risposta' : 'Scrivi una risposta'}" value="${esc(mk.agg)}" autocomplete="off" enterkeyhint="done" aria-label="Aggiungi una risposta"><button class="mk-pm" data-mkagg="1" type="button" aria-label="Aggiungi">+</button></div>` : ''}</div></div>`);
      rows.push(mkRow('fine', 'Quando si chiude', [['ora', 'Tra 1h'], ['sera', 'Stasera'], ['domani', 'Domani']].map(([x, l]) => `<button class="mk-c ${mk.fine === x ? 'on' : ''}" data-mkfine="${x}" type="button">${l}</button>`).join('')));
    } else if (mk.t === 'post') {
      const gente = tutti => mkRow('chi', mk.k === 'pacco' ? 'Di chi è?' : 'A chi?', [['', tutti], ...IDS.filter(p => p !== me()).map(p => [p, nick(p)])].map(([p, n]) => `<button class="mk-c mk-p ${mk.chi === p ? 'on' : ''}" data-mkchi="${p || '-'}" type="button">${p ? av(p, 'av-xs') : icon(mk.k === 'pacco' ? 'pacco' : 'utenti')}<span>${esc(n)}</span></button>`).join(''));
      if (mk.k === 'pacco') rows.push(gente('Non so'));
      if (mk.k === 'grazie') rows.push(gente('Tutti'), testo('Per cosa? <em>se vuoi</em>', 'Es. la cena', 80));
      if (mk.k === 'perso') rows.push(mkRow('perso', 'Cosa cerchi?', PERSI.map(x => `<button class="mk-c ${mk.txt === x ? 'on' : ''}" data-mkperso="${x}" type="button">${cap(x.split(' ')[1])}</button>`).join('')), testo('Un\'altra cosa', 'Es. il mio ombrello', 60));
      if (mk.k === 'tardi' || mk.k === 'casa') {
        const l = mk.k === 'tardi' ? [['22:00', '22:00'], ['23:00', '23:00'], ['notte', 'Notte']] : [['', 'Adesso'], ['18:00', '18:00'], ['20:00', '20:00']], su = mk.ora && !l.some(x => x[0] === mk.ora);
        rows.push(mkRow('ora', mk.k === 'tardi' ? 'Verso che ora?' : 'Quando?', l.map(([x, n]) => `<button class="mk-c ${mk.ora === x ? 'on' : ''}" data-mkora="${x || '-'}" type="button" ${passata(x) ? 'disabled' : ''}>${n}</button>`).join('')
          + `<label class="mk-c ${su ? 'on' : ''}">${su ? mk.ora : icon('clock')}<input type="time" id="mkOra" value="${su ? mk.ora.padStart(5, '0') : ''}" aria-label="Un'altra ora"></label>`));
      }
    } else if (mk.t === 'cambio') {
      const x = mkInfo()[3], st = p => { const h = tasksOn(x.t).filter(y => y.who === p); return isAway(p, x.t) ? [2, 'fuori casa'] : h.length ? [1, 'ha già un turno'] : [0, 'nessun turno']; };
      const gente = IDS.filter(p => p !== me()).map(p => [p, ...st(p)]).sort((a, b) => a[1] - b[1]);
      rows.push(mkRow('chi', 'A chi lo chiedi?', `<div class="mk-chi">${[['', 0, 'chi può'], ...gente].map(([p, l, n]) => `<button class="mk-c mk-pp ${mk.chi === p ? 'on' : ''} ${l === 2 ? 'is-via' : ''}" data-mkchi="${p || '-'}" type="button">${p ? av(p) : `<i>${icon('utenti')}</i>`}<span><b>${p ? esc(nick(p)) : 'A tutti'}</b><small>${n}</small></span></button>`).join('')}</div>`));
      rows.push(mkRow('perche', 'Perché? <em>se vuoi</em>', `<div class="mk-chi">${SWAP_WHY.map((w, i) => `<button class="mk-c ${mk.txt === w ? 'on' : ''}" data-mkwhy="${i}" type="button">${w}</button>`).join('')}</div>`));
    } else if (mk.t === 'avviso') {
      if (mk.k === 'altro') rows.push(testo('Cosa', 'Es. Ascensore fermo', 120));
      else rows.push(testo('Cosa devono sapere? <em>se vuoi</em>', mk.k === 'acqua' ? 'Es. usiamo la riserva' : mk.k === 'tecnico' ? 'Es. domani alle 10' : 'Es. torna alle 18', 120));
    } else if (mk.t === 'guasto') {
      if (mk.k === 'altro') rows.push(testo('Cosa', 'Es. La tapparella', 50));
      if (mkInfo()[4]) rows.push(mkRow('dove', 'Dove?', DOVE.map(([x, n]) => `<button class="mk-c ${mk.dove === x ? 'on' : ''}" data-mkdove="${x}" type="button" aria-pressed="${mk.dove === x}">${n}</button>`).join('')));
      rows.push(mkRow('chi', 'Chi se ne occupa?', [['', 'Da decidere'], [me(), 'Ci penso io']].map(([x, n]) => `<button class="mk-c ${mk.chi === x ? 'on' : ''}" data-mkchi="${x || '-'}" type="button">${n}</button>`).join('')));
      if (mk.k !== 'altro') rows.push(testo('Cosa succede? <em>se vuoi</em>', 'Es. gocciola da ieri sera', 140));
      rows.push(mkRow('foto', 'Foto <em>se vuoi</em>', mk.foto ? `<div class="pay-has"><img src="${mk.foto}" alt="Foto del guasto"><b>Foto pronta</b><button class="x-btn" data-mknofoto="1" type="button" aria-label="Togli la foto">${icon('x')}</button></div>` : `<button class="lv-step mk-bar mk-scrivi" data-pickphoto="guasto" type="button"><span>Fai vedere il danno</span><i class="lv-go">${icon('camera')}Foto</i></button>`));
    } else if (mk.k === 'altro') rows.push(testo('Cosa', mk.t === 'evento' ? 'Es. Aperitivo' : 'Es. Puliamo il balcone', 60));
    if (mk.k === 'compleanno') rows.push(testo('Di chi? <em>se vuoi</em>', 'Es. Marta', 30));
    if (mk.k === 'weekend') { const v = venerdi(), v2 = noon(domenica(v), 5); rows.push(mkRow('da', 'Quale weekend', [v, v2].map((x, k) => `<button class="mk-c ${mk.sett === k ? 'on' : ''}" data-mksett="${k}" type="button">${new Date(x).getDate()} – ${new Date(domenica(x)).getDate()} ${MONTHS[new Date(domenica(x)).getMonth()]}</button>`).join(''))); }
    else if (['ospiti', 'evento', 'insieme'].includes(mk.t)) rows.push(mkRow('da', mk.t === 'ospiti' ? 'Quando arrivano' : 'Che giorno', [['Oggi', 0], ['Domani', 1]].map(([x, k]) => `<button class="mk-c ${mk.da === noon(oggi, k) ? 'on' : ''}" data-mkda="${k}" type="button">${x}</button>`).join('')
      + `<label class="mk-c ${alt ? 'on' : ''}">${alt ? cap(ggs(mk.da)) : icon('calendario')}<input type="date" id="mkDa" min="${ymdOf(new Date())}" value="${ymdOf(new Date(mk.da))}" aria-label="Un altro giorno"></label>`));
    if (mk.t === 'evento' || mk.t === 'insieme') {
      const pronti = mkInfo()[3], su = mk.ora && !pronti.includes(mk.ora);
      rows.push(mkRow('ora', 'A che ora <em>se vuoi</em>', pronti.map(x => `<button class="mk-c ${mk.ora === x ? 'on' : ''}" data-mkora="${x}" type="button" ${passata(x) ? 'disabled' : ''}>${x}</button>`).join('')
        + `<label class="mk-c ${su ? 'on' : ''}">${su ? mk.ora : icon('clock')}<input type="time" id="mkOra" value="${mk.ora ? mk.ora.padStart(5, '0') : ''}" aria-label="Un'altra ora"></label>`));
      if (mk.t === 'evento' && !['altro', 'compleanno'].includes(mk.k)) rows.push(testo('Nota <em>se vuoi</em>', 'Es. porto io il dolce', 140));
    } else if (mk.t === 'ospiti') {
      if (mk.k === 'giorni') rows.push(mkRow('notti', 'Fino a quando', mkStep('notti', cap(ggs(mkDate()[1])), mk.notti > 1, mk.notti < 30)));
      rows.push(mkRow('n', 'Quante persone', mkStep('n', mk.n, mk.n > 1, mk.n < 9)), testo('Chi viene? <em>se vuoi</em>', 'Es. Giulia', 30));
    }
    return `${shHero(ic, ...mkTesta(), mkSub(), `data-mk="" aria-label="${t}: cambia scelta"`)}
      <div class="mk-card">${rows.join('')}</div>
      ${n ? shFoot(n[0], esc(n[1]), n[0] === 'alert') : ''}
      <button class="mk-go" data-mkgo="1" type="button" ${mkOk() ? '' : 'disabled'}>${icon('send')}<span>${mk.t === 'cambio' ? (mk.chi ? `Chiedi a ${esc(nick(mk.chi))}` : 'Chiedi a tutti') : { avviso: 'Avvisa tutti', guasto: 'Avvisa tutti', ospiti: 'Avvisa la casa', evento: 'Invita tutti', insieme: 'Chiedi a tutti', voto: 'Fai votare tutti', post: 'Scrivi a tutti' }[mk.t]}</span></button>`;
  }
  const mkOk = () => !(mk.t === 'post' && mk.k === 'perso' && !mk.txt.trim()) && !(mk.t !== 'ospiti' && passata(mk.ora)) && !(mk.k === 'altro' && !mk.txt.trim()) && !mkDoppia() && !(mk.t === 'voto' && votoOpz().length < 2);
  // come: 'su' = dal tasto (da) alla scelta, 'giu' = si torna ai tasti (da = quello di prima), oppure il nome della riga appena cambiata
  function mkPaint(come, da) {
    const box = $('#mk'), metti = () => { box.innerHTML = mkHtml(); mkFreccia(); };
    if (!box || !mk) return;
    if (come === 'su') return passo(box, metti, { da, a: '.mk-hero', intero: true });
    if (come === 'giu') return passo(box, metti, { da: box.querySelector('.mk-hero .lv-drum'), a: `[data-mk="${da}"] .mk-ic` });
    const top0 = sheetTop();
    metti();
    if (!come || !moto()) return;
    scivola(top0);
    box.querySelectorAll(`[data-r="${come}"] :is(${come === 'opz' ? '.mk-c:last-of-type' : '.on'}, b)`).forEach(x => x.animate([{ transform: 'scale(.94)' }, { transform: 'none' }], { duration: 260, easing: MOTO }));
    box.querySelector(mk.t === 'post' ? '.mk-hero b' : '.mk-hero .lv-txt > :last-child').animate([{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: MOTO });
  }
  // la freccia in alto: torna ai tasti, oppure a "Che si fa?" se si arriva da lì
  const mkFreccia = () => { const b = $('#sheet .ps [data-new="back"]'); if (b) b.style.display = mk.k || viaPlus ? '' : 'none'; };
  // chiuso per sbaglio a metà: chi riapre lo stesso foglio entro mezz'ora ritrova quello che stava scrivendo
  const mkBozze = {};
  function mkOpen(t, testo = '') {
    $('#sheet').dataset.locked = '0';
    if (mk && mk.t !== 'cambio') { if (mk.txt.trim() || mk.agg.trim() || mk.foto) mkBozze[mk.t] = mk; else delete mkBozze[mk.t]; }
    const boz = !testo && mkBozze[t];
    mk = { t, k: '', da: noon(Date.now()), sett: 0, n: 1, notti: 3, ora: '', txt: '', opz: [], agg: '', fine: '', chi: '', dove: '', foto: '', nata: Date.now(), io: me() };
    if (boz && boz.io === me() && Date.now() - boz.nata < 30 * 6e4) mk = boz;
    if (t === 'cambio' && testo && MKL.cambio[testo] && !pendingSwap(testo)) mk.k = testo;
    if (t === 'voto' && testo) { // dal suggerimento mentre si scrive in Bacheca: domanda e risposte già pronte
      const [q, o] = pollFrom(testo);
      Object.assign(mk, { k: 'altro', txt: q, opz: o.map(x => [x, true]), fine: 'domani' });
    }
    openSheet(`${newHead(t, { avviso: 'Avviso importante', guasto: 'Si è rotto qualcosa', ospiti: 'Ho ospiti', evento: 'Organizza', insieme: 'Pulizia insieme', voto: 'Sondaggio', post: 'Scrivi a tutti', cambio: 'Cambio turno' }[t], 'data-new="back"')}<div id="mk">${mkHtml()}</div>`);
    mkFreccia();
  }
  const openOspitiSheet = () => mkOpen('ospiti'), openEventSheet = () => mkOpen('evento'), openInsSheet = () => mkOpen('insieme');
  // i valori di partenza del tasto scelto
  function mkParti() {
    const i = mkInfo(), oggi = noon(Date.now());
    Object.assign(mk, { ora: '', chi: '', dove: '' });
    if (mk.t === 'voto') Object.assign(mk, { opz: i[3].map(x => [x, true]), agg: '', fine: i[4] });
    if (mk.t !== 'evento' && mk.t !== 'insieme') return;
    const [, , , , ora, subito] = i, sab = (6 - new Date().getDay() + 7) % 7;
    mk.ora = ora; mk.da = subito ? oggi : noon(oggi, sab);
    if (passata(ora)) mk.da = noon(oggi, subito ? 1 : 7);
  }
  function mkScegli(k, el, testo = '') {
    const prima = mk.k;
    mk.k = k; mk.txt = testo;
    if (k) mkParti();
    mkPaint(k ? 'su' : 'giu', k ? el : prima);
    if (k === 'altro' && !testo) $('#mkTxt').focus({ preventScroll: true });
  }
  function mkVai() {
    if (!mk || !mk.k || !mkOk()) return;
    if (!ready || lim) return waitToast();
    const id = uid(), testo = mk.txt.trim(), base = { author: me(), at: Date.now() }, osp = mk.t === 'ospiti';
    let p;
    if (osp) {
      const [da, fino] = mkDate(), oggi = noon(Date.now()), che = mk.k;
      const chi = testo ? cap(testo) + (mk.n > 1 ? ` (${mk.n} persone)` : '') : mk.n === 1 ? 'Una persona' : `${mk.n} persone`;
      const text = `${chi}, ${OSP[che][2]}${che === 'cena' ? (da === oggi ? ' stasera' : ` ${gg(da)}`) : `${da === oggi ? '' : ` da ${gg(da)}`} fino a ${gg(fino)}`}`.slice(0, 80);
      p = { type: 'ospiti', text, chi, che, quando: da, fino, ...base };
    } else if (mk.t === 'guasto') {
      const titolo = mkTitolo().slice(0, 60);
      p = { type: 'guasto', che: mk.k, titolo, text: `Si è rotto qualcosa: ${titolo.charAt(0).toLowerCase()}${titolo.slice(1)}`, ...(mk.k !== 'altro' && testo ? { nota: testo } : {}), ...(mk.chi ? { markedBy: mk.chi } : {}), ...base };
    } else if (mk.t === 'avviso') p = { type: 'post', avviso: true, pinned: true, text: (mk.k === 'altro' ? cap(testo) : `${mkTitolo()}${testo ? `, ${testo.charAt(0).toLowerCase()}${testo.slice(1)}` : ''}`).slice(0, 200), ...base };
    else if (mk.t === 'post') p = { type: 'post', text: postTesto().slice(0, 500), ...base };
    else if (mk.t === 'cambio') {
      const x = mkInfo()[3];
      p = { type: 'cambio', taskId: x.id, kindLabel: KINDS[x.kind].label, dayLabel: dayLabel(x.t), ...(mk.chi ? { to: mk.chi } : {}), ...(mk.txt ? { nota: mk.txt } : {}), ...base };
    } else if (mk.t === 'voto') {
      const fine = votoFine(mk.fine);
      p = { type: 'sondaggio', domanda: (mkTitolo() || testo).slice(0, 90), opzioni: votoOpz(), ...(fine ? { fine } : {}), ...base };
    } else {
      const nota = mk.t === 'insieme' || ['altro', 'compleanno'].includes(mk.k) ? '' : testo;
      p = { type: mk.t, titolo: mkTitolo().slice(0, 60), quando: conOra(mk.da, mk.ora || (mk.t === 'evento' ? '20:00' : '12:00')), tuttoIlGiorno: !mk.ora, ...(nota ? { nota } : {}), going: { [me()]: true }, ...base };
    }
    const foto = mk.foto, [fatto, tolto] = { avviso: ['Avviso in cima alla Home di tutti', 'Avviso tolto'], guasto: ['Segnato: lo vedono tutti in Home', 'Tolto'], ospiti: ['Ho avvisato la casa', 'Avviso tolto'], evento: ['Invito mandato a tutti', 'Invito tolto'], insieme: ['Chiesto a tutta la casa', 'Richiesta tolta'], voto: ['Sondaggio mandato a tutti', 'Sondaggio tolto'], post: ['Scritto in Bacheca', 'Messaggio tolto'], cambio: [mk.chi ? `Ho chiesto a ${nick(mk.chi)}` : 'Richiesta mandata a tutti', 'Richiesta tolta'] }[mk.t], dove = mk.t === 'voto' || mk.t === 'post' ? 'bacheca' : mk.t === 'cambio' ? screen : 'oggi';
    delete mkBozze[mk.t]; mk = null;
    (foto ? savePhoto(foto, 'casa').then(f => { p.foto = f; }).catch(() => toast('La foto non è partita, il resto sì', 'camera')) : Promise.resolve()).then(() => setPath(`posts/${id}`, p)).then(() => toast(fatto, PLUS[p.type] || 'grafico', 'ok', () => setPath(`posts/${id}`, null).then(() => toast(tolto, 'check')).catch(() => {}))).catch(() => {});
    closeSheet(); if (screen !== dove) go(dove);
  }
  function endOfDay(ms) { const d = new Date(ms); d.setHours(23, 59, 59, 999); return d.getTime(); }
  function goingHtml(p) {
    const going = Object.keys(p.going || {}).filter(u => PEOPLE[u] && p.going[u] === true);
    return going.length
      ? `<span class="going">${going.map(u => av(u, 'av-xs')).join('')}<small>${going.length === IDS.length ? 'Tutta la casa' : going.map(nick).join(', ')}</small></span>`
      : '<span class="going"><small>Ancora nessuno</small></span>';
  }
  // che tipo di evento è, dal titolo: colore ed emoji
  function evtTheme(t) {
    const x = String(t || '').toLowerCase();
    if (/cena|pizza|pranzo|mangi|grigliata|aperitivo|colazione/.test(x)) return ['cena', 'cena'];
    if (/film|cinema|serie|netflix/.test(x)) return ['film', 'film'];
    if (/festa|compleanno|party|capodanno/.test(x)) return ['festa', 'festa'];
    if (/partita|calcio|calcetto|gioco|giochi/.test(x)) return ['gioco', 'palla'];
    if (/gita|viaggio/.test(x)) return ['altro', 'mappa'];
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
            <button class="ev-b ${mine === true ? 'on' : ''}" data-rsvp="${p.id}" data-v="si" type="button" aria-pressed="${mine === true}">${mine === true ? icon('check') : ''}<span>Ci sono</span></button>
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
  const evLive = p => !!p && (p.type === 'guasto' ? guaOpen(p) : p.type === 'evento' ? endOfDay(p.quando) >= Date.now() : insOpen(p));
  const evInner = id => { const p = { id, ...state.posts[id] }; return `<div class="evs" data-id="${id}">${p.type === 'guasto' ? guaCard(p) : p.type === 'evento' ? evCard(p, true) : insCard(p, true)}${p.author === me() ? `<button class="btn-text ev-del" data-del="${id}" type="button">${icon('trash')}Elimina</button>` : ''}</div>`; };
  function openEvSheet(id) {
    const p = (state.posts || {})[id];
    if (!evLive(p)) return render();
    $('#sheet').dataset.locked = '0';
    viaPlus = false;
    openSheet(`${p.type === 'guasto' ? newHead('guasto', 'Si è rotto') : p.type === 'evento' ? newHead('evento', 'Evento') : newHead('insieme', 'Facciamolo insieme')}${evInner(id)}`);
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
    // app rimasta aperta da domenica a lunedì: si passa da soli alla settimana nuova
    if (weekNow !== weekOf(todayUtc())) { if (weekShown === weekNow) { weekShown = weekOf(todayUtc()); daySel = null; } weekNow = weekOf(todayUtc()); }
    const w = weekShown;
    const today = todayUtc();
    const id = me();
    const curW = weekOf(today);
    const mon = mondayOf(w);
    const weekName = w === curW ? 'Questa settimana' : w === curW + 1 ? 'Settimana prossima' : w === curW - 1 ? 'Settimana scorsa' : `Settimana del ${dnum(mon)} ${MONTHS_LONG[new Date(mon).getUTCMonth()].slice(0, 3)}`;
    const days = Array.from({ length: 7 }, (_, i) => mon + i * DAY);
    let sel = daySel;
    // nelle altre settimane si apre il tuo primo turno, altrimenti il primo giorno in cui si pulisce
    if (sel == null || sel < mon || sel > mon + 6 * DAY) sel = w === curW ? today : days.find(t => tasksOn(t).some(x => x.who === id)) || days.find(t => tasksOn(t).length) || mon;
    // anche chi è uscito di casa, se in questa settimana aveva dei turni
    const people = [id, ...IDS.filter(p => p !== id)];
    days.forEach(t => tasksOn(t).forEach(x => { if (PEOPLE[x.who] && !people.includes(x.who)) people.push(x.who); }));
    const myTs = days.flatMap(t => tasksOn(t).filter(x => x.who === id && (state.done[x.id] || !isAway(id, t))));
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
      const late = !done && !aw && t < today && t >= LAUNCH;
      const asked = !done && t >= today && ts.some(y => pendingSwap(y.id)), swapped = asked || ts.some(y => y.orig !== y.who);
      return `<button style="--d:${i}" class="g-cell p-${p} k-${x.kind}${aw} ${done ? 'is-done' : ''} ${late ? 'is-late' : ''} ${t === sel ? 'is-sel' : ''} ${t === today ? 'is-today' : ''}" data-sel="${t}" type="button" tabindex="-1" aria-label="${nick(p)}, ${DOW_LONG[i]}: ${ts.map(y => KINDS[y.kind].label).join(' e ')}${done ? ', fatto' : late ? ', non ancora fatto' : ''}${asked ? ', cerca un cambio' : ''}">${ts.length > 1 ? `<span class="g-two">${ts.slice(0, 2).map(y => icon(state.done[y.id] ? 'check' : KINDS[y.kind].icon)).join('')}</span>` : icon(done ? 'check' : KINDS[x.kind].icon)}${swapped ? `<em class="${asked ? 'is-ask' : ''}" aria-hidden="true">${icon('swap')}</em>` : ''}${late ? '<u class="g-late" aria-hidden="true">!</u>' : ''}</button>`;
    }).join('')}`).join('');

    // il giorno scelto, con i tasti
    const st = tasksOn(sel);
    const si = dowOf(sel);
    const newSel = sel !== lastTsel; lastTsel = sel;
    const nx = nextTaskFor(id);
    return `<div class="screen turni">
      ${pageHead('turni', 'Turni', myWeek, `${nx ? `<p class="tn-next">Il tuo prossimo: <b>${nx.tasks.map(x => KINDS[x.kind].label).join(' + ')}, ${nx.inDays === 0 ? 'oggi' : nx.inDays === 1 ? 'domani' : `${DOW_LONG[dowOf(nx.t)]} ${dnum(nx.t)}`}</b></p>` : ''}<div class="week-pill">
          <button class="round-btn" data-week="-1" type="button" aria-label="Settimana prima" ${w <= weekMin() ? 'disabled' : ''}>${icon('left')}</button>
          <button class="wp-lbl" data-week="0" type="button" aria-label="Torna a questa settimana"><b>${weekName}</b><span>${weekRange(w)}</span></button>
          <button class="round-btn" data-week="1" type="button" aria-label="Settimana dopo">${icon('right')}</button>
        </div>${w !== curW ? `<button class="tw-today" data-week="0" type="button">${icon('left')}Torna a questa settimana</button>` : ''}`)}
      ${lim ? netNote(`Turni aggiornati ${copyWhen()}. Per segnare “Fatto” serve la rete.`) : ''}
      <div class="grid" style="grid-template-rows:repeat(${people.length + 1},auto)" role="group" aria-label="Turni della settimana">${head}${rows}</div>
      <div class="g-legend" aria-hidden="true">${Object.entries(KINDS).filter(([k, v]) => !v.off || days.some(t => tasksOn(t).some(x => x.kind === k))).map(([, k]) => `<span>${icon(k.icon)}${k.label}</span>`).join('')}${rows.includes('g-late') ? '<span class="lg-late"><u>!</u>Non fatto</span>' : ''}${rows.includes('is-ask') ? `<span class="lg-ask"><em>${icon('swap')}</em>Cerca un cambio</span>` : ''}${/<em class=""/.test(rows) ? `<span class="lg-swap"><em>${icon('swap')}</em>Scambiato</span>` : ''}${rows.includes('is-away') ? '<span class="lg-away"><i></i>Fuori casa</span>' : ''}</div>
      <section class="tsel ${sel === today ? 'is-oggi' : ''} ${newSel ? 'is-new' : ''}" aria-live="polite">
        <header class="tsel-head"><small>${sel === today ? 'Oggi' : sel === today + DAY ? 'Domani' : sel === today - DAY ? 'Ieri' : sel < today ? 'Giorno passato' : 'Giorno scelto'}</small><b>${cap(DOW_LONG[si])} ${dnum(sel)} ${MONTHS_LONG[new Date(sel).getUTCMonth()]}</b></header>
        ${st.length ? st.map(x => taskHtml(x)).join('') : `<p class="tsel-free">${icon('divano')}Nessun turno: giorno libero</p>`}
      </section>
      ${faccendeHtml()}
      <div class="tn-grp">${lim ? '' : `<button class="tw-manage tn-swap" data-new="cambio" type="button">${icon('swap')}Chiedi un cambio${icon('right')}</button>${awayRow()}`}<details class="legend-box">
        <summary>${icon('lampadina')}Come funziona</summary>
        <div class="legend">
          ${Object.values(KINDS).filter(k => !k.off).map(k => `<div class="rule">${icon(k.icon)}<p><b>${k.label}</b>${k.help}</p></div>`).join('')}
          <div class="rule">${icon('check')}<p><b>Fatto</b>Quando hai pulito premi “Fatto”. Solo chi l'ha segnato può toglierlo.</p></div>
          <div class="rule">${icon('swap')}<p><b>Cambi turno</b>Tocca “Chiedi un cambio” e scegli il turno: chi lo prende preme “Lo faccio io”.</p></div>
          <div class="rule">${icon('alert')}<p><b>Bagno saltato</b>Chi salta il bagno fa la scopa del giovedì.</p></div>
        </div>
      </details>
      ${isManager(me()) ? `<button class="tw-manage" data-menu="gestione" type="button">${icon('calendario')}Gestisci i turni${icon('right')}</button>` : ''}</div>
    </div>`;
  }

  // scorrendo di lato in Turni si cambia settimana
  (() => {
    let x0 = null, y0 = 0;
    document.addEventListener('touchstart', e => {
      if (screen !== 'turni' || !$('#sheet').hidden || e.target.closest('.nav, input, textarea')) { x0 = null; return; }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    }, { passive: true });
    document.addEventListener('touchend', e => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) < 70 || Math.abs(dy) > 50) return;
      const nw = Math.max(weekMin(), weekShown + (dx < 0 ? 1 : -1));
      if (nw === weekShown) return;
      weekShown = nw;
      daySel = null;
      vaiY = 0;
      render(); fermaY();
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
    const txt = `<span class="miss-body"><b>${esc(m.item)}${plus ? `<span class="plus1">+${plus}</span>` : ''}</b><small>${nick(m.author)} · ${ago(m.at)}</small></span>`;
    // in lista: si tocca la riga e la cosa è presa
    return `<div class="miss" data-riga="${m.id}" style="--c:${colCosa(m.item)};--gi:${caso(m.id) % 13 - 6}deg">
      <button class="miss-tap" data-solve="${m.id}" type="button" aria-label="Segna preso: ${esc(m.item)}"><span class="miss-box" aria-hidden="true">${icon('check')}</span><span class="miss-ic">${icon(iconFor(m.item))}</span>${txt}</button>
      ${m.author === me() ? `<button class="del" data-delmiss="${m.id}" type="button" aria-label="Togli ${esc(m.item)}">${icon('trash')}</button>` : ''}
    </div>`;
  }
  // quello che ho appena preso: se voglio, ci metto il prezzo
  const tookList = () => justTook.map(id => ({ id, ...(state.posts || {})[id] })).filter(p => p.item && p.solvedBy === me());
  function tookHtml() {
    const l = tookList();
    return l.length ? `<section class="took"><span class="now-t"><b>${l.length === 1 ? 'Preso!' : `Prese ${l.length} cose!`} Dividi la spesa?</b><small>${l.map(p => esc(p.item)).join(', ')}</small></span><button class="now-act" data-pay="took" type="button">Metti il prezzo</button><button class="x-btn live-x" data-tookx="1" type="button" aria-label="No, grazie">${icon('x')}</button></section>` : '';
  }
  function takeItems(ids, da) {
    ids = ids.filter(id => (state.posts || {})[id] && !state.posts[id].solvedBy);
    if (!ids.length) return render();
    const names = ids.map(id => state.posts[id].item), finita = openMisses().every(p => ids.includes(p.id)), q = da && riqDi(da);
    justTook = [...new Set([...justTook, ...ids])];
    if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) {}
    if (q && ready && !lim) { coriandoli(q, finita ? 0 : 8); if (finita) setTimeout(() => colpo(null, 'Lista finita!', 'cart', 26), 250); }
    ids.forEach(id => setPath(`posts/${id}/solvedBy`, me()).then(() => setPath(`posts/${id}/solvedAt`, Date.now())).catch(() => { justTook = justTook.filter(x => x !== id); render(); }));
    toast(names.length === 1 ? `Preso: ${names[0].toLowerCase()}` : `Prese ${names.length} cose`, 'check', 'ok', () => {
      justTook = justTook.filter(x => !ids.includes(x));
      ids.forEach(id => setPath(`posts/${id}/solvedAt`, null).then(() => setPath(`posts/${id}/solvedBy`, null)).catch(() => {}));
      toast('Di nuovo da comprare', 'cart');
    });
  }
  // chi ha comprato cosa: le spese con il prezzo e le cose prese dalla lista senza prezzo, insieme.
  // Una cosa già dentro una spesa non si conta due volte.
  function buys() {
    const prese = posts().filter(p => p.type === 'manca' && p.item && p.solvedBy).map(p => ({ ...p, when: p.solvedAt || p.at })), usate = new Set();
    const out = Object.entries(state.pays || {}).map(([pid, x]) => ({ pid, ...x })).filter(x => x.amount > 0 && x.type !== 'pari' && x.type !== 'quota').map(x => {
      if (x.type === 'saldo') return { k: 'saldo', who: x.from, at: x.at, x, items: [] };
      if (/^(bol|fis)_/.test(x.pid)) return { k: 'bolletta', who: x.by, at: x.at, x, items: [], eur: x.amount };
      const scritte = String(x.what || 'Spesa').split(',').map(y => y.trim()).filter(Boolean), cose = Object.values(x.cose || {});
      const sue = prese.filter(p => !usate.has(p.id) && p.solvedBy === x.by && (cose.length ? cose.includes(p.id) : Math.abs(p.when - x.at) < DAY && scritte.some(y => y.length > 1 && p.item.toLowerCase().startsWith(y.toLowerCase()))));
      sue.forEach(p => usate.add(p.id));
      // quello che ha scritto a mano, oltre alle cose della lista (l'ultima può essere tagliata a 40 lettere)
      const altre = scritte.filter(y => !sue.some(p => p.item.toLowerCase().startsWith(y.toLowerCase())));
      return { k: 'spesa', who: x.by, at: x.at, x, items: [...sue.map(p => p.item), ...(cose.length && sue.length && x.what && x.what.length >= 40 ? altre.slice(0, -1) : altre)], eur: x.amount };
    });
    prese.filter(p => !usate.has(p.id)).forEach(p => out.push({ k: 'presa', who: p.solvedBy, at: p.when, items: [p.item], post: p }));
    return out.filter(b => PEOPLE[b.who]).sort((a, b) => b.at - a.at);
  }
  const nCose = n => `${n} ${n === 1 ? 'cosa' : 'cose'}`;
  // per persona: quante cose e quanti soldi, chi ha preso di più in cima
  function byWho(list) {
    const m = {};
    list.filter(b => b.k !== 'saldo').forEach(b => { const o = m[b.who] = m[b.who] || { who: b.who, items: [], eur: 0 }; o.items.push(...b.items.map(i => ({ i, b }))); o.eur += b.eur || 0; });
    return Object.values(m).sort((a, b) => b.items.length - a.items.length || b.eur - a.eur);
  }
  const chiE = p => p === me() ? 'Tu' : esc(nick(p));
  // in fondo alla Lista: cosa si è comprato nell'ultimo mese, chi e quando (senza prezzi: quelli sono nei Conti)
  let recAll = false;
  const giorniFa = at => { const n = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / DAY); return n <= 0 ? 'oggi' : n === 1 ? 'ieri' : `${n} giorni fa`; };
  function spessoHtml() {
    const c = {}, gia = openMisses().map(m => m.item.toLowerCase());
    buys().filter(b => (b.k === 'spesa' || b.k === 'presa') && Date.now() - b.at < 120 * DAY && !amiciDi(b.x).length && (!b.x || b.x.type === 'spesa')).forEach(b => new Set(b.items.map(i => i.trim())).forEach(i => {
      const k = i.toLowerCase();
      if (k.length < 3 || k.length > 24 || /^(spesa|cena)\b/.test(k)) return;
      const o = c[k] = c[k] || { i: cap(i), n: 0, g: [] }, g = new Date(b.at).setHours(0, 0, 0, 0); o.n++; if (!o.g.includes(g)) o.g.push(g); // la lista parte dalle ultime: resta il nome scritto più di recente
    }));
    // presa almeno tre volte in giorni diversi: so ogni quanto la prendete, e quando è quasi ora sale in cima
    Object.values(c).forEach(x => { const n = x.g.length, ogni = n > 2 ? (x.g[0] - x.g[n - 1]) / (n - 1) / DAY : 0, da = (Date.now() - x.g[0]) / DAY; x.fin = ogni >= 4 && da >= ogni * .85 && da < ogni * 3 ? da / ogni : 0; });
    const l = Object.entries(c).filter(([k, x]) => x.n > 1 && !gia.includes(k)).map(([, x]) => x).sort((a, b) => b.fin - a.fin || b.n - a.n).slice(0, 6);
    return l.length ? `<section class="blk"><div class="blk-h"><h2>Le prendete spesso</h2><small>Tocca e va in lista</small></div><div class="conti sf">
      <div class="sf-l">${l.map(x => `<button class="sf-b ${x.fin ? 'sf-f' : ''}" data-miss="${esc(x.i)}" type="button">${icon(iconFor(x.i))}<span>${esc(x.i)}${x.fin ? `<small>L'ultima ${giorniFa(x.g[0])}</small>` : ''}</span>${x.fin ? '<em>Sta per finire?</em>' : ''}</button>`).join('')}</div></div></section>` : '';
  }
  function recentiHtml() {
    const l = buys().filter(b => (b.k === 'spesa' || b.k === 'presa') && Date.now() - b.at < 30 * DAY && !amiciDi(b.x).length && !(b.items.length === 1 && /^cena$/i.test(b.items[0])));
    const pag = l.filter(b => b.x), caro = pag.length > 2 ? pag.reduce((a, b) => b.x.amount > a.x.amount ? b : a) : null;
    return `<section class="blk"><div class="blk-h"><h2>Comprato da poco</h2>${lim ? '' : `<button class="bl-add" data-spadd="preso" type="button">${icon('plus')}Ho comprato</button>`}</div><div class="conti rec">
      ${l.length ? '' : '<p class="blk-no">Qui vedi cosa avete preso nell\'ultimo mese</p>'}${(recAll ? l : l.slice(0, 5)).map((b, n) => {
        const i = b.items.join(', '), p = b.post, mia = p && (p.solvedBy === me() || p.markedBy === me());
        return `<div class="rec-r" style="--k:${[-1, 1.3, -.6, 1, -1.4][n % 5]}"><span class="rec-a">${av(b.who)}${iconFor(b.items[0]) === 'busta' ? '' : `<i>${icon(iconFor(b.items[0]))}</i>`}</span><span class="now-t"><b>${esc(i)}</b><small>${b.who === me() ? 'Tu' : esc(nick(b.who))}, ${giorniFa(b.at)}</small>${b === caro ? '<em class="rec-s">La più cara</em>' : giorniFa(b.at) === 'oggi' ? '<em class="rec-s is-oggi">Appena presa</em>' : ''}</span>${mia ? `<button class="rec-x" data-unsolve="${p.id}" type="button" aria-label="${esc(i)}: rimetti in lista">Rimetti</button>` : ''}${b.x ? `<span class="rec-p">${euro(b.x.amount)}</span>` : mia ? '' : '<small class="rec-n">Senza prezzo</small>'}</div>`;
      }).join('')}
      ${l.length > 5 ? `<button class="btn-text st-all" data-recall="1" type="button" aria-expanded="${recAll}">${recAll ? 'Mostra meno' : `Vedi tutte (${l.length})`}</button>` : ''}</div></section>`;
  }
  // quanto si è speso in casa in un mese, e quanto toccava a me (come nello storico: niente rimborsi né favori a una persona sola)
  function meseConti(y, m) {
    const da = new Date(y, m, 1).getTime(), a = new Date(y, m + 1, 1).getTime(), l = buys().filter(b => b.x && !(amiciDi(b.x).length && traDi(b.x).length === 1) && b.k !== 'saldo' && b.x.type !== 'per' && b.at >= da && b.at < a);
    return { nome: MONTHS_LONG[new Date(y, m, 1).getMonth()], tot: l.reduce((t, b) => t + b.eur, 0), mia: l.reduce((t, b) => t + quotaDi(b.x, me()), 0), chi: l.reduce((o, b) => { o[b.x.by] = (o[b.x.by] || 0) + b.eur; return o; }, {}) };
  }
  // il mese in corso; nei primi sette giorni quello appena finito, confrontato con quello prima
  // le cose della casa stanno chiuse in una riga: si legge il succo, si tocca per il resto
  const coOpen = new Set();
  const piega = (k, ic, t, sub, val, body, cls = '', da = false) => { const on = coOpen.has(k) || (da && !coOpen.size); return `<div class="pg ${cls}" id="${k}"><button class="bl-top" data-coap="${k}" type="button" aria-expanded="${on}"><span class="bl-ic">${icon(ic)}</span><span class="now-t"><b>${t}</b><small>${sub}</small></span>${val ? `<span class="by-n"><b>${val}</b></span>` : ''}<span class="bl-ch">${icon('right')}</span></button>${on ? `<div class="pg-b">${body}</div>` : ''}</div>`; };
  function meseHtml() {
    const d = new Date(), y = d.getFullYear(), m = d.getMonth(), scorso = meseConti(y, m - 1), chiuso = d.getDate() <= 7 && scorso.tot > 0;
    const x = chiuso ? scorso : meseConti(y, m), prima = chiuso ? meseConti(y, m - 2) : scorso, diff = Math.round(x.tot - prima.tot);
    if (!x.tot && !prima.tot) return '';
    return piega('mese', 'calendario', chiuso ? `Com'è andato ${x.nome}` : cap(x.nome), chiuso ? 'Spesi in casa' : 'Spesi in casa fin qui', euro(x.tot), `
      <button class="ms-b" data-storico="1" type="button"><span><small>Spesi in casa</small><b>${euro(x.tot)}</b></span><span><small>La tua parte</small><b>${euro(x.mia)}</b></span></button>
      ${prima.tot ? `<p class="ms-p">${chiuso ? (Math.abs(diff) < 100 ? `Più o meno come ${prima.nome}` : `${euro(Math.abs(diff))} in ${diff > 0 ? 'più' : 'meno'} di ${prima.nome}`) : `In tutto ${prima.nome}: ${euro(prima.tot)}, la tua parte ${euro(prima.mia)}`}</p>` : ''}
      ${x.tot ? `<button class="ms-go" data-mesefoto="${chiuso ? 'scorso' : 'ora'}" type="button">${icon('send')}<span>Manda il riepilogo</span></button>` : ''}`);
  }
  // quanto devo e quanto mi devono, in tutto
  function sumConti() {
    const v = Object.values(balances()).filter(x => Math.abs(x) >= 1);
    return { devi: v.filter(x => x < 0).reduce((a, x) => a - x, 0), avere: v.filter(x => x > 0).reduce((a, x) => a + x, 0) };
  }
  // il tasto della Spesa: prima chiede cosa è successo
  // l'ho comprato: quali cose della lista, poi il prezzo se voglio
  function openBought() {
    const open = openMisses();
    if (!open.length) return openPaySheet();
    $('#sheet').dataset.locked = '0';
    openSheet(`${foglio('comprato', 'Cosa hai comprato?')}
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
    const head = pageHead('spesa', spTab === 'conti' ? 'Conti' : 'Spesa', '', `<div class="sp-tabs" role="tablist">${tab('lista', 'cart', 'Lista', open.length ? `${open.length} da comprare` : 'Non manca nulla')}${tab('conti', 'grafico', 'Conti', sum.avere - sum.devi >= 1 ? `+${euro(sum.avere - sum.devi)}` : sum.devi - sum.avere >= 1 ? `−${euro(sum.devi - sum.avere)}` : 'Siete pari')}</div>`);
    if (spTab === 'conti') return `<div class="screen spesa">${head}${contiHtml()}</div>`;
    return `<div class="screen spesa">
      ${head}
      ${liveHtml()}
      ${open.length ? `<div class="notepad"><h2 class="notepad-title">Da comprare${open.length > 1 ? `<button class="np-all" data-solve="*" type="button">${icon('check')}Ho preso tutto</button>` : ''}</h2>${open.map(missHtml).join('')}</div>` : `<div class="card empty">${icon('check', 'ic-xl')}<p>Non manca niente. Siete degli adulti responsabili.</p></div>`}
      ${tookHtml()}
      ${liveSuper().some(p => p.author === me()) ? '' : `<button class="sp-super" data-super="1" type="button">${icon('cart')}Sono al supermercato</button>`}
      ${spessoHtml()}
      ${recentiHtml()}
    </div>`;
  }

  // un movimento: chi, cosa, quanto e, se c'è, lo scontrino
  // quanto sposta i miei conti: più = mi devono o mi sono arrivati, meno = devo; null = non mi riguarda
  function miaParte(x) {
    if (x.type === 'saldo') return x.to === me() ? x.amount : -x.amount;
    if (x.type === 'per') return x.by === me() ? x.amount : x.for === me() ? -x.amount : null;
    const q = quotaDi(x, me());
    return x.by === me() ? (x.amount - q >= 1 ? x.amount - q : null) : q ? -q : null;
  }
  const segno = v => `${v > 0 ? '+' : '−'}${euro(Math.abs(v))}`;
  function buyRow(b) {
    const x = b.x, d = new Date(b.at), g = `${d.getDate()} ${MONTHS[d.getMonth()]}`, att = inAttesa(x), saldo = b.k === 'saldo';
    // un pagamento confermato non si toglie più: vale per tutti e due
    const mio = x && (x.by === me() || x.addedBy === me()) && !x.ok;
    const t = saldo ? (x.from === me() ? `Hai dato i soldi a ${esc(nick(x.to))}` : `${esc(nick(x.from))} ti ha dato i soldi`) : b.k === 'bolletta' ? esc(x.what || 'Bolletta') : b.items.map(esc).join(', ');
    const s = saldo ? (att ? 'Da confermare' : 'Rimborso') : `${b.who === me() ? 'Hai' : `${esc(nick(b.who))} ha`} ${b.k === 'bolletta' ? 'pagato' : 'comprato'}${b.items.length > 1 ? ` ${b.items.length} cose` : ''}${x && x.type === 'per' ? ` per ${x.for === me() ? 'te' : esc(nick(x.for))}` : ''}${x && b.k === 'spesa' && x.type === 'spesa' && traDi(x).length < IDS.length && !(traDi(x).length === 1 && amiciDi(x).length) ? (traDi(x).length === 1 ? ` per ${traDi(x)[0] === me() ? 'te' : esc(nick(traDi(x)[0]))}` : `, divisa in ${traDi(x).length}`) : ''}${conAmici(x)}${x && x.quote ? ', cifre diverse' : ''}`;
    const v = x ? miaParte(x) : null, col = att ? 'mv-att' : v === null || (saldo && v < 0) ? '' : v > 0 ? 'mv-si' : 'mv-no';
    return `<div class="st-row k-${b.k}">${av(b.who)}
      <span class="now-t"><small>${s} · ${g}</small><b>${t}</b></span>
      ${x && x.foto ? `<button class="st-ph" data-scontrino="${esc(x.foto)}" type="button" aria-label="Guarda lo scontrino">${icon('doc')}</button>` : ''}${x ? `<span class="st-m"><b class="st-eur ${col}">${v === null ? euro(x.amount) : segno(v)}</b>${saldo ? (att ? '<small>in attesa</small>' : '') : v === null ? `<small>${amiciDi(x).length && x.by === me() ? 'la tua parte' : 'non ti riguarda'}</small>` : Math.round(Math.abs(v)) !== x.amount ? `<small>su ${euro(x.amount)}</small>` : ''}</span>` : '<small class="st-no">senza prezzo</small>'}${mio && x.type === 'spesa' && !x.pid.startsWith('bol_') ? `<button class="link-del pay-ed" data-payedit="${x.pid}" type="button" aria-label="Correggi: ${t}">${icon('matita')}</button>` : mio ? `<button class="link-del" data-delpay="${x.pid}" type="button" aria-label="Togli">${icon('x')}</button>` : ''}</div>`;
  }
  // l'icona di una spesa, sull'angolo della letterina di chi ha pagato
  const SP_IC = [[/pizz|sushi|cen[ae]\b|pranz|ristor|kebab|burger/, 'cena'], [/deters|puli|spugn|candegg/, 'spugna'], [/sapon/, 'sapone'], [/carta/, 'carta'], [/caff/, 'caffe'], [/luce|elettr/, 'lampadina'], [/gas|riscald/, 'fiamma'], [/acqua/, 'goccia'], [/internet|fibra|wi-?fi/, 'wifi'], [/affitt/, 'casa'], [/treno|tram|taxi|bigliett/, 'tram'], [/film|cinema|netflix/, 'film']];
  const spIc = b => b.k === 'saldo' ? 'euro' : (SP_IC.find(([re]) => re.test([b.x.what, ...b.items].join(' ').toLowerCase())) || [0, b.k === 'bolletta' ? 'doc' : 'cart'])[1];
  // un movimento: cosa, chi e quando, e a destra quanto tocca a me detto a parole
  function movRow(b) {
    const x = b.x, att = inAttesa(x), saldo = b.k === 'saldo', v = miaParte(x), tra = traDi(x), n = amiciDi(x).length;
    const mio = (x.by === me() || x.addedBy === me()) && !x.ok, t = saldo ? (x.from === me() ? `Soldi a ${esc(nick(x.to))}` : 'Ti ha dato i soldi') : b.k === 'bolletta' ? esc(x.what || 'Bolletta') : b.items.map(esc).join(', ');
    const per = saldo ? '' : x.type === 'per' ? `per ${x.for === me() ? 'te' : esc(nick(x.for))}` : n ? conAmici(x).slice(2) : tra.length === 1 ? `per ${tra[0] === me() ? 'te' : esc(nick(tra[0]))}` : `in ${tra.length}`;
    const [c, l, q] = saldo ? [att ? '' : 'm-si', att ? 'Da confermare' : x.from === me() ? 'Dati' : 'Ricevuti', x.amount] : v === null ? ['', n && x.by === me() ? 'La tua parte' : 'Non ti riguarda', null] : v > 0 ? ['m-si', 'Ti tornano', v] : ['m-no', 'La tua parte', -v];
    const ed = mio && x.type === 'spesa' && !x.pid.startsWith('bol_') ? `<button class="mv-ed" data-payedit="${x.pid}" type="button" aria-label="Correggi: ${t}">${icon('matita')}</button>` : mio && !att ? `<button class="mv-ed" data-delpay="${x.pid}" type="button" aria-label="Togli: ${t}">${icon('x')}</button>` : '';
    return `<div class="mv"><span class="mv-av">${av(b.who)}<i>${icon(spIc(b))}</i></span>
      <span class="mv-t"><b>${t}</b><small>${[`${chiE(b.who)}, ${giorniFa(b.at)}`, !saldo && x.type === 'spesa' && (n || tra.length < IDS.length) && Math.round(Math.abs(v || 0)) !== x.amount ? per : '', x.quote ? 'cifre diverse' : ''].filter(Boolean).join(' · ')}</small>${x.foto ? `<button class="mv-ph" data-scontrino="${esc(x.foto)}" type="button">${icon('doc')}Scontrino</button>` : ''}</span>
      <span class="mv-m ${c}">${q === null ? '' : `<b>${saldo ? '' : v > 0 ? '+' : '−'}${euro(q)}</b>`}<small>${saldo || q === null ? l : Math.round(q) === x.amount ? per : `su ${euro(x.amount)}`}</small></span>${ed}</div>`;
  }
  function contiHtml() {
    const att = attese(), rows = Object.entries(balances()).filter(([p, v]) => Math.abs(v) >= 1 && !att.some(x => x.from === p || x.to === p)).sort((a, b) => a[1] - b[1]);
    const recent = buys().filter(vedo).filter(b => b.x).slice(0, 3);
    const sum = sumConti(), casa = [bolletteHtml(), fisseHtml(), meseHtml()].join('');
    return `<div class="co-sum">
      <span class="${sum.devi ? 'co-no' : ''}"><small>Devi</small><b>${euro(sum.devi)}</b></span>
      <span class="${sum.avere ? 'co-si' : ''}"><small>Ti devono</small><b>${euro(sum.avere)}</b></span></div>
    <section class="sal">
      ${rows.length || att.length ? '' : `<p class="conti-ok">${icon('check')}Siete pari</p>`}
      ${att.map(x => x.to === me()
        ? `<div class="sal-r is-att">${av(x.from)}<span class="sal-t"><small>${esc(nick(x.from))} dice di averti dato</small><b>${euro(x.amount)}</b></span>
          <span class="att-b"><button class="act act-si" data-payok="${x.pid}" type="button"><span>Sì, arrivati</span></button><button class="act act-nn" data-payno="${x.pid}" type="button"><span>No</span></button></span></div>`
        : `<div class="sal-r is-att">${av(x.to)}<span class="sal-t"><small>Aspetti che ${esc(nick(x.to))} confermi</small><b>${euro(x.amount)}</b></span>
          <button class="act act-nn" data-delpay="${x.pid}" type="button"><span>Annulla</span></button></div>`).join('')}
      ${rows.map(([p, v]) => `<div class="sal-r ${v > 0 ? 'is-plus' : 'is-minus'}">
          <button class="sal-o" data-contocon="${p}" type="button" aria-label="${v > 0 ? `${esc(nick(p))} ti deve ${euro(v)}` : `Devi ${euro(-v)} a ${esc(nick(p))}`}: guarda da dove viene">${av(p)}<span class="sal-t"><small>${v > 0 ? `${esc(nick(p))} ti deve` : `Devi a ${esc(nick(p))}`}${icon('right')}</small><b>${euro(Math.abs(v))}</b>${(contoCon(p).rich || { x: {} }).x.to === me() ? '<em>Chiede di pareggiare</em>' : ''}</span></button>
          <button class="act" data-settle="${p}" type="button"><span>${v > 0 ? 'Mi ha pagato' : 'Ho pagato'}</span></button>
        </div>`).join('')}
    </section>
    ${recent.length ? `<section class="blk"><div class="blk-h"><h2>Movimenti</h2><button class="blk-go" data-storico="1" type="button">Vedi tutti${icon('right')}</button></div><div class="conti mvs">${recent.map(movRow).join('')}</div></section>` : ''}
    ${casa ? `<section class="blk"><div class="blk-h"><h2>La casa</h2></div><div class="conti pgs">${casa}</div></section>` : ''}${!recent.length && buys().some(vedo) ? `<button class="btn-text st-all" data-storico="1" type="button">Tutti gli acquisti${icon('right')}</button>` : ''}`;
  }
  // promemoria di un debito: uno ogni tre giorni al massimo
  const soldiNudge = (da, a) => Object.values(state.nudges || {}).filter(n => n && n.soldi > 0 && n.by === da && n.to === a && Date.now() - n.at < 3 * DAY).sort((x, y) => y.at - x.at)[0];
  // pareggiare: si scalano le spese di uno con quelle dell'altro e resta solo la differenza, se l'altro è d'accordo.
  // il conto è già la differenza: l'accordo (type 'pari', non sposta soldi) chiude la lista vecchia in una riga sola
  function contoCon(p) {
    const io = me(), tutti = Object.entries(state.pays || {}).map(([pid, x]) => ({ pid, x }));
    const l = tutti.map(m => ({ ...m, v: effetto(m.x, p) })).filter(m => m.v).sort((a, b) => a.x.at - b.x.at);
    // si parte dall'ultima volta che eravate pari
    let c = 0, da = 0; l.forEach((m, i) => { c += m.v; if (Math.abs(c) < 1) da = i + 1; });
    const inizio = da ? l[da - 1].x.at : 0, acc = tutti.filter(({ x }) => x.type === 'pari' && x.at > inizio && ((x.from === io && x.to === p) || (x.from === p && x.to === io)));
    const ok = Math.max(0, ...acc.map(({ x }) => x.ok || 0)), vivi = l.slice(da), prima = ok ? vivi.filter(m => m.x.at <= ok).reduce((a, m) => a + m.v, 0) : 0, nuovi = ok ? vivi.filter(m => m.x.at > ok) : vivi;
    const voci = [...nuovi.map(m => m.v), prima], su = voci.reduce((a, v) => a + Math.max(0, v), 0), giu = voci.reduce((a, v) => a + Math.max(0, -v), 0);
    const si = su >= 1 && giu >= 1 && su - giu !== 0 && Math.abs(su - giu) >= 1;
    return { v: c, vis: nuovi.reverse(), prima, ok, su, giu, si, rich: si ? acc.filter(({ x }) => !x.ok).sort((a, b) => b.x.at - a.x.at)[0] : null };
  }
  const resta = (v, n) => v > 0 ? `${n} ti deve ${euro(v)}` : `Devi ${euro(-v)} a ${n}`;
  const nomiDi = (k, segnoV) => { const l = k.vis.filter(m => m.v * segnoV > 0).map(m => m.x.type === 'saldo' ? 'Rimborso' : m.x.what || 'Spesa'); if (k.prima * segnoV > 0) l.push('Quello che restava prima'); return `${l.slice(0, 2).join(', ')}${l.length > 2 ? ` e altre ${l.length - 2}` : ''}`; };
  function pariHtml(p, k = contoCon(p)) {
    const n = esc(nick(p));
    return `<div class="pr"><div class="pr-r">${av(me())}<span class="now-t"><small>Hai pagato per ${n}</small><b>${esc(nomiDi(k, 1))}</b></span><b class="st-eur mv-si">${euro(k.su)}</b></div>
      <div class="pr-r">${av(p)}<span class="now-t"><small>${n} ha pagato per te</small><b>${esc(nomiDi(k, -1))}</b></span><b class="st-eur mv-no">${euro(k.giu)}</b></div>
      <div class="pr-r pr-t"><span class="now-t"><small>Resta solo la differenza</small><b class="${k.v > 0 ? 'mv-si' : 'mv-no'}">${resta(k.v, n)}</b></span></div></div>`;
  }
  // chi: le persone con cui si può pareggiare (una, o più dopo una spesa per tutti)
  function openPareggia(chi, dopo) {
    const l = chi.filter(p => IDS.includes(p) && contoCon(p).si && !contoCon(p).rich);
    if (!l.length) return;
    $('#sheet').dataset.locked = '0';
    openSheet(`${foglio('pareggia', 'Pareggiamo?', dopo ? '' : `data-contocon="${l[0]}"`)}
      <p class="pr-p">${dopo ? 'Avevi un debito, ma adesso hai pagato tu.' : 'Avete pagato un po\' per uno.'} Così vi date solo la differenza.</p>
      ${l.map(p => pariHtml(p)).join('')}
      <button class="mk-go" data-parichiedi="${l.join(',')}" type="button">${icon('send')}<span>Chiedi a ${esc(listNames(l))}</span></button>
      ${dopo ? '<button class="es-no" data-close type="button">Non adesso</button>' : ''}`);
  }
  // dopo una spesa: con chi avevo un debito che ora si può scalare
  const daPareggiare = prima => Object.keys(prima).filter(p => prima[p] <= -1 && IDS.includes(p) && !attese().some(x => x.from === p || x.to === p) && contoCon(p).si && !contoCon(p).rich);
  function ccHtml(p) {
    const v = balances()[p] || 0, att = attese().find(x => x.from === p || x.to === p), n = esc(nick(p)), io = me();
    const k = contoCon(p), vis = k.vis, nd = soldiNudge(io, p), pari = Math.abs(v) < 1, rich = !att && k.rich, aMe = rich && rich.x.to === io;
    return `<div class="cc" data-p="${p}" data-v="${pari ? '' : v > 0 ? 'si' : 'no'}">
      ${shHero('euro', pari ? 'Tra voi due' : v > 0 ? `${n} ti deve` : `Devi a ${n}`, pari ? 'Siete pari' : euro(Math.abs(v)), att ? (att.to === io ? `Dice di averti dato ${euro(att.amount)}` : `Aspetti che confermi ${euro(att.amount)}`) : '')}
      ${att ? (att.to === io ? `<button class="mk-go" data-payok="${att.pid}" type="button">${icon('check')}<span>Sì, sono arrivati</span></button><button class="es-no" data-payno="${att.pid}" type="button">Non mi sono arrivati</button>` : '')
        : aMe ? `<p class="pr-p">${n} ti chiede di pareggiare: vi date solo la differenza.</p>${pariHtml(p, k)}<button class="mk-go" data-pariok="${rich.pid}" type="button">${icon('check')}<span>Va bene, pareggiamo</span></button><button class="es-no" data-parino="${rich.pid}" type="button">No, lascia così</button>`
        : pari ? '' : `<button class="mk-go" data-settle="${p}" type="button">${icon('check')}<span>${v > 0 ? 'Mi ha pagato' : 'Ho pagato'}</span></button>${v > 0 && IDS.includes(p) && !rich ? (nd ? shFoot('alert', `Promemoria mandato ${giorniFa(nd.at)}`) : `<button class="es-no" data-ricdeb="${p}" type="button">Manda un promemoria</button>`) : ''}${rich ? `${shFoot('clock', `Hai chiesto a ${n} di pareggiare`)}<button class="es-no" data-parino="${rich.pid}" type="button">Annulla la richiesta</button>` : k.si && IDS.includes(p) ? `<button class="es-no" data-pareggia="${p}" type="button">Pareggiamo con la differenza</button>` : ''}`}
      ${!aMe && (vis.length || Math.abs(k.prima) >= 1) ? `${shKick('Da dove viene')}<div class="cc-l">${vis.map(({ x, v: e }) => { const d = new Date(x.at), saldo = x.type === 'saldo', chi = saldo ? x.from : x.by;
        return `<div class="st-row">${av(chi)}<span class="now-t"><small>${saldo ? 'Rimborso' : `${chi === io ? 'Hai pagato tu' : `Ha pagato ${n}`}`} · ${d.getDate()} ${MONTHS[d.getMonth()]}</small><b>${saldo ? (x.from === io ? `Soldi dati a ${n}` : `Soldi dati da ${n}`) : esc(x.what || 'Spesa')}</b></span><span class="st-m"><b class="st-eur ${e > 0 ? 'mv-si' : 'mv-no'}">${segno(e)}</b>${Math.round(Math.abs(e)) !== x.amount ? `<small>su ${euro(x.amount)}</small>` : ''}</span></div>`; }).join('')}${Math.abs(k.prima) >= 1 ? `<div class="st-row"><span class="pr-ic">${icon('swap')}</span><span class="now-t"><small>Pareggiato il ${new Date(k.ok).getDate()} ${MONTHS[new Date(k.ok).getMonth()]}</small><b>Differenza rimasta</b></span><span class="st-m"><b class="st-eur ${k.prima > 0 ? 'mv-si' : 'mv-no'}">${segno(k.prima)}</b></span></div>` : ''}</div>` : ''}
    </div>`;
  }
  function openContoCon(p) {
    if (!PEOPLE[p] || p === me()) return;
    $('#sheet').dataset.locked = '0';
    openSheet(`${foglio('contocon', `Tu e ${esc(nick(p))}`)}${ccHtml(p)}`);
  }
  // ---------- spese fisse: ogni mese le segna da sole il "postino" (Cloudflare) ----------
  const fisse = () => ordered((state.config || {}).fisse).filter(x => x.nome && x.amount > 0 && x.da);
  const fisPross = x => { const c = { da: x.da, ogni: 1, unita: 'm' }, t = todayUtc(), n = facLast(c, t), oggi = n >= 0 && facOcc(c, n) === t && !Object.keys(state.pays || {}).some(k => k.startsWith(`fis_${x.id}_${keyOf(t).slice(0, 7)}`)); return facOcc(c, oggi ? n : n + 1); };
  // ognuno paga il suo: di quale mese si parla (dieci giorni prima si passa al prossimo) e chi ha già pagato
  function fisQuote(x) {
    if (!x.ognuno) return null;
    const c = { da: x.da, ogni: 1, unita: 'm' }, t = todayUtc(), n = facLast(c, t), dopo = facOcc(c, n + 1), g = n < 0 || dopo - t <= 10 * DAY ? dopo : facOcc(c, n);
    if (g - t > 10 * DAY) return null; // la prima volta è ancora lontana
    const chi = traDi(x).filter(p => IDS.includes(p) && quotaDi(x, p) > 0), k = p => `quo_${x.id}_${keyOf(g).slice(0, 7)}_${p}`, si = chi.filter(p => (state.pays || {})[k(p)]);
    return { g, mese: MONTHS_LONG[new Date(g).getUTCMonth()], k: k(me()), io: chi.includes(me()), mio: si.includes(me()), si, no: chi.filter(p => !si.includes(p)) };
  }
  function fisQuoteHtml(x) {
    const q = fisQuote(x);
    if (!q) return '';
    const no = q.no.filter(p => p !== me()), chi = q.no.includes(me()) ? ['tu', ...no.map(p => esc(nick(p)))] : no.map(p => esc(nick(p)));
    return `<div class="fq"><span class="fq-a">${[...q.si, ...q.no].map(p => `<i class="${q.si.includes(p) ? 'on' : ''}">${av(p)}${q.si.includes(p) ? `<u>${icon('check')}</u>` : ''}</i>`).join('')}</span>
      <span class="now-t"><b>${cap(q.mese)}</b><small>${chi.length ? `${chi.length === 1 && chi[0] === 'tu' ? 'Manca solo la tua' : `Da pagare: ${chi.length > 1 ? `${chi.slice(0, -1).join(', ')} e ${chi.at(-1)}` : chi[0]}`}` : 'Avete pagato tutti'}</small></span>
      ${!q.io ? '' : q.mio ? `<button class="act act-nn" data-quono="${x.id}" type="button"><span>Annulla</span></button>` : `<button class="act act-si" data-quosi="${x.id}" type="button"><span>Ho pagato</span></button>`}</div>`;
  }
  function fisseHtml() {
    const l = fisse(), mgr = !lim && isManager(me());
    if (!l.length && !mgr) return '';
    const mie = l.filter(x => { const q = fisQuote(x); return q && q.io && !q.mio; }), pros = [...l].sort((a, b) => fisPross(a) - fisPross(b))[0];
    return piega('fisse', 'casa', 'Ogni mese', mie.length ? `Da pagare: ${mie.map(x => esc(x.nome)).join(', ')}` : pros ? `${esc(pros.nome)} il ${fmt(fisPross(pros))}` : 'Affitto, fibra, abbonamenti', l.length ? euro(l.reduce((t, x) => t + quotaDi(x, me()), 0)) : '', `${l.map(x => { const q = quotaDi(x, me()), tag = mgr ? 'button' : 'div';
        return `<div class="bl-row"><${tag} class="bl-top" ${mgr ? `data-fissa="${x.id}" type="button"` : ''}><span class="bl-ic">${icon(fisIc(x.nome))}</span><span class="now-t"><b>${esc(x.nome)}</b><small>Il ${fmt(fisPross(x))}, ${x.ognuno ? 'ognuno paga il suo' : `paga ${x.by === me() ? 'tu' : esc(nick(x.by))}`}</small></span><span class="by-n"><b>${euro(x.amount)}</b><small>${q ? `tu ${euro(q)}` : 'non ti riguarda'}</small></span>${mgr ? `<span class="bl-ch">${icon('right')}</span>` : ''}</${tag}>${fisQuoteHtml(x)}</div>`; }).join('')}${mgr ? `<button class="bl-add" data-fissa="new" type="button">${icon('plus')}Aggiungi una spesa fissa</button>` : ''}`, '', mie.some(x => fisQuote(x).g - todayUtc() <= 3 * DAY));
  }
  const FISSE = [['Affitto', 'casa'], ['Fibra', 'wifi'], ['Luce e gas', 'lampadina'], ['Pulizie', 'spugna'], ['Abbonamento', 'film'], ['', 'matita']];
  const fisIc = n => (FISSE.find(([t]) => t && String(n).toLowerCase().startsWith(t.toLowerCase())) || ['', 'calendario'])[1];
  function openFissaSheet(id, cosa) {
    if (!isManager(me())) return;
    const x = fisse().find(y => y.id === id);
    $('#sheet').dataset.locked = '0';
    if (!x && cosa === undefined) return openSheet(`${foglio('fissa', 'Nuova spesa fissa')}
      ${shKick('Cosa pagate ogni mese?')}
      <div class="mk-grid">${FISSE.map(([t, ic], i) => shTile(`data-fissan="${t}"`, ic, t || 'Altro', '', i)).join('')}</div>
      ${shFoot('clock', 'Una volta scritta, ci penso io ogni mese')}`);
    const nome = x ? x.nome : cosa, pronta = FISSE.some(([t]) => t && t === nome);
    openSheet(`${foglio('fissa', esc(nome) || 'Spesa fissa', x ? '' : 'data-fissa="new"')}
      <form class="sheet-form px px-l" data-form="gfissa" data-id="${x ? id : 'new'}">
        ${pronta ? `<input type="hidden" name="what" value="${esc(nome)}">` : ''}
        ${dvBig('amount', x ? x.amount : 0)}
        ${dvHtml(x ? traDi(x) : IDS, x ? x.quote : null)}
        ${pronta ? '' : `${shKick('Come si chiama?')}<input class="input" name="what" maxlength="40" value="${esc(nome)}" placeholder="Es. Garage" autocomplete="off" aria-label="Come si chiama">`}
        ${shKick('Chi paga?')}
        ${chiHtml(x ? (x.ognuno ? '*' : x.by) : cosa === 'Affitto' ? '*' : me(), undefined, true)}
        <p class="px-nota">Non crea debiti: ricordo a ognuno la sua parte tre giorni prima e il giorno stesso.</p>
        ${shKick(x ? 'La prossima volta' : 'Da che giorno?')}
        <input class="input" name="da" type="date" min="${keyOf(todayUtc())}" value="${keyOf(x ? fisPross(x) : todayUtc())}" aria-label="Giorno">
        <p class="login-err" id="gfisErr" role="alert"></p>
        <button class="mk-go" type="submit">${icon('check')}<span>Salva</span></button>
        ${x ? `<button class="es-no" data-fissadel="${id}" type="button">Non serve più</button>` : ''}
      </form>`);
    dvMostra($('#sheet form'));
  }
  // i rimborsi tra due persone li vedono solo loro
  // le cose tra uno di casa e i suoi amici, senza altri coinquilini, le vede solo lui
  const vedo = b => b.k === 'saldo' ? b.x.from === me() || b.x.to === me() : !(b.x && amiciDi(b.x).length && traDi(b.x).length === 1) || [b.x.by, traDi(b.x)[0]].includes(me());
  // tutto quello che si è comprato e pagato, mese per mese; si può guardare una persona sola
  let stWho = '', stOpen = new Set(), stQ = '';
  const piatto = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  function cercaHtml(all) {
    const q = piatto(stQ), l = all.filter(b => (!stWho || b.who === stWho) && piatto([b.x && b.x.what, ...b.items].join(' ')).includes(q));
    if (!l.length) return `<p class="conti-ok">Niente con "${esc(stQ.trim())}"</p>`;
    return `<section class="st-month"><div class="st-head"><b>${l.length === 1 ? 'Una volta' : `${l.length} volte`}</b><span><small>L'ultima ${giorniFa(l[0].at)}</small></span></div>${l.slice(0, 40).map(buyRow).join('')}</section>`;
  }
  document.addEventListener('input', e => { if (e.target.id !== 'stQ') return; stQ = e.target.value; const b = $('#sheet .sto-r'); if (b) b.innerHTML = storicoCorpo(); });
  document.addEventListener('keydown', e => { if (e.target.id === 'stQ' && e.key === 'Enter') e.target.blur(); });
  function storicoCorpo() {
    const all = buys().filter(vedo), mesi = [];
    if (piatto(stQ).length > 1) return cercaHtml(all);
    all.forEach(b => {
      const d = new Date(b.at), k = `${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
      let m = mesi.find(y => y.k === k);
      if (!m) mesi.push(m = { k, list: [], tot: 0, mia: 0 });
      m.list.push(b);
      if (!b.x || b.k === 'saldo' || b.x.type === 'per') return;
      m.tot += b.eur;
      m.mia += quotaDi(b.x, me());
    });
    const cards = mesi.map(m => {
      const who = byWho(m.list), list = stWho ? m.list.filter(b => b.who === stWho) : m.list, mio = who.find(o => o.who === stWho), max = Math.max(1, ...who.map(o => o.items.length));
      if (!list.length) return '';
      const n = who.reduce((a, o) => a + o.items.length, 0), open = stWho || stOpen.has(m.k), vis = open ? list : list.slice(0, 4);
      return `<section class="st-month"><div class="st-head"><b>${cap(m.k)}</b><span><b>${euro(stWho ? (mio ? mio.eur : 0) : m.tot)}</b><small>${stWho ? nCose(mio ? mio.items.length : 0) : `la tua parte ${euro(m.mia)}`}</small></span></div>
        ${stWho ? '' : `<div class="st-who"><p class="sp-kick">Chi ha comprato · ${nCose(n)}</p>${who.map(o => `<button class="stw p-${o.who}" data-stwho="${o.who}" type="button">${av(o.who)}<span class="stw-m"><span class="stw-t"><b>${chiE(o.who)}</b><span>${nCose(o.items.length)}${o.eur ? ` · ${euro(o.eur)}` : ''}</span></span><span class="stw-bar"><i style="width:${Math.round(o.items.length / max * 100)}%"></i></span></span></button>`).join('')}</div><p class="sp-kick st-k2">Tutti i movimenti</p>`}
        ${vis.map(buyRow).join('')}${list.length > vis.length ? `<button class="btn-text st-all" data-stopen="${m.k}" type="button">Altri ${list.length - vis.length}</button>` : ''}</section>`;
    }).join('');
    return `${cards || `<p class="conti-ok">${stWho ? 'Ancora nessun acquisto' : 'Ancora nessun movimento'}</p>`}
      ${mesi.length && !stWho ? '<p class="g-hint">Il totale conta le spese divise in casa, non i rimborsi e le cose prese per una persona sola.</p>' : ''}`;
  }
  function storicoInner() {
    const all = buys().filter(vedo);
    const chi = [me(), ...Object.keys(PEOPLE).filter(p => p !== me() && (IDS.includes(p) || all.some(b => b.who === p)))];
    return `<div class="sto"><div class="st-tabs" role="group" aria-label="Chi">${['', ...chi].map(p => `<button class="st-tab ${p ? `p-${p}` : ''} ${stWho === p ? 'on' : ''}" data-stwho="${p || '*'}" type="button" aria-pressed="${stWho === p}">${p ? `${av(p)}${chiE(p)}` : `<span class="av st-all-ic">${icon('casa')}</span>Tutti`}</button>`).join('')}</div>
      <label class="st-q">${icon('cerca')}<input class="input" id="stQ" type="search" maxlength="30" placeholder="Cerca, es. detersivo" autocomplete="off" enterkeyhint="search" aria-label="Cerca tra gli acquisti" value="${esc(stQ)}"></label>
      <div class="sto-r">${storicoCorpo()}</div></div>`;
  }
  function openStorico(who = '') { stWho = PEOPLE[who] ? who : ''; stOpen = new Set(); stQ = ''; $('#sheet').dataset.locked = '0'; openSheet(`${foglio('storico', 'Acquisti e conti')}${storicoInner()}`); }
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
  let payVecchia = ''; // lo scontrino che c'era già, quando si corregge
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
    if (!payFoto && payVecchia) { box.innerHTML = `<div class="pay-has"><span class="pay-wait">${icon('doc')}</span><b>Scontrino allegato</b><button class="x-btn live-x" data-payfoto="del" type="button" aria-label="Togli la foto">${icon('x')}</button></div>`; return; }
    box.innerHTML = !payFoto ? `<button class="lv-step mk-bar mk-scrivi" data-payfoto="add" type="button"><span>Lo scontrino, se vuoi</span><i class="lv-go">${icon('camera')}Foto</i></button>`
      : `<div class="pay-has">${typeof payFoto === 'string' ? `<img src="${payFoto}" alt="Scontrino">` : `<span class="pay-wait">${icon('camera')}</span>`}<b>${typeof payFoto === 'string' ? 'Scontrino allegato' : 'Preparo la foto…'}</b><button class="x-btn live-x" data-payfoto="del" type="button" aria-label="Togli la foto">${icon('x')}</button></div>`;
  }
  // pid: si corregge una spesa già segnata
  function openPaySheet(ids = [], pid = '', back = '') {
    $('#sheet').dataset.locked = '0';
    const x = pid ? (state.pays || {})[pid] : null, chi = x ? x.by : me(), tra = x ? traDi(x) : IDS, quote = x ? x.quote : null, amici = amiciDi(x);
    if (pid && !x) return closeSheet();
    payFoto = null; payVecchia = (x && x.foto) || '';
    const names = ids.map(id => state.posts[id].item), cosa = x ? x.what || '' : names.join(', ').slice(0, 40), pronte = ['Spesa', 'Detersivi', 'Cena'];
    viaPlus = false;
    openSheet(`${newHead('paga', x ? 'Correggi la spesa' : ids.length ? 'Quanto è costato?' : 'Nuova spesa', back)}
      <form class="sheet-form px" data-form="pay" data-ids="${ids.join(',')}" data-pid="${pid}">
        ${dvBig('amount', x ? x.amount + amici.reduce((a, o) => a + o.c, 0) : 0)}
        ${dvHtml(tra, quote, amici)}
        ${shKick('Per cosa?')}
        ${ids.length ? '' : `<div class="px-r">${pronte.map(y => `<button class="mk-c ${y === cosa ? 'on' : ''}" data-payper="${y}" type="button">${y}</button>`).join('')}</div>`}
        <input class="input" name="what" maxlength="40" value="${esc(cosa)}" placeholder="${ids.length ? 'Es. Detersivi' : 'O scrivilo tu'}" autocomplete="off" aria-label="Per cosa">
        ${shKick('Chi ha pagato?')}
        ${chiHtml(chi)}
        <div id="payPh"></div>
        <p class="login-err" id="payErr" role="alert"></p>
        <button class="mk-go" type="submit">${icon('check')}<span>${x ? 'Salva' : 'Segna la spesa'}</span></button>
        ${x ? `<button class="es-no" data-conto="${pid}" type="button">Manda il conto</button>` : ''}
        ${x ? `<button class="es-no" data-delpay="${pid}" data-closeafter="1" type="button">Togli la spesa</button>` : ''}
      </form>`);
    dvMostra($('#sheet form'));
    drawPayFoto();
    if (!x) setTimeout(() => $('#sheet [name="amount"]')?.focus(), 350);
  }
  // data-modo: u = parti uguali, q = cifre diverse (chi resta vuoto divide quello che manca)
  const eurIn = c => (c / 100).toFixed(2).replace('.', ',');
  const chiHtml = (chi, l = [me(), ...IDS.filter(p => p !== me())], tutti = false) => `${tutti ? `<label class="mk-c mk-p px-tutti"><input type="radio" name="chi" value="*" ${chi === '*' ? 'checked' : ''}>${icon('utenti')}<span>Ognuno paga il suo</span></label>` : ''}<div class="px-r px-chi">${[...new Set([...l, chi])].filter(p => PEOPLE[p]).map(p => `<label class="mk-c mk-p"><input type="radio" name="chi" value="${p}" ${p === chi ? 'checked' : ''}>${av(p, 'av-xs')}<span>${p === me() ? 'Io' : esc(nick(p))}</span></label>`).join('')}</div>`;
  const dvBig = (name, cents) => `<div class="px-big"><label><input class="input input-eur" name="${name}" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${cents ? eurIn(cents) : ''}" aria-label="Quanto, in euro"><b>€</b></label></div>
        <button class="dv-sum" data-dvapri="1" type="button"><span class="dv-avs" aria-hidden="true"></span><span class="now-t"><b class="dv-each"></b><small class="dv-chi"></small></span>${icon('right')}</button>`;
  // un amico che non abita qui: vale come gli altri nel foglio, con un codice suo (@1, @2…)
  const amAv = n => `<span class="av av-xs av-am" aria-hidden="true">${esc([...n][0].toUpperCase())}</span>`;
  // una riga a persona: si tocca per metterla o toglierla, a destra quanto le tocca (o la casella per scriverlo)
  const dvRiga = (k, a, n, si, c, nome = '') => `<div class="dv-r" data-p="${k}"><label class="dv-si"><input type="checkbox" name="tra" value="${k}" ${nome ? `data-n="${nome}"` : ''} ${si ? 'checked' : ''}><span class="dv-t">${icon('check')}</span>${a}<span class="dv-no">${n}</span></label><b class="dv-c"></b><label class="dv-i"><input class="input" name="q_${k}" inputmode="decimal" autocomplete="off" maxlength="9" value="${c ? eurIn(c) : ''}" aria-label="Quanto mette ${n}"><b>€</b></label></div>`;
  function dvHtml(tra, quote, amici) {
    const l = [...new Set([...IDS, ...tra])].filter(p => PEOPLE[p]);
    return `<div class="dv" data-modo="${quote ? 'q' : 'u'}">
      <div class="ps">${backBtn('data-dvfatto="1"')}<span class="ps-ic">${icon('utenti')}</span><div class="ps-t"><h2>Chi divide?</h2><small class="dv-tot"></small></div></div>
      <div class="px-r dv-m">${[['u', 'Parti uguali'], ['q', 'Cifre diverse']].map(([k, t]) => `<button class="mk-c ${(quote ? 'q' : 'u') === k ? 'on' : ''}" data-dvm="${k}" type="button">${t}</button>`).join('')}</div>
      ${amici ? shKick('Di casa') : ''}
      <div class="dv-q">${l.map(p => dvRiga(p, av(p), p === me() ? 'Io' : esc(nick(p)), tra.includes(p), quote && quote[p])).join('')}</div>
      ${amici ? `${shKick('Amici')}<div class="lv-step mk-bar dv-am"><input class="mk-in" name="amico" maxlength="20" placeholder="Chi altro c'era?" autocomplete="off" enterkeyhint="done" aria-label="Nome di un amico che non abita qui"><button class="lv-go" data-dvamico="1" type="button">${icon('plus')}Aggiungi</button></div>
      <div class="dv-q dv-am-l">${amici.map((o, i) => dvRiga(`@${i + 1}`, amAv(o.n), esc(o.n), true, quote && o.c, esc(o.n))).join('')}</div>` : ''}
      <p class="dv-n" role="status"></p>
      <button class="mk-go" data-dvfatto="1" type="button">${icon('check')}<span>Fatto</span></button>
    </div>`;
  }
  // quello che c'è scritto nel foglio: chi divide, quanto a testa, e cosa non torna
  function dvLeggi(f) {
    const c = parseCents((f.amount || f.importo).value), tot = c > 0 ? c : 0, box = [...f.querySelectorAll('[name="tra"]:checked')], ids = box.map(x => x.value), casa = ids.filter(p => p[0] !== '@');
    const amici = per => box.filter(x => x.value[0] === '@' && per[x.value] > 0).map(x => ({ n: x.dataset.n, c: per[x.value] }));
    if (!ids.length) return { ids, tra: [], per: {}, ospiti: [], casa: tot, err: 'Scegli chi divide la spesa' };
    const v = p => f['q_' + p].value.trim(), fissi = ids.filter(p => v(p)), liberi = ids.filter(p => !v(p)), solo = casa.length ? '' : 'Scegli almeno uno di casa';
    if (f.querySelector('.dv').dataset.modo !== 'q' || !fissi.length) {
      // gli amici pagano centesimi interi, quello che avanza resta in casa
      const per = Object.fromEntries(ids.map(p => [p, p[0] === '@' ? Math.round(tot / ids.length) : tot / ids.length])), ospiti = amici(per);
      return { ids, tra: casa, per, ospiti, casa: tot - ospiti.reduce((a, o) => a + o.c, 0), err: solo };
    }
    const per = Object.fromEntries(fissi.map(p => [p, parseCents(v(p)) || 0])), resto = tot - Object.values(per).reduce((a, x) => a + x, 0), r = Math.max(0, resto);
    liberi.forEach((p, i) => { per[p] = Math.floor(r / liberi.length) + (i < r % liberi.length ? 1 : 0); });
    const quote = Object.fromEntries(Object.entries(per).filter(([p, x]) => p[0] !== '@' && x > 0)), tra = Object.keys(quote), ospiti = amici(per);
    return { ids: ids.filter(p => per[p] > 0), tra, per, quote, ospiti, casa: Object.values(quote).reduce((a, x) => a + x, 0), resto, liberi: liberi.length,
      err: !tot ? solo : resto < 0 ? `Hai messo ${euro(-resto)} di troppo` : resto > 0 && !liberi.length ? `Mancano ${euro(resto)}` : tra.length ? '' : 'Almeno uno di casa deve mettere qualcosa' };
  }
  function dvAmico(f) {
    const inp = f.amico, n = inp.value.trim().replace(/\s+/g, ' ').slice(0, 20), gia = [...f.querySelectorAll('[data-n]')];
    if (!n) return inp.focus();
    const c = gia.find(x => x.dataset.n.toLowerCase() === n.toLowerCase());
    inp.value = ''; inp.dispatchEvent(new Event('input', { bubbles: true })); // sparisce anche la x
    if (c) c.checked = true;
    else if (gia.length >= 12) return dvErr(f, 'Al massimo 12 amici');
    else f.querySelector('.dv-am-l').insertAdjacentHTML('beforeend', dvRiga(`@${gia.length + 1}`, amAv(n), esc(n), true, 0, esc(n)));
    dvMostra(f);
  }
  function dvPasso(f, on) {
    if (!f || f.classList.contains('is-dv') === on) return;
    const t = moto() ? sheetTop() : null;
    f.classList.toggle('is-dv', on); $('#sheet').classList.toggle('su-dv', on); $('#sheet').scrollTop = 0;
    dvMostra(f);
    if (t === null) return;
    scivola(t);
    [...(on ? f.querySelector('.dv') : f).children].filter(x => x.offsetParent).forEach((x, i) => x.animate([{ opacity: 0, transform: `translateX(${on ? 26 : -26}px)` }, { opacity: 1, transform: 'none' }], { duration: 300, delay: Math.min(i, 8) * 22, easing: MOTO, fill: 'backwards' }));
  }
  const dvApri = f => dvPasso(f, true);
  function dvErr(f, t) {
    dvPasso(f, true);
    const no = f.querySelector('.dv-n'); no.textContent = t; no.classList.add('is-no'); no.scrollIntoView({ block: 'center' });
  }
  function dvFatto(f) {
    if (f.amico && f.amico.value.trim()) dvAmico(f); // nome scritto ma non aggiunto
    const d = dvLeggi(f);
    if (d.err) return dvErr(f, d.err);
    dvPasso(f, false);
  }
  function dvMostra(f) {
    if (!f || !f.querySelector('.dv')) return;
    const c = parseCents((f.amount || f.importo).value), d = dvLeggi(f), n = d.ids.length, q = f.querySelector('.dv').dataset.modo === 'q', box = [...f.querySelectorAll('[name="tra"]:checked')], am = box.filter(x => x.dataset.n).length;
    const sum = f.querySelector('.dv-sum'), each = f.querySelector('.dv-each');
    sum.classList.toggle('is-no', !!d.err && c > 0);
    each.textContent = !box.length ? 'Scegli chi divide' : d.err && c > 0 ? d.err : d.quote ? 'Cifre diverse' : n === 1 ? `Tutto a ${d.tra[0] === me() ? 'te' : nick(d.tra[0])}` : c > 0 ? `${euro(c / n)} a testa` : 'Parti uguali';
    f.querySelector('.dv-chi').textContent = !box.length ? 'Ancora nessuno' : `Si divide in ${box.length}${am ? `, con ${am === 1 ? box.find(x => x.dataset.n).dataset.n : `${am} amici`}` : f.amico ? ', più amici?' : ''}`;
    f.querySelector('.dv-avs').innerHTML = box.slice(0, box.length > 4 ? 3 : 4).map(x => x.dataset.n ? amAv(x.dataset.n) : av(x.value, 'av-xs')).join('') + (box.length > 4 ? `<span class="av av-xs av-piu">+${box.length - 3}</span>` : '');
    f.querySelector('.dv-tot').textContent = c > 0 ? `Totale ${euro(c)}` : 'Tocca chi c\'era';
    f.querySelectorAll('.dv-r').forEach(x => {
      const si = x.querySelector('[name="tra"]').checked, v = d.per[x.dataset.p] || 0;
      x.classList.toggle('is-off', !si); x.querySelector('.dv-i').hidden = !si || !q;
      x.querySelector('.dv-c').hidden = si && q; x.querySelector('.dv-c').textContent = si ? (c > 0 ? euro(v) : '') : 'Non c\'era';
      x.querySelector('.dv-i input').placeholder = eurIn(v);
    });
    const no = f.querySelector('.dv-n'); no.classList.toggle('is-no', !!d.err);
    no.textContent = d.err || (!q ? '' : d.liberi && d.liberi < box.length ? (d.liberi === 1 ? 'Chi è vuoto mette il resto' : 'Chi è vuoto divide il resto') : d.quote ? 'I conti tornano' : 'Scrivi solo chi mette di più o di meno');
  }
  document.addEventListener('input', e => {
    const f = e.target.closest?.('#sheet form');
    if (!f || !f.querySelector('.dv')) return;
    f.querySelectorAll('[data-payper]').forEach(x => x.classList.toggle('on', x.dataset.payper === f.what.value));
    f.querySelector('.login-err').textContent = '';
    dvMostra(f);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.name === 'amico' && e.target.closest('.dv')) { e.preventDefault(); dvAmico(e.target.form); } });

  // ---------- il conto da mandare a chi non è di casa: una foto con chi mette quanto ----------
  let contoFile = null, contoUrl = '';
  function contoDati(x) {
    const amici = amiciDi(x), tra = traDi(x), am = amici.reduce((a, o) => a + o.c, 0);
    // i centesimi che non si dividono vanno ai primi, così la somma torna sempre
    const per = x.quote ? tra.map(p => quotaDi(x, p)) : tra.map((p, i) => Math.floor(x.amount / tra.length) + (i < x.amount % tra.length ? 1 : 0));
    return { cosa: x.what || 'Spesa', at: x.at, tot: x.amount + am, da: nick(x.by), righe: [...tra.map((p, i) => ({ n: nick(p), c: per[i], p, paga: p === x.by })), ...amici.map(o => ({ n: o.n, c: o.c }))].filter(y => y.c > 0) };
  }
  // le stesse forme per tutte le foto da mandare
  function pennelli(g) {
    const box = (x0, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x0 + r, y); g.arcTo(x0 + w, y, x0 + w, y + h, r); g.arcTo(x0 + w, y + h, x0, y + h, r); g.arcTo(x0, y + h, x0, y, r); g.arcTo(x0, y, x0 + w, y, r); g.fill(); };
    const txt = (t, x0, y, font, c, al = 'left', max = 9999) => {
      g.font = font; g.fillStyle = c; g.textAlign = al; g.textBaseline = 'middle';
      let l = [...t]; if (g.measureText(t).width > max) { while (l.length && g.measureText(l.join('') + '…').width > max) l.pop(); t = l.join('').trimEnd() + '…'; }
      g.fillText(t, x0, y);
    };
    const tile = (l, x0, y, z, c, dk, on) => { box(x0, y + z * .09, z, z, z * .3, dk); box(x0, y, z, z, z * .3, c); txt(l, x0 + z / 2, y + z * .53, `600 ${Math.round(z * .52)}px Fredoka, sans-serif`, on, 'center'); };
    return { box, txt, tile };
  }
  function fotoTesta(g, W, H) {
    const { tile, txt } = pennelli(g);
    g.fillStyle = '#8a4be0'; g.fillRect(0, 0, W, H);
    [['D', '#ff9600', '#c87400', '#2b1a00'], ['E', '#2b8000', '#1e5c00', '#fff'], ['M', '#6531b0', '#4a2288', '#fff'], ['K', '#2f63d8', '#1f47a8', '#fff']].forEach(([l, c, k, on], i) => tile(l, 70 + i * 80, 62, 70, c, k, on));
    txt('house', 404, 100, '600 52px Fredoka, sans-serif', '#fff');
  }
  function coloriDi(p) {
    const e = document.body.appendChild(Object.assign(document.createElement('i'), { className: `p-${p}`, hidden: true })), st = getComputedStyle(e), c = [st.getPropertyValue('--p').trim() || '#5b6478', st.getPropertyValue('--pd').trim() || '#3f4658', st.getPropertyValue('--on').trim() || '#fff'];
    e.remove();
    return c;
  }
  async function contoFoto(x) {
    const d = contoDati(x), W = 1080, R = 124, H = 560 + d.righe.length * R + 190, cv = document.createElement('canvas'), g = cv.getContext('2d');
    try { await Promise.all([document.fonts.load('600 60px Fredoka'), document.fonts.load('800 36px Nunito')]); } catch (e) {}
    cv.width = W; cv.height = H;
    const { box, txt, tile } = pennelli(g);
    fotoTesta(g, W, H);
    const gg = new Date(d.at); txt(`${gg.getDate()} ${MONTHS_LONG[gg.getMonth()].toLowerCase()}`, W - 70, 100, '800 36px Nunito, sans-serif', '#fff', 'right');
    txt(d.cosa, 70, 232, '600 62px Fredoka, sans-serif', '#fff', 'left', W - 140);
    txt(euro(d.tot), 70, 334, '600 104px Fredoka, sans-serif', '#fff', 'left', W - 140);
    txt(`Ha pagato ${d.da}, si divide in ${d.righe.length}`, 70, 424, '800 38px Nunito, sans-serif', '#fff', 'left', W - 140);
    const y0 = 490, h = d.righe.length * R + 32;
    box(50, y0 + 12, W - 100, h, 48, '#6531b0'); box(50, y0, W - 100, h, 48, '#fff');
    d.righe.forEach((o, i) => {
      const y = y0 + 16 + i * R, c = o.p ? coloriDi(o.p) : ['#5b6478', '#3f4658', '#fff'];
      if (i) { g.fillStyle = '#e6e9f1'; g.fillRect(90, y - 2, W - 180, 4); }
      tile(o.p ? PEOPLE[o.p].ini : [...o.n][0].toUpperCase(), 88, y + 23, 74, ...c);
      txt(o.n, 190, y + (o.paga ? 45 : 62), '600 46px Fredoka, sans-serif', '#1e2430', 'left', 480);
      if (o.paga) txt('Ha già pagato', 190, y + 90, '800 30px Nunito, sans-serif', '#1e5c00');
      txt(euro(o.c), W - 90, y + 62, '600 50px Fredoka, sans-serif', o.paga ? '#5b6478' : '#1e2430', 'right');
    });
    txt(`I soldi vanno a ${d.da}`, W / 2, y0 + h + 92, '600 46px Fredoka, sans-serif', '#fff', 'center', W - 140);
    return new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('foto')), 'image/png'));
  }
  // il mese in una foto: quanto abbiamo speso, chi ha pagato e chi deve cosa a chi adesso
  function meseDati(quale) {
    const d = new Date(), y = d.getFullYear(), m = d.getMonth() - (quale === 'scorso' ? 1 : 0), x = meseConti(y, m), g = Object.keys(PEOPLE), pays = Object.values(state.pays || {}), deb = [];
    g.forEach((a, i) => g.slice(i + 1).forEach(b => { const v = Math.round(pays.reduce((t, z) => t + effetto(z, b, a), 0)); if (Math.abs(v) >= 1) deb.push(v > 0 ? { da: b, a, c: v } : { da: a, a: b, c: -v }); }));
    return { nome: `${cap(x.nome)} ${new Date(y, m, 1).getFullYear()}`, sub: quale === 'scorso' ? 'Spesi in casa' : `Spesi in casa fino al ${d.getDate()} ${x.nome}`, tot: x.tot, chi: [...new Set([...IDS, ...Object.keys(x.chi)])].filter(p => PEOPLE[p]).map(p => ({ p, c: x.chi[p] || 0 })).sort((a, b) => b.c - a.c), deb: deb.sort((a, b) => b.c - a.c) };
  }
  async function meseFoto(d) {
    const W = 1080, R = 112, nd = Math.max(1, d.deb.length), h1 = d.chi.length * R + 32, h2 = nd * R + 32, y1 = 560, y2 = y1 + h1 + 110, H = y2 + h2 + 80, cv = document.createElement('canvas'), g = cv.getContext('2d');
    try { await Promise.all([document.fonts.load('600 60px Fredoka'), document.fonts.load('800 36px Nunito')]); } catch (e) {}
    cv.width = W; cv.height = H;
    const { box, txt, tile } = pennelli(g), F = z => `600 ${z}px Fredoka, sans-serif`, N = z => `800 ${z}px Nunito, sans-serif`, faccia = (p, x, y) => tile(PEOPLE[p].ini, x, y, 68, ...coloriDi(p)), riga = (i, y) => { if (i) { g.fillStyle = '#e6e9f1'; g.fillRect(90, y - 2, W - 180, 4); } };
    fotoTesta(g, W, H);
    txt(d.nome, 70, 226, F(62), '#fff', 'left', W - 140);
    txt(euro(d.tot), 70, 324, F(104), '#fff', 'left', W - 140);
    txt(d.sub, 70, 412, N(38), '#fff', 'left', W - 140);
    txt('Chi ha pagato', 70, y1 - 42, F(42), '#fff');
    box(50, y1 + 12, W - 100, h1, 48, '#6531b0'); box(50, y1, W - 100, h1, 48, '#fff');
    d.chi.forEach((o, i) => { const y = y1 + 16 + i * R; riga(i, y); faccia(o.p, 88, y + 20); txt(nick(o.p), 184, y + 56, F(44), '#1e2430', 'left', 480); txt(euro(o.c), W - 90, y + 56, F(48), o.c ? '#1e2430' : '#5b6478', 'right'); });
    txt('Da sistemare adesso', 70, y2 - 42, F(42), '#fff');
    box(50, y2 + 12, W - 100, h2, 48, '#6531b0'); box(50, y2, W - 100, h2, 48, '#fff');
    if (!d.deb.length) txt('Niente, siamo tutti pari', W / 2, y2 + h2 / 2, F(44), '#1e5c00', 'center', W - 180);
    d.deb.forEach((o, i) => { const y = y2 + 16 + i * R; riga(i, y); faccia(o.da, 88, y + 20); const t = `${nick(o.da)} deve a ${nick(o.a)}`; let z = 40; while (z > 24 && (g.font = F(z), g.measureText(t).width > 540)) z -= 2; /* un nome lungo si scrive più piccolo, mai tagliato */ txt(t, 184, y + 56, F(z), '#1e2430', 'left', 540); txt(euro(o.c), W - 90, y + 56, F(48), '#b3261e', 'right'); });
    return new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('foto')), 'image/png'));
  }
  // la foto è pronta: si vede nel foglio e il tasto si accende
  function fotoPronta(b, nome, alt) {
    contoFile = new File([b], `${nome}.png`, { type: 'image/png' });
    if (contoUrl) URL.revokeObjectURL(contoUrl);
    contoUrl = URL.createObjectURL(b);
    const puo = !!(navigator.canShare && navigator.canShare({ files: [contoFile] })), go = $('#sheet [data-contomanda]');
    $('#sheet .ct-f').innerHTML = `<img src="${contoUrl}" alt="${esc(alt)}">`;
    go.disabled = false; go.dataset.contomanda = puo ? 'share' : 'file'; go.querySelector('span').textContent = puo ? 'Manda la foto' : 'Scarica la foto';
  }
  async function openMese(quale) {
    $('#sheet').dataset.locked = '0'; contoFile = null;
    const d = meseDati(quale);
    openSheet(`${foglio('mandaconto', 'Riepilogo del mese')}<div class="ct-f" data-pid="mese"><p class="ct-w">Preparo la foto…</p></div>
      <button class="mk-go" data-contomanda="1" type="button" disabled>${icon('send')}<span>Manda la foto</span></button>`);
    try {
      const b = await meseFoto(d), box = $('#sheet .ct-f');
      if (!box || box.dataset.pid !== 'mese') return;
      fotoPronta(b, `riepilogo-${d.nome.toLowerCase().replace(/ /g, '-')}`, `${d.nome}, ${euro(d.tot)}. ${d.chi.map(o => `${nick(o.p)} ha pagato ${euro(o.c)}`).join(', ')}. ${d.deb.map(o => `${nick(o.da)} deve ${euro(o.c)} a ${nick(o.a)}`).join(', ')}`);
    } catch (e) { const w = $('#sheet .ct-w'); if (w) w.textContent = 'La foto non è riuscita. Chiudi e riprova'; }
  }
  async function openConto(pid, back = '') {
    const x = (state.pays || {})[pid];
    if (!x || x.type !== 'spesa') return;
    $('#sheet').dataset.locked = '0'; contoFile = null;
    openSheet(`${foglio('mandaconto', 'Manda il conto', back)}<div class="ct-f" data-pid="${pid}"><p class="ct-w">Preparo la foto…</p></div>
      <button class="mk-go" data-contomanda="1" type="button" disabled>${icon('send')}<span>Manda la foto</span></button>
      ${amiciDi(x).length ? shFoot('utenti', 'La parte degli amici non finisce nei Conti di casa') : ''}`);
    try {
      const b = await contoFoto(x), box = $('#sheet .ct-f');
      if (!box || box.dataset.pid !== pid) return;
      const d = contoDati(x);
      fotoPronta(b, `conto-${(x.what || 'spesa').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'spesa'}`, `${d.cosa}, ${euro(d.tot)}. ${d.righe.map(o => `${o.n} ${euro(o.c)}`).join(', ')}`);
    } catch (e) { const w = $('#sheet .ct-w'); if (w) w.textContent = 'La foto non è riuscita. Chiudi e riprova'; }
  }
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
    openSheet(`${newHead('super', 'Sono al super')}
      ${list.length ? shHero('carta', 'Già in lista', list.length === 1 ? '1 cosa da prendere' : `${list.length} cose da prendere`, `${list.slice(0, 5).map(esc).join(', ')}${list.length > 5 ? ` e altre ${list.length - 5}` : ''}`) : ''}
      ${shKick('Dove sei?')}
      <div class="sh-grid">${SHOPS.map(([n, k], i) => `<button class="sh-opt sh-${k}" data-superat="${n}" type="button" style="--i:${i}"><span class="sh-ic">${icon('cart')}</span><b>${n}</b>${n === last ? '<em class="sh-last">Ultima volta</em>' : ''}</button>`).join('')}</div>
      ${shKick('Un altro posto')}
      <form class="lv-step mk-bar" data-form="superat"><input class="mk-in" name="shop" maxlength="24" placeholder="Es. Esselunga, mercato" value="${last && !known ? esc(last) : ''}" autocomplete="off" aria-label="Un altro posto"><button class="lv-go" type="submit">${icon('send')}Vai</button></form>
      ${shFoot('chat', 'Avviso gli altri: ti dicono cosa serve')}`);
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
    openSheet(`${foglio('chiedi', `Chiedi a ${esc(nick(p.author))}`)}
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
    openSheet(`${foglio('preso', `Preso: ${esc(a.text || '')}`)}
      <form class="sheet-form" data-form="got" data-pid="${pid}" data-c="${cid}">
        <p class="sp-kick">Quanto l'hai pagato?</p><div class="px-big"><label><input class="input input-eur" name="amount" inputmode="decimal" autocomplete="off" placeholder="0,00" aria-label="Quanto l'hai pagato, in euro" required><b>€</b></label></div>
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
    openSheet(`${foglio('pw', first ? 'Scegli la tua password' : 'Cambia password')}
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
  // Fuori casa: si sceglie chi, poi si trascinano i giorni sul calendario; gli orari sono facoltativi
  const AW_ORE = ['', ...Array.from({ length: 36 }, (_, i) => `${String(6 + (i >> 1)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)];
  const AW_W = 5, AW_BACK = 14; // settimane in vista; si può segnare anche chi è già partito da un po'
  let aw = null, awDrag = null;
  const awCur = p => { const a = awayOf(p); return a && a.to >= todayUtc() ? a : null; };
  const giorno = t => `${DOW[dowOf(t)].toLowerCase()} ${fmt(t)}`;
  // in Turni: chi è via adesso, e da qui si segna
  function awayRow() {
    const l = viaNow();
    if (casaVuota()) { const p = [...IDS].sort((a, b) => awayOf(a).to - awayOf(b).to)[0]; return `<button class="tn-away" data-menu="away" type="button"><span class="ht-ic">${icon('casa')}</span><span class="now-t"><b>La casa è vuota</b><small>Turni in pausa. ${p === me() ? 'Torni prima tu' : `Torna prima ${esc(nick(p))}`}</small></span>${icon('right')}</button>`; }
    return `<button class="tn-away" data-menu="away" type="button"><span class="ht-ic">${icon('valigia')}</span><span class="now-t"><b>${l.length ? `${l.length === 1 && l[0] === me() ? 'Sei' : listNames(l) + (l.length === 1 ? ' è' : ' sono')} fuori casa` : 'Qualcuno è fuori casa?'}</b><small>${l.length ? (l.length === 1 ? `Fino a ${giorno(awayOf(l[0]).to)}` : 'Vedi fino a quando') : 'Segna i giorni sul calendario'}</small></span>${icon('right')}</button>`;
  }
  function awPick(p) {
    const c = awCur(p);
    aw = { p, v: c ? 'ok' : 'tasti', from: c ? c.from : null, to: c ? c.to : null, daOra: (c && c.daOra) || '', aOra: (c && c.aOra) || '', start: mondayOf(weekOf(c ? Math.max(c.from, todayUtc() - AW_BACK * DAY) : todayUtc())) };
  }
  function openAwaySheet(p) {
    $('#sheet').dataset.locked = '0';
    awPick(IDS.includes(p) ? p : me());
    openSheet(`${newHead('fuori', 'Fuori casa', 'data-new="back"')}<div id="aw">${awInner()}</div>`);
    awPaint();
  }
  // i giorni già pronti: [nome, disegno, primo giorno, ultimo giorno]
  function awPronti() {
    const t0 = todayUtc(), g = dowOf(t0), dom = t0 + (6 - g) * DAY, w = g === 6 ? dom + 6 * DAY : Math.max(t0, dom - DAY);
    return { notte: ['Stanotte', 'luna', t0, t0], weekend: ['Weekend', 'calendario', w, g === 6 ? w + DAY : dom], sett: ['Una settimana', 'valigia', t0, t0 + 6 * DAY] };
  }
  const soloLui = t => IDS.length > 1 && IDS.every(p => p === aw.p || isAway(p, t)); // se manca anche lui non resta nessuno
  function awSum() {
    if (aw.from == null) return ['Da quando a quando?', 'Tocca o trascina i giorni'];
    let n = 0, vuoti = 0;
    for (let t = aw.from; t <= aw.to; t += DAY) if (soloLui(t)) vuoti++; else n += tasksOn(t).filter(x => x.who === aw.p && !state.done[x.id]).length;
    const g = Math.round((aw.to - aw.from) / DAY) + 1;
    return [aw.from === aw.to ? cap(`${DOW_LONG[dowOf(aw.from)]} ${fmt(aw.from)}`) : `Da ${new Date(aw.from).getUTCMonth() === new Date(aw.to).getUTCMonth() ? giorno(aw.from).replace(/ \S+$/, '') : giorno(aw.from)} a ${giorno(aw.to)}`, `${g} ${g === 1 ? 'giorno' : 'giorni'} · ${n ? `${n} ${n === 1 ? 'turno' : 'turni'} da coprire` : vuoti ? 'casa vuota, turni in pausa' : 'nessun turno'}`];
  }
  // l'ultimo passo: orari, cambio dei turni, Salva
  const awFine = (ora, mio, c, n, t0) => { let vuoti = 0, gg = 0; for (let t = aw.from; aw.from != null && t <= aw.to; t += DAY) { gg++; if (soloLui(t)) vuoti++; } return `<div class="aw-ore">${ora('daOra', 'Parte alle')}${ora('aOra', 'Torna alle')}</div>
      ${vuoti ? `<p class="aw-note">${vuoti === gg ? 'La casa resta vuota: turni e faccende vanno in pausa.' : `${vuoti === 1 ? 'Un giorno' : `Per ${vuoti} giorni`} la casa resta vuota: lì turni e faccende sono in pausa.`}${mio && aw.from >= t0 && soloLui(aw.from) ? ' Prima di uscire segni cosa hai fatto.' : ''}</p>` : ''}
      ${vuoti === gg && vuoti ? '' : mio ? '<label class="check-row"><input type="checkbox" name="swap" checked><span>Chiedi un cambio per i miei turni</span></label>' : `<p class="aw-note">I turni di ${esc(n)} in quei giorni li può segnare chi è in casa.</p>`}
      <p class="login-err" id="awayErr" role="alert"></p>
      <button class="mk-go" type="submit">${icon('check')}<span>${c ? 'Salva le modifiche' : 'Salva'}</span></button>
      ${c ? `<button class="btn-text" data-awayclear="${aw.p}" type="button">${c.from > t0 ? (mio ? 'Non vado più' : `${esc(n)} non parte più`) : mio ? 'Sono di nuovo a casa' : `${esc(n)} è di nuovo a casa`}</button>` : ''}`; };
  function awInner() {
    const mio = aw.p === me(), c = awCur(aw.p), t0 = todayUtc(), n = nick(aw.p), end = aw.start + (AW_W * 7 - 1) * DAY;
    const mesi = [...new Set([aw.start, end].map(t => new Date(t).getUTCMonth()))].map(m => MONTHS_LONG[m]);
    if (aw.v === 'tasti') return `<div class="awx">
      ${shKick('Chi è fuori?')}
      <div class="aw-who" role="radiogroup" aria-label="Chi è fuori">${IDS.map(p => `<button class="aw-p ${p === aw.p ? 'on' : ''}" data-awwho="${p}" type="button" role="radio" aria-checked="${p === aw.p}">${av(p)}${awCur(p) ? `<i>${icon('valigia')}</i>` : ''}<b>${p === me() ? 'Tu' : esc(nick(p))}</b></button>`).join('')}</div>
      ${shKick('Per quanto?')}
      <div class="mk-grid">${Object.entries(awPronti()).map(([k, [t, ic, a, z]], i) => shTile(`data-awq="${k}"`, ic, t, k === 'notte' ? `${mio ? 'torni' : 'torna'} domani` : k === 'weekend' && a !== z ? `${giorno(a).replace(new Date(a).getUTCMonth() === new Date(z).getUTCMonth() ? / \S+$/ : /$^/, '')} e ${giorno(z)}` : `fino a ${giorno(z)}`, i)).join('')}${shTile('data-awq="cal"', 'matita', 'Scelgo i giorni', 'sul calendario', 3)}</div>
      ${c ? shFoot('valigia', `${mio ? 'Sei' : `${esc(n)} è`} fuori casa fino a ${giorno(c.to)}`) : shFoot('casa', 'Così gli altri sanno chi c\'è')}
    </div>`;
    const ora = (k, l) => `<label class="aw-ora"><span>${l}</span><input type="range" min="0" max="${AW_ORE.length - 1}" step="1" value="${Math.max(0, AW_ORE.indexOf(aw[k]))}" data-awora="${k}" aria-valuetext="${aw[k] || 'Nessun orario'}"><b>${aw[k] || '––'}</b></label>`;
    return `<form class="sheet-form awx" data-form="away">
      ${shHero('valigia', mio ? 'Sei fuori casa' : `${esc(n)} fuori casa`, '&nbsp;', '&nbsp;', 'data-awq="" aria-label="Cambia scelta" aria-live="polite"')}
      ${aw.v === 'ok' ? `<button class="mk-c aw-cambia" data-awq="cal" type="button"><span>${icon('calendario')}Cambia i giorni</span></button>` : `<div class="aw-cal">
        <div class="aw-top"><button class="round-btn" data-awmove="-2" type="button" aria-label="Due settimane prima" ${aw.start <= mondayOf(weekOf(t0 - AW_BACK * DAY)) ? 'disabled' : ''}>${icon('left')}</button><b>${cap(mesi.join(' e '))}</b><button class="round-btn" data-awmove="2" type="button" aria-label="Due settimane dopo">${icon('right')}</button></div>
        <div class="aw-g" id="awG">${DOW.map(l => `<span class="aw-l" aria-hidden="true">${l.charAt(0)}</span>`).join('')}${Array.from({ length: AW_W * 7 }, (_, i) => {
          const t = aw.start + i * DAY, mine = tasksOn(t).filter(x => x.who === aw.p);
          return `<button class="aw-d ${t === t0 ? 'is-today' : ''}" data-awd="${t}" type="button" ${t < t0 - AW_BACK * DAY ? 'disabled' : ''} aria-label="${DOW_LONG[dowOf(t)]} ${fmt(t)}${mine.length ? `, turno: ${mine.map(x => KINDS[x.kind].label).join(' e ')}` : ''}"><b>${dnum(t)}</b>${mine.length ? '<i></i>' : ''}</button>`;
        }).join('')}</div>
        <p class="aw-leg"><i></i>${mio ? 'I tuoi turni' : `I turni di ${esc(n)}`}</p>
      </div>`}
      ${aw.v === 'cal' ? `<button class="mk-go" data-awq="ok" type="button">${icon('check')}<span>Fatto</span></button>` : awFine(ora, mio, c, n, t0)}
    </form>`;
  }
  function awDraw(come) {
    const box = $('#aw'), metti = () => { box.innerHTML = awInner(); awPaint(); };
    if (!box) return;
    if (!come) return metti();
    const q = come === 'su' ? null : come;
    passo(box, metti, q ? { da: q, a: '.mk-hero', intero: true } : {});
  }
  // mentre si trascina si colorano solo i giorni, senza ridisegnare il foglio
  function awPaint() {
    const f = $('#sheet .awx');
    const fr = $('#sheet .ps [data-new="back"]'); if (fr) fr.style.display = aw.v !== 'tasti' || viaPlus ? '' : 'none';
    if (!f || aw.v === 'tasti') return;
    f.querySelectorAll('[data-awd]').forEach(el => {
      const t = Number(el.dataset.awd), on = aw.from != null && t >= aw.from && t <= aw.to;
      el.classList.toggle('in', on); el.classList.toggle('a', on && t === aw.from); el.classList.toggle('z', on && t === aw.to);
      el.setAttribute('aria-pressed', on);
    });
    const [b, sm] = awSum();
    f.querySelector('.mk-hero b').textContent = b; f.querySelector('.mk-hero .lv-txt > span').textContent = sm;
    f.querySelector('.mk-go').disabled = aw.from == null;
  }
  function awTo(t) { const k = awDrag ? awDrag.k : aw.from; aw.from = Math.min(k, t); aw.to = Math.max(k, t); awPaint(); }
  function awDown(t) {
    if (aw.from != null && aw.from !== aw.to && (t === aw.from || t === aw.to)) { awDrag = { k: t === aw.from ? aw.to : aw.from }; return; } // si prende un capo e si allunga
    if (aw.from != null && aw.from === aw.to && t !== aw.from) { awDrag = { k: aw.from }; return awTo(t); } // secondo tocco: l'altro capo
    awDrag = { k: t }; aw.from = aw.to = t; awPaint();
  }
  document.addEventListener('pointerdown', e => {
    const d = e.target.closest?.('#awG [data-awd]');
    if (!d || d.disabled || !aw || e.button) return;
    e.preventDefault();
    if (e.target.hasPointerCapture?.(e.pointerId)) e.target.releasePointerCapture(e.pointerId);
    awDown(Number(d.dataset.awd));
  });
  document.addEventListener('pointermove', e => {
    if (!awDrag) return;
    const d = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('#awG [data-awd]');
    if (d && !d.disabled) awTo(Number(d.dataset.awd));
  });
  ['pointerup', 'pointercancel'].forEach(ev => document.addEventListener(ev, () => { awDrag = null; }));
  document.addEventListener('input', e => {
    const k = e.target.dataset?.awora;
    if (!k || !aw) return;
    aw[k] = AW_ORE[Number(e.target.value)] || '';
    e.target.nextElementSibling.textContent = aw[k] || '––';
    e.target.setAttribute('aria-valuetext', aw[k] || 'Nessun orario');
  });

  // ---------- Bacheca ----------
  // reazioni: emoji vere; le vecchie (up, cuore…) si leggono ancora
  const EMO_OLD = { up: '👍', cuore: '❤️', ride: '😂', bleah: '🤢' };
  const emo = v => EMO_OLD[v] || v;
  const QUICK = ['❤️', '😂', '👍', '😮', '😢', '🔥'];
  const quick = () => { const l = Object.values(cfgBa().facce || {}).filter(e => typeof e === 'string' && e); return l.length > 3 ? l.slice(0, 6) : QUICK; };
  const EMO_ALL = ['👍', '❤️', '😂', '😮', '😢', '😡', '🙏', '👏', '🔥', '🎉', '💪', '🤢', '😅', '😍', '🥳', '👀', '🧹', '🧽', '🍕', '🍺'];
  // prima emoji di un testo (anche composte, tipo 👍🏽 o 👨‍🍳)
  function firstEmoji(t) {
    const parts = 'Segmenter' in Intl ? [...new Intl.Segmenter('it', { granularity: 'grapheme' }).segment(t || '')].map(x => x.segment) : [...(t || '')];
    return parts.find(g => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(g)) || '';
  }
  // in Bacheca un evento è una riga: si apre toccandola
  // evento o cosa da fare insieme: riquadro colorato, si risponde da qui
  // una riga per cene, voti e cambi a cui ho già risposto (o che ho scritto io): si apre toccandola
  const openRows = new Set();
  function rowOf(p) {
    if (waitsForMe(p) || !['evento', 'insieme', 'sondaggio', 'cambio', 'guasto'].includes(p.type)) return null;
    if (p.type === 'guasto') return [p.solvedBy ? 'check' : guaIc(p), esc(p.titolo), guaChi(p)];
    const g = p.going || {}, y = IDS.filter(u => g[u] === true).length, m = g[me()];
    if (p.type === 'sondaggio') {
      const [e, n] = votoEsito(p);
      return ['grafico', esc(p.domanda), !n ? (votoChiuso(p) ? 'Chiuso senza voti' : 'Ancora nessun voto') : `${esc(votoChiuso(p) ? e : e.replace('Ha vinto', 'In testa'))} · ${n} su ${IDS.length}`];
    }
    if (p.type === 'cambio') {
      const old = !p.acceptedBy && (findTask(p.taskId) || {}).t < todayUtc();
      return [p.acceptedBy ? 'check' : 'swap', `${esc(p.kindLabel)}, ${esc(p.dayLabel)}`, p.acceptedBy ? (p.acceptedBy === me() ? 'Lo fai tu' : `Lo fa ${esc(nick(p.acceptedBy))}`) : old ? 'Giorno passato' : state.done[p.taskId] ? 'Già fatto' : p.to ? `Chiesto a ${p.to === me() ? 'te' : esc(nick(p.to))}` : 'Cerca un cambio'];
    }
    const past = p.type === 'evento' ? endOfDay(p.quando) < Date.now() : !insOpen(p);
    return [p.type === 'insieme' ? 'spugna' : evtTheme(p.titolo)[1], esc(p.titolo), past ? (p.solvedBy ? 'Fatto insieme' : 'Passato') : `${cap(whenLabel(p.quando, p.tuttoIlGiorno))} · ${m === true ? (y > 1 ? `ci siete in ${y}` : 'ci sei') : m === false ? 'non puoi' : y ? `${y} su ${IDS.length}` : 'ancora nessuno'}`];
  }
  // cosa c'è dentro un post, secondo il tipo
  function corpo(p) {
    const mine = p.author === me();
    let body, kind = '';
    if (p.type === 'manca') {
      kind = p.solvedBy ? 'is-done' : 'is-miss';
      body = `<div class="post-tag">${icon(iconFor(p.item))}Manca ${esc(p.item).toLowerCase()}</div>
        ${p.solvedBy ? `<p class="task-note">Preso da ${nick(p.solvedBy)}</p>` : ''}`;
    } else if (p.type === 'evento') {
      const past = endOfDay(p.quando) < Date.now();
      kind = past ? 'is-past' : '';
      if (!past) body = locandina(p);
      else body = `<div class="post-tag">${icon('calendario')}Evento passato</div>
        <p class="post-text"><b>${esc(p.titolo)}</b><br><span class="evt-when">${past ? cap(whenLabel(p.quando, p.tuttoIlGiorno)) : whenFull(p)}</span></p>
        ${p.nota ? `<p class="task-note">${esc(p.nota)}</p>` : ''}
        ${goingHtml(p)}`;
    } else if (p.type === 'guasto') {
      kind = p.solvedBy ? 'is-done' : '';
      body = `<div class="pb pb-t"><${p.solvedBy ? 'div' : `button data-evopen="${p.id}" type="button"`} class="pb-top"><span class="pb-ic">${icon(guaIc(p))}</span><span class="pb-t"><b>${esc(p.titolo)}</b><small>${guaChi(p)}</small></span>${p.solvedBy ? '' : icon('right')}</${p.solvedBy ? 'div' : 'button'}></div>${p.nota ? `<p class="task-note">${richText(p.nota)}</p>` : ''}${p.foto ? photoHtml(p.foto, p.at) : ''}${p.solvedBy || p.markedBy ? '' : `<div class="pb-btns"><button class="pb-b" data-guachi="${p.id}" type="button">Ci penso io</button></div>`}`;
    } else if (p.type === 'uscita') {
      body = `<div class="pb us-p"><div class="pb-top"><span class="pb-ic">${icon('porta')}</span><span class="pb-t"><b>${mine ? 'Hai chiuso casa' : 'Ha chiuso casa'}</b><small>${listaDi(p.fatte).length} ${listaDi(p.fatte).length === 1 ? 'cosa fatta' : 'cose fatte'} prima di uscire</small></span></div>${usciHtml(p)}</div>`;
    } else if (p.type === 'insieme') {
      kind = p.solvedBy ? 'is-done' : '';
      const yes = IDS.filter(u => (p.going || {})[u] === true);
      body = insOpen(p) ? locandina(p) : `<div class="post-tag">${icon(p.solvedBy ? 'check' : 'clock')}${p.solvedBy ? 'Fatto insieme' : 'Richiesta passata'}</div>
        <p class="post-text"><b>${esc(p.titolo)}</b></p>${yes.length ? goingHtml(p) : ''}${p.solvedBy === me() ? `<button class="link-btn" data-insundo="${p.id}" type="button">Non è ancora fatto</button>` : ''}`;
    } else if (p.type === 'sondaggio') {
      kind = 'is-poll';
      const votes = p.votes || {};
      const voters = Object.keys(votes).filter(u => PEOPLE[u]);
      const mineV = votes[me()], chiuso = votoChiuso(p), vedi = chiuso || mineV !== undefined || p.author === me();
      const opts = Array.isArray(p.opzioni) ? p.opzioni : Object.values(p.opzioni || {});
      const counts = opts.map((_, k) => voters.filter(u => votes[u] === k).length);
      const max = Math.max(0, ...counts);
      const quanti = voters.length === IDS.length ? 'Hanno votato tutti' : voters.length ? `${voters.length} su ${IDS.length} hanno votato` : 'Ancora nessun voto';
      body = `<p class="post-text gm-q"><b>${richText(p.domanda)}</b></p>
        <div class="poll">${opts.map((o, k) => {
          const n = counts[k], pct = voters.length ? Math.round(n / voters.length * 100) : 0;
          return `<button class="poll-o ${mineV === k ? 'is-mine' : ''} ${n && n === max ? 'is-top' : ''}" data-vote="${p.id}" data-o="${k}" type="button" aria-pressed="${mineV === k}" ${chiuso ? 'disabled' : ''}>
            <i style="width:${vedi ? pct : 0}%"></i>
            <span class="po-t">${mineV === k ? icon('check') : ''}${esc(o)}</span>
            <span class="po-who">${voters.filter(u => votes[u] === k).map(u => av(u, 'av-xs')).join('')}${vedi ? `<b>${pct}%</b>` : ''}</span>
          </button>`;
        }).join('')}</div>
        <p class="poll-foot">${chiuso ? `Voto chiuso · ${esc(votoEsito(p)[0])}` : `${quanti}${p.fine ? ` · ${finoA(p.fine)}` : mineV === undefined ? ' · tocca per votare' : ' · puoi cambiare il voto'}`}</p>`;
    } else if (p.type === 'cambio') {
      kind = p.acceptedBy ? 'is-done' : 'is-swap';
      const can = cambioVivo(p) && !mine && (!p.to || p.to === me());
      body = `<div class="pb ${p.acceptedBy ? 'pb-g' : 'pb-s'}">
        <div class="pb-top"><span class="pb-ic">${icon(p.acceptedBy ? 'check' : 'swap')}</span><span class="pb-t"><b>${esc(p.kindLabel)}, ${esc(p.dayLabel)}</b><small>${p.acceptedBy ? (p.acceptedBy === me() ? 'Lo fai tu' : `Lo fa ${esc(nick(p.acceptedBy))}`) : p.to ? `Chiede a ${p.to === me() ? 'te' : esc(nick(p.to))}` : 'Chi lo fa al posto mio?'}</small></span></div>
        ${p.nota ? `<p class="pb-nota">“${esc(p.nota)}”</p>` : ''}
        ${can ? `<div class="pb-btns"><button class="pb-b" data-accept="${p.id}" type="button">Lo faccio io</button></div>` : ''}
        ${p.acceptedBy === me() && canGiveBack(findTask(p.taskId)) ? `<div class="pb-btns"><button class="pb-b pb-no" data-giveback="${p.taskId}" type="button">Non posso più</button></div>` : !p.acceptedBy && mine && p.to ? `<div class="pb-btns"><button class="pb-b pb-no" data-swapall="${p.id}" type="button">Chiedi a tutti</button></div>` : ''}
      </div>`;
    } else if (p.type === 'premi') {
      body = premiHtml(p);
    } else {
      body = `${p.foto ? photoHtml(p.foto, p.at) : ''}${p.text ? `<p class="sp-t">${richText(p.text)}</p>` : ''}`;
    }
    return { body, kind };
  }
  // finita (passata, chiusa, già presa): resta una riga, che si apre toccandola
  const finita = p => p.type === 'evento' ? endOfDay(p.quando) < Date.now() : p.type === 'insieme' ? !insOpen(p) : p.type === 'sondaggio' ? votoChiuso(p) : p.type === 'cambio' ? !cambioVivo(p) : p.type === 'guasto' ? !!p.solvedBy : false;
  // una cena o una cosa da fare insieme è una locandina: il giorno, il titolo grande e le facce di chi c'è
  function locandina(p) {
    const ins = p.type === 'insieme', g = p.going || {}, d = new Date(p.quando), io = g[me()], si = IDS.filter(u => g[u] === true);
    const chi = !si.length ? 'Ancora nessuno' : si.length === IDS.length ? 'Ci siete tutti!' : si.length === 1 ? (si[0] === me() ? 'Per ora ci sei tu' : `${esc(nick(si[0]))} c'è`) : `${si.map(u => u === me() ? 'tu' : esc(nick(u))).sort(a => a === 'tu' ? 1 : -1).join(', ').replace(/, ([^,]*)$/, ' e $1')} ci ${si.includes(me()) ? 'siete' : 'sono'}`;
    return `<button class="lo-t" data-evopen="${p.id}" type="button"><span class="lo-g"><small>${EVT_DAYS[d.getDay()].slice(0, 3)}</small><b>${d.getDate()}</b><small>${MONTHS[d.getMonth()].slice(0, 3)}</small></span><span class="lo-n"><b>${esc(p.titolo)}</b><small>${cap(p.tuttoIlGiorno ? whenLabel(p.quando, true) : whenLabel(p.quando).replace(/^\w+ \d+ \w+ /, ''))}</small></span></button>
      <div class="lo-f">${IDS.map(u => `<span class="${g[u] === true ? 'si' : g[u] === false ? 'no' : ''}" title="${esc(nick(u))}">${av(u)}${g[u] === undefined ? '' : `<i>${icon(g[u] ? 'check' : 'x')}</i>`}</span>`).join('')}<small>${cap(chi)}</small></div>
      ${io === undefined ? `<div class="lo-b"><button data-rsvp="${p.id}" data-v="si" type="button">${ins ? 'Ci sto' : 'Ci sono'}</button><button class="lo-no" data-rsvp="${p.id}" data-v="no" type="button">Non posso</button></div>` : ''}`;
  }
  // un commento sotto a un post
  function commento(p, cid, c) {
    const mio = c.author === me(), su = c.a && (p.comments || {})[c.a], cu = Object.keys(c.cuori || {}).filter(u => PEOPLE[u]), io = cu.includes(me());
    return `<div class="cm" id="risp-${cid}">${av(c.author)}<div class="cm-b"><b>${mio ? 'Tu' : esc(nick(c.author))}</b><small>${ago(c.at)}</small>${su && PEOPLE[su.author] ? `<span class="cm-su">a ${su.author === me() ? 'te' : esc(nick(su.author))}: ${esc(su.text || '')}</span>` : ''}<p>${richText(c.text)}</p>
      <div class="cm-f"><button data-rispa="${p.id}" data-c="${cid}" type="button" aria-label="Rispondi a ${mio ? 'te' : esc(nick(c.author))}">Rispondi</button>${mio ? `<button data-delreply="${p.id}" data-c="${cid}" type="button">Elimina</button>` : isManager(me()) ? `<button data-gnasc="${cid}" data-id="${p.id}" type="button">Nascondi</button>` : ''}</div>
      ${mio && !cu.length ? '' : `<button class="cm-h ${io ? 'on' : ''}" ${mio ? 'disabled' : `data-cuore="${p.id}" data-c="${cid}" aria-pressed="${io}"`} type="button" aria-label="${cu.length ? `Cuori: ${cu.map(u => esc(nick(u))).join(', ')}` : 'Metti un cuore'}">${icon('cuore')}${cu.length ? `<b>${cu.length}</b>` : ''}</button>`}</div></div>`;
  }
  const tipoDi = p => { const n = (p.text || '').length; return p.type === 'post' ? (p.avviso ? 'sp-avviso' : p.foto ? 'sp-foto' : n <= 110 ? `sp-dice ${n <= 45 ? 'urla' : ''}` : 'sp-testo') : p.type === 'premi' ? 'sp-premi' : !finita(p) && (p.type === 'evento' || p.type === 'insieme') ? `sp-loca lo-${p.type === 'insieme' ? 'casa' : evtTheme(p.titolo)[0]}` : `sp-cosa co-${p.type}`; };
  const testaDi = (p, fine, nuovo) => { const mio = p.author === me(); if (p.type === 'premi') return `<header class="sp-h"><span class="av pr-casa" aria-hidden="true">${icon('casa')}</span><span><b>La casa</b><small>${ago(p.at)}</small>${nuovo ? '<i class="sp-new">nuovo</i>' : ''}</span>${fine}</header>`; return `<header class="sp-h">${av(p.author)}<span><b>${mio ? 'Tu' : esc(nick(p.author))}</b><small>${ago(p.at)}${p.editedAt ? ', modificato' : ''}</small>${nuovo ? '<i class="sp-new">nuovo</i>' : ''}</span>
          ${fissato(p) ? `<em class="sp-pin">${icon(p.avviso ? 'alert' : 'pin')}${p.avviso ? 'Importante' : 'Fissato'}</em>` : ''}
          ${fine}</header>`; };
  function reazioniDi(p, campo = '') {
    const di = {};
    Object.entries(p.reacts || {}).forEach(([u, x]) => { if (PEOPLE[u] && x) (di[emo(x)] = di[emo(x)] || []).push(u); });
    const l = Object.keys(di).sort((a, z) => di[z].length - di[a].length), cuore = !!(p.reacts || {})[me()] && emo(p.reacts[me()]) === emo('❤️');
    return `<button class="sp-p gm-cuore ${cuore ? 'on' : ''}" data-react="${p.id}" data-r="❤️" type="button" aria-pressed="${cuore}" aria-label="${cuore ? 'Togli il cuore' : 'Mi piace'}">${icon('cuore')}</button>
          <button class="sp-p" data-emopick="${p.id}" type="button" aria-haspopup="dialog" aria-expanded="false" aria-label="Scegli una reazione">${icon('faccina')}</button>
          ${campo}
          ${l.length ? `<button class="sp-r" data-whoreact="${p.id}" type="button" aria-label="Reazioni: ${l.map(x => `${esc(x)} ${di[x].map(nick).join(', ')}`).join('; ')}">${l.slice(0, 3).map(x => `<i class="emo">${esc(x)}</i>`).join('')}${l.reduce((k, x) => k + di[x].length, 0) > 1 ? `<b>${l.reduce((k, x) => k + di[x].length, 0)}</b>` : ''}</button>` : ''}`;
  }
  // Adesivi: posts/{id}/plus/{persona}/{adesivo} = { t, x, y, r, at, f, s }. f è la foto di quelli fatti in casa, s quanto è grande. x è la parte di larghezza (0-1), y i pixel dall'alto del post, r quanto è storto
  const AD_PAROLE = ['bugia', 'leggenda', 'verissimo', 'no vabbè', 'reato', 'iconico', 'cringe', 'scandalo', 'ti amo', 'chi paga?'];
  const AD_FACCE = ['😂', '🔥', '💀', '👀', '🫠', '🤡', '👑', '🍕', '💩', '💅', '🧢', '🫶'];
  const AD_FATTI = 24, adMax = () => Number(cfgAd().max) || 8;
  // quello che decide il gestore: config/ades = { on, foto, max, no: {persona}, parole, facce, viaF: {foto}, viaP: {adesivo} }
  const adParole = () => { const l = Object.values(cfgAd().parole || {}).filter(Boolean).map(String); return l.length ? l : AD_PAROLE; };
  const adFacce = () => { const l = Object.values(cfgAd().facce || {}).filter(Boolean).map(String); return l.length ? l : AD_FACCE; };
  const adAccesi = () => cfgAd().on !== false, adPosso = () => adAccesi() && !(cfgAd().no || {})[me()];
  const seme = t => [...String(t)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const adDi = p => p.type === 'manca' || !adAccesi() ? [] : Object.entries(p.plus || {}).flatMap(([u, l]) => !PEOPLE[u] || !l || typeof l !== 'object' ? [] : Object.entries(l).filter(([k, a]) => a && typeof a.t === 'string' && a.t && !(cfgAd().viaP || {})[k] && !(a.f && (cfgAd().viaF || {})[a.f])).map(([k, a]) => ({ k, u, t: a.t.slice(0, 16), x: Math.min(.95, Math.max(.05, Number(a.x) || 0)), y: Math.max(14, Number(a.y) || 0), r: Math.max(-40, Math.min(40, Number(a.r) || 0)), at: Number(a.at) || 0, f: typeof a.f === 'string' && /^\w+$/.test(a.f) ? a.f : '', s: adMis(a.s), c: a.c, m: a.m, h: a.h }))).sort((a, z) => a.at - z.at);
  // colore ed effetto: quelli scelti per quell'adesivo, se no quelli decisi dal gestore per quella parola
  const AD_COL = ['Giallo', 'Rosa', 'Nero', 'Verde', 'Rosso', 'Blu', 'Bianco', 'Viola', 'Arancio', 'Azzurro'], AD_EFF = { '': 'Fermo', balla: 'Balla', batte: 'Batte', salta: 'Salta', trema: 'Trema', gira: 'Gira', neon: 'Neon' };
  // la forma di una parola, e gli adesivi disegnati: hanno come testo 'i:nome dell'icona'
  const AD_FORME = { etichetta: 'Etichetta', fumetto: 'Fumetto', timbro: 'Timbro', nastro: 'Nastro', scoppio: 'Scoppio' };
  const AD_FORMA = { bugia: 'etichetta', leggenda: 'scoppio', verissimo: 'timbro', 'no vabbè': 'fumetto', reato: 'timbro', iconico: 'nastro', cringe: 'etichetta', scandalo: 'scoppio', 'ti amo': 'fumetto', 'chi paga?': 'fumetto' };
  const AD_DIS = { corona: 0, fantasma: 7, fiamma: 4, cuore: 1, pizza: 8, birra: 0, ride: 3, bleah: 3, bagno: 9, scopa: 3, euro: 0, divano: 7, luna: 2, caffe: 4, festa: 1, zampa: 8, casa: 5, busta: 6 };
  const adIco = t => { const n = /^i:\w+$/.test(t) ? String(t).slice(2) : ''; return n in AD_DIS ? n : ''; };
  const adNome = t => adIco(t) || t;
  const adDentro = (t, f) => f ? adImg(f) : adIco(t) ? icon(adIco(t)) : esc(t);
  const adMis = s => Math.min(2.4, Math.max(.7, Number(s) || 1)); // quanto è grande un adesivo
  const adKey = a => a.f || 's' + seme(String(a.t).toLowerCase()); // le parole possono avere punti e barre, che nel database non si possono usare
  const adStile = a => ({ ...((cfgAd().stili || {})[adKey(a)] || {}), ...(a.c != null ? { c: a.c } : {}), ...(a.m != null ? { m: a.m } : {}), ...(a.h ? { h: a.h } : {}) });
  const adEff = () => Object.entries(AD_EFF).filter(([k]) => !k || k === 'neon' || cfgAd().mossi !== false);
  const adBase = t => adIco(t) ? AD_DIS[adIco(t)] : (AD_PAROLE.includes(t) ? AD_PAROLE.indexOf(t) : seme(t.toLowerCase())) % 5; // il colore di una parola se nessuno l'ha scelto
  function adTipo(t, f = '', a = {}) {
    const o = adStile({ t, f, ...a }), c = AD_COL[o.c] ? Number(o.c) : -1, i = !f && adIco(t), w = !f && !i && firstEmoji(t) !== t;
    return `${f ? 'ad-img' : i ? 'ad-i' : w ? 'ad-w fo-' + (AD_FORME[o.h] ? o.h : AD_FORMA[t] || 'etichetta') : 'ad-e'} ${w || i || c >= 0 ? `ad-${c >= 0 ? c : adBase(t)}` : ''} ${c >= 0 ? 'ad-tinta' : ''} ${o.m && adEff().some(([k]) => k === o.m) ? 'ef-' + o.m : ''}`;
  }
  const adHtml = (p, su = 0) => { const l = adDi(p); return l.length ? `<div class="ads">${l.map(a => `<i class="ad ${adTipo(a.t, a.f, a)} ${a.u === me() ? 'mio' : ''}" data-ad="${a.k}" data-u="${a.u}" data-at="${a.at}" role="img" aria-label="Adesivo ${esc(adNome(a.t))}, di ${a.u === me() ? 'te' : esc(nick(a.u))}" style="left:${(a.x * 100).toFixed(1)}%;top:min(${Math.max(14, Math.round(a.y - su))}px, calc(100% - 22px));--r:${a.r}deg;--g:${a.s}">${adDentro(a.t, a.f)}</i>`).join('')}</div>` : ''; };
  // il commento più amato esce dal riquadro, come una nuvoletta attaccata sotto
  const cuoriDi = c => Object.keys(c.cuori || {}).filter(u => PEOPLE[u]).length;
  const votato = p => { if (cfgBa().top === false) return null; const l = commentiDi(p).filter(([, c]) => cuoriDi(c) > 1).sort((a, z) => cuoriDi(z[1]) - cuoriDi(a[1])); return l[0] || null; };
  // le parole corte stanno in un riquadro più piccolo e un po' storto, a sinistra o a destra: sempre lo stesso per quel post
  const caos = () => { const c = cfgBa().caos; return c === 0 || c === 2 ? c : 1; }; // quanto è storta la Bacheca: lo sceglie il gestore
  const posa = p => { const n = seme(p.id), foto = p.type === 'post' && p.foto && !p.avviso, corta = /urla/.test(tipoDi(p)); return caos() ? [corta ? (n % 2 ? 'st-dx' : 'st-sx') : '', corta || foto || caos() > 1 ? `--tl:${((n % 2 ? 1 : -1) * (foto ? 1.6 + n % 3 * .4 : corta ? .8 + n % 3 * .3 : .7) * (caos() > 1 && (foto || corta) ? 2 : 1)).toFixed(2)}deg` : ''] : ['', '--tl:0deg']; };
  // un post: ognuno con la sua faccia, secondo quello che racconta
  const commentiDi = p => Object.entries(p.comments || {}).filter(([k, c]) => c && PEOPLE[c.author] && c.text && !(cfgBa().viaC || {})[k]).sort((a, z) => a[1].at - z[1].at);
  const campoCm = (p, ph) => `<form class="cmf" data-form="reply" data-id="${p.id}"><div class="cmf-b"><div class="cmf-q"></div><div class="cmf-r"><textarea name="reply" rows="1" maxlength="300" placeholder="${ph}" aria-label="Commenta il post di ${p.author === me() ? 'te' : esc(nick(p.author))}" autocomplete="off" enterkeyhint="send"></textarea><button class="cmf-go" type="submit" aria-label="Invia il commento">${icon('send')}</button></div></div></form>`;
  // nella pagina un post mostra gli ultimi due commenti; toccandoli la scheda si allarga fino alla barra in basso e scorrono lì dentro
  const cmsHtml = p => { const cc = commentiDi(p); return `<div class="cms" data-id="${p.id}">${cc.length ? cc.map(([cid, c]) => commento(p, cid, c)).join('') : '<p class="cms-no">Ancora nessun commento.</p>'}</div>`; };
  let aperto = ''; // il post allargato
  const apEl = document.createElement('section');
  apEl.id = 'aperto'; apEl.hidden = true;
  apEl.addEventListener('click', e => { if (e.target.classList.contains('ap-bg')) chiudiAperto(); }); // toccando fuori si chiude
  apEl.setAttribute('role', 'dialog'); apEl.setAttribute('aria-modal', 'true');
  document.body.appendChild(apEl);
  const forma = r => { // dal riquadro a tutto lo spazio: si muovono solo posizione e ritaglio, così resta fluido
    const z = apEl.querySelector('.sp-card').getBoundingClientRect(), su = Math.max(r.top, z.top - 200), x = Math.max(0, r.left - z.left);
    return { transform: `translateY(${su - z.top}px)`, clipPath: `inset(0 ${x}px ${Math.max(0, z.height - Math.min(r.height, z.height))}px ${x}px round 26px)` };
  };
  const intera = { transform: 'none', clipPath: 'inset(0 0 0 0 round 26px)' };
  function mettiAperto() {
    const main = document.querySelector('.muro').getBoundingClientRect(), st = document.documentElement.style;
    st.setProperty('--ap-x', Math.max(6, main.left - 8) + 'px');
    const vv = window.visualViewport, tasti = isField(document.activeElement) && vv && tastieraAperta(); // con la tastiera la scheda finisce lì sopra
    st.setProperty('--ap-t', Math.max(document.querySelector('.top').offsetHeight + 4, tasti ? vv.offsetTop + 8 : 0) + 'px');
    st.setProperty('--ap-b', (tasti ? Math.max(6, window.innerHeight - (vv.offsetTop + vv.height) + 6) : window.innerHeight - document.querySelector('.nav').offsetTop) + 'px');
  }
  window.visualViewport?.addEventListener('resize', () => { if (aperto) mettiAperto(); });
  window.visualViewport?.addEventListener('scroll', () => { if (aperto) mettiAperto(); });
  window.addEventListener('resize', () => { if (aperto) mettiAperto(); });
  apEl.addEventListener('scroll', () => chiudiRb(), { capture: true, passive: true });
  function openCommenti(id, cid) {
    const p = state.posts[id] && { ...state.posts[id], id }, card = document.querySelector(`#post-${CSS.escape(id)} .sp-card`);
    if (!p || !card) return toast('Quel post non c\'è più', 'alert', 'err');
    delete rispA[id]; aperto = id;
    const r0 = card.getBoundingClientRect(), bozza = card.querySelector('.cmf textarea')?.value;
    apEl.getAnimations({ subtree: true }).forEach(a => a.cancel());
    apEl.setAttribute('aria-label', `Commenti al post di ${p.author === me() ? 'te' : nick(p.author)}`);
    apEl.innerHTML = `<div class="ap-bg"></div><article class="sp p-${p.author} ${tipoDi(p)}"><div class="sp-card">${testaDi(p, `<button class="sp-p ap-x" data-apchiudi="1" type="button" aria-label="Chiudi i commenti">${icon('x')}</button>`)}<div class="ap-s"><div class="ap-p"></div>${cmsHtml(p)}</div>${campoCm(p, 'Scrivi un commento…')}</div></article>`;
    apEl.querySelector('.ap-p').innerHTML = apCorpo(p);
    apEl.hidden = false;
    document.body.classList.add('ap-su'); seguiVelo();
    mettiAperto(); fillPhotos();
    document.getElementById('post-' + id).classList.add('is-su');
    if (bozza) { const t = apEl.querySelector('textarea'); t.value = bozza; cfAlta(t); }
    const el = cid && document.getElementById('risp-' + cid);
    if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('guarda'); }
    if (moto()) {
      apEl.querySelector('.sp-card').animate([forma(r0), intera], { duration: 420, easing: MOTO });
      apEl.querySelector('.ap-bg').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
      [...apEl.querySelectorAll('.cm, .cmf')].slice(0, 12).forEach((x, i) => x.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 340, delay: 90 + i * 22, easing: MOTO, fill: 'backwards' }));
    }
    apEl.querySelector('.ap-x').focus({ preventScroll: true });
  }
  const apCorpo = p => `${corpo(p).body && (/sp-loca/.test(tipoDi(p)) ? `<span class="sp-orma" aria-hidden="true">${icon(p.type === 'insieme' ? 'spugna' : evtTheme(p.titolo)[1])}</span>` : '')}<div class="sp-b">${corpo(p).body}</div><div class="sp-a">${reazioniDi(p)}</div>${adHtml(p, 72)}`;
  function chiudiAperto(subito) {
    if (!aperto) return;
    const casa = document.getElementById('post-' + aperto), card = casa && casa.querySelector('.sp-card'), t = apEl.querySelector('.cmf textarea'), dentro = card && card.querySelector('.cmf textarea');
    if (dentro) { dentro.value = t.value; cfAlta(dentro); } // quello che stavi scrivendo resta nel post
    delete rispA[aperto]; aperto = '';
    if (apEl.contains(document.activeElement)) document.activeElement.blur();
    document.body.classList.remove('ap-su'); seguiVelo();
    const fine = () => { if (aperto) return; apEl.hidden = true; apEl.innerHTML = ''; document.querySelectorAll('.is-su').forEach(x => x.classList.remove('is-su')); };
    if (subito || !card || !moto()) return fine();
    apEl.querySelector('.ap-s').scrollTo({ top: 0 });
    apEl.querySelector('.ap-bg').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' });
    apEl.querySelector('.sp-card').animate([intera, forma(card.getBoundingClientRect())], { duration: 340, easing: MOTO, fill: 'forwards' }).onfinish = fine;
    card.closest('.sp').querySelector('.cp')?.focus({ preventScroll: true });
  }
  // il post aperto segue i dati senza toccare la riga dove stai scrivendo
  function aggiornaAperto() {
    if (!aperto) return;
    const p = state.posts[aperto] && { ...state.posts[aperto], id: aperto };
    if (!p || screen !== 'bacheca' || lim) return chiudiAperto(true);
    document.getElementById('post-' + aperto)?.classList.add('is-su');
    const s = apEl.querySelector('.ap-s'), su = s.scrollTop, metti = (el, html) => { if (el._h !== html) { el.innerHTML = html; el._h = html; } };
    metti(apEl.querySelector('.ap-p'), apCorpo(p));
    metti(apEl.querySelector('.cms'), cmsHtml(p).replace(/^<div[^>]*>|<\/div>$/g, ''));
    if (s.scrollTop !== su) s.scrollTop = su; // riscriverlo uguale fermerebbe lo scorrimento verso il commento appena inviato
    fillPhotos();
    const mio = ultimaMia && document.getElementById('risp-' + ultimaMia);
    if (mio) { mio.classList.add('arriva'); s.scrollTo({ top: s.scrollHeight, behavior: calm() ? 'auto' : 'smooth' }); ultimaMia = ''; }
  }
  // rispondere a un commento: la citazione compare sopra la riga dove si scrive
  function rispondiA(id, cid) {
    const f = apEl.querySelector('.cmf'), c = cid && ((state.posts[id] || {}).comments || {})[cid];
    if (c) rispA[id] = cid; else delete rispA[id];
    if (!f) return;
    f.querySelector('.cmf-q').innerHTML = c ? `<div class="cmf-a"><span>A <b>${c.author === me() ? 'te' : esc(nick(c.author))}</b> ${esc(c.text || '')}</span><button data-nonrisp="${id}" type="button" aria-label="Non rispondere più a questo commento">${icon('x')}</button></div>` : '';
    f.reply.focus({ preventScroll: true }); // subito, dentro al tocco: se no su iPhone la tastiera non sale
  }
  function post(p) {
    const mio = p.author === me(), nuovo = p.at > seenMark && !mio, riga = finita(p) && rowOf(p), chiusa = riga && !openRows.has(p.id);
    const cc = commentiDi(p);
    const nuoviC = cc.filter(([, c]) => c.at > seenMark && c.author !== me()).length;
    if (chiusa) return `<article class="sp sp-fin" id="post-${p.id}"><button class="sp-card" data-brow="${p.id}" type="button" aria-expanded="false"><span class="br-ic">${icon(riga[0])}</span><span class="now-t"><b>${riga[1]}</b><small>${riga[2]}</small></span>${cc.length ? `<span class="sp-nc">${icon('chat')}${cc.length}</span>` : ''}${icon('right')}</button></article>`;
    const viva = !finita(p), tipo = tipoDi(p), [lato, storto] = posa(p), top = votato(p), sotto = top ? cc.filter(([k]) => k !== top[0]) : cc;
    return `<article class="sp p-${p.author} ${tipo} ${lato} ${top ? 'ha-top' : ''}" id="post-${p.id}" ${storto ? `style="${storto}"` : ''}>
      <div class="sp-card">
        ${viva && /sp-loca/.test(tipo) ? `<span class="sp-orma" aria-hidden="true">${icon(p.type === 'insieme' ? 'spugna' : evtTheme(p.titolo)[1])}</span>` : ''}
        ${testaDi(p, (mio && p.type !== 'premi') || (isManager(me()) && !riga) ? `<button class="sp-i" data-postmenu="${p.id}" type="button" aria-label="Altro">${icon('more')}</button>` : riga ? `<button class="sp-i" data-brow="${p.id}" type="button" aria-label="Chiudi">${icon('x')}</button>` : '', nuovo)}
        <div class="sp-b">${corpo(p).body}</div>
        <div class="sp-a">
          ${reazioniDi(p, campoCm(p, 'Commenta…'))}
        </div>
        ${sotto.length ? `<button class="cp" data-commenti="${p.id}" type="button">${sotto.slice(-2).map(([, c]) => `<span class="cp-r">${av(c.author)}<span class="cp-t"><b>${c.author === me() ? 'Tu' : esc(nick(c.author))}</b><i>${esc(c.text)}</i></span></span>`).join('')}${cc.length > 2 || nuoviC ? `<span class="cp-f">${cc.length > 2 ? `<b>Vedi tutti ${/^(8|11$)/.test(cc.length) ? 'gli' : 'i'} ${cc.length} commenti</b>` : ''}${nuoviC ? `<em>${nuoviC === 1 ? '1 nuovo' : `${nuoviC} nuovi`}</em>` : ''}</span>` : ''}</button>` : ''}
      </div>
      ${top ? `<button class="cp-top" data-commenti="${p.id}" data-c="${top[0]}" type="button" aria-label="Il commento più amato, di ${top[1].author === me() ? 'te' : esc(nick(top[1].author))}: ${esc(top[1].text)}">${av(top[1].author)}<span><b>${top[1].author === me() ? 'Tu' : esc(nick(top[1].author))}</b>${esc(top[1].text)}</span><em>${icon('cuore')}${cuoriDi(top[1])}</em></button>` : ''}
      ${adHtml(p)}
    </article>`;
  }
  // aspetta una mia risposta: cambi aperti di altri, eventi a cui non ho risposto
  function waitsForMe(p) {
    if (p.author === me()) return false;
    if (p.type === 'cambio') return cambioVivo(p) && !gaveBack(p) && (!p.to || p.to === me());
    if (p.type === 'evento') return endOfDay(p.quando) >= Date.now() && (p.going || {})[me()] === undefined;
    if (p.type === 'insieme') return insOpen(p) && (p.going || {})[me()] === undefined;
    if (p.type === 'sondaggio') return (p.votes || {})[me()] === undefined && (p.fine ? !votoChiuso(p) : Date.now() - p.at < 3 * DAY);
    if (p.type === 'post') return mentionsIn(p.text).includes(me()) && p.at > seenMark;
    return false;
  }
  // richieste con una risposta da dare (sì o no, un voto, un cambio): la striscia in alto ci porta, le più urgenti prima
  const aspetta = p => p.type !== 'post' && waitsForMe(p);
  const entro = p => p.type === 'cambio' ? findTask(p.taskId).t : p.quando || p.fine || p.at + 3 * DAY;
  // due tocchi su un messaggio: ❤️
  let tapId = '', tapAt = 0;
  document.addEventListener('click', e => {
    const a = e.target.closest?.(':is(.bacheca, #aperto) .sp:not(.sp-fin) .sp-card')?.parentElement;
    if (!a || e.target.closest('button, a, input, textarea, form')) { tapId = ''; return; }
    const id = a.id || 'aperto', now = Date.now();
    if (tapId === id && now - tapAt < 320) { tapId = ''; const b = a.querySelector('.gm-cuore:not(.on)'); cuorone(e.clientX, e.clientY); if (b) b.click(); }
    else { tapId = id; tapAt = now; }
  });
  function cuorone(x, y) {
    if (!moto()) return;
    const r = (Math.random() - .5) * 50;
    [[0, 0, 1, r], [-46, -34, .34, -28], [44, -48, .42, 24], [30, 34, .26, 12]].forEach(([dx, dy, s, g], i) => {
      const h = document.createElement('i');
      h.className = 'cuorone'; h.innerHTML = icon('cuore'); h.style.left = x + dx + 'px'; h.style.top = y + dy + 'px';
      document.body.append(h);
      const t = (z, k = 0, q = g) => `translate(-50%, calc(-50% + ${k}px)) rotate(${q}deg) scale(${z * s})`;
      h.animate([{ transform: t(0), opacity: 0 }, { transform: t(1.25), opacity: 1, offset: .22 }, { transform: t(.95), opacity: 1, offset: .36 }, { transform: t(1), opacity: 1, offset: .62 }, { transform: t(1.1, -90, g * 1.6), opacity: 0 }], { duration: 950, delay: i * 55, easing: 'ease-out', fill: 'both' }).onfinish = () => h.remove();
    });
  }
  function dayGroup(ms) {
    const d = new Date(ms); d.setHours(0, 0, 0, 0);
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const diff = Math.round((t - d) / 864e5);
    return diff <= 0 ? 'Oggi' : diff === 1 ? 'Ieri' : diff < 7 ? 'Questa settimana' : diff < 31 ? 'Questo mese' : 'Prima';
  }
  // nella chat ogni giorno ha il suo nome
  function giornoChat(ms) {
    const g = dayGroup(ms), d = new Date(ms);
    return g === 'Oggi' || g === 'Ieri' ? g : cap(d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }));
  }
  const canEdit = p => p && p.author === me() && p.type === 'post' && !!p.text && Date.now() - p.at < 10 * 60000;
  const pmRow = (attr, ic, t, sub, cls = '') => `<button class="pm-row ${cls}" ${attr} type="button"><span class="pm-ic">${icon(ic)}</span><span><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span></button>`;
  function openPostMenu(id) {
    const p = state.posts[id] && { ...state.posts[id], id }, capo = isManager(me());
    if (!p) return;
    const mio = p.author === me() && p.type !== 'premi', su = fissato(p);
    if (!mio && !capo) return;
    $('#sheet').dataset.locked = '0';
    const dove = p.type === 'post' ? 'Bacheca e in Oggi' : 'cima alla Bacheca';
    openSheet(`${foglio('msg', mio ? 'Il tuo messaggio' : p.type === 'premi' ? 'I premi del mese' : `Messaggio di ${esc(nick(p.author))}`)}
      <div class="pm-list">
        ${mio && canEdit(p) ? pmRow(`data-editpost="${id}"`, 'matita', 'Modifica', 'Si può nei primi 10 minuti') : ''}
        ${capo && !p.solvedBy ? su ? pmRow(`data-gpin="${id}" data-g="no"`, 'pin', 'Togli dai fissati', '') : `<div class="pm-fissa"><b>${icon('pin')}Fissalo in ${dove}</b><div>${[['3', '3 giorni'], ['7', 'Una settimana'], ['0', 'Finché non lo tolgo']].map(([g, t]) => `<button data-gpin="${id}" data-g="${g}" type="button">${t}</button>`).join('')}</div></div>`
          : p.type === 'post' && !p.solvedBy && !cfgBa().soloG ? pmRow(`data-pin="${id}"`, 'pin', su ? 'Togli dai fissati' : 'Fissa in alto', su ? '' : 'In cima alla Bacheca, e per 3 giorni anche in Home') : ''}
        ${capo && adDi(p).length ? pmRow(`data-gstacca="${id}"`, 'adesivo', 'Togli tutti gli adesivi', adDi(p).length === 1 ? 'Ce n\'è uno' : `Ce ne sono ${adDi(p).length}`) : ''}
        ${capo && !mio ? pmRow(`data-gvia="${id}"`, 'eyeoff', 'Nascondi a tutti', 'Lo ritrovi in Gestione, e puoi rimetterlo') : ''}
        ${mio ? pmRow(`data-del="${id}"`, 'trash', 'Elimina', '', 'pm-danger') : ''}
      </div>`);
  }
  function openEditSheet(id) {
    const p = state.posts[id];
    if (!canEdit(p)) { toast('Si può modificare solo nei primi 10 minuti', 'lock'); return closeSheet(); }
    openSheet(`${foglio('msg', 'Modifica')}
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
      const g = giornoChat(m.at);
      if (g !== lastG) { html += `<h2 class="feed-day">${g}</h2>`; lastG = g; }
      const mine = m.by === me(), next = list[i + 1];
      const tail = !next || next.by !== m.by || giornoChat(next.at) !== g;
      html += `<div class="msg ${mine ? 'mine' : 'theirs'} p-${m.by} ${tail ? 'tail' : ''} ${m.foto ? 'has-photo' : ''}">
        ${m.foto ? photoHtml(m.foto, m.at) : ''}${m.text ? `<p>${richText(m.text)}</p>` : ''}
        ${tail ? `<small>${hhmm(m.at)}</small>` : ''}
        ${m === lastMine && list[list.length - 1] === m ? `<em class="msg-seen ${seenAt >= m.at ? 'on' : ''}">${seenAt >= m.at ? `${icon('check')}Visto` : 'Inviato'}</em>` : ''}
        ${mine && Date.now() - m.at < 10 * 60000 ? `<button class="msg-del" data-dmdel="${m.id}" type="button" aria-label="Elimina">${icon('x')}</button>` : ''}
      </div>`;
    });
    return `<div class="screen chat-screen">
      ${pageHead('bacheca', `${esc(nick(p))}, solo voi due`, '', chatRow(p))}
      <div class="chat">${html || `<div class="card empty">${av(p, 'av-xl')}<p>Scrivi a ${esc(nick(p))}: lo leggete solo voi due.<br><small>Puoi mandare anche una foto: sparisce dopo ${PHOTO_DAYS} giorni.</small></p></div>`}</div>
    </div>`;
  }
  let ordine = null; // l'ordine dei post resta fermo finché guardi la pagina
  const rispA = {}; // post → commento a cui sto rispondendo
  let ultimaMia = '', attesaK = 0;
  let feedN = 30; // quanti messaggi si vedono: i più vecchi a richiesta
  const bachecaPosts = () => posts().filter(p => p.type !== 'manca' && !LIVE_TYPES.includes(p.type));
  // risposte arrivate dopo "seen" che mi riguardano: sotto un mio messaggio, dove ho scritto anch'io, o se mi chiamano con @
  const rispNuove = seen => bachecaPosts().flatMap(p => {
    const l = Object.entries(p.comments || {}).map(([cid, c]) => ({ cid, p, ...c })), mio = p.author === me() || l.some(c => c.author === me());
    return l.filter(c => c.author !== me() && PEOPLE[c.author] && c.text && c.at > seen && (mio || mentionsIn(c.text).includes(me())));
  }).sort((a, b) => b.at - a.at);
  // i post, i più vivi in cima: conta quando è stato scritto o l'ultimo commento di un altro
  function inOrdine() {
    if (!ordine) ordine = {};
    const l = bachecaPosts();
    l.forEach(p => { if (!ordine[p.id]) ordine[p.id] = Math.max(p.at, ...Object.values(p.comments || {}).filter(c => c && c.author !== me()).map(c => c.at || 0)); });
    return l.sort((a, z) => ordine[z.id] - ordine[a.id]);
  }
  const attesa = () => bachecaPosts().filter(aspetta).sort((a, z) => entro(a) - entro(z));
  function renderBacheca() {
    if (lastScreen !== 'bacheca') ordine = null;
    if (lastScreen !== 'bacheca') seenMark = Number(localStorage.getItem(LS_SEEN) || 0);
    localStorage.setItem(LS_SEEN, String(Date.now()));
    const tutti = inOrdine(), list = tutti.slice(0, feedN), pin = bachecaPosts().filter(fissato), att = attesa().length;
    const fresco = p => (p.at > seenMark && p.author !== me()) || Object.values(p.comments || {}).some(c => c && c.author !== me() && c.at > seenMark), visto = list.map(fresco).lastIndexOf(true) + 1; // dopo l'ultima novità
    const cenno = !lim && adPosso() && !localStorage.getItem('casaDemk.adesivi') && list.findIndex(p => !finita(p));
    const html = list.map((p, i) => (cenno !== false && i === cenno + 1 ? `<p class="sp-cenno">${icon('adesivo')}<span>Tocca il tasto degli adesivi e trascinane uno su un post</span></p>` : '') + (i && i === visto ? `<p class="sp-pari">${icon('check')}<span>Da qui li hai già visti</span></p>` : '') + post(p)).join('');
    const vai = att ? `<button class="gs gs-att" data-vaiatt="1" type="button"><b>${att}</b><span>${att === 1 ? 'aspetta te' : 'aspettano te'}</span></button>` : '', conChat = chatsOn();
    const striscia = att && conChat ? `<div class="gm-str">${vai}</div>` : '';
    // i messaggi fissati: foglietti attaccati in cima, di lato se sono più di uno
    const fissi = pin.length ? `<div class="fis ${pin.length > 1 ? 'tanti' : ''}">${pin.map((p, i) => `<button class="fis-n p-${p.author} ${p.avviso ? 'is-avv' : ''}" data-pinopen="${p.id}" style="--g:${i % 2 ? .9 : -.9}deg" type="button" aria-label="Messaggio fissato: ${esc(nomePost(p))}"><i>${icon('pin')}</i><b>${esc(nomePost(p))}</b><small>${p.author === me() ? 'Tu' : esc(nick(p.author))}</small></button>`).join('')}</div>` : '';
    return `<div class="screen bacheca">
      ${pageHead('bacheca', 'Bacheca', conChat ? '' : vai, chatRow('tutti') + striscia)}
      <div class="muro caos-${caos()}">
        ${lim || cfgBa().pens === false ? '' : pensieri()}
        ${fissi}
        ${html || `<div class="sp-vuoto">${icon('chat')}<b>La bacheca è tutta vostra</b><p>Racconta qualcosa, manda una foto o fai un sondaggio.</p></div>`}
        ${tutti.length > feedN ? '<button class="btn-text st-all" data-feedpiu="1" type="button">Mostra i più vecchi</button>' : ''}
      </div>
    </div>`;
  }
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
  let gWk = 0; // la settimana del ciclo che si sta guardando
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
    if (!isManager(me())) return `<div class="screen">${pageHead('gest', 'Gestione turni')}<div class="card empty">${icon('lock', 'ic-xl')}<p>Solo i gestori della casa possono cambiare i turni.</p></div></div>`;
    if (!gDraft) gDraft = newDraft();
    const d = gDraft;
    const kinds = Object.entries(d.kinds);
    const counts = Object.fromEntries(d.people.map(p => [p, 0]));
    Object.values(d.grid).forEach(c => c.forEach(([, p]) => { if (p in counts) counts[p]++; }));
    const mondays = [1, 2, 3].map(nextMonday);
    gWk = Math.min(gWk, d.weeks - 1);
    const weeksHtml = [gWk].map(w => {
      const rows = DOW1.map((l, dd) => {
        const cell = d.grid[`${w}-${dd}`] || [];
        if (!cell.length) return '';
        return `<div class="gr-row"><span class="gr-d">${DOW[dd]}</span><div class="gr-cells">${cell.map(([k, p], i) => `<button class="gr-c k-${k}" ${kStyle(d.kinds[k] || KINDS[k])} data-gcell="${w}-${dd}" data-i="${i}" type="button" aria-label="${(KINDS[k] || d.kinds[k] || KIND_FALLBACK).label}: ${nick(p)}, tocca per cambiare">${icon((d.kinds[k] || KINDS[k] || KIND_FALLBACK).icon)}${av(p, 'av-xs')}<b>${nick(p)}</b></button>`).join('')}</div></div>`;
      }).join('');
      return `<div class="gr-week">${rows || '<p class="gr-empty">Nessun turno</p>'}</div>`;
    }).join('');
    if (!gTab) return gestMenu();
    if (gTab === 'home') return gestHome();
    if (gTab === 'ades') return gestAdes();
    if (gTab === 'nov') return gestNov();
    if (gTab === 'bacheca') return gestBacheca();
    if (gTab === 'faccende') return gestFaccende();
    if (gTab === 'premi') {
      const dati = premiDati(), m = keyOf(todayUtc()).slice(0, 7), l = premi();
      return `<div class="screen gestione">
      ${pageHead('gest', 'Premi del mese', 'Gestione casa')}
      <section class="g-card">
        <h2 class="g-h g-h-ic">${icon('corona')}Chi vince cosa</h2>
        ${gTog('data-gpremi="1"', premiOn(), 'Premi accesi', premiOn() ? 'Il primo del mese escono da soli in Bacheca' : 'Nascosti: li vedi solo tu qui')}
        <p class="g-lbl">Se il mese finisse oggi</p>
        <div class="g-people ${!premiOn() ? 'g-spenta' : ''}">${l.map(x => { const w = !x.off && premioChi(x, m, dati); return `<button class="g-person pr-g ${x.off ? 'is-off' : ''}" data-gpremio="${x.id}" type="button"><span class="pr-ic">${icon(ICONS[x.ic] ? x.ic : 'stella')}</span><span class="gp-txt"><b>${esc(x.n)}</b><small>${x.off ? 'Spento' : w ? `${w.chi.map(p => esc(nick(p))).join(' e ')}, ${w.v}` : dati[x.dato] ? 'Per ora nessuno' : 'Quel dato non c\'è più'}</small></span>${w ? `<span class="g-facce">${w.chi.map(p => av(p)).join('')}</span>` : icon('matita')}</button>`; }).join('')}</div>
        <button class="g-add" data-gpremio="new" type="button">${icon('plus')}Inventa un premio</button>
      </section>
    </div>`;
    }
    if (gTab === 'membri') return gestMembri();
    return `<div class="screen gestione">
      ${pageHead('gest', 'Turni', 'Gestione casa')}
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
        ${d.weeks > 1 ? `<div class="g-wk" role="group" aria-label="Settimana">${Array.from({ length: d.weeks }, (_, w) => `<button class="${w === gWk ? 'on' : ''}" data-gwk="${w}" aria-pressed="${w === gWk}" type="button">Sett. ${w + 1}</button>`).join('')}</div>` : ''}
        ${weeksHtml}
      </section>
      <div class="g-save ${d.dirty ? 'on' : ''}">
        ${d.dirty ? `<button class="btn btn-block" data-gsave="1" type="button">${icon('check')}Salva: vale da lunedì ${fmt(d.from)}</button>
        <button class="btn-text g-reset" data-greset="1" type="button">Annulla le modifiche</button>` : '<p class="g-hint">Nessuna modifica da salvare.</p>'}
      </div>
    </div>`;
  }
  // ---------- Gestione: il menu ----------
  // quello che un gestore dovrebbe guardare: solo se c'è davvero qualcosa
  function gDaFare() {
    const l = [], finiti = riquadri().filter(x => x.on !== false && !riqVivo(x)).length, senza = guaList().filter(p => !p.markedBy && Date.now() - p.at > 2 * DAY);
    if (gDraft && gDraft.dirty) l.push(['turni', 'calendario', 'Turni cambiati ma non salvati', 'Apri e tocca Salva']);
    if (finiti) l.push(['home', 'stella', finiti === 1 ? 'Un riquadro è finito' : `${finiti} riquadri sono finiti`, 'Rinnovalo o toglilo']);
    if (senza.length) l.push(['', 'attrezzi', senza[0].titolo, 'Rotto da giorni, nessuno ci pensa', `data-evopen="${senza[0].id}"`]);
    return l;
  }
  function gestMenu() {
    const riq = riquadri().filter(riqVivo), fac = faccende(), pin = bachecaPosts().filter(fissato).length, via = gVia().length, d = gDraft, m = keyOf(todayUtc()).slice(0, 7), da = gDaFare();
    const facce = l => `<span class="gm-facce">${l.map(p => av(p)).join('')}</span>`, primo = !premiOn() ? null : premi().filter(x => !x.off).map(x => premioChi(x, m)).find(Boolean);
    const T = [
      ['home', 'orange', 'casa', 'Oggi', riq.length ? `${riq.length} ${riq.length === 1 ? 'riquadro' : 'riquadri'}` : 'Nessun riquadro', riq.map(x => riqAdesivo(x.ad)).find(Boolean) || ''],
      ['turni', 'green', 'scopa', 'Turni', `${Object.keys(d.kinds).length} tipi, ${d.people.length} persone`, ''],
      ['bacheca', 'blue', 'chat', 'Bacheca', [pin && `${pin} ${pin === 1 ? 'fissato' : 'fissati'}`, via && `${via} ${via === 1 ? 'nascosto' : 'nascosti'}`].filter(Boolean).join(', ') || 'Fissati, nascosti, caos', ''],
      ['ades', 'pink', 'adesivo', 'Adesivi', adAccesi() ? `${adParole().length + adFacce().length + adFatti().length} da attaccare` : 'Spenti', adAccesi() ? riqAdesivo('t:' + adParole()[0]) : ''],
      ['faccende', 'red', 'swap', 'Faccende', fac.length ? `${esc(fac[0].c.nome)}, ${facWhen(fac[0])}` : 'Ancora nessuna', fac.length ? facce([fac[0].who]) : ''],
      ['membri', 'purple', 'utenti', 'Coinquilini', `${IDS.length} in casa`, facce(IDS.slice(0, 4))],
      ['premi', 'gold', 'corona', 'Premi', !premiOn() ? 'Spenti' : `${premi().filter(x => !x.off).length} ogni mese`, primo ? facce(primo.chi) : ''],
      ['nov', 'teal', 'regalo', 'Novità', nvCambiata() ? 'Bozza da pubblicare' : `${nvAttive().schede.length} schede`, ''],
      ['info', 'ink', 'doc', 'Info casa', 'Wifi, numeri, contratto', '']];
    return `<div class="screen gestione">
      ${pageHead('gest', 'Gestione casa', 'Solo per i gestori')}
      <div class="gq">${[['data-avviso="1"', 'alert', 'Avviso'], ['data-griq="new-cartello"', 'matita', 'Cartello'], ['data-griq="new-conto"', 'clock', 'Conto'], ['data-gfac="new"', 'swap', 'Faccenda']].map(([a, ic, t]) => `<button ${a} type="button"><i>${icon(ic)}</i><b>${t}</b></button>`).join('')}</div>
      ${da.length ? `<h2 class="section-title">Da guardare</h2><div class="g-people gda">${da.map(([k, ic, t, s, a]) => `<button class="g-person" ${a || `data-gtab="${k}"`} type="button"><span class="gda-ic">${icon(ic)}</span><span class="gp-txt"><b>${esc(t)}</b><small>${s}</small></span>${icon('right')}</button>`).join('')}</div>` : ''}
      <h2 class="section-title">Cambia</h2>
      <div class="gm-grid">${T.map(([k, c, ic, t, sub, x], i) => `<button class="gm-tile gm-${c}" data-gtab="${k}" type="button" style="--i:${i};--g:${[-.7, .8, .6, -.8][i % 4]}deg"><i class="gm-orma" aria-hidden="true">${icon(ic)}</i><span class="gm-ic">${icon(ic)}</span><b>${t}</b><small>${sub}</small>${x ? `<span class="gm-x" aria-hidden="true">${x}</span>` : ''}</button>`).join('')}</div>
    </div>`;
  }
  const FAC_IDEE = ['Buttare la carta', 'Buttare la plastica', 'Buttare l\'umido', 'Cambiare il filtro', 'Pulire il frigo', 'Pulire il forno', 'Lavare le tende', 'Annaffiare le piante'];
  function gestFaccende() {
    const l = faccende(), idee = FAC_IDEE.filter(t => !l.some(f => f.c.nome.toLowerCase() === t.toLowerCase())).slice(0, 6);
    return `<div class="screen gestione">
      ${pageHead('gest', 'Faccende', 'Gestione casa')}
      <section class="g-card">
        <h2 class="g-h g-h-ic">${icon('swap')}Cose che si ripetono</h2>
        <p class="g-hint">Girano da sole tra di voi. Chi è di turno riceve un promemoria la mattina.</p>
        ${l.length ? `<div class="g-people">${l.map(f => `<button class="g-person" data-gfac="${f.id}" type="button">${av(f.who)}<span class="gp-txt"><b>${esc(f.c.nome)}</b><small>${cap(facWhen(f))}, ${facEvery(f.c)}</small></span>${icon('matita')}</button>`).join('')}</div>` : '<p class="g-vuoto">Ancora nessuna. Parti da una qui sotto.</p>'}
        <button class="g-add" data-gfac="new" type="button">${icon('plus')}Aggiungi una faccenda</button>
      </section>
      ${idee.length ? `<section class="g-card">
        <h2 class="g-h g-h-ic">${icon('stella')}Idee</h2>
        <div class="g-tag g-idee">${idee.map(t => `<button data-gfac="new" data-idea="${esc(t)}" type="button">${icon('plus')}<span>${t}</span></button>`).join('')}</div>
      </section>` : ''}
    </div>`;
  }
  function gestMembri() {
    const m = keyOf(todayUtc()).slice(0, 7), quanti = (n, a, b) => `${n} ${n === 1 ? a : b}`;
    return `<div class="screen gestione">
      ${pageHead('gest', 'Coinquilini', 'Gestione casa')}
      <div class="gp-l">${IDS.map((p, i) => { const s = myStats(p, m), no = (cfgAd().no || {})[p]; return `<button class="gp-c p-${p}" data-gperson="${p}" style="--g:${i % 2 ? .7 : -.7}deg" type="button">
          ${av(p)}<span class="gp-n"><b>${esc(nick(p))}${p === me() ? ' (tu)' : ''}</b><small>entra come ${esc(PEOPLE[p].login || p)}</small></span><span class="gp-m">${icon('matita')}</span>
          <span class="gp-s"><i>${quanti(s.turni, 'turno', 'turni')}</i><i>${quanti(s.spesa, 'acquisto', 'acquisti')}</i>${isManager(p) ? '<i class="is-g">gestore</i>' : ''}${isAway(p, todayUtc()) ? '<i>fuori casa</i>' : ''}${no ? '<i>niente adesivi</i>' : ''}</span>
        </button>`; }).join('')}</div>
      <button class="g-add" data-gperson="new" type="button">${icon('plus')}Aggiungi un coinquilino</button>
      <section class="g-card g-cosa">
        <h2 class="g-h g-h-ic">${icon('corona')}Cosa può fare un gestore</h2>
        <ul>${['Cambia turni, faccende e coinquilini', 'Fissa e nasconde i messaggi di tutti', 'Fa i riquadri in Oggi', 'Decide su adesivi e premi', 'Riscrive le Novità'].map(t => `<li>${icon('check')}${t}</li>`).join('')}</ul>
        <p class="g-hint g-hint-low">Per farne un altro, toccalo qui sopra e accendi Gestore.</p>
      </section>
    </div>`;
  }
  // ---------- Gestione: Home, Bacheca e adesivi ----------
  const gTog = (attr, on, t, s) => `<button class="g-tog ${on ? 'on' : ''}" ${attr} type="button" role="switch" aria-checked="${on}"><span class="gs-txt"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</span><span class="gs-knob" aria-hidden="true"><i></i></span></button>`;
  const HOME_TUTTI = [['adesso', 'In casa adesso'], ['breve', 'La casa in breve'], ['spesa', 'Spesa'], ['conti', 'Conti'], ['lav', 'Lavatrice'], ['bacheca', 'Bacheca'], ['sirio', 'Tasto del Sirio']];
  function riqStato(x) {
    if (x.on === false) return 'Nascosto';
    if (x.tipo === 'conto') { const g = Math.ceil((Date.parse(x.to) - Date.now()) / DAY); return g > 1 ? `Mancano ${g} giorni` : g === 1 ? 'Manca meno di un giorno' : riqVivo(x) ? 'È arrivato!' : 'Finito, non si vede più'; }
    if (x.tipo === 'passati') { const n = giorniDa(x.da); return n === 1 ? '1 giorno' : `${n} giorni`; }
    return riqVivo(x) ? x.to ? `Cartello fino al ${dnum(ymdToUtc(x.to))} ${MONTHS[new Date(ymdToUtc(x.to)).getUTCMonth()]}` : 'Cartello' : 'Scaduto, non si vede più';
  }
  function gestHome() {
    const l = riquadri();
    return `<div class="screen gestione">
      ${pageHead('gest', 'Oggi', 'Gestione casa')}
      <section class="g-card">
        <h2 class="g-h g-h-ic">${icon('stella')}Riquadri</h2>
        <p class="g-hint">Li vedono tutti in Oggi. Da lì li cambi al volo con la matita.</p>
        ${l.length ? `<div class="g-people">${l.map((x, i) => `<div class="g-riga"><button class="g-person ${riqVivo(x) ? '' : 'is-off'}" data-griq="${esc(x.id)}" type="button"><span class="gr-ic cdy-${esc(x.col || 'notte')}">${riqAdesivo(x.ad) || icon(RIQ_TIPI[x.tipo][0])}</span><span class="gp-txt"><b>${esc(x.titolo || 'Senza titolo')}</b><small>${riqStato(x)}</small></span></button>${i ? `<button class="g-su" data-griqsu="${esc(x.id)}" type="button" aria-label="Sposta ${esc(x.titolo)} più su">${icon('right')}</button>` : ''}</div>`).join('')}</div>` : ''}
        <button class="g-add" data-griq="new" type="button">${icon('plus')}Nuovo riquadro</button>
      </section>
      <section class="g-card">
        <h2 class="g-h g-h-ic">${icon('casa')}Cosa si vede in Oggi</h2>
        <p class="g-hint">Quello che spegni sparisce a tutti. Il resto ognuno lo sceglie dal suo profilo.</p>
        <div class="g-ppl">${HOME_TUTTI.map(([k, t]) => `<button class="g-p ${mioNo(k) ? '' : 'on'}" data-ghome="${k}" type="button" aria-pressed="${!mioNo(k)}">${icon(mioNo(k) ? 'x' : 'check')}${t}</button>`).join('')}</div>
      </section>
      <section class="g-card">
        <h2 class="g-h g-h-ic">${icon('tram')}Giorni speciali del Sirio</h2>
        <p class="g-hint">Domeniche e feste le so già. Qui scrivi scioperi e corse straordinarie.</p>
        ${Object.entries(sirioSpecials()).filter(([k]) => k >= ymdOf(new Date())).sort().map(([k, x]) => `<button class="g-person gsr-day" data-gsir="${k}" type="button"><span class="gp-txt"><b>${cap(new Date(k + 'T12:00').toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' }))}</b><small>${x.off ? 'Non passa' : `Solo ${x.da}–${x.a}${x.da2 ? ` e ${x.da2}–${x.a2}` : ''}`}${x.nota ? ` · ${esc(x.nota)}` : ''}</small></span>${icon('matita')}</button>`).join('')}
        <button class="g-add" data-gsir="new" type="button">${icon('plus')}Aggiungi un giorno</button>
      </section>
    </div>`;
  }
  const gVia = () => [ // quello che è nascosto: messaggi e commenti
    ...Object.keys(nascosti()).filter(id => (state.posts || {})[id]).map(id => { const p = state.posts[id]; return ['via', id, p.author, nomePost(p), 'Messaggio']; }),
    ...Object.entries(cfgBa().viaC || {}).filter(([c, id]) => (((state.posts || {})[id] || {}).comments || {})[c]).map(([c, id]) => { const x = state.posts[id].comments[c]; return ['viaC', c, x.author, x.text, 'Commento']; })
  ];
  function gestBacheca() {
    const f = bachecaPosts().filter(fissato), via = gVia();
    return `<div class="screen gestione">
      ${pageHead('gest', 'Bacheca', 'Gestione casa')}
      <section class="g-card">
        <h2 class="g-h g-h-ic">${icon('pin')}Fissati</h2>
        <p class="g-hint">In Bacheca tocca i tre puntini di un messaggio, di chiunque, per fissarlo o nasconderlo.</p>
        ${f.map(p => `<div class="g-person">${av(p.author)}<span class="gp-txt"><b>${esc(nomePost(p))}</b><small>${esc(nick(p.author))}${fissoG(p.id) && fissoG(p.id).fino ? `, ${finoA(fissoG(p.id).fino)}` : ''}</small></span><button class="g-mini" data-gpin="${p.id}" data-g="no" type="button">Togli</button></div>`).join('') || '<p class="g-vuoto">Nessun messaggio fissato</p>'}
      </section>
      <section class="g-card">
        <h2 class="g-h g-h-ic">${icon('alert')}Avvisi importanti</h2>
        <button class="g-add" data-avviso="1" type="button">${icon('plus')}Scrivi un avviso per tutti</button>
        <p class="g-lbl">Quanto restano in Oggi</p>
        <div class="g-wk" role="group" aria-label="Quanto restano in Oggi">${[[3, '3 giorni'], [7, '7 giorni'], [14, '14 giorni']].map(([g, t]) => { const on = (Number(cfgBa().avvG) || 14) === g; return `<button class="${on ? 'on' : ''}" data-gavv="${g}" aria-pressed="${on}" type="button">${t}</button>`; }).join('')}</div>
        ${gTog('data-gba="soloG"', !!cfgBa().soloG, 'Fissano solo i gestori', 'Gli altri non possono mettere messaggi in cima')}
      </section>
      ${via.length ? `<section class="g-card">
        <h2 class="g-h g-h-ic">${icon('eyeoff')}Nascosti a tutti</h2>
        ${via.map(([k, id, a, t, che]) => `<div class="g-person">${av(a)}<span class="gp-txt"><b>${esc(t)}</b><small>${che} di ${esc(nick(a))}</small></span><button class="g-mini" data-grimetti="${esc(id)}" data-g="${k}" type="button">Rimetti</button></div>`).join('')}
      </section>` : ''}
      <section class="g-card">
        <h2 class="g-h g-h-ic">${icon('ruota')}Quanto caos</h2>
        <div class="g-tre" role="group" aria-label="Quanto caos">${[[0, 'Ordinata'], [1, 'Un po\' storta'], [2, 'Tutta storta']].map(([k, t]) => `<button class="${caos() === k ? 'on' : ''}" data-gcaos="${k}" aria-pressed="${caos() === k}" type="button"><i class="gc-${k}"><u></u><u></u><u></u></i>${t}</button>`).join('')}</div>
        ${gTog('data-gba="pens"', cfgBa().pens !== false, 'Pensieri', 'Le frasi di un giorno in cima')}
        ${gTog('data-gba="top"', cfgBa().top !== false, 'Commento più amato', 'Salta fuori dal messaggio')}
      </section>
      <section class="g-card">
        <h2 class="g-h g-h-ic">${icon('faccina')}Reazioni veloci</h2>
        <p class="g-hint">Le sei che escono per prime. Tocca quella da cambiare.</p>
        <div class="g-fac">${quick().map((e, i) => `<button data-gfaccia="${i}" type="button" aria-label="Cambia ${e}">${e}</button>`).join('')}</div>
      </section>
      <section class="g-card">
        <h2 class="g-h g-h-ic">${icon('chat')}Chat private</h2>
        ${gTog('data-gchats="1"', chatsOn(), 'Chat private', chatsOn() ? 'Ognuno può scrivere da solo a un coinquilino' : 'Spente: si scrive solo in Bacheca, tutti insieme')}
        <p class="g-hint g-hint-low">Le foto della Bacheca spariscono da sole dopo ${PHOTO_DAYS} giorni.</p>
      </section>
    </div>`;
  }
  // ---------- Gestione: le Novità, riscritte dal gestore ----------
  function gestNov() {
    const n = nvBozza(), diversa = nvCambiata();
    return `<div class="screen gestione">
      ${pageHead('gest', 'Novità', 'Gestione casa')}
      <section class="g-card">
        <h2 class="g-h g-h-ic">${icon('regalo')}Le schede</h2>
        <p class="g-hint">${diversa ? 'È una bozza: gli altri non vedono ancora le modifiche.' : 'Sono quelle che vedono tutti.'}</p>
        <div class="g-people">
          <button class="g-person" data-gnvtit="1" type="button"><span class="gr-ic nv-qui" style="--c:#1b2030">${icon('matita')}</span><span class="gp-txt"><b>${esc([n.titolo, n.ver].filter(Boolean).join(' ') || 'Senza titolo')}</b><small>Il titolo in alto</small></span></button>
          ${n.schede.map((x, i) => `<div class="g-riga"><button class="g-person" data-gnv="${i}" type="button"><span class="gr-ic nv-qui" style="--c:${NV_COL[x.c][0]}">${icon(NV_PEZZI[x.p][0])}</span><span class="gp-txt"><b>${esc(x.t || 'Senza titolo')}</b><small>${NV_PEZZI[x.p][1]}</small></span></button>${i ? `<button class="g-su" data-gnvsu="${i}" type="button" aria-label="Sposta ${esc(x.t)} più su">${icon('right')}</button>` : ''}</div>`).join('')}
        </div>
        ${n.schede.length < NV_MAX ? `<button class="g-add" data-gnv="new" type="button">${icon('plus')}Nuova scheda</button>` : ''}
      </section>
      <button class="btn btn-block nv-ved" data-gnvvedi="1" type="button">${icon('eye')}Guarda come viene</button>
      <section class="g-card">
        <h2 class="g-h g-h-ic">${icon('bolle')}Schermata libera</h2>
        <p class="g-hint">${lavyCfg().off ? 'Ora è spenta.' : 'Si apre da sola una volta su ogni telefono.'}</p>
        <div class="g-people">
          <button class="g-person" data-gnvlavymod="1" type="button"><span class="gr-ic nv-qui" style="--c:#0b71aa">${icon('matita')}</span><span class="gp-txt"><b>${esc(lavyCfg().titolo)}</b><small>Tocca per cambiarla</small></span></button>
          <button class="g-person" data-gnvlavy="1" type="button"><span class="gr-ic nv-qui" style="--c:#1b2030">${icon('eye')}</span><span class="gp-txt"><b>Guardala</b><small>Come la vedono gli altri</small></span></button>
        </div>
      </section>
      ${diversa ? `<button class="btn btn-block nv-pub" data-gnvpub="1" type="button">${icon('check')}Pubblica</button>
      <button class="btn btn-block nv-pub is-avv" data-gnvpub="2" type="button">${icon('send')}Pubblica e avvisa tutti</button>` : ''}
      ${JSON.stringify(n) !== JSON.stringify(nvPartenza()) ? '<button class="btn-text g-reset" data-gnvbase="1" type="button">Rimetti quelle di partenza</button>' : ''}
    </div>`;
  }
  const nvSalva = (n, t) => { const prima = cfg().novitaB ? copyOf(cfg().novitaB) : null; return setPath('config/novitaB', n).then(() => { render(); nvPulisci(prima); toast(t, 'check', 'ok', putBack('config/novitaB', prima)); }).catch(() => {}); };
  // le foto che non stanno più né nella bozza né in quelle pubblicate si cancellano
  function nvPulisci(prima) {
    if (!prima) return;
    setTimeout(() => { const usa = [cfg().novita, cfg().novitaB].flatMap(n => n ? nvPuliti(n).schede.map(x => x.foto) : []); nvPuliti(prima).schede.filter(x => x.foto && x.fby === me() && !usa.includes(x.foto)).forEach(x => setPath(`foto/${x.foto}`, null, true, true).catch(() => {})); }, 9000);
  }
  function openNovSheet(id) {
    const n = nvBozza(), nuova = id === 'new', x = nuova ? { c: n.schede.length % NV_COL.length, t: '', x: '', v: '', p: 'messaggio', a: NV_PEZZI.messaggio[2][1], b: NV_PEZZI.messaggio[3][1], foto: '', fby: '' } : n.schede[Number(id)];
    if (!x) return;
    $('#sheet').dataset.locked = '0';
    riqF = { id: x.foto, data: '', by: x.fby };
    openSheet(`${foglio('novita', nuova ? 'Nuova scheda' : 'Cambia la scheda')}
      <form class="sheet-form" data-form="gnov" data-id="${id}">
        <div id="nvP" class="nv-prova"></div>
        <label class="field"><span>Titolo</span><input class="input" name="t" maxlength="40" value="${esc(x.t)}" placeholder="Es. Si può votare il film" autocomplete="off"></label>
        <label class="field"><span>Testo</span><textarea class="input textarea" name="x" maxlength="160" rows="3" placeholder="Spiegalo come lo diresti a loro">${esc(x.x)}</textarea></label>
        <p class="g-lbl">Pezzo di interfaccia</p>
        <div class="nv-pz">${Object.entries(NV_PEZZI).map(([k, [ic, t]]) => `<label><input type="radio" name="p" value="${k}" ${k === x.p ? 'checked' : ''}><span>${icon(ic)}${t}</span></label>`).join('')}</div>
        <div id="nvAB" class="nv-ab"></div>
        <div class="rq-fo ${x.foto ? 'ha' : ''}" id="rqF"><button class="rq-fb" data-pickphoto="griq" type="button">${icon('camera')}<span>${x.foto ? 'Cambia foto' : 'Aggiungi una foto'}</span></button><button class="rq-fv" data-griqvia="1" type="button">${icon('trash')}Togli</button></div>
        <p class="g-lbl">Colore</p>
        <div class="rq-cols">${NV_COL.map(([h, l], i) => `<label style="--b:${h};--o:#fff"><input type="radio" name="c" value="${i}" aria-label="${l}" ${i === x.c ? 'checked' : ''}><span>${icon('check')}</span></label>`).join('')}</div>
        <p class="g-lbl">Toccandola apre</p>
        <div class="nv-pz nv-vai">${Object.entries(NV_VAI).map(([k, t]) => `<label><input type="radio" name="v" value="${k}" ${k === x.v ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>
        <button class="btn btn-block" type="submit">${icon('check')}Salva nella bozza</button>
        ${nuova || n.schede.length < 2 ? '' : `<div class="ad-az"><button data-gnvdel="${id}" type="button">${icon('trash')}Elimina</button></div>`}
      </form>`);
    nvCampi(x); nvProva();
  }
  // le scritte che servono al pezzo scelto
  function nvCampi(x) {
    const f = $('#sheet [data-form="gnov"]'), [, , a, b] = NV_PEZZI[x.p], campo = (n, l, v) => l ? `<label class="field"><span>${l[0]}</span><input class="input" name="${n}" maxlength="40" value="${esc(v)}" autocomplete="off"></label>` : '';
    const ades = [...new Set([...(x.p === 'adesivi' && x.b ? [x.b] : []), ...Object.keys(AD_DIS).map(t => 't:i:' + t), ...adFatti().map(y => 'f:' + y.f), ...adParole().map(t => 't:' + t), ...adFacce().map(t => 't:' + t)])];
    $('#nvAB').innerHTML = campo('a', a, x.a) + (x.p === 'adesivi' ? `<p class="g-lbl">Adesivo</p><div class="rq-ads">${ades.map(t => `<label><input type="radio" name="b" value="${esc(t)}" ${t === x.b ? 'checked' : ''}><span>${riqAdesivo(t)}</span></label>`).join('')}</div>` : campo('b', b, x.b));
    f.dataset.p = x.p; $('#rqF').hidden = x.p !== 'foto'; adRiempi();
  }
  const nvDaForm = f => ({ c: Number(f.c.value) || 0, t: f.t.value.trim(), x: f.x.value.trim(), v: f.v.value, p: f.p.value, a: f.a ? f.a.value.trim() : '', b: f.b ? f.b.value.trim() : '', ...(f.p.value === 'foto' && riqF.id ? { foto: riqF.id, fby: riqF.by } : { foto: '', fby: '' }) });
  function nvProva() {
    const f = $('#sheet [data-form="gnov"]');
    if (!f) return;
    const x = nvDaForm(f);
    $('#nvP').innerHTML = nvScheda({ ...x, t: x.t || 'Il titolo', x: x.x || 'Qui va il testo.' }, 'div'); fillPhotos();
  }
  document.addEventListener('input', e => {
    const f = e.target.closest?.('[data-form="gnov"]');
    if (!f) return;
    if (f.p.value !== f.dataset.p) { const P = NV_PEZZI[f.p.value]; nvCampi({ p: f.p.value, a: P[2] ? P[2][1] : '', b: P[3] ? P[3][1] : '' }); nvProva(); if (moto()) nwScena($('#nvP'), 0); return; }
    nvProva();
  });
  function nvPubblica(avvisa) {
    const n = nvBozza();
    if (!n.schede.length) return toast('Serve almeno una scheda', 'info', 'info');
    conferma({ ic: 'regalo', t: 'Pubblicare le Novità?', s: avvisa ? 'Si aprono a tutti appena entrano. In più arrivano un avviso in Oggi e una notifica.' : 'Si aprono a tutti appena entrano nell\'app.', si: 'Pubblica' }).then(ok => {
      if (!ok) return;
      const pub = Date.now(), prima = cfg().novita ? copyOf(cfg().novita) : null;
      setPath('config/novita', { ...n, pub, base: NEWS_VER }).then(() => {
        localStorage.setItem(LS_NOVCASA, String(pub)); render(); nvPulisci(prima);
        if (avvisa) setPath(`posts/v${pub}`, { type: 'post', avviso: true, pinned: true, text: 'Ci sono novità in casa DEMK!', author: me(), at: pub }).catch(() => {});
        colpo(null, 'Pubblicate!', 'regalo', 30);
      }).catch(() => {});
    });
  }
  function gestAdes() {
    const fatti = adFatti(true), via = cfgAd().viaF || {}, on = adAccesi();
    const lista = (k, l, t, ph, n) => `<section class="g-card"><h2 class="g-h g-h-ic">${icon(k === 'parole' ? 'matita' : 'faccina')}${t}</h2>
        <div class="g-tag">${l.map(v => `<button class="ad ${adTipo(v)}" data-gadst="${esc(v)}" data-k="${k}" type="button" aria-label="Cambia ${esc(v)}">${esc(v)}</button>`).join('')}</div>
        <form class="ad-f" data-form="gadn" data-k="${k}"><input name="v" maxlength="${n}" autocomplete="off" enterkeyhint="done" placeholder="${ph}" aria-label="${ph}"><button type="submit" aria-label="Aggiungi">${icon('plus')}</button></form>
        ${cfgAd()[k] ? `<button class="btn-text g-reset" data-gadreset="${k}" type="button">Rimetti quelle di partenza</button>` : ''}</section>`;
    return `<div class="screen gestione">
      ${pageHead('gest', 'Adesivi', 'Gestione casa')}
      <section class="g-card">
        <h2 class="g-h g-h-ic">${icon('adesivo')}Regole</h2>
        ${gTog('data-gad="on"', on, 'Adesivi', on ? 'Accesi in Bacheca' : 'Spenti: non si vedono neanche quelli già attaccati')}
        ${on ? `${gTog('data-gad="foto"', cfgAd().foto !== false, 'Farli con le foto', 'Il tasto Crea')}
        ${gTog('data-gad="mossi"', cfgAd().mossi !== false, 'Effetti che si muovono', 'Balla, Batte, Salta, Trema e Gira')}
        <div class="g-row"><span>A testa per ogni messaggio</span><div class="g-step"><button data-gadmax="-1" type="button" aria-label="Di meno">–</button><b>${adMax()}</b><button data-gadmax="1" type="button" aria-label="Di più">+</button></div></div>
        <p class="g-lbl">Chi li può attaccare</p>
        <div class="g-ppl">${IDS.map(p => { const si = !(cfgAd().no || {})[p]; return `<button class="g-p ${si ? 'on' : ''}" data-gadno="${p}" type="button" aria-pressed="${si}">${av(p, 'av-xs')}${esc(nick(p))}</button>`; }).join('')}</div>` : ''}
      </section>
      ${on ? `<section class="g-card">
        <h2 class="g-h g-h-ic">${icon('forbici')}Fatti in casa</h2>
        <p class="g-hint">${fatti.length ? 'Toccane uno per dargli un colore o un effetto, o per toglierlo a tutti.' : 'Quando qualcuno ne fa uno da una foto, lo trovi qui.'}</p>
        <div class="g-ad">${fatti.map(x => `<button class="${adTipo('', x.f)} ${via[x.f] ? 'via' : ''}" data-gadst="${esc(x.f)}" data-k="foto" type="button" aria-label="Adesivo di ${esc(nick(x.u))}">${adImg(x.f)}${av(x.u, 'av-xs')}${via[x.f] ? `<i>${icon('eyeoff')}</i>` : ''}</button>`).join('')}</div>
      </section>
      ${lista('parole', adParole(), 'Parole', 'Aggiungi una parola', 16)}
      ${lista('facce', adFacce(), 'Faccine', 'Aggiungi una faccina', 8)}` : ''}
    </div>`;
  }
  // le parti comuni degli editor (riquadri e schermata libera): schede, interruttori, effetti
  const FX_EMO = { '': '😌', festa: '🎉', neve: '❄️', stelle: '✨', matto: '🫧', disco: '🪩', fuochi: '🎆' };
  const edTabs = l => `<div class="ad-tab ed-tab" role="tablist">${l.map(([k, ic, t], i) => `<button class="${i ? '' : 'on'}" data-schtab="${k}" type="button" role="tab" style="--c:${ED_COL[ic]}">${icon(ic)}${t}</button>`).join('')}</div>`;
  const edPan = (k, dentro, on) => `<div class="ed-p ${on ? 'on' : ''}" data-p="${k}">${dentro}</div>`;
  const ED_COL = { matita: '#2f63d8', check: '#2b8000', camera: '#c94a08', adesivo: '#c01f6c', stella: '#7a3fd0', casa: '#0b71aa', festa: '#c9302c' };
  const edG = (ic, t, dentro, col) => `<section class="ed-g" style="--c:${col || ED_COL[ic] || '#2f63d8'}"><h3>${icon(ic)}${t}</h3>${dentro}</section>`;
  const edColori = v => `<div class="rq-cols">${CD_COLS.map(([k, l]) => `<label class="cdy-${k}"><input type="radio" name="col" value="${k}" aria-label="${l}" ${k === v ? 'checked' : ''}><span>${icon('check')}</span></label>`).join('')}</div>`;
  // gli sfondi si scelgono guardandoli, nel colore della casella
  const edSfondi = (v, col) => edScelta('bg', RIQ_BG.map(([k, t]) => [k, `<i class="ed-mini cdy-${col} ${k ? 'bg-' + k : ''}" data-bg="${k}">${k === 'eco' ? '🎉' : ''}</i>${t}`]), v || '', 'ed-bg');
  const edMini = (f, col) => f.querySelectorAll('.ed-mini').forEach(m => { m.className = `ed-mini cdy-${col} ${m.dataset.bg ? 'bg-' + m.dataset.bg : ''}`; });
  const edProva = f => f.dataset.form === 'glavy' ? schProva(f) : riqProva();
  const edStato = f => JSON.stringify([...new FormData(f)].filter(([n]) => n !== 'ri')) + riqF.id;
  const edSalvato = () => { const f = $('#sheet .sheet-form.ed'); if (f) f.dataset.ok = '1'; };
  // scorrendo le impostazioni l'anteprima si fa piccola; il margine tiene il posto, così la pagina non salta
  function edStringi(sh) {
    const top = sh.querySelector('.ed-top');
    if (!top) return;
    const giu = sh.scrollTop - top.parentElement.offsetTop, stretta = top.classList.contains('stretta');
    if (!stretta && giu > 40) { const h = top.offsetHeight; top.classList.add('stretta'); top.style.marginBottom = `${Math.max(0, h - top.offsetHeight)}px`; }
    else if (stretta && giu < 8) { top.classList.remove('stretta'); top.style.marginBottom = ''; }
  }
  document.addEventListener('scroll', e => { if (e.target.id === 'sheet') edStringi(e.target); }, true);
  const edTg = (n, t, on) => `<label class="tg"><span>${t}</span><input type="checkbox" name="${n}" ${on ? 'checked' : ''}><i aria-hidden="true"></i></label>`;
  const edScelta = (n, l, v, cls = '') => `<div class="pr-v ${cls}">${l.map(([k, t]) => `<label><input type="radio" name="${n}" value="${k}" ${v === k ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
  const edFx = x => `${edScelta('fx', RIQ_FX.map(([k, t]) => [k, `<em class="ed-fxm scr-card ${k ? 'fx-' + k : ''}" aria-hidden="true">${k ? riqFx({ fx: k }) : FX_EMO[k]}</em>${t}`]), x.fx || '', 'ed-fx')}
        <div class="ed-forza">${edScelta('forza', RIQ_FORZA, x.forza || '', 'in3')}</div>
        <label class="field ed-piove"><span>Cosa piove</span><input class="input" name="piove" maxlength="16" value="${esc(x.piove || '')}" placeholder="Fino a 4 emoji, es. 🍕🎂" autocomplete="off"></label>
        ${edTg('luci', 'Lucine', x.luci)}`;
  function schTab(f, k) {
    f.querySelectorAll('[data-schtab]').forEach(b => b.classList.toggle('on', b.dataset.schtab === k));
    f.querySelectorAll('.ed-p').forEach(p => p.classList.toggle('on', p.dataset.p === k));
    const s = f.closest('.sheet'), top = f.querySelector('.ed-top');
    if (s && top && top.classList.contains('stretta')) s.scrollTop = f.offsetTop + 41;
  }
  // se manca un campo obbligatorio in una scheda chiusa, si apre quella
  document.addEventListener('invalid', e => { const p = e.target.closest?.('.ed-p'); if (p) schTab(p.closest('form'), p.dataset.p); }, true);
  // scegliere che riquadro fare, poi il foglio con l'anteprima che cambia mentre scrivi
  function openRiqSheet(id) {
    if (!isManager(me())) return;
    $('#sheet').dataset.locked = '0';
    if (id === 'new') return openSheet(`${foglio('riquadro', 'Nuovo riquadro')}<div class="pm-list">${Object.entries(RIQ_TIPI).map(([k, [ic, t, s]]) => pmRow(`data-griq="new-${k}"`, ic, t, s)).join('')}</div>`);
    const nuovo = /^new-/.test(id), x = nuovo ? { tipo: id.slice(4), titolo: '', col: { conto: 'viola', passati: 'verde', cartello: 'giallo' }[id.slice(4)], ad: { conto: 't:🎉', passati: 't:👀', cartello: '' }[id.slice(4)], da: ymdOf(new Date()) } : riquadri().find(y => y.id === id);
    if (!x) return;
    const dt = x.tipo === 'conto' && x.to ? new Date(Date.parse(x.to)) : new Date(Date.now() + 7 * DAY), ora = x.to && x.tipo === 'conto' ? hhmm(dt) : '20:00';
    const scelta = (n, l, v) => `<div class="pr-v">${l.map(([k, t]) => `<label><input type="radio" name="${n}" value="${k}" ${v === k ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
    const ades = ['', ...(x.ad && ![...adFacce(), ...adParole()].includes(x.ad.slice(2)) && !adIco(x.ad.slice(2)) && !adFatti().some(a => 'f:' + a.f === x.ad) ? [x.ad] : []), ...adFatti().map(a => 'f:' + a.f), ...Object.keys(AD_DIS).map(t => 't:i:' + t), ...adFacce().map(t => 't:' + t), ...adParole().map(t => 't:' + t)];
    riqF = { id: x.foto || '', data: '', by: x.fby || '' }; riqSel = '';
    openSheet(`${foglio('riquadro', nuovo ? RIQ_TIPI[x.tipo][1] : 'Cambia il riquadro').replace(/(<span class="ps-ic">)[\s\S]*?(<\/span>)/, `$1${icon(RIQ_TIPI[x.tipo][0])}$2`)}
      <form class="sheet-form ed" data-form="griq" data-id="${esc(id)}" data-tipo="${x.tipo}">
        <input type="hidden" name="el" value="${esc(JSON.stringify(x.el || {}))}">
        <div class="ed-top"><div id="rqP" class="rq-prova"></div>
        <div id="rqB" class="rq-barra"></div>
        ${edTabs([['testi', 'matita', 'Testi'], ['foto', 'camera', 'Foto'], ['stile', 'stella', 'Stile'], ['effetti', 'festa', 'Effetti']])}</div>
        ${edPan('testi', edG('matita', 'Le scritte', `<label class="field"><span>${x.tipo === 'cartello' ? 'Scritta grande' : 'Titolo'}</span><input class="input" name="titolo" maxlength="60" value="${esc(x.titolo || '')}" placeholder="${{ conto: 'Es. Capodanno', passati: 'Es. Senza rompere bicchieri', cartello: 'Es. Sabato si pulisce tutti!' }[x.tipo]}" autocomplete="off"></label>
        ${x.tipo === 'conto' ? `<div class="field-row"><label class="field"><span>Giorno</span><input class="input" name="day" type="date" required value="${ymdOf(dt)}"></label><label class="field"><span>Ora</span><input class="input" name="time" type="time" required value="${ora}"></label></div>` : ''}
        ${x.tipo === 'passati' ? `<label class="field"><span>Ultima volta</span><input class="input" name="day" type="date" required max="${ymdOf(new Date())}" value="${esc(x.da)}"></label>${nuovo ? '' : `<button class="btn btn-block rq-succ" data-griqzero="${esc(id)}" type="button">${icon('swap')}È successo di nuovo: riparti da zero</button>`}` : ''}
        <label class="field"><span>Testo <em>se vuoi</em></span><textarea class="input textarea" name="sub" maxlength="400" rows="3" placeholder="Scrivi quello che vuoi, anche a capo">${esc(x.sub || '')}</textarea></label>
        ${x.tipo === 'conto' ? `<label class="field"><span>Quando arriva a zero</span><input class="input" name="fine" maxlength="40" value="${esc(x.fine || '')}" placeholder="Ci siamo!" autocomplete="off"></label>` : ''}
        ${x.tipo === 'cartello' ? `<label class="field"><span>Toglilo da solo dopo il <em>se vuoi</em></span><input class="input" name="day" type="date" min="${ymdOf(new Date())}" value="${esc(x.to || '')}"></label>` : ''}`), true)}
        ${edPan('foto', edG('camera', 'La foto', `<div class="rq-fo ${x.foto ? 'ha' : ''}" id="rqF"><button class="rq-fb" data-pickphoto="griq" type="button">${icon('camera')}<span>${x.foto ? 'Cambia foto' : 'Aggiungi una foto'}</span></button><button class="rq-fv" data-griqvia="1" type="button">${icon('trash')}Togli</button>
          ${scelta('sf', [['no', 'Foto sopra'], ['si', 'Foto sfondo']], x.sf ? 'si' : 'no')}</div>`) + edG('adesivo', 'Adesivo', `<div class="rq-ads">${ades.map(a => `<label><input type="radio" name="ad" value="${esc(a)}" ${a === (x.ad || '') ? 'checked' : ''}><span>${a ? riqAdesivo(a) : 'Senza'}</span></label>`).join('')}</div>
        <input class="input" name="adt" maxlength="16" autocomplete="off" placeholder="Oppure scrivilo tu" aria-label="Scrivi il tuo adesivo">`))}
        ${edPan('stile', edG('stella', 'Colore', edColori(x.col || 'notte')) + edG('adesivo', 'Sfondo', edSfondi(x.bg, x.col || 'notte'), '#0b7a6e')
          + edG('casa', 'Nella Home', `${edScelta('su', [['cima', 'Sopra tutto'], ['alto', 'In alto'], ['fondo', 'In fondo']].map(([k, t]) => [k, `<i class="ed-pos p-${k}" aria-hidden="true"><b></b><b></b><b></b></i>${t}`]), riqDove(x), 'in3 ed-dove')}${edTg('cen', 'Testo al centro', x.cen)}${edTg('storto', 'Un po\' storto', x.storto)}`))}
        ${edPan('effetti', edG('festa', 'Effetti', edFx(x)))}
        ${nuovo ? '' : `<div class="ad-az"><button data-griqon="${esc(id)}" type="button">${icon(x.on === false ? 'eye' : 'eyeoff')}${x.on === false ? 'Mostra' : 'Nascondi'}</button><button data-griqdel="${esc(id)}" type="button">${icon('trash')}Elimina</button></div>`}
        <div class="ed-foot"><button class="btn btn-block" type="submit">${icon('check')}${nuovo ? 'Mettilo in Oggi' : 'Salva'}</button></div>
      </form>`);
    riqProva(); adRiempi();
    const f = $('#sheet [data-form="griq"]'); f.style.setProperty('--wh', f.clientWidth + 'px');
    f.dataset.prima = edStato(f);
  }
  // la foto scelta nel foglio: si carica solo quando si salva
  let riqF = { id: '', data: '', by: '' };
  function riqFoto(id, data) {
    const box = $('#rqF');
    if (!box) return;
    riqF = { id, data, by: id ? me() : '' };
    if (id) photoCache[id] = data;
    box.classList.toggle('ha', !!id);
    box.querySelector('.rq-fb span').textContent = id ? 'Cambia foto' : 'Aggiungi una foto';
    riqProva(); nvProva();
    const s = $('#sheet [data-form="glavy"]');
    if (s) schProva(s);
  }
  // una foto che non serve più si cancella, ma solo chi l'ha caricata può farlo
  function riqFotoVia(x) {
    if (x && x.foto && x.fby === me()) setTimeout(() => { if (!riquadri().some(y => y.foto === x.foto)) setPath(`foto/${x.foto}`, null, true, true).catch(() => {}); }, 7000);
  }
  function riqDaForm(f) {
    const tipo = f.dataset.tipo, v = n => f[n] ? f[n].value : '', old = riquadri().find(y => y.id === f.dataset.id) || {};
    const o = { on: old.on !== false, ...(old.ord != null ? { ord: old.ord } : {}), tipo, titolo: v('titolo').trim(), sub: v('sub').trim(), col: v('col') || 'notte', ad: v('adt').trim() ? 't:' + v('adt').trim() : v('ad'), dritto: !f.storto?.checked, ...(f.storto?.checked ? { storto: true } : {}), su: v('su') === 'cima' ? 'cima' : v('su') === 'alto', ...(riqF.id ? { foto: riqF.id, fby: riqF.by, sf: v('sf') === 'si' } : {}), cen: !!f.cen?.checked, gr: !!old.gr, ...(v('bg') ? { bg: v('bg') } : {}), ...(Object.keys(riqElDaForm(f)).length ? { el: riqElDaForm(f) } : {}), ...(v('fx') ? { fx: v('fx') } : {}), ...(v('forza') ? { forza: v('forza') } : {}), ...(v('piove').trim() ? { piove: v('piove').trim() } : {}), ...(f.luci?.checked ? { luci: true } : {}), at: old.at || (old.id ? 0 : Date.now()) };
    if (o.su === 'cima' && old.su !== 'cima') o.ord = Math.min(0, ...riquadri().map(y => y.ord ?? y.at ?? 0)) - 1; // l'ultimo messo sopra tutto è il primo
    if (tipo === 'conto') { const d = new Date(`${v('day')}T${v('time') || '00:00'}`); o.to = isNaN(d) ? '' : d.toISOString(); o.fine = v('fine').trim(); }
    if (tipo === 'passati') { o.da = v('day'); o.rec = Number(old.rec) || 0; }
    if (tipo === 'cartello') o.to = v('day');
    return o;
  }
  function riqProva() {
    const f = $('#sheet [data-form="griq"]'), box = $('#rqP');
    if (!f || !box) return;
    const o = riqDaForm(f);
    if ((o.tipo === 'conto' && !o.to) || (o.tipo === 'passati' && !o.da)) return;
    box.innerHTML = riqHtml({ ...o, id: f.dataset.id }, true); fillPhotos(); adRiempi(); edMini(f, o.col);
    if (riqSel) box.querySelector(`[data-el="${riqSel}"]`)?.classList.add('scelto');
    riqBarra(f, o);
  }
  // spostare, ingrandire e togliere i pezzi dall'anteprima
  let riqSel = '';
  function riqElDaForm(f) { try { const o = JSON.parse(f.el.value || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function riqElMetti(f, k, v) {
    const el = riqElDaForm(f);
    if (v === null) delete el[k]; else el[k] = { ...el[k], ...v };
    f.el.value = JSON.stringify(el);
  }
  const riqElCi = (o, k) => k === 'titolo' ? true : k === 'data' ? o.tipo === 'conto' : k === 'testo' ? !!o.sub : k === 'conto' ? o.tipo !== 'cartello' : !!o.ad;
  function riqBarra(f, o) {
    const bar = $('#rqB');
    if (!bar) return;
    const pezzi = f.dataset.form === 'glavy'
      ? ['disegno', 'titolo', 'ver', 'sotto', 'chips', 'testo'].filter(k => k === 'titolo' || (k === 'disegno' && o.disegno !== 'niente') || (k === 'chips' ? o.e1 || o.e2 || o.e3 : k !== 'disegno' && o[k]))
      : ['titolo', 'data', 'testo', 'conto', 'ad'].filter(k => riqElCi(o, k));
    const el = o.el || {}, tolti = pezzi.filter(k => (el[k] || {}).no);
    if (riqSel && (tolti.includes(riqSel) || !pezzi.includes(riqSel))) riqSel = '';
    const stato = riqSel + '|' + tolti.join();
    if (bar.dataset.stato === stato) return; // non si ridisegna mentre si trascina il cursore
    bar.dataset.stato = stato;
    bar.innerHTML = (riqSel ? `<div class="rq-strum"><b>${RIQ_EL[riqSel]}</b><input type="range" min="60" max="220" step="5" value="${Math.round(riqElNum((el[riqSel] || {}).s, .6, 2.2, 1) * 100)}" data-elgr="1" aria-label="Grandezza di ${RIQ_EL[riqSel]}"><button data-elreset="1" type="button" aria-label="Rimetti a posto">${icon('swap')}</button><button data-elvia="1" type="button" aria-label="Togli ${RIQ_EL[riqSel]}">${icon('trash')}</button></div>`
      : '<p>Tocca un pezzo per spostarlo, ingrandirlo o toglierlo</p>')
      + (tolti.length ? `<div class="rq-tolti">${tolti.map(k => `<button data-elsu="${k}" type="button">${icon('plus')}${RIQ_EL[k]}</button>`).join('')}</div>` : '');
  }
  document.addEventListener('click', e => {
    const b = e.target.closest?.('#rqB button'), f = b?.closest('form');
    if (!b) return;
    if (b.dataset.elsu) { riqElMetti(f, b.dataset.elsu, { no: false }); riqSel = b.dataset.elsu; }
    else if (b.dataset.elvia) { riqElMetti(f, riqSel, { no: true }); riqSel = ''; }
    else if (b.dataset.elreset) { riqElMetti(f, riqSel, null); $('#rqB').dataset.stato = ''; }
    edProva(f);
  });
  document.addEventListener('pointerdown', e => {
    const p = e.target.closest?.('.ed-top [data-el]');
    if (!p || !e.isPrimary) return;
    e.preventDefault();
    const f = p.closest('form'), k = p.dataset.el, card = p.closest('.rq'), c = card.getBoundingClientRect(), r = p.getBoundingClientRect();
    const prima = riqElDaForm(f)[k] || {}, x0 = riqElNum(prima.x, -100, 100, 0), y0 = riqElNum(prima.y, -100, 100, 0), sx = e.clientX, sy = e.clientY, w = c.width;
    riqSel = k; card.querySelectorAll('.scelto').forEach(n => n.classList.remove('scelto')); p.classList.add('scelto'); riqBarra(f, f.dataset.form === 'glavy' ? schDaForm(f) : riqDaForm(f));
    let v = null;
    const tra = (n, a, b) => Math.min(Math.max(n, a), Math.max(a, b)), tondo = n => Math.round(n * 10) / 10;
    // il pezzo resta dentro la casella (l'adesivo può sporgere un po')
    const muovi = ev => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!v && Math.hypot(dx, dy) < 5) return;
      if (k === 'ad') {
        const gx = tra(dx, Math.min(0, c.left - r.left - 20), Math.max(0, c.right - r.right + 20)), gy = tra(dy, Math.min(0, c.top - r.top - 20), Math.max(0, c.bottom - r.bottom + 20));
        v = { x: tondo(x0 + gx / w * 100), y: tondo(y0 + gy / w * 100) };
        p.style.setProperty('--ex', v.x); p.style.setProperty('--ey', v.y);
        return;
      }
      // il testo: si misura dove starebbe senza spostamenti e da lì si arriva al dito
      const dentro = p.firstElementChild, inizio = v ? v.inizio : dentro.getBoundingClientRect();
      p.classList.add('px'); p.style.setProperty('--px', 0); p.style.setProperty('--ey', 0);
      const base = dentro.getBoundingClientRect(), box = card.getBoundingClientRect(), largo = p.getBoundingClientRect().width - base.width;
      const x = largo > 2 ? tondo(tra((inizio.left + dx - base.left) / largo * 100, 0, 100)) : 0;
      const y = tondo(tra(inizio.top + dy, box.top + 4, box.bottom - base.height - 4) - base.top) / w * 100;
      v = { x, y: tondo(y), inizio };
      p.style.setProperty('--px', v.x); p.style.setProperty('--ey', v.y);
    };
    const fine = () => {
      removeEventListener('pointermove', muovi); removeEventListener('pointerup', fine); removeEventListener('pointercancel', fine);
      if (v) { riqElMetti(f, k, { x: v.x, y: v.y }); edProva(f); }
    };
    addEventListener('pointermove', muovi); addEventListener('pointerup', fine); addEventListener('pointercancel', fine);
  });
  document.addEventListener('input', e => {
    const f = e.target.closest?.('[data-form="griq"]');
    if (!f) return;
    if (e.target.dataset.elgr) riqElMetti(f, riqSel, { s: Number(e.target.value) / 100 });
    if (e.target.name === 'ad') f.adt.value = '';
    riqProva();
  });
  // tutto quello che si tocca nella Gestione di Home, Bacheca e adesivi
  function gestTocca(d, b) {
    if (d.riqad) { riqTocca(b); return true; }
    if (d.griqvia) { riqFoto('', ''); return true; }
    const k = Object.keys(d).find(x => /^(griq|griqon|griqdel|griqzero|ghome|gpin|gvia|gnasc|grimetti|gstacca|gpzvia|gadvia|gcaos|gba|gfaccia|gad|gadmax|gadno|gadfo|gadn|gadreset|griqsu|gpremi|gavv|gnv|gnvsu|gnvdel|gnvtit|gnvvedi|gnvlavy|gnvlavymod|gnvpub|gnvbase)$/.test(x));
    if (!k) return false;
    if (!isManager(me())) { toast('Lo può fare solo un gestore', 'lock'); return true; }
    if (!ready || lim) { waitToast(); return true; }
    const v = d[k], put = (path, val, t, undo) => setPath(path, val).then(() => { render(); if (t) toast(t, 'check', 'ok', undo); }).catch(() => {});
    const conUndo = (path, val, t) => { const old = path.split('/').reduce((o, x) => o && o[x], state); return put(path, val, t, putBack(path, old === undefined ? null : copyOf(old))); };
    if (k === 'griq') openRiqSheet(v);
    if (k === 'gnv') openNovSheet(v);
    if (k === 'gnvvedi') openNewsSheet(true);
    if (k === 'gnvlavy') openLavySheet();
    if (k === 'gnvlavymod') openLavyEdit();
    if (k === 'gnvpub') nvPubblica(v === '2');
    if (k === 'gnvbase') nvSalva(nvPartenza(), 'Rimesse nella bozza');
    if (k === 'gnvsu') { const n = nvBozza(), i = Number(v); if (i > 0 && n.schede[i]) { [n.schede[i - 1], n.schede[i]] = [n.schede[i], n.schede[i - 1]]; nvSalva(n, 'Spostata'); } }
    if (k === 'gnvdel') { const n = nvBozza(); n.schede.splice(Number(v), 1); closeSheet(); nvSalva(n, 'Scheda tolta'); }
    if (k === 'gnvtit') { const n = nvBozza(); $('#sheet').dataset.locked = '0'; openSheet(`${foglio('novita', 'Il titolo')}<form class="sheet-form" data-form="gnovt">
        <label class="field"><span>Titolo</span><input class="input" name="titolo" maxlength="26" value="${esc(n.titolo)}" placeholder="Es. Cosa cambia in casa" autocomplete="off"></label>
        <label class="field"><span>Numero o parola nei tasselli <em>se vuoi</em></span><input class="input" name="ver" maxlength="5" value="${esc(n.ver)}" placeholder="Es. 1.6" autocomplete="off"></label>
        <button class="btn btn-block" type="submit">${icon('check')}Salva nella bozza</button></form>`); }
    if (k === 'griqon') { const x = riquadri().find(y => y.id === v); if (x) { edSalvato(); closeSheet(); if (v === 'cd') { const { id, tipo, at, ...o } = x; put(riqPath(v), { ...o, on: x.on === false }, x.on === false ? 'Si vede di nuovo' : 'Nascosto'); } else put(riqPath(v) + '/on', x.on === false, x.on === false ? 'Si vede di nuovo' : 'Nascosto'); } }
    if (k === 'griqdel') conferma({ ic: 'trash', t: 'Eliminare il riquadro?', s: 'Sparisce per tutti.', si: 'Elimina' }).then(ok => { if (ok) { edSalvato(); closeSheet(); riqFotoVia(riquadri().find(y => y.id === v)); conUndo(riqPath(v), v === 'cd' ? { on: false, titolo: '', to: '' } : null, 'Riquadro eliminato'); } });
    if (k === 'griqzero') { const x = riquadri().find(y => y.id === v); if (x) { edSalvato(); closeSheet(); const { id, ...o } = x; conUndo(riqPath(v), { ...o, rec: Math.max(Number(x.rec) || 0, giorniDa(x.da)), da: ymdOf(new Date()) }, 'Si riparte da zero'); } }
    if (k === 'griqsu') { // si scambia di posto con quello sopra: si riscrive l'ordine di tutti
      const l = riquadri(), i = l.findIndex(y => y.id === v);
      if (i > 0) { [l[i - 1], l[i]] = [l[i], l[i - 1]]; const cd = l.find(y => y.id === 'cd');
        (cd && !(state.config || {}).countdown ? setPath('config/countdown', { on: cd.on !== false, titolo: cd.titolo || '', to: cd.to, fine: cd.fine || '' }, false, true) : Promise.resolve())
          .then(() => Promise.all(l.map((y, n) => setPath(`${riqPath(y.id)}/ord`, n + 1, false, true)))).then(render).catch(() => {}); }
    }
    if (k === 'gpremi') put('config/premiNo', premiOn());
    if (k === 'gavv') put('config/bacheca/avvG', Number(v));
    if (k === 'ghome') put(`config/homeNo/${v}`, mioNo(v) ? null : true);
    if (k === 'gpin') { const p = (state.posts || {})[v]; if (!p) return true; closeSheet(); const no = d.g === 'no'; conUndo(`config/bacheca/fissi/${v}`, no ? (p.pinned ? { no: true } : null) : { at: Date.now(), fino: Number(d.g) ? Date.now() + Number(d.g) * DAY : 0 }, no ? 'Tolto dai fissati' : 'Fissato per tutti'); }
    if (k === 'gvia') { closeSheet(); conUndo(`config/bacheca/via/${v}`, { by: me(), at: Date.now() }, 'Nascosto a tutti'); }
    if (k === 'gnasc') conUndo(`config/bacheca/viaC/${v}`, d.id, 'Commento nascosto');
    if (k === 'grimetti') put(`config/bacheca/${d.g === 'viaC' ? 'viaC' : 'via'}/${v}`, null, 'Rimesso in Bacheca');
    if (k === 'gstacca') { closeSheet(); const p = state.posts[v]; if (p) { const old = copyOf(cfgAd().viaP || {}), l = adDi({ ...p, id: v }); put('config/ades/viaP', { ...old, ...Object.fromEntries(l.map(a => [a.k, true])) }, 'Adesivi tolti', putBack('config/ades/viaP', Object.keys(old).length ? old : null)); } }
    if (k === 'gpzvia') { const n = notaDi(v); chiudiRb(); if (n) conUndo(`config/bacheca/viaN/${v}`, n.at, 'Pensiero tolto'); }
    if (k === 'gadvia') { chiudiRb(); conUndo(`config/ades/viaP/${v}`, true, 'Adesivo tolto'); }
    if (k === 'gcaos') put('config/bacheca/caos', Number(v));
    if (k === 'gba') put(`config/bacheca/${v}`, v === 'soloG' ? (cfgBa().soloG ? null : true) : cfgBa()[v] === false ? null : false);
    if (k === 'gad') put(`config/ades/${v}`, cfgAd()[v] === false ? null : false);
    if (k === 'gadmax') put('config/ades/max', Math.max(1, Math.min(20, adMax() + Number(v))));
    if (k === 'gadno') put(`config/ades/no/${v}`, (cfgAd().no || {})[v] ? null : true);
    if (k === 'gadfo') chiudiRb(), put(`config/ades/viaF/${v}`, (cfgAd().viaF || {})[v] ? null : true, (cfgAd().viaF || {})[v] ? 'Rimesso' : 'Tolto a tutti');
    if (k === 'gadreset') conUndo(`config/ades/${v}`, null, 'Rimesse quelle di partenza');
    if (k === 'gadn') { chiudiRb(); const l = (v === 'facce' ? adFacce() : adParole()).filter(x => x !== d.v); if (l.length) conUndo(`config/ades/${v}`, l, 'Tolta'); else toast('Almeno una deve restare', 'info', 'info'); }
    if (k === 'gfaccia') {
      apriRb(b, 'Cambia faccina', `<div class="rb-g">${EMO_ALL.filter(e => !quick().includes(e)).slice(0, 14).map(e => `<button class="rb-e" data-gfacmetti="${v}" data-e="${e}" type="button">${e}</button>`).join('')}</div><form class="ad-f" data-form="gfacce" data-i="${v}"><input name="e" maxlength="16" autocomplete="off" enterkeyhint="done" placeholder="Oppure scrivila" aria-label="Faccina"><button type="submit" aria-label="Metti">${icon('check')}</button></form>`, 180);
    }
    return true;
  }
  function gFaccia(i, e) {
    e = firstEmoji(e); chiudiRb();
    if (!e) return toast('Scrivi una faccina', 'info', 'info');
    if (quick().includes(e)) return toast('C\'è già', 'info', 'info');
    setPath('config/bacheca/facce', quick().map((x, k) => k === Number(i) ? e : x)).then(render).catch(() => {});
  }
  function gestForm(f) {
    if (!isManager(me())) return;
    if (!ready || lim) return waitToast();
    const t = f.dataset.form;
    if (t === 'glavy') return lavySalva(f);
    if (t === 'gfacce') return gFaccia(f.dataset.i, f.e.value);
    if (t === 'gnovt') { const n = nvBozza(); n.titolo = f.titolo.value.trim(); n.ver = f.ver.value.trim(); if (!n.titolo && !n.ver) return f.titolo.focus(); closeSheet(); return nvSalva(n, 'Titolo salvato'); }
    if (t === 'gnov') {
      const n = nvBozza(), x = nvDaForm(f), { id, data } = riqF;
      if (!x.t) return f.t.focus();
      if (x.p === 'foto' && !x.foto) return toast('Scegli una foto', 'camera', 'info');
      if (f.dataset.id === 'new') n.schede.push(x); else n.schede[Number(f.dataset.id)] = x;
      closeSheet();
      return (x.foto && data ? setPath(`foto/${id}`, { by: me(), at: Date.now(), scope: 'casa', data }, true) : Promise.resolve()).then(() => nvSalva(n, 'Salvata nella bozza')).catch(() => {});
    }
    if (t === 'gadn') {
      const k = f.dataset.k, v = k === 'facce' ? firstEmoji(f.v.value.trim()) : f.v.value.trim().replace(/\s+/g, ' ').slice(0, 16), l = k === 'facce' ? adFacce() : adParole();
      if (!v) return toast(k === 'facce' ? 'Scrivi una faccina' : 'Scrivi una parola', 'info', 'info');
      if (l.includes(v)) return toast('C\'è già', 'info', 'info');
      f.v.value = '';
      return setPath(`config/ades/${k}`, [v, ...l].slice(0, 30)).then(() => { render(); toast('Aggiunta per tutti', 'check'); }).catch(() => {});
    }
    const o = riqDaForm(f), id = /^new-/.test(f.dataset.id) ? uid() : f.dataset.id;
    if (!o.titolo && (o.tipo !== 'cartello' || !o.sub && !o.foto)) return f.titolo.focus();
    if ((o.tipo === 'conto' && !o.to) || (o.tipo === 'passati' && (!o.da || o.da > ymdOf(new Date())))) return toast('Controlla il giorno', 'alert', 'err');
    const old = riquadri().find(y => y.id === id), { id: fid, data } = riqF;
    edSalvato(); closeSheet();
    if (data) toast('Salvo la foto…', 'camera', 'info');
    (data ? setPath(`foto/${fid}`, { by: me(), at: Date.now(), scope: 'casa', data }, true) : Promise.resolve()).then(() => setPath(riqPath(id), o)).then(() => { if (old && old.foto !== o.foto) riqFotoVia(old); render(); toast(o.on ? 'Lo vedono tutti in Oggi' : 'Salvato', 'check'); }).catch(() => {});
  }
  function openKindSheet(k) {
    const v = k === 'new' ? { label: '', icon: 'piatti', help: '', col: 'green', days: [] } : gDraft.kinds[k];
    openSheet(`${foglio('turno', k === 'new' ? 'Nuovo tipo di turno' : 'Modifica turno')}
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
  function openPremioSheet(id) {
    const x = id === 'new' ? { n: '', ic: 'corona', dato: 'turni', verso: 'piu' } : premi().find(y => y.id === id), dati = premiDati();
    if (!x || !isManager(me())) return;
    openSheet(`${foglio('premio', id === 'new' ? 'Nuovo premio' : 'Cambia premio')}
      <form class="sheet-form" data-form="gpremio" data-id="${id}">
        <label class="field"><span>Come si chiama</span><input class="input" name="n" maxlength="28" required value="${esc(x.n)}" placeholder="Es. Principe del divano" autocomplete="off"></label>
        <p class="g-lbl">Lo vince chi ne ha</p>
        <div class="pr-v">${[['piu', 'di più'], ['meno', 'di meno']].map(([k, t]) => `<label><input type="radio" name="verso" value="${k}" ${(x.verso || 'piu') === k ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>
        <label class="field"><span>Cosa si conta</span><select class="input" name="dato">${Object.entries(dati).map(([k, d]) => `<option value="${esc(k)}" ${k === x.dato ? 'selected' : ''}>${esc(d[0])}</option>`).join('')}</select></label>
        <p class="pr-ora" id="prOra" role="status"></p>
        <p class="g-lbl">Disegno</p>
        <div class="g-icons">${PREMI_IC.map(ic => `<label class="g-ic"><input type="radio" name="ic" value="${ic}" ${ic === x.ic ? 'checked' : ''}><span>${icon(ic)}</span></label>`).join('')}</div>
        <button class="btn btn-block" type="submit">${icon('check')}${id === 'new' ? 'Aggiungi' : 'Salva'}</button>
        ${id === 'new' ? '' : PREMI_BASE[id] ? `<button class="btn-text g-kdel" data-gpremiooff="${id}" type="button">${icon(x.off ? 'check' : 'x')}${x.off ? 'Riaccendi questo premio' : 'Spegni questo premio'}</button>` : `<button class="btn-text g-kdel" data-gpremiodel="${id}" type="button">${icon('trash')}Togli questo premio</button>`}
      </form>`);
    premioOra();
  }
  // mentre scegli si vede subito chi lo vincerebbe
  function premioOra() {
    const f = $('#sheet [data-form="gpremio"]');
    if (!f) return;
    const w = premioChi({ dato: f.dato.value, verso: f.verso.value }, keyOf(todayUtc()).slice(0, 7));
    $('#prOra').innerHTML = w ? `Oggi lo vincerebbe <b>${w.chi.map(p => p === me() ? 'tu' : esc(nick(p))).join(' e ')}</b>, ${w.v}`.replace('vincerebbe <b>tu</b>', 'vinceresti <b>tu</b>') : 'Per ora sono tutti pari, non lo vince nessuno';
  }
  document.addEventListener('change', e => { if (e.target.closest?.('[data-form="gpremio"]')) premioOra(); });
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
    openSheet(`${foglio('persona', isNew ? 'Nuovo coinquilino' : esc(v.nick))}
      <form class="sheet-form" data-form="gperson" data-id="${id}">
        <label class="field"><span>Nome in casa</span><input class="input" name="nick" maxlength="16" required value="${esc(v.nick)}" placeholder="Es. Giulia" autocomplete="off"></label>
        <label class="field"><span>Nome vero <em>se il soprannome è diverso</em></span><input class="input" name="real" maxlength="20" value="${esc(v.real || '')}" autocomplete="off"></label>
        ${isNew ? `<label class="field"><span>Nome utente per entrare</span><input class="input" name="login" maxlength="20" required placeholder="es. giulia" autocomplete="off" autocapitalize="none" spellcheck="false"></label>
        <label class="field"><span>Password iniziale <em>almeno 6 caratteri: dagliela tu</em></span><input class="input" name="pass" type="text" minlength="6" maxlength="40" required autocomplete="new-password" autocapitalize="none" spellcheck="false"></label>`
        : `<p class="g-hint">Accede come <b>${esc(v.login || id)}</b>. Il nome utente non si cambia.</p>`}
        <p class="g-lbl">Colore</p>
        <div class="g-cols">${Object.entries(PCOLS).map(([c, [hex]]) => `<label class="g-col"><input type="radio" name="col" value="${c}" ${c === v.col ? 'checked' : ''}><span style="background:${hex}"></span></label>`).join('')}</div>
        <label class="g-switch"><input type="checkbox" name="mgr" ${!isNew && isManager(id) ? 'checked' : ''} ${soleMgr ? 'disabled' : ''}><span></span><b>Gestore</b><small>${soleMgr ? 'è l\'unico gestore: non si può togliere' : 'può cambiare tutto quello che c\'è in Gestione'}</small></label>
        ${isNew || !adAccesi() ? '' : `<label class="g-switch"><input type="checkbox" name="ades" ${(cfgAd().no || {})[id] ? '' : 'checked'}><span></span><b>Adesivi</b><small>li può attaccare in Bacheca</small></label>`}
        <p class="login-err" id="gpErr" role="alert"></p>
        <button class="btn btn-block" type="submit">${icon('check')}${isNew ? 'Aggiungi alla casa' : 'Salva'}</button>
        ${isNew || id === me() ? '' : `<button class="gp-reset" data-gpreset="${id}" type="button">${icon('lock')}Ha dimenticato la password</button><button class="btn-text g-kdel" data-gpdel="${id}" type="button">${icon('trash')}Togli dalla casa</button>`}
      </form>`);
    if (isNew) {
      const f = $('#sheet [data-form="gperson"]');
      f.nick.addEventListener('input', () => { if (!f.login.dataset.touched) f.login.value = slug(f.nick.value).slice(0, 20); });
      f.login.addEventListener('input', () => { f.login.dataset.touched = '1'; });
      setTimeout(() => f.nick.focus(), 300);
    }
  }
  function openReset(id) {
    if (!isManager(me()) || !PEOPLE[id]) return;
    openSheet(`${newHead('chiave', `Password di ${esc(nick(id))}`, `data-gperson="${id}"`)}
      <p class="es-txt">Ne faccio una nuova e te la mostro qui: poi gliela dai tu. La vecchia smette di funzionare. Quando entra, ne sceglie una sua.</p>
      <p class="login-err" id="rsErr" role="alert"></p>
      <button class="mk-go" data-gpfai="${id}" type="button">${icon('lock')}<span>Fai una password nuova</span></button>`);
  }
  async function faiPass(id, b) {
    const err = $('#rsErr');
    b.disabled = true; err.textContent = '';
    try {
      const idToken = await fbAuth.currentUser.getIdToken();
      const x = await fetch(NOTIFY_URL.replace(/\/$/, '') + '/reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken, who: id }) });
      if (!x.ok) throw new Error(x.status);
      const { pass } = await x.json();
      openSheet(`${newHead('chiave', `Password di ${esc(nick(id))}`)}
        <div class="rs-pass"><small>Password nuova</small><b>${esc(pass)}</b></div>
        ${shFoot('eye', 'La vedi solo adesso: mandagliela subito')}
        <button class="mk-go" data-gpmanda="${esc(pass)}" type="button">${icon('send')}<span>${navigator.share ? `Mandala a ${esc(nick(id))}` : 'Copia'}</span></button>`);
    } catch (e) { b.disabled = false; err.textContent = navigator.onLine === false ? 'Serve internet: riprova tra poco' : 'Non ci sono riuscito: riprova tra poco'; }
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
        if (f.ades && f.ades.checked === !!(cfgAd().no || {})[id0]) await setPath(`config/ades/no/${id0}`, f.ades.checked ? null : true, false, true);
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
    if (!(await conferma({ ic: 'utenti', t: `Togliere ${esc(v.nick)} dalla casa?`, s: 'Non potrà più entrare. I turni già fatti restano nello storico.', si: 'Togli' }))) return;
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
  // la spesa di una bolletta pagata sta nei Conti con questo nome fisso: non si può segnare due volte
  const billPay = id => (state.pays || {})[`bol_${id}`];
  const billIc = b => { const f = (infoOf().forn || {})[b.forn], k = Object.values((f ? f.cosa : b.cosa) || {}).find(x => UTILS[x]); return k ? UTILS[k][1] : 'doc'; };
  const billCosa = b => { const f = (infoOf().forn || {})[b.forn]; return Object.values((f ? f.cosa : b.cosa) || {}).map(k => UTILS[k] ? UTILS[k][0] : '').filter(Boolean).join(' + '); };
  function openBillPay(id) {
    const b = (infoOf().bollette || {})[id];
    if (!b || !isManager(me())) return;
    $('#sheet').dataset.locked = '0';
    openSheet(`${foglio('pagabol', `Bolletta ${esc(billCosa(b).toLowerCase().replace(/ \+ /g, ' e '))}`)}
      <form class="sheet-form px" data-form="billpay" data-id="${id}">
        ${dvBig('importo', b.importo)}
        ${dvHtml(IDS, null)}
        ${shKick('Chi l\'ha pagata?')}
        ${chiHtml(me())}
        <p class="login-err" id="bpErr" role="alert"></p>
        <button class="mk-go" type="submit">${icon('check')}<span>Pagata, metti nei Conti</span></button>
      </form>`);
    dvMostra($('#sheet form'));
  }
  const thumbs = (ids, cls = '') => (ids || []).length ? `<div class="doc-ph ${cls}">${ids.map(id => photoHtml(id, Date.now())).join('')}</div>` : '';
  // le bollette stanno nei Conti: prima quelle da pagare, le altre a richiesta
  let billOpen = ''; // la bolletta aperta
  function bolletteHtml() {
    const inf = infoOf(), mgr = !lim && isManager(me()), forn = ordered(inf.forn);
    const bills = ordered(inf.bollette).sort((a, b) => String(b.a || b.da || '').localeCompare(String(a.a || a.da || '')) || (b.at || 0) - (a.at || 0));
    const todo = bills.filter(b => !b.pagata).sort((a, b) => String(a.scad || '9').localeCompare(String(b.scad || '9'))), old = bills.filter(b => b.pagata);
    // una riga per bolletta; si apre toccandola, e lì ci sono i dettagli e "Segna pagata"
    const billRow = b => {
      const f = forn.find(x => x.id === b.forn), cosa = Object.values((f ? f.cosa : b.cosa) || {}).filter(k => UTILS[k]), on = billOpen === b.id, pay = billPay(b.id);
      const late = !b.pagata && b.scad && Date.parse(b.scad + 'T23:59') < Date.now();
      const quando = b.scad ? new Date(b.scad + 'T12:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }) : '';
      const st = b.pagata ? `Pagata${pay ? ` da ${pay.by === me() ? 'te' : esc(nick(pay.by))}` : ''}` : late ? `Scaduta il ${quando}` : quando ? `Scade il ${quando}` : periodLbl(b);
      return `<div class="bl-row ${b.pagata ? 'is-paid' : late ? 'is-late' : ''}">
        <button class="bl-top" data-bl="${b.id}" type="button" aria-expanded="${on}"><span class="bl-ic">${icon(cosa.length ? UTILS[cosa[0]][1] : 'doc')}</span><span class="now-t"><b>${esc(cosa.map(k => UTILS[k][0]).join(' + ') || (f ? f.nome : 'Bolletta'))}</b><small>${st}</small></span>${b.importo ? `<span class="by-n"><b>${euro(b.importo)}</b><small>${euro(b.importo / IDS.length)} a testa</small></span>` : ''}<span class="bl-ch">${icon('right')}</span></button>
        ${on ? `<div class="bl-more"><p>${[f ? esc(f.nome) : '', periodLbl(b), b.pagata && quando ? `scadeva il ${quando}` : ''].filter(Boolean).join(' · ')}</p>
          ${thumbs(b.fotos)}
          ${mgr ? `<div class="bl-acts">${b.pagata ? '' : `<button class="act act-primary" data-billpay="${b.id}" type="button">${icon('check')}<span>Segna pagata</span></button>`}<button class="act bl-ed" data-ibill="${b.id}" type="button">${icon('matita')}<span>Modifica</span></button></div>` : ''}</div>` : ''}
      </div>`;
    };
    if (!bills.length && !mgr) return '';
    const oggi = keyOf(todayUtc()), pr = todo[0], giu = pr && pr.scad ? `, ${pr.scad < oggi ? 'scaduta' : 'scade'} il ${new Date(pr.scad + 'T12:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}` : '';
    return piega('bollette', 'doc', 'Bollette', todo.length ? `${todo.length} da pagare${giu}` : 'Niente da pagare', todo.length ? euro(todo.reduce((t, b) => t + (b.importo || 0), 0)) : '', `${todo.map(billRow).join('')}
      ${old.length ? `<button class="btn-text st-all" data-billold="1" type="button" aria-expanded="${billsOpen}">${billsOpen ? 'Nascondi le pagate' : `Già pagate (${old.length})`}</button>${billsOpen ? old.map(billRow).join('') : ''}` : ''}${mgr ? `<button class="bl-add" data-ibill="new" type="button">${icon('plus')}Aggiungi una bolletta</button>` : ''}`, pr && pr.scad && pr.scad < oggi ? 'is-late' : '');
  }
  const notaIc = n => /contator|luce|quadro|salvavita|corrente/i.test(n) ? 'lampadina' : /chiav|porton|citofon|cancell/i.test(n) ? 'porta' : /caldaia|gas|termosif/i.test(n) ? 'fiamma' : /acqua|rubinett/i.test(n) ? 'goccia' : /carta|plastica|vetro|umido|spazzatur|rifiut|raccolta/i.test(n) ? 'trash' : 'casa';
  // Info casa: prima quello che si cerca (wifi, dove, chi chiamare), poi il resto. Le matite compaiono solo toccando "Modifica".
  let infoMod = false;
  function renderInfo() {
    const inf = infoOf(), mgr = !lim && isManager(me()), mod = mgr && infoMod, con = inf.contratto || {};
    const nums = ordered(inf.numeri), forn = ordered(inf.forn), note = ordered(inf.note), haCon = !!(con.note || con.scad || con.affitto || (con.fotos || []).length);
    const matita = attr => mod ? `<button class="if-m" ${attr} type="button" aria-label="Modifica">${icon('matita')}</button>` : '';
    const piu = (attr, t) => mod ? `<button class="if-add" ${attr} type="button">${icon('plus')}${t}</button>` : '';
    const sez = (t, dentro, extra = '') => `<section class="if-s"><div class="if-h"><h2>${t}</h2>${extra}</div>${dentro}</section>`;
    const chiama = (nome, tel) => tel && !mod ? `<a class="if-tel" href="tel:${esc(String(tel).replace(/[^\d+]/g, ''))}" aria-label="Chiama ${esc(nome)}">${icon('telefono')}Chiama</a>` : '';
    const riga = (ic, col, b, small, fine) => `<div class="if-r"><i class="if-${col}">${icon(ic)}</i><span class="if-t"><b>${b}</b>${small ? `<small>${small}</small>` : ''}</span>${fine}</div>`;
    const numeri = nums.map(n => { const ic = notaIc(n.nome); return riga(ic === 'casa' ? 'telefono' : ic, 'rosso', esc(n.nome), esc(n.tel), chiama(n.nome, n.tel) + matita(`data-inum="${n.id}"`)); }).join('') +
      forn.map(f => { const u = Object.values(f.cosa || {}).filter(k => UTILS[k]); return riga(u.length ? UTILS[u[0]][1] : 'doc', 'blu', esc(f.nome), `${u.map(k => UTILS[k][0]).join(', ')}${f.codice ? `<button class="if-cod" data-icopy="${esc(f.codice)}" type="button" aria-label="Copia il codice cliente">N. ${esc(f.codice)}${icon('copia')}</button>` : ''}`, chiama(f.nome, f.tel) + matita(`data-iforn="${f.id}"`)); }).join('');
    const mesi = con.scad ? Math.round((Date.parse(con.scad + 'T12:00') - Date.now()) / (30.4 * DAY)) : 0;
    const manca = mgr ? [!inf.wifiNome && ['data-iedit="casa"', 'wifi', 'Wifi'], !inf.indirizzo && ['data-iedit="casa"', 'mappa', 'Indirizzo'], !nums.length && ['data-inum="new"', 'telefono', 'Numero utile'], !forn.length && ['data-iforn="new"', 'lampadina', 'Luce, gas, acqua'], !note.length && ['data-inota="new"', 'casa', 'Cosa da sapere'], !haCon && ['data-iedit="contratto"', 'doc', 'Contratto']].filter(x => x && (!mod || x[0].includes('casa'))) : [];
    return `<div class="screen info ${mod ? 'is-mod' : ''}">
      <section class="phead ph-info"><div class="ph-in"><div class="ph-row"><h1 class="ph-title">Info casa</h1>${mgr ? `<button class="if-mod" data-infomod="1" type="button" aria-pressed="${mod}">${icon(mod ? 'check' : 'matita')}${mod ? 'Fatto' : 'Modifica'}</button>` : ''}</div>
        ${inf.indirizzo ? `<div class="if-dove"><span class="if-via">${icon('mappa')}<b>${esc(inf.indirizzo)}</b>${matita('data-iedit="casa"')}</span><div class="if-bs"><a class="if-b is-bianco" href="https://maps.google.com/?q=${encodeURIComponent(inf.indirizzo)}" target="_blank" rel="noopener">${icon('mappa')}Apri in Mappe</a><button class="if-b" data-icopy="${esc(inf.indirizzo)}" type="button">${icon('copia')}Copia</button></div></div>` : ''}
      </div></section>
      ${lim ? netNote('Qui restano indirizzo, wifi e numeri. Il resto torna con la rete.') : ''}
      ${inf.wifiNome || inf.wifiPass ? `<section class="if-wifi"><div class="if-wh">${icon('wifi')}<span><small>Wifi</small><b>${esc(inf.wifiNome || 'Di casa')}</b></span>${matita('data-iedit="casa"')}</div>
        ${inf.wifiPass ? `<div class="if-pass"><code data-wfpass="${esc(inf.wifiPass)}">••••••••</code><button data-wfshow="1" type="button">${icon('eye')}Mostra</button></div>
        <div class="if-bs"><button class="if-b is-bianco" data-icopy="${esc(inf.wifiPass)}" type="button">${icon('copia')}Copia</button>${inf.wifiNome ? `<button class="if-b" data-wfqr="1" type="button">${icon('utenti')}Per gli ospiti</button>` : ''}</div>` : ''}</section>` : ''}
      ${numeri || mod ? sez('Chi chiamare', `${numeri ? `<div class="if-card">${numeri}</div>` : ''}${mod ? `<div class="if-adds">${piu('data-inum="new"', 'Numero')}${piu('data-iforn="new"', 'Fornitore')}</div>` : ''}`) : ''}
      ${!lim && (note.length || mod) ? sez('Cose da sapere', `${note.length ? `<div class="if-card">${note.map(n => riga(notaIc(n.nome), 'verde', esc(n.nome), richText(n.txt), matita(`data-inota="${n.id}"`))).join('')}</div>` : ''}${piu('data-inota="new"', 'Aggiungi')}`) : ''}
      ${!lim && (haCon || mod) ? sez('Contratto', haCon ? `<div class="if-card if-con">${con.affitto || con.scad ? `<div class="if-f">${con.affitto ? `<span><small>Affitto</small><b>${euro(con.affitto)}</b></span><span><small>A testa</small><b>${euro(con.affitto / IDS.length)}</b></span>` : ''}${con.scad ? `<span><small>${mesi < 0 ? 'Scaduto il' : 'Scade il'}</small><b>${new Date(con.scad + 'T12:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' })}</b>${mesi > 0 && mesi < 24 ? `<em>tra ${mesi === 1 ? 'un mese' : `${mesi} mesi`}</em>` : ''}</span>` : ''}</div>` : ''}${con.note ? `<p>${esc(con.note)}</p>` : ''}${thumbs(con.fotos, 'con-ph')}</div>` : piu('data-iedit="contratto"', 'Aggiungi il contratto'), haCon ? matita('data-iedit="contratto"') : '') : ''}
      ${lim ? '' : `<button class="if-r if-bol" data-go="conti" type="button"><i class="if-giallo">${icon('doc')}</i><span class="if-t"><b>Bollette</b><small>Sono nei Conti</small></span>${icon('right')}</button>`}
      ${manca.length ? sez('Da completare', `<div class="if-manca">${manca.map(([a, ic, t]) => `<button ${a} type="button">${icon(ic)}${t}</button>`).join('')}</div>`) : ''}
      ${!mgr && !lim && !inf.indirizzo && !inf.wifiNome && !numeri && !note.length && !haCon ? '<p class="g-hint">Qui troverai wifi, indirizzo e numeri utili. Li scrive chi gestisce la casa.</p>' : ''}
    </div>`;
  }
  // wifi per gli ospiti: un codice da inquadrare. Si disegna qui sul telefono: la password non va da nessuna parte
  function openWfQr() {
    const inf = infoOf(), p = t => String(t).replace(/([\\;,:"])/g, '\\$1');
    let svg = '';
    try { svg = qrSvg(`WIFI:T:WPA;S:${p(inf.wifiNome)};P:${p(inf.wifiPass)};;`); } catch (e) { return toast('Nome o password troppo lunghi per il codice', 'alert', 'err'); }
    $('#sheet').dataset.locked = '0';
    openSheet(`${foglio('infocasa', 'Wifi per gli ospiti')}<div class="qr"><div class="qr-b">${svg}</div><b>${esc(inf.wifiNome)}</b><p>Si inquadra con la fotocamera del telefono e ci si collega, senza scrivere la password.</p></div>`);
  }
  // codice QR (byte, correzione M, fino alla versione 10)
  function qrSvg(testo) {
    const dati = [...new TextEncoder().encode(testo)], EC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26], BL = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5], TOT = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346];
    const v = TOT.findIndex((t, k) => dati.length + (k > 8 ? 3 : 2) <= t - EC[k] * BL[k]) + 1;
    if (!v) throw new Error('lungo');
    const ec = EC[v - 1], nb = BL[v - 1], tot = TOT[v - 1], cap = tot - ec * nb, n = v * 4 + 17;
    let bit = '0100' + dati.length.toString(2).padStart(v > 9 ? 16 : 8, '0') + dati.map(x => x.toString(2).padStart(8, '0')).join('');
    bit += '0'.repeat(Math.min(4, cap * 8 - bit.length)); bit += '0'.repeat((8 - bit.length % 8) % 8);
    const cw = bit.match(/.{8}/g).map(x => parseInt(x, 2));
    for (let k = 0; cw.length < cap; k++) cw.push(k % 2 ? 17 : 236);
    const per = (a, b) => { let z = 0; for (let k = 7; k >= 0; k--) { z = (z << 1) ^ ((z >>> 7) * 285); z ^= ((b >>> k) & 1) * a; } return z; };
    const gen = Array(ec).fill(0); gen[ec - 1] = 1;
    for (let k = 0, r = 1; k < ec; k++, r = per(r, 2)) for (let y = 0; y < ec; y++) { gen[y] = per(gen[y], r); if (y + 1 < ec) gen[y] ^= gen[y + 1]; }
    const corti = nb - tot % nb, lungo = Math.floor(tot / nb) - ec, blocchi = [];
    for (let k = 0, da = 0; k < nb; k++) {
      const d = cw.slice(da, da += lungo + (k < corti ? 0 : 1)), r = Array(ec).fill(0);
      d.forEach(x => { const f = x ^ r.shift(); r.push(0); gen.forEach((g, y) => { r[y] ^= per(g, f); }); });
      blocchi.push([d, r]);
    }
    const out = [];
    for (let k = 0; k <= lungo; k++) blocchi.forEach(([d]) => { if (k < d.length) out.push(d[k]); });
    for (let k = 0; k < ec; k++) blocchi.forEach(([, r]) => out.push(r[k]));
    const M = Array.from({ length: n }, () => Array(n).fill(0)), F = Array.from({ length: n }, () => Array(n).fill(false));
    const metti = (x, y, c) => { if (x >= 0 && y >= 0 && x < n && y < n) { M[y][x] = c ? 1 : 0; F[y][x] = true; } };
    for (let k = 0; k < n; k++) { metti(6, k, k % 2 === 0); metti(k, 6, k % 2 === 0); }
    [[3, 3], [n - 4, 3], [3, n - 4]].forEach(([cx, cy]) => { for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const z = Math.max(Math.abs(a), Math.abs(b)); metti(cx + a, cy + b, z !== 2 && z !== 4); } });
    if (v > 1) {
      const m = Math.floor(v / 7) + 2, passo = Math.ceil((v * 4 + 4) / (m * 2 - 2)) * 2, pos = [6];
      for (let k = 0; k < m - 1; k++) pos.splice(1, 0, n - 7 - k * passo);
      pos.forEach((cx, a) => pos.forEach((cy, b) => { if ((!a && !b) || (!a && b === m - 1) || (a === m - 1 && !b)) return; for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) metti(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1); }));
    }
    // livello M = 00, maschera 0
    let r = 0; for (let k = 0; k < 10; k++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const fmt = r ^ 0x5412, B = k => (fmt >>> k) & 1;
    for (let k = 0; k < 6; k++) metti(8, k, B(k));
    metti(8, 7, B(6)); metti(8, 8, B(7)); metti(7, 8, B(8));
    for (let k = 9; k < 15; k++) metti(14 - k, 8, B(k));
    for (let k = 0; k < 8; k++) metti(n - 1 - k, 8, B(k));
    for (let k = 8; k < 15; k++) metti(8, n - 15 + k, B(k));
    metti(8, n - 8, 1);
    if (v > 6) { let w = v; for (let k = 0; k < 12; k++) w = (w << 1) ^ ((w >>> 11) * 0x1F25); const vv = v << 12 | w; for (let k = 0; k < 18; k++) { const a = n - 11 + k % 3, b = Math.floor(k / 3); metti(a, b, (vv >>> k) & 1); metti(b, a, (vv >>> k) & 1); } }
    let k = 0;
    for (let dx = n - 1; dx >= 1; dx -= 2) { if (dx === 6) dx = 5; for (let y0 = 0; y0 < n; y0++) for (let a = 0; a < 2; a++) { const x = dx - a, y = ((dx + 1) & 2) === 0 ? n - 1 - y0 : y0; if (F[y][x]) continue; const c = k < out.length * 8 ? (out[k >>> 3] >>> (7 - (k & 7))) & 1 : 0; k++; M[y][x] = c ^ ((x + y) % 2 === 0 ? 1 : 0); } }
    return `<svg viewBox="-3 -3 ${n + 6} ${n + 6}" shape-rendering="crispEdges" role="img" aria-label="Codice per collegarsi al wifi"><path fill="#121826" d="${M.flatMap((l, y) => l.map((c, x) => c ? `M${x} ${y}h1v1h-1z` : '')).join('')}"/></svg>`;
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
  // Bolletta: prima di cosa è, poi quanto e quando
  let bl = null;
  const blMesi = () => { const n = new Date(); return [3, 2, 1].map(k => { const d = new Date(n.getFullYear(), n.getMonth() - k, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }); };
  const blM = ym => MONTHS[+ym.slice(5) - 1];
  const blPer = () => { const [, x, y] = blMesi(); return [[cap(blM(y)), y, y], [`${cap(blM(x))} e ${blM(y)}`, x, y]]; };
  function blHtml() {
    if (!bl.su) {
      const forn = ordered(infoOf().forn).filter(f => (f.cosa || []).length), ha = forn.map(f => Object.values(f.cosa).slice().sort().join());
      const t = [...forn.map(f => [`f:${f.id}`, UTILS[Object.values(f.cosa)[0]] ? UTILS[Object.values(f.cosa)[0]][1] : 'doc', esc(f.nome), Object.values(f.cosa).map(k => UTILS[k] ? UTILS[k][0] : '').join(' e ').replace(/ e (\w)/g, (m, x) => ' e ' + x.toLowerCase())]),
        ...Object.entries(UTILS).filter(([k]) => !ha.includes(k)).map(([k, [n, ic]]) => [`c:${k}`, ic, n, '']), ...(ha.includes('gas,luce') ? [] : [['c:luce,gas', 'lampadina', 'Luce e gas', '']])];
      return `${shKick('Di cosa è?')}<div class="mk-grid ${t.length > 4 ? 'is-3' : ''}">${t.map(([k, ic, n, x], i) => shTile(`data-blt="${k}"`, ic, n, x, i)).join('')}</div>${shFoot('utenti', 'La vedono tutti nei Conti')}`;
    }
    const f = (infoOf().forn || {})[bl.forn], paga = billPay(bl.id), cosa = billCosa(bl).replace(/ \+ (\w)/g, (m, x) => ' e ' + x.toLowerCase()) || 'Bolletta', ic = billIc(bl);
    return `<form class="sheet-form px" data-form="ibill" data-id="${bl.id}">
        ${shHero(ic, f ? esc(f.nome) : 'Bolletta', esc(cosa), '', `data-blt="" aria-label="${esc(cosa)}: cambia"`)}
        <div class="px-big"><label><input class="input input-eur" name="importo" inputmode="decimal" ${paga ? 'readonly' : ''} value="${esc(bl.importo)}" placeholder="0,00" autocomplete="off" aria-label="Importo in euro"><b>€</b></label><p id="blEach">${blEach()}</p></div>
        ${shKick('Di che mesi?')}
        <div class="px-r">${blPer().map(([n, x, y]) => `<button class="mk-c ${!bl.altro && bl.da === x && bl.a === y ? 'on' : ''}" data-blper="${x},${y}" type="button">${n}</button>`).join('')}<button class="mk-c ${bl.altro ? 'on' : ''}" data-blper="altro" type="button">Altri</button></div>
        <div class="field-row" ${bl.altro ? '' : 'hidden'}><label class="field"><span>Dal mese</span><input class="input" name="da" type="month" value="${esc(bl.da)}"></label><label class="field"><span>Al mese</span><input class="input" name="a" type="month" value="${esc(bl.a)}"></label></div>
        ${shKick('Quando scade?')}
        <div class="px-r"><label class="mk-c px-data ${bl.scad ? 'on' : ''}">${icon('calendario')}<span>${bl.scad ? cap(new Date(bl.scad + 'T12:00').toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'long' })) : 'Scegli il giorno'}</span><input type="date" name="scad" value="${esc(bl.scad)}" aria-label="Scadenza"></label>${bl.scad ? `<button class="mk-c px-x" data-blscad="1" type="button" aria-label="Togli la scadenza">${icon('x')}</button>` : ''}</div>
        ${shKick('Foto della bolletta <em>se vuoi, anche più pagine</em>')}<div class="dt-grid" id="docThumbs"></div>
        ${paga ? `<div class="bp-done">${icon('check')}<span>Pagata da ${esc(nick(paga.by))} e divisa nei Conti</span><button class="act" data-billundo="${bl.id}" type="button"><span>Togli</span></button></div>` : `<label class="check-row"><input type="checkbox" name="pagata" ${bl.pagata ? 'checked' : ''}><span>Già pagata e già divisa tra voi</span></label>`}
        <p class="login-err" id="ibErr" role="alert"></p>
        <button class="mk-go" type="submit">${icon('check')}<span>${bl.id === 'new' ? 'Salva e avvisa tutti' : 'Salva'}</span></button>
        ${bl.id === 'new' ? '' : `<button class="btn-text g-kdel" data-idel="bollette/${bl.id}" type="button">${icon('trash')}Togli questa bolletta</button>`}
      </form>`;
  }
  const blEach = () => { const c = parseCents(bl.importo); return c > 0 ? `<b>${euro(c / IDS.length)}</b> a testa` : `Si divide per ${IDS.length}`; };
  function blPaint(o) { const box = $('#bl'), metti = () => { box.innerHTML = blHtml(); drawDocThumbs(); }; if (!box) return; if (o) passo(box, metti, o); else { const y = sheetTop(); metti(); if (moto()) scivola(y); } }
  ['input', 'change'].forEach(ev => document.addEventListener(ev, e => {
    if (!bl || !e.target.closest?.('[data-form="ibill"]') || !(e.target.name in bl)) return;
    bl[e.target.name] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (e.target.name === 'importo') $('#blEach').innerHTML = blEach();
    if (e.target.name === 'pagata' && bl.id === 'new') $('#bl .mk-go span').textContent = bl.pagata ? 'Salva' : 'Salva e avvisa tutti';
    if (e.target.name === 'scad' && ev === 'change') blPaint();
  }));
  const docField = label => `<p class="g-lbl">${label}</p><div class="dt-grid" id="docThumbs"></div><p class="field-help" style="text-align:left">Foto o screenshot, anche più pagine. Il PDF fotografalo o fai uno screenshot.</p>`;
  function openInfoSheet(kind, id) {
    if (!isManager(me())) return;
    const inf = infoOf();
    $('#sheet').dataset.locked = '0';
    if (kind === 'casa') return openSheet(`${foglio('infocasa', 'Casa e wifi')}
      <form class="sheet-form" data-form="icasa">
        <label class="field"><span>Indirizzo</span><input class="input" name="indirizzo" maxlength="90" value="${esc(inf.indirizzo || '')}" placeholder="Es. Via Roma 12, Sassari" autocomplete="off"></label>
        <label class="field"><span>Nome del wifi</span><input class="input" name="wifiNome" maxlength="40" value="${esc(inf.wifiNome || '')}" placeholder="Es. DEMK-house" autocomplete="off"></label>
        <label class="field"><span>Password del wifi</span><input class="input" name="wifiPass" maxlength="63" value="${esc(inf.wifiPass || '')}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
        <p class="field-help">La vedono solo i coinquilini, dentro l'app.</p>
        <button class="btn btn-block" type="submit">${icon('check')}Salva</button>
      </form>`);
    if (kind === 'num') {
      const n = id === 'new' ? {} : (inf.numeri || {})[id] || {};
      return openSheet(`${foglio('numero', id === 'new' ? 'Nuovo numero' : 'Numero utile')}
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
      return openSheet(`${foglio('forn', id === 'new' ? 'Nuovo fornitore' : 'Fornitore')}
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
    if (kind === 'nota') {
      const n = id === 'new' ? {} : (inf.note || {})[id] || {};
      return openSheet(`${foglio('nota', id === 'new' ? 'Nuova cosa da sapere' : 'Cosa da sapere')}
      <form class="sheet-form" data-form="inota" data-id="${id}">
        <label class="field"><span>Di cosa si parla</span><input class="input" name="nome" maxlength="40" required value="${esc(n.nome || '')}" placeholder="Es. Contatore della luce" autocomplete="off"></label>
        <div class="chips">${['Contatore della luce', 'Rubinetto dell\'acqua', 'Raccolta differenziata', 'Caldaia', 'Silenzio la sera', 'Ospiti'].map(t => `<button class="chip" data-fill="nome" data-val="${esc(t)}" type="button">${t}</button>`).join('')}</div>
        <label class="field"><span>Cosa bisogna sapere</span><textarea class="input" name="txt" maxlength="240" rows="3" required placeholder="Es. È nell'androne, il secondo da sinistra">${esc(n.txt || '')}</textarea></label>
        <button class="btn btn-block" type="submit">${icon('check')}Salva</button>
        ${id === 'new' ? '' : `<button class="btn-text g-kdel" data-idel="note/${id}" type="button">${icon('trash')}Togli questa cosa</button>`}
      </form>`);
    }
    if (kind === 'contratto') {
      const c = inf.contratto || {};
      docFotos = [...(c.fotos || [])];
      openSheet(`${foglio('contratto', 'Contratto')}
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
      docFotos = [...(b.fotos || [])];
      const nuova = id === 'new', [, d2, d1] = blMesi();
      bl = { id, forn: b.forn || '', cosa: Object.values(b.cosa || {}), da: b.da || (nuova ? d2 : ''), a: b.a || (nuova ? d1 : ''), importo: b.importo ? (b.importo / 100).toFixed(2).replace('.', ',') : '', scad: b.scad || '', pagata: !!b.pagata, altro: false };
      bl.altro = !blPer().some(x => x[1] === bl.da && x[2] === bl.a);
      bl.su = !nuova; viaPlus = false;
      openSheet(`${newHead('bolletta', nuova ? 'Nuova bolletta' : 'Bolletta')}<div id="bl">${blHtml()}</div>`);
      return drawDocThumbs();
    }
  }
  const SCREENS = { info: renderInfo, oggi: renderOggi, turni: renderTurni, spesa: renderSpesa, bacheca: renderBacheca, gestione: renderGestione, chat: renderChat, profilo: renderProfilo };
  let chatWith = null;
  let lastScreen = null;
  const waitHtml = () => `<div class="screen waiting-data"><div class="card empty">${icon('clock', 'ic-xl')}<p><b>Mi sto collegando alla casa…</b><br><small>Se ci mette troppo, controlla la connessione.</small></p></div></div>`;
  // ---------- Il cambio di pagina: la casella colorata in alto è una sola, cambia altezza e colore; il resto entra dal lato giusto ----------
  const SOTTO = ['profilo', 'info', 'gestione']; // pagine senza un posto nella barra in basso: hanno il tasto Indietro
  const TESTA = '.screen > .today, .screen > .phead';
  let lastVista = '', vaiY = null, via = [], testaT = null;
  const vista = () => `${screen}|${screen === 'spesa' ? spTab : screen === 'gestione' ? gTab || '' : screen === 'chat' ? chatWith : screen === 'turni' ? weekShown : ''}`;
  // più è grande, più sta a destra
  const rango = v => {
    const [p, x] = v.split('|');
    return p === 'turni' ? 1 + (Number(x) || 0) / 1e6 : p === 'spesa' ? 2 + (x === 'conti' ? .1 : 0) : p === 'gestione' ? (x ? 12 : 11) : { oggi: 0, bacheca: 3, chat: 3.1, profilo: 10, info: 11 }[p] || 0;
  };
  // com'è adesso la pagina, un attimo prima di cambiarla
  function testaPrima() {
    const h = document.querySelector(TESTA);
    if (!h) return null;
    const cs = getComputedStyle(h), b = h.querySelector('.testa-b'), y = (b || h).getBoundingClientRect().bottom;
    const alta = $('.top')?.offsetHeight || 60, uscita = y < alta; // era già uscita scorrendo
    const t = { y: uscita ? alta : y, pad: cs.padding, h: uscita || window.scrollY > 4 ? null : h };
    h.querySelectorAll('.testa-b, .testa-g').forEach(x => x.remove());
    return t;
  }
  function testaMuovi(t0, svelta) {
    const D = svelta ? 200 : 480;
    const h = document.querySelector(TESTA);
    if (!h || !t0 || window.scrollY > 4) return 0;
    const cs = getComputedStyle(h), d = t0.y - h.getBoundingClientRect().bottom, b = document.createElement('div');
    h._col = cs.backgroundColor; h._omb = cs.boxShadow;
    b.className = 'testa-b';
    const fondo = document.createElement('i'); // il colore è subito quello nuovo, come la barra e la fascia dell'orario: si muove solo la forma
    fondo.style.background = h._col; fondo.style.boxShadow = h._omb; b.append(fondo);
    h.append(b); h.classList.add('testa-mov');
    b.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: D, easing: MOTO });
    if (t0.h && !svelta) { // le scritte di prima sfumano
      const g = document.createElement('div');
      g.className = 'testa-g'; g.inert = true; g.setAttribute('aria-hidden', 'true');
      t0.h.style.cssText = `margin:0;padding:${t0.pad};background:none;box-shadow:none`;
      t0.h.classList.remove('testa-mov');
      g.append(t0.h); h.append(g);
      g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, easing: 'ease-out', fill: 'forwards' });
      setTimeout(() => g.remove(), 140);
    }
    clearTimeout(testaT);
    testaT = setTimeout(() => { b.remove(); h.classList.remove('testa-mov'); delete h._col; delete h._omb; }, D + 10);
    return d;
  }
  // quello che si vede entra a scaletta: prima i riquadri, poi le righe che hanno dentro
  const GRUPPI_P = '.alerts, .ht-grid, .gm-grid';
  const RIGHE_P = '.g-who, .g-cell:not(.is-empty), .miss, .rec-r, .sal-r, .st-row, .set-row, .if-r, .g-kind, .g-person, .g-tog';
  const TESTA_P = '.ph-title, .ph-sub, .pf-mese, .tn-next, .week-pill, .sp-tab, .cr, .pf-chi, .pf-n > *, .today-date, .today-task, .hh > *:not(.today-txt), .wk, .od';
  function entraPagina(sc, verso, d, stessa) {
    const H = window.innerHeight, dentro = x => { const q = x.getBoundingClientRect(); return q.height && q.top < H && q.bottom > 0; };
    const da = (x, tx, ty, dopo, ms = 460) => x.animate([{ opacity: 0, transform: `translate(${tx}px, ${ty}px)` }, { opacity: 1, transform: 'none' }], { duration: ms, delay: dopo, easing: MOTO, fill: 'backwards' });
    const h = sc.querySelector(':scope > .today, :scope > .phead');
    const riq = [...sc.children].filter(x => x !== h && !x.matches('.today-mini')).flatMap(x => x.matches(GRUPPI_P) ? [...x.children] : [x]).filter(dentro);
    const righe = riq.map(x => [...x.querySelectorAll(RIGHE_P)].filter(dentro)), dy = Math.max(-70, Math.min(70, d)) || (verso ? 0 : 26);
    if (h && !stessa) [...h.querySelectorAll(TESTA_P)].filter(x => !x.closest('.testa-g')).forEach((x, i) => da(x, x.matches('.ph-title') ? verso * 18 : 0, x.matches('.ph-title') && verso ? 0 : 12, 50 + Math.min(i, 9) * 18, 420));
    riq.forEach((x, i) => {
      const t = Math.min(i, 8) * 28;
      da(x, verso * 26, dy, t);
      righe[i].slice(0, 24).forEach((y, k) => da(y, 0, 10, t + 60 + Math.min(k, 12) * 18, 380));
    });
  }
  // Profilo: il tetto si posa sulla lettera, i cartellini spuntano e i disegni si svegliano uno dopo l'altro
  function svegliaProfilo(v) {
    const fa = (sel, k, o) => v.querySelectorAll(sel).forEach((x, i) => x.animate(k, { fill: 'backwards', easing: 'ease-out', ...o, delay: (o.delay || 0) + i * (o.passo || 0) }));
    fa('.pf-casa .logo-roof', [{ opacity: 0, transform: 'translateY(-26px) rotate(-9deg)' }, { opacity: 1, transform: 'translateY(4px) rotate(2deg)', offset: .62 }, { transform: 'none' }], { duration: 520, delay: 330 });
    fa('.pf-f', [{ opacity: 0, transform: 'scale(.5)' }, { opacity: 1, transform: 'scale(1.1)', offset: .6 }, { transform: 'none' }], { duration: 380, delay: 300, passo: 80 });
    fa('.t-via .ic', [{ transform: 'none' }, { transform: 'rotate(-14deg)' }, { transform: 'rotate(10deg)' }, { transform: 'rotate(-5deg)' }, { transform: 'none' }], { duration: 760, delay: 420 });
    fa('.t-info .ic, .t-gest .ic', [{ transform: 'none' }, { transform: 'scale(1.14, .84)' }, { transform: 'translateY(-7px) scale(.96, 1.08)' }, { transform: 'scale(1.06, .96)' }, { transform: 'none' }], { duration: 600, delay: 500, passo: 90 });
    fa('.set-ic .ic', [{ opacity: 0, transform: 'scale(.3) rotate(-30deg)' }, { opacity: 1, transform: 'scale(1.18) rotate(6deg)', offset: .6 }, { transform: 'none' }], { duration: 420, delay: 280, passo: 45 });
    fa('.tm-f i', [{ opacity: 0, transform: 'translateY(9px)' }, { opacity: 1, transform: 'none' }], { duration: 340, delay: 260, passo: 32 });
  }
  // i soldi del Profilo salgono fino alla cifra giusta
  function contaSu(el) {
    const fine = Number(el.dataset.conta), testo = el.textContent, t0 = performance.now() + 180, D = 750;
    if (!fine) return;
    el.setAttribute('aria-label', testo);
    const passo = ora => {
      const k = Math.max(0, Math.min(1, (ora - t0) / D));
      el.textContent = k === 1 ? testo : segno(Math.round(fine * (1 - (1 - k) ** 3)) || Math.sign(fine));
      if (k < 1 && el.isConnected) requestAnimationFrame(passo);
    };
    passo(performance.now());
    setTimeout(() => { el.textContent = testo; }, D + 400); // se il telefono salta dei fotogrammi, la cifra è comunque quella giusta
  }
  // Profilo: tocchi la tua lettera e la casetta salta
  document.addEventListener('click', e => {
    const c = e.target.closest?.('.pf-casa');
    if (!c || calm()) return;
    c.querySelector('.av').animate([{ transform: 'none' }, { transform: 'translateY(-14px) rotate(-7deg)' }, { transform: 'translateY(0) scale(1.06, .94)' }, { transform: 'none' }], { duration: 520, easing: 'ease-out' });
    c.querySelector('.logo-roof').animate([{ transform: 'none' }, { transform: 'translateY(-20px) rotate(5deg)' }, { transform: 'translateY(2px)' }, { transform: 'none' }], { duration: 520, delay: 30, easing: 'ease-out' });
  });
  // una letterina vola da un posto all'altro, sopra a tutto
  let volo = null;
  function volaLettera(el, a) {
    const z = el.getBoundingClientRect(), st = getComputedStyle(el), v = el.cloneNode(true);
    if (!z.width || !a.width) return;
    Object.assign(v.style, { position: 'fixed', left: z.left + 'px', top: z.top + 'px', width: z.width + 'px', height: z.height + 'px', borderRadius: st.borderRadius, fontSize: st.fontSize, background: st.backgroundColor, color: st.color, boxShadow: st.boxShadow, margin: 0, zIndex: 80, pointerEvents: 'none', transformOrigin: '0 0' });
    v.setAttribute('aria-hidden', 'true');
    document.body.append(v); el.style.opacity = 0; volo = v;
    v.animate([{ transform: `translate(${a.left - z.left}px, ${a.top - z.top}px) scale(${a.width / z.width})` }, { transform: 'none' }], { duration: 520, easing: MOTO });
    setTimeout(() => { v.remove(); el.style.opacity = ''; }, 520);
  }
  // Indietro: si torna alla pagina di prima, nel punto in cui era
  function indietro() {
    if (screen === 'gestione' && gTab) { gTab = null; vaiY = 0; } else { const x = via.pop() || { s: 'oggi', y: 0 }; screen = x.s; vaiY = x.y; }
    render(); fermaY();
  }
  const fermaY = () => { if (vaiY !== null) { window.scrollTo({ top: vaiY }); vaiY = null; } };
  let justDone = false;

  // la casella dei commenti cresce con quello che scrivi; Invio manda
  const cfAlta = t => { t.style.height = 'auto'; if (t.value) t.style.height = Math.min(t.scrollHeight, 130) + 'px'; t.form.classList.toggle('has-text', !!t.value.trim()); };
  document.addEventListener('input', e => { if (e.target.matches?.('.cmf textarea')) cfAlta(e.target); });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.matches?.('.cmf textarea')) { e.preventDefault(); e.target.form.requestSubmit(); } });
  document.addEventListener('pointerdown', e => { if (e.target.closest?.('.cmf-go')) e.preventDefault(); }); // il tasto non chiude la tastiera prima di mandare
  let keptDrafts = {};
  let lastSig = '', pendingRender = false, chatCount = 0;
  function render() {
    if (!me()) { keptDrafts = {}; const g = $('#gate'); if (!g || g.hidden) openGate('who'); return; }
    const id = me();
    refreshSheet();
    aggiornaAperto();
    $('#meChip').innerHTML = `${av(id)}<span>${esc(nick(id))}</span>`;
    const drafts = { ...keptDrafts };
    document.querySelectorAll('main form [name]').forEach(el => { if (el.value) drafts[`${el.form.dataset.form}|${el.form.dataset.id || ''}|${el.name}`] = el.value; });
    if (lim) keptDrafts = drafts; // senza rete la pagina cambia: quello che stavi scrivendo torna dopo
    else if (lastScreen !== screen) Object.keys(drafts).forEach(k => { if (k.startsWith('reply|')) keptDrafts[k] = drafts[k]; }); // un commento a metà resta anche se vai in un'altra schermata
    const fEl = document.activeElement?.closest?.('main form');
    const selKey = fEl && document.activeElement.selectionStart !== undefined ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
    const focusKey = fEl ? `${fEl.dataset.form}|${fEl.dataset.id || ''}|${document.activeElement.name}` : null;
    const view = $('#view');
    const fermo = screen === 'bacheca' && lastScreen === screen && window.scrollY > 40 ? [...view.querySelectorAll('.sp')].find(x => x.getBoundingClientRect().bottom > 200) : null, fermoY = fermo && fermo.getBoundingClientRect().top;
    // mentre la home si "spacchetta" non si ridisegna niente: i dati nuovi arrivano subito dopo, senza far ripartire le animazioni
    if (document.body.classList.contains('unboxing') && lastScreen === screen) { pendingRender = true; return; }
    const html = screen === 'profilo' ? renderProfilo() : lim ? limHtml() : ready ? SCREENS[screen]() : waitHtml();
    // se non è cambiato niente (Firebase manda spesso gli stessi dati) la pagina resta com'è
    const sig = html.replace(/<span class="cd-u">[\s\S]*?<\/small><\/span>/g, '');
    if (sig === lastSig && lastScreen === screen && view.firstElementChild) return;
    lastSig = sig;
    const v = vista(), screenChanged = lastScreen !== screen || lastVista !== v, muovi = screenChanged && !!lastScreen && moto(), stessa = lastScreen === screen;
    const a = rango(lastVista), z = rango(v), verso = !muovi || (Math.max(a, z) === 10 && Math.min(a, z) < 10) ? 0 : Math.sign(z - a), t0 = muovi ? testaPrima() : null;
    const esce = muovi && a >= 10 && z < a; // tornando indietro da Profilo, Info casa e Gestione si fa in fretta: un solo movimento corto
    if (screenChanged) volo?.remove(); // la lettera dell'entrata non resta a volare sulla pagina nuova
    view.innerHTML = html;
    fermaY();
    const sc = view.querySelector('.screen');
    if (!screenChanged || muovi) sc?.classList.add('no-anim');
    const lastPag = lastScreen;
    lastVista = v;
    lastScreen = screen;
    Object.assign(document.documentElement.dataset, { pag: screen, io: me() || '' }); // di giorno lo sfondo prende la tinta della pagina
    document.body.classList.toggle('on-home', screen === 'oggi');
    document.body.classList.add('has-head');
    const sotto = SOTTO.includes(screen), eraSotto = document.body.classList.contains('has-back');
    document.body.classList.toggle('has-back', sotto);
    if (sotto) $('#indietro').setAttribute('aria-label', `Torna a ${screen === 'gestione' && gTab ? 'Gestione casa' : { oggi: 'Home', turni: 'Turni', spesa: 'Spesa', bacheca: 'Bacheca', chat: 'Chat', profilo: 'Profilo', gestione: 'Gestione casa', info: 'Info casa' }[(via[via.length - 1] || { s: 'oggi' }).s]}`);
    if (muovi && sotto !== eraSotto) $(sotto ? '#indietro' : '.top .logo').animate([{ opacity: 0, transform: `translateX(${sotto ? 18 : -18}px)` }, { opacity: 1, transform: 'none' }], { duration: esce ? 180 : 440, easing: MOTO });
    if (muovi && lastPag === 'profilo' && screen !== 'profilo') $('#meChip').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: 'ease-out' });
    updateDock();
    // cambiando pagina il colore della barra cambia subito (la dissolvenza è solo scorrendo)
    if (screenChanged) { document.body.classList.add('top-swap'); setTimeout(() => document.body.classList.remove('top-swap'), 120); }
    const dTesta = muovi ? testaMuovi(t0, esce) : 0;
    onScroll();
    // profilo: la tua lettera scende dal tasto in alto e si ingrandisce; uscendo il tasto ricompare e basta
    if (muovi) {
      const pa = view.querySelector('.pf-top .av'), ca = $('#meChip .av');
      if (esce) { if (sc) [...sc.children].filter(x => !x.matches('.today-mini')).forEach(x => (x.matches('.today, .phead') ? [...x.children].filter(y => !y.matches('.testa-b')) : [x]).forEach(y => y.animate([{ opacity: 0, translate: '0 8px' }, {}], { duration: 180, easing: 'ease-out' }))); }
      else if (screen === 'profilo' && pa && ca && !stessa && window.scrollY < 4) volaLettera(pa, ca.getBoundingClientRect());
      if (sc && !esce) entraPagina(sc, verso, dTesta, stessa);
      if (!stessa && !esce) { view.querySelectorAll('[data-conta]').forEach(contaSu); if (screen === 'profilo') svegliaProfilo(view); }
    }
    if (document.body.classList.contains('typing')) riguarda(700); // il campo può essere sparito con la pagina vecchia
    if (justDone) { view.querySelector('#today')?.classList.add('just-done'); justDone = false; }
    document.querySelectorAll('main form [name]').forEach(el => {
      const k = `${el.form.dataset.form}|${el.form.dataset.id || ''}|${el.name}`;
      if (drafts[k]) { el.value = drafts[k]; delete keptDrafts[k]; }
      if (el.value && el.closest('.cmf')) cfAlta(el);
      if (k === focusKey) { el.focus({ preventScroll: true }); if (selKey) try { el.setSelectionRange(...selKey); } catch (e) {} }
    });
    // piccole animazioni dopo un'azione
    fillPhotos();
    updateSirio();
    if (screen === 'chat') { const n = view.querySelectorAll('.msg').length; if (screenChanged || n !== chatCount) window.scrollTo({ top: document.body.scrollHeight }); chatCount = n; }
    if (screen === 'bacheca') { // se arriva un post nuovo, quello che stai leggendo resta dov'è
      document.documentElement.style.setProperty('--testa', view.querySelector('.phead').offsetHeight + 'px');
      const ora = !screenChanged && fermo && document.getElementById(fermo.id);
      if (ora) window.scrollBy({ top: ora.getBoundingClientRect().top - fermoY });
      const mia = ultimaMia && document.getElementById('post-' + ultimaMia);
      if (mia) { mia.classList.add('arriva'); window.scrollTo({ top: 0 }); ultimaMia = ''; }
    }
    aggiornaAperto(); adNuovi(); contiDelMese();
    if (poppedReact) { document.querySelector(`[data-react="${poppedReact[0]}"][data-r="${CSS.escape(poppedReact[1])}"]`)?.classList.add('pop'); document.querySelector(`[data-whoreact="${poppedReact[0]}"]`)?.classList.add('pop'); poppedReact = null; }
    if (justDoneTask) { document.querySelectorAll(`[data-done="${justDoneTask}"]`).forEach(el => el.closest('.task')?.classList.add('just-done-row')); justDoneTask = null; }
    navBolla(screen === 'chat' ? 'bacheca' : screen);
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
    const unread = (screen === 'bacheca' ? 0 : posts().filter(p => p.type !== 'manca' && !LIVE_TYPES.includes(p.type) && p.author !== id && p.at > seen).length + rispNuove(seen).length) + dmUnread();
    bump($('#bachecaBadge'), unread);
    // numero sull'icona dell'app: cose da comprare + messaggi non letti
    if (!lim && 'setAppBadge' in navigator) { const tot = n + unread; (tot ? navigator.setAppBadge(tot) : navigator.clearAppBadge()).catch(() => {}); }
  }
  // esplosione di emoji, caotica come su Instagram
  function emoBurst(from, e, n = 24) { // n: 24 riempie la pagina (post), meno per un commento
    if (calm() || !from) return;
    const r = from.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const W = innerWidth, piena = n > 20, largo = Math.min(W, 640), cx = piena ? W / 2 + (Math.random() - .5) * 40 : x;
    for (let i = 0; i < n; i++) {
      const s = document.createElement('i');
      s.className = 'emo-fly';
      s.textContent = e;
      s.style.fontSize = `${piena ? (i % 4 ? 24 + Math.random() * 24 : 60 + Math.random() * 36) : 14 + Math.random() * 16}px`; // qualcuna grande, tante piccole
      s.style.left = x + 'px'; s.style.top = y + 'px';
      document.body.appendChild(s);
      const dx = piena ? cx - x + ((i + .5) / n - .5) * largo * .95 * (i % 2 ? 1 : -1) : (Math.random() - .5) * 130, dy = piena ? -90 - Math.random() * Math.max(260, Math.min(y - 60, innerHeight * .6)) : -40 - Math.random() * 130, rot = (Math.random() - .5) * 120, sc = .9 + Math.random() * .4;
      s.animate([
        { transform: 'translate(-50%,-50%) scale(.2) rotate(0deg)', opacity: 1 },
        { transform: `translate(calc(-50% + ${dx * .6}px), calc(-50% + ${dy * .6}px)) scale(${sc}) rotate(${rot * .6}deg)`, opacity: 1, offset: .55 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(${sc * .8}) rotate(${rot}deg)`, opacity: 0 }
      ], { duration: 900 + Math.random() * 700, delay: Math.random() * 120, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' }).onfinish = () => s.remove();
    }
  }
  // ---------- Adesivi: si prendono dal vassoio in basso e si trascinano su un post, in un gesto solo ----------
  let ad = null; // il vassoio aperto: { id, px, py, box, togli, scrivi }: id è il post da cui l'hai aperto
  const postVivi = () => [...document.querySelectorAll('.muro .sp:not(.sp-fin)')];
  const adMiei = id => adDi({ ...state.posts[id], id }).filter(a => a.u === me());
  const adPieno = id => adMiei(id).length >= adMax() && !toast(adMax() === 1 ? 'Ne puoi mettere uno solo per post' : `Su questo post ne hai già messi ${adMax()}`, 'adesivo', 'info');
  const LS_PAROLE = 'casaDemk.parole';
  const paroleMie = () => { try { const l = JSON.parse(localStorage.getItem(LS_PAROLE) || '[]'); return Array.isArray(l) ? l.filter(t => typeof t === 'string' && t).slice(0, 8) : []; } catch (e) { return []; } };
  // quelli fatti con le foto: prefs/{persona}/ades/{foto} = quando. Li usano tutti
  const adFatti = tutti => IDS.flatMap(u => Object.entries(((state.prefs || {})[u] || {}).ades || {}).map(([f, at]) => ({ f, u, at: Number(at) || 0 }))).filter(x => tutti || !(cfgAd().viaF || {})[x.f]).sort((a, z) => z.at - a.at);
  // l'immagine sta in foto/{id}: a sinistra i colori, a destra il ritaglio in bianco e nero (il database accetta solo jpeg, che non ha il trasparente)
  const adFoto = {};
  const adImg = f => `<img data-adf="${esc(f)}" alt="" draggable="false" ${typeof adFoto[f] === 'string' && adFoto[f] ? `src="${adFoto[f]}"` : ''}>`;
  const caricaImg = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  const tela = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  async function adComponi(data) {
    const i = await caricaImg(data), w = i.naturalWidth / 2, h = i.naturalHeight, c = tela(w, h), m = tela(w, h), g = c.getContext('2d'), n = m.getContext('2d');
    g.drawImage(i, 0, 0); n.drawImage(i, -w, 0);
    const a = g.getImageData(0, 0, c.width, h), b = n.getImageData(0, 0, c.width, h).data;
    for (let k = 0; k < b.length; k += 4) a.data[k + 3] = Math.max(0, Math.min(255, (b[k] - 20) * 1.19));
    g.putImageData(a, 0, 0);
    return URL.createObjectURL(await new Promise(ok => c.toBlob(ok, 'image/png')));
  }
  const adDoppia = c => { // il contrario: da ritaglio trasparente a jpeg doppio
    const o = tela(c.width * 2, c.height), g = o.getContext('2d'), m = tela(c.width, c.height), n = m.getContext('2d');
    n.drawImage(c, 0, 0); n.globalCompositeOperation = 'source-in'; n.fillStyle = '#fff'; n.fillRect(0, 0, m.width, m.height);
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000'; g.fillRect(c.width, 0, c.width, c.height);
    g.drawImage(c, 0, 0); g.drawImage(m, c.width, 0);
    return o.toDataURL('image/jpeg', .86);
  };
  function adRiempi() {
    document.querySelectorAll('img[data-adf]:not([src])').forEach(i => {
      const f = i.dataset.adf;
      if (adFoto[f] === '') { const x = i.closest('.ad, .ad-cu'); if (x) x.hidden = true; return; }
      if (adFoto[f]) return;
      adFoto[f] = (db ? db.ref(`foto/${f}/data`).once('value').then(s => s.val()) : Promise.resolve(((state.foto || {})[f] || {}).data)).then(d => d ? adComponi(d) : '').then(v => {
        adFoto[f] = v; document.querySelectorAll('img[data-adf]:not([src])').forEach(x => { if (x.dataset.adf === f && v) x.src = v; });
        if (!v) adRiempi();
      }).catch(() => { delete adFoto[f]; });
    });
  }
  function adChiudi() {
    if (!ad) return;
    const x = ad; ad = null;
    document.body.classList.remove('ad-su');
    x.box.inert = true;
    if (!moto()) return x.box.remove();
    x.box.animate([{ transform: 'none' }, { transform: 'translateY(110%)' }], { duration: 240, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' }).onfinish = () => x.box.remove();
  }
  let adTab = 'parole';
  const adFila = (cls, l) => { const m = Math.ceil(l.length / 2), f = x => `<div class="ad-l">${x.join('')}</div>`; return `<div class="ad-s ${cls}">${l.length > 5 ? f(l.slice(0, m)) + f(l.slice(m)) : f(l)}</div>`; };
  function adPannello() {
    const fatti = adFatti(), mie = fatti.filter(x => x.u === me()), pm = paroleMie(), via = ad.tab === adTab ? ad.box.querySelector('.ad-s')?.scrollLeft || 0 : 0;
    const schede = [['parole', 'Parole'], ['disegni', 'Disegni'], ['facce', 'Faccine'], ...(fatti.length || cfgAd().foto !== false ? [['foto', 'Foto']] : [])];
    if (!schede.some(([x]) => x === adTab)) adTab = 'parole';
    if (!mie.length || adTab !== 'foto') ad.togli = false;
    ad.tab = adTab;
    const uno = t => `<button class="ad ${adTipo(t)}" data-adt="${esc(t)}" type="button" aria-label="${esc(adNome(t))}">${adDentro(t)}</button>`;
    const foto = [...(cfgAd().foto === false ? [] : [`<button class="ad-crea" data-adcrea="1" type="button">${icon('forbici')}<b>Crea</b></button>`]),
      ...fatti.map(x => `<button class="ad-cu ${adTipo('', x.f).replace('ad-img', '')} ${ad.togli ? x.u === me() ? 'via' : 'no' : ''}" data-adfo="${esc(x.f)}" ${ad.togli && x.u !== me() ? 'disabled' : ''} type="button" aria-label="${ad.togli ? 'Togli l\'adesivo' : 'Adesivo'} di ${x.u === me() ? 'te' : esc(nick(x.u))}">${adImg(x.f)}${ad.togli && x.u === me() ? `<span>${icon('x')}</span>` : ''}</button>`),
      ...(fatti.length ? [] : ['<p>Fanne uno tuo da una foto: lo usano tutti.</p>'])];
    const dentro = { disegni: () => adFila('ad-ld', Object.keys(AD_DIS).map(t => uno('i:' + t))), facce: () => adFila('ad-le', adFacce().map(uno)), foto: () => adFila('ad-lc', foto),
      parole: () => ad.scrivi ? `<form class="ad-f" data-form="adesivo"><input name="t" maxlength="16" autocomplete="off" enterkeyhint="done" placeholder="La tua scritta" aria-label="La tua scritta"><button type="submit" aria-label="Fatto">${icon('check')}</button></form>`
        : adFila('ad-lw', [`<button class="ad-scr" data-adscrivi="1" type="button">${icon('matita')}Scrivi</button>`, ...[...pm, ...adParole().filter(t => !pm.includes(t))].map(uno)]) }[adTab]();
    ad.box.innerHTML = `<div class="ps"><span class="ps-ic">${icon('adesivo')}</span><div class="ps-t"><h2 id="adT">${ad.togli ? 'Quale togli?' : 'Adesivi'}</h2><small>${ad.togli ? 'Tocca uno dei tuoi' : 'Trascinane uno su un post'}</small></div>${adTab === 'foto' && mie.length ? `<button class="ad-mod" data-adtogli="1" type="button">${ad.togli ? 'Fatto' : 'Togli'}</button>` : ''}<button class="x-btn" data-adno="1" type="button" aria-label="Chiudi">${icon('x')}</button></div>
      <div class="ad-tab" role="group" aria-label="Che adesivi">${schede.map(([x, t]) => `<button class="${x === adTab ? 'on' : ''}" data-adtab="${x}" type="button" aria-pressed="${x === adTab}">${t}</button>`).join('')}</div>${dentro}`;
    const f = ad.box.querySelector('.ad-s'); if (f) f.scrollLeft = via;
    adRiempi();
  }
  function adApri(id, px, py) {
    if (!ready || lim) return waitToast();
    if (!adPosso()) return toast(adAccesi() ? 'Il gestore ti ha tolto gli adesivi' : 'Gli adesivi sono spenti', 'adesivo', 'info');
    chiudiRb(); if (aperto) chiudiAperto(true); adChiudi();
    const box = document.createElement('section');
    box.className = 'ad-box'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-labelledby', 'adT');
    box.addEventListener('touchmove', e => { if (presa && presa.el && e.cancelable) e.preventDefault(); }, { passive: false });
    document.body.append(box);
    ad = { id: id || '', px, py, box };
    document.body.classList.add('ad-su');
    localStorage.setItem('casaDemk.adesivi', '1');
    adPannello();
    const el = id && document.getElementById('post-' + id);
    if (el) { const giu = (py ?? el.getBoundingClientRect().top + 90) - (window.innerHeight - box.offsetHeight - 70); if (giu > 0) window.scrollBy({ top: giu, behavior: calm() ? 'auto' : 'smooth' }); }
    if (moto()) {
      box.animate([{ transform: 'translateY(110%)' }, { transform: 'none' }], { duration: 380, easing: MOTO });
      adEntra(box, 90);
    }
    box.querySelector('.x-btn')?.focus({ preventScroll: true });
  }
  // ---------- Come si muovono: si staccano dal foglio, cadono sul post, schiacciano e sollevano un po' di polvere ----------
  const adT = x => ({ transform: `translate(-50%, -50%) rotate(var(--r)) ${x}` });
  const adGelato = el => { if (el && moto()) el.animate([adT('scale(1)'), adT('scale(1.18, .84)'), adT('scale(.88, 1.14)'), adT('scale(1.07, .95)'), adT('scale(1)')], { duration: 520, easing: 'ease-out' }); };
  function adPolvere(el) {
    const q = el.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2, col = getComputedStyle(el).getPropertyValue('--ac').trim() || '#ffd21f';
    if (y < 0 || y > window.innerHeight) return;
    const fai = (stile, da, a, ms) => { const p = document.createElement('i'); p.className = 'ad-po'; p.style.cssText = `left:${x}px;top:${y}px;${stile}`; document.body.append(p); p.animate([da, a], { duration: ms, easing: 'cubic-bezier(.1, .7, .3, 1)', fill: 'both' }).onfinish = () => p.remove(); };
    fai(`width:${q.width}px;height:${q.height}px;border:4px solid ${col};border-radius:24px`, { transform: 'translate(-50%, -50%) scale(.7)', opacity: .9 }, { transform: 'translate(-50%, -50%) scale(1.45)', opacity: 0 }, 420);
    for (let n = 0; n < 9; n++) {
      const g = n / 9 * Math.PI * 2 + Math.random() * .5, d = Math.max(q.width, q.height) * .5, m = 7 + Math.random() * 7, su = z => `translate(-50%, -50%) translate(${Math.cos(g) * (d * .8 + z)}px, ${Math.sin(g) * (d * .55 + z)}px)`;
      fai(`width:${m}px;height:${m}px;border-radius:${n % 2 ? '50%' : '3px'};background:${n % 3 ? col : '#fff'}`, { transform: su(0) + ' scale(1)', opacity: 1 }, { transform: su(24 + Math.random() * 20) + ' scale(0) rotate(160deg)', opacity: 1 }, 460 + Math.random() * 180);
    }
  }
  const timbro = (el, dopo = 0) => {
    el.animate([{ opacity: 0, ...adT('rotate(-20deg) scale(2.5)') }, { opacity: 1, ...adT('scale(1.16, .78)'), offset: .5 }, { opacity: 1, ...adT('scale(.92, 1.1)'), offset: .7 }, { opacity: 1, ...adT('scale(1.04, .97)'), offset: .86 }, { opacity: 1, ...adT('scale(1)') }], { duration: 560, delay: dopo, easing: 'cubic-bezier(.4, 0, .3, 1)', fill: 'backwards' });
    setTimeout(() => { if (!el.isConnected) return; adPolvere(el); el.closest('.sp')?.querySelector('.sp-card')?.animate([{ translate: '0 0' }, { translate: '0 5px', rotate: '.5deg' }, { translate: '0 -2px', rotate: '-.2deg' }, { translate: '0 0' }], { duration: 300, easing: 'ease-out' }); }, dopo + 260);
  };
  // staccato: si arriccia, si gira e cade
  function adCade(el) {
    if (!el || !moto()) return;
    const q = el.getBoundingClientRect(), m = el.cloneNode(true), d = Math.random() < .5 ? -1 : 1;
    m.classList.add('ad-mano'); m.classList.remove('mio'); m.removeAttribute('data-ad');
    m.style.left = q.left + q.width / 2 + 'px'; m.style.top = q.top + q.height / 2 + 'px';
    document.body.append(m);
    m.animate([{ opacity: 1, ...adT('scale(1)') }, { opacity: 1, transform: `translate(-50%, -50%) translateY(-26px) rotate(calc(var(--r) + ${d * 16}deg)) scale(1.14)`, offset: .25, easing: 'cubic-bezier(.5, 0, .9, .5)' }, { opacity: 0, transform: `translate(-50%, -50%) translate(${d * 70}px, 320px) rotate(calc(var(--r) + ${d * 190}deg)) scale(.7)` }], { duration: 760, easing: 'ease-out' }).onfinish = () => m.remove();
  }
  const adEntra = (box, dopo = 0) => { if (moto()) box.querySelectorAll('.ad-l').forEach((l, f) => [...l.children].slice(0, 9).forEach((x, i) => x.animate([{ opacity: 0, transform: `translateY(30px) rotate(${i % 2 ? 16 : -16}deg) scale(.5)` }, { opacity: 1, transform: 'translateY(-5px) rotate(-3deg) scale(1.08)', offset: .65 }, { transform: 'none' }], { duration: 440, delay: dopo + f * 45 + i * 26, easing: 'ease-out', fill: 'backwards' }))); };
  const storto = () => Math.round((Math.random() < .5 ? -1 : 1) * (4 + Math.random() * 13));
  // l'adesivo in mano: segue il dito e dondola
  function adMano(a, x, y) {
    const el = document.createElement('i');
    el.className = `ad ad-mano ${adTipo(a.t, a.f, a)}`; el.style.setProperty('--g', adMis(a.s));
    el.innerHTML = adDentro(a.t, a.f);
    el.style.setProperty('--r', a.r + 'deg'); el.style.left = x + 'px'; el.style.top = y + 'px';
    document.body.append(el); if (a.f) adRiempi();
    return el;
  }
  // scrive l'adesivo su un post; x e y sono il centro, sullo schermo. da: dov'era prima, se si sposta
  function adMetti(id, a, x, y, da) {
    const el = document.getElementById('post-' + id);
    if (!el) return false;
    if (!ready || lim) { waitToast(); return false; }
    const altro = !da || da.id !== id;
    if (altro && adPieno(id)) return false;
    const q = el.getBoundingClientRect(), giu = el.querySelector('.sp-a').getBoundingClientRect().top - q.top - 6, k = da ? da.k : uid();
    const v = { t: a.t, x: Math.round(Math.max(.07, Math.min(.93, (x - q.left) / q.width)) * 1000) / 1000, y: Math.round(Math.max(16, Math.min(giu, y - q.top))), r: a.r, at: Date.now(), ...(a.f ? { f: a.f } : {}), ...(adMis(a.s) !== 1 ? { s: adMis(a.s) } : {}), ...(a.c != null ? { c: a.c } : {}), ...(a.m != null ? { m: a.m } : {}), ...(a.h ? { h: a.h } : {}) };
    adVisti.add(k);
    if (navigator.vibrate && !calm()) navigator.vibrate(18);
    setPath(`posts/${id}/plus/${me()}/${k}`, v).catch(() => {});
    if (da && altro) setPath(`posts/${da.id}/plus/${me()}/${da.k}`, null).catch(() => {});
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const n = document.querySelector(`#post-${CSS.escape(id)} [data-ad="${k}"]`);
      if (!n || !moto()) return;
      n.animate([adT('scale(1.3)'), adT('scale(1.18, .78)'), adT('scale(.9, 1.13)'), adT('scale(1.05, .96)'), adT('scale(1)')], { duration: 480, easing: 'ease-out' });
      setTimeout(() => { if (n.isConnected) adPolvere(n); }, 110);
    }));
    return true;
  }
  // un tocco senza trascinare: ci vola sopra da solo, sul post che stai guardando
  function adTocca(a, btn) {
    const alto = document.querySelector('.top').offsetHeight + 8, basso = ad ? window.innerHeight - ad.box.offsetHeight : window.innerHeight - 90;
    const visto = p => { const q = p.getBoundingClientRect(); return Math.min(q.bottom, basso) - Math.max(q.top, alto); };
    let el = ad && ad.id && document.getElementById('post-' + ad.id);
    if (!el || visto(el) < 50) el = postVivi().sort((p, z) => visto(z) - visto(p))[0];
    if (!el || visto(el) < 30) return toast('Scorri fino a un post e trascinacelo sopra', 'adesivo', 'info');
    const id = el.id.slice(5);
    if (adPieno(id)) return;
    const q = el.getBoundingClientRect(), giu = el.querySelector('.sp-a').getBoundingClientRect().top - 10, b = btn.getBoundingClientRect();
    const qui = ad && ad.id === id && ad.px != null, x = qui ? ad.px : q.left + q.width * (.35 + Math.random() * .5), su = Math.max(q.top + 22, alto + 24), y = qui ? ad.py : su + Math.random() * Math.max(0, Math.min(giu, basso - 30) - su);
    if (ad) ad.px = null;
    if (!moto()) return adMetti(id, a, x, y);
    const x0 = b.left + b.width / 2, y0 = b.top + b.height / 2, m = adMano(a, x, y);
    m.animate([{ transform: `translate(calc(-50% + ${x0 - x}px), calc(-50% + ${y0 - y}px)) rotate(0deg) scale(.8)` }, { transform: `translate(calc(-50% + ${(x0 - x) * .4}px), calc(-50% + ${(y0 - y) * .4 - 50}px)) rotate(${a.r * 3}deg) scale(1.5)`, offset: .5 }, { transform: `translate(-50%, -50%) rotate(${a.r}deg) scale(1)` }], { duration: 430, easing: 'cubic-bezier(.4, 0, .3, 1)' }).onfinish = () => { m.remove(); adMetti(id, a, x, y); };
  }
  // ---- prendere e trascinare: dal vassoio, oppure uno mio già attaccato ----
  let presa = null, adZitto = 0;
  const cestino = document.createElement('div');
  cestino.className = 'ad-cest'; cestino.hidden = true; cestino.innerHTML = `${icon('trash')}<span></span>`;
  document.body.append(cestino);
  document.addEventListener('pointerdown', e => {
    if (presa || !e.isPrimary || e.button || !ready || lim) return;
    const v = !(ad && ad.togli) && e.target.closest?.('.ad-box :is([data-adt], [data-adfo])'), mio = !v && e.target.closest?.('.muro .ad.mio');
    if (!v && !mio) return;
    if (e.pointerType === 'mouse') e.preventDefault();
    const id = mio && mio.closest('.sp').id.slice(5), o = mio && (((state.posts[id] || {}).plus || {})[me()] || {})[mio.dataset.ad];
    if (mio && !o) return;
    presa = { src: v || mio, pid: e.pointerId, dito: e.pointerType !== 'mouse', x0: e.clientX, y0: e.clientY, a: mio ? { t: o.t, f: o.f, r: Number(o.r) || 0, s: Number(o.s) || 1, c: o.c, m: o.m, h: o.h } : { t: v.dataset.adt || 'foto', f: v.dataset.adfo, r: storto(), s: 1 }, da: mio ? { id, k: mio.dataset.ad } : null };
  });
  // su che post è, o se è sul cestino
  function adSopra(g) {
    const cx = g.x + g.dx, cy = g.y + g.dy - g.alza, c = cestino.getBoundingClientRect();
    g.butta = g.y > c.top - 8 && g.x > c.left - 14 && g.x < c.right + 14;
    cestino.classList.toggle('su', g.butta);
    const su = g.butta || g.y >= window.innerHeight - 104 ? null : postVivi().map(p => { const q = p.getBoundingClientRect(); return [p, cx < q.left - 24 || cx > q.right + 24 ? 999 : Math.max(0, q.top - cy, cy - q.bottom)]; }).filter(z => z[1] < 26).sort((p, z) => p[1] - z[1])[0]?.[0] || null;
    if (su !== g.su) { g.su?.classList.remove('ad-qui'); su?.classList.add('ad-qui'); g.su = su; }
  }
  function adInizia(e) {
    const g = presa, q = g.src.getBoundingClientRect();
    g.dx = g.da ? q.left + q.width / 2 - g.x0 : 0; g.dy = g.da ? q.top + q.height / 2 - g.y0 : 0;
    g.x = g.px = e.clientX; g.y = e.clientY; g.alza = 0; g.dond = 0;
    g.casa = { x: q.left + q.width / 2, y: q.top + q.height / 2 };
    g.el = adMano(g.a, g.x + g.dx, g.y + g.dy); g.el.classList.add('su');
    if (moto()) g.el.animate({ scale: ['calc(var(--g) * .85)', 'calc(var(--g) * 1.34)', 'calc(var(--g) * 1.04)', 'calc(var(--g) * 1.1)'] }, { duration: 340, easing: 'ease-out' });
    g.src.classList.add('presa');
    try { g.el.setPointerCapture(e.pointerId); } catch (x) { /* il puntatore può essere già finito */ }
    document.body.classList.add('ad-porta'); chiudiRb();
    if (navigator.vibrate && !calm()) navigator.vibrate(10);
    cestino.lastChild.textContent = g.da ? 'Lascialo qui per staccarlo' : 'Lascialo qui se ci ripensi'; cestino.hidden = false;
    const giro = () => {
      if (presa !== g) return;
      const alto = document.querySelector('.top').offsetHeight, H = window.innerHeight;
      if (g.dito && !g.da) g.alza += (38 - g.alza) * .18; // un po' sopra il dito, se no non lo vedi
      const v = g.x - g.px; g.px = g.x; g.dond += (Math.max(-22, Math.min(22, v * 1.6)) - g.dond) * .2;
      const cx = g.x + g.dx, cy = g.y + g.dy - g.alza;
      g.el.style.left = cx + 'px'; g.el.style.top = cy + 'px'; g.el.style.setProperty('--r', g.a.r + (calm() ? 0 : g.dond) + 'deg');
      if (g.y < H - 240) g.libero = true; // partendo dal vassoio la pagina non deve scorrere subito
      const giu = g.y > H - 210 && g.y < H - 110 && g.libero, passo = cy < alto + 60 ? -Math.min(13, (alto + 60 - cy) / 5) : giu ? Math.min(11, (g.y - H + 210) / 7) : 0;
      if (passo) window.scrollBy(0, passo);
      adSopra(g);
      requestAnimationFrame(giro);
    };
    giro();
  }
  document.addEventListener('pointermove', e => {
    const g = presa;
    if (!g || e.pointerId !== g.pid) return;
    if (g.el) { g.x = e.clientX; g.y = e.clientY; return; }
    const dx = Math.abs(e.clientX - g.x0), dy = Math.abs(e.clientY - g.y0);
    if (Math.hypot(dx, dy) < 7) return;
    if (g.dito && !g.da && dx > dy) { presa = null; return; } // di lato col dito si scorre la riga
    adInizia(e);
  }, { passive: true });
  function adLascia(e, no) {
    const g = presa;
    if (!g || e.pointerId !== g.pid) return;
    presa = null;
    if (!g.el) return;
    adZitto = Date.now() + 300;
    if (!no) { g.x = e.clientX; g.y = e.clientY; adSopra(g); } // conta il punto dove lo lasci, anche se il movimento è velocissimo
    document.body.classList.remove('ad-porta'); cestino.hidden = true; cestino.classList.remove('su');
    g.su?.classList.remove('ad-qui');
    const x = g.x + g.dx, y = g.y + g.dy - g.alza;
    g.el.style.left = x + 'px'; g.el.style.top = y + 'px';
    const torna = () => document.querySelectorAll('.ad.presa, .ad-box .presa').forEach(z => z.classList.remove('presa'));
    const fine = (k, ms) => { const m = g.el; if (!moto()) { m.remove(); return torna(); } m.animate(k, { duration: ms, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' }).onfinish = () => { m.remove(); torna(); }; };
    if (!no && g.butta) {
      if (g.da) { adStacca(g.da.id, g.da.k); document.querySelector('.ad-mano:not(.su)')?.remove(); } // qui cade già quello che hai in mano
      return fine([{ transform: 'translate(-50%, -50%) rotate(var(--r))', opacity: 1 }, { transform: 'translate(-50%, 20px) rotate(60deg) scale(.1)', opacity: 0 }], 260);
    }
    if (!no && g.su && adMetti(g.su.id.slice(5), g.a, x, y, g.da)) { torna(); return requestAnimationFrame(() => g.el.remove()); }
    fine([{ transform: 'translate(-50%, -50%) rotate(var(--r))' }, { transform: `translate(calc(-50% + ${g.casa.x - x}px), calc(-50% + ${g.casa.y - y}px)) rotate(var(--r)) scale(${g.da ? 1 : .7})` }], 280);
  }
  document.addEventListener('pointerup', e => adLascia(e));
  document.addEventListener('pointercancel', e => adLascia(e, true));
  document.addEventListener('dragstart', e => { if (e.target.closest?.('.ad, .ad-box')) e.preventDefault(); });
  // gli adesivi nuovi arrivano come un timbro
  const adVisti = new Set();
  function adNuovi() {
    let i = 0;
    document.querySelectorAll('.muro .ad').forEach(x => {
      if (presa && presa.el && presa.da && presa.da.k === x.dataset.ad) x.classList.add('presa');
      if (adVisti.has(x.dataset.ad)) return;
      adVisti.add(x.dataset.ad);
      if (moto() && x.dataset.u !== me() && Number(x.dataset.at) > seenMark && i < 10) timbro(x, 420 + i++ * 130);
    });
    if (ad && screen !== 'bacheca') adChiudi();
    riqFesta();
  }
  // tenere premuto un post: mezzo secondo fermi e si apre il vassoio. Il tocco che ne resta non deve aprire la foto o votare
  let premuto = 0, premAt = null, zittoFino = 0;
  const lascia = () => { clearTimeout(premuto); premuto = 0; document.querySelector('.sp-card.tieni')?.classList.remove('tieni'); };
  document.addEventListener('pointerdown', e => {
    lascia();
    const c = !ad && !presa && adPosso() && e.isPrimary && !e.button && e.target.closest?.('.bacheca .sp:not(.sp-fin) .sp-card');
    if (!c || e.target.closest('a, textarea, .sp-a, .cp, .sp-i')) return;
    premAt = [e.clientX, e.clientY];
    c.classList.add('tieni');
    premuto = setTimeout(() => { lascia(); zittoFino = Date.now() + 900; if (navigator.vibrate && !calm()) navigator.vibrate(12); adApri(c.parentElement.id.slice(5), premAt[0], premAt[1]); }, 460);
  });
  document.addEventListener('pointermove', e => { if (premuto && Math.hypot(e.clientX - premAt[0], e.clientY - premAt[1]) > 9) lascia(); }, { passive: true });
  ['pointerup', 'pointercancel'].forEach(k => document.addEventListener(k, () => { if (premuto) lascia(); else if (zittoFino) zittoFino = Date.now() + 350; }));
  document.addEventListener('contextmenu', e => { if ((premuto || presa || Date.now() < zittoFino || ad) && e.target.closest('.bacheca .sp, .ad-box')) e.preventDefault(); });
  // le due file di scelte, uguali per chi attacca e per il gestore
  const adScelte = (o, attr, t) => `<div class="ad-cc" role="group" aria-label="Colore">${AD_COL.map((n, i) => `<button class="ad-${i} ${o.c != null && Number(o.c) === i ? 'on' : ''}" ${attr('c')} data-v="${i}" type="button" aria-label="${n}" aria-pressed="${o.c != null && Number(o.c) === i}">${icon('check')}</button>`).join('')}</div>
    ${t && !adIco(t) && firstEmoji(t) !== t ? adChip('Forma', AD_FORME, AD_FORME[o.h] ? o.h : AD_FORMA[t] || 'etichetta', attr('h')) : ''}${adChip('Effetto', Object.fromEntries(adEff()), o.m || '', attr('m'))}`;
  const adChip = (nome, l, v, attr) => `<p class="g-lbl">${nome}</p><div class="ad-ee" role="group" aria-label="${nome}">${Object.entries(l).map(([k, n]) => `<button class="${v === k ? 'on' : ''}" ${attr} data-v="${k}" type="button" aria-pressed="${v === k}">${n}</button>`).join('')}</div>`;
  const adScelto = a => { const o = adStile(a); return o.c == null && !a.f && (adIco(a.t) || firstEmoji(a.t) !== a.t) ? { ...o, c: adBase(a.t) } : o; };
  const adSegna = b => b.parentElement.querySelectorAll('button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
  const rbAdesivo = (a, id) => {
    const u = a.dataset.u, k = a.dataset.ad, mio = u === me(), o = mio && (((state.posts[id] || {}).plus || {})[u] || {})[k];
    adGelato(a);
    if (o && !aperto) { // il pannello è alto: la pagina scorre finché l'adesivo resta visibile lì sopra
      const q = a.getBoundingClientRect(), giu = q.bottom - (window.innerHeight - (window.innerHeight < 700 ? 390 : 435)), posto = q.top - ($('.top')?.offsetHeight || 60) - 8;
      if (giu > 0 && posto > 0) { rbFermo = Date.now() + 200; window.scrollBy(0, Math.min(giu, posto)); }
    }
    apriRb(a, 'Adesivo', `${o ? '' : `<div class="ad-chi">${av(u)}<b>${mio ? 'L\'hai messo tu' : esc(nick(u))}</b></div>`}${o ? `${adScelte(adScelto(o), w => `data-adst="${w}" data-k="${k}" data-id="${id}"`, o.f ? '' : o.t)}${[['s', 'Misura', .7, 2.4, .05, adMis(o.s)], ['r', 'Inclinazione', -40, 40, 1, Number(o.r) || 0]].map(([w, n, a1, a2, st, v]) => `<label class="ad-ra"><span>${n}</span><input type="range" min="${a1}" max="${a2}" step="${st}" value="${v}" data-adra="${w}" data-k="${k}" data-id="${id}"></label>`).join('')}<div class="ad-az"><button data-adsu="${k}" data-id="${id}" type="button">${icon('trash')}Stacca</button></div>` : isManager(me()) ? `<div class="ad-az"><button data-gadvia="${k}" type="button">${icon('trash')}Toglilo</button></div>` : ''}`, o ? 380 : isManager(me()) ? 130 : 70);
  };
  // il gestore: com'è di partenza una parola, una faccina o una foto della casa
  function rbStile(btn) {
    const t = btn.dataset.gadst, k = btn.dataset.k, f = k === 'foto' ? t : '', via = (cfgAd().viaF || {})[f];
    apriRb(btn, `Adesivo ${f ? '' : t}`, `${adScelte(adScelto({ t, f }), w => `data-gadcol="${w}" data-t="${esc(t)}" data-f="${esc(f)}"`, f ? '' : t)}<div class="ad-az">${f ? `<button data-gadfo="${esc(f)}" type="button">${icon(via ? 'check' : 'eyeoff')}${via ? 'Rimettilo' : 'Toglilo a tutti'}</button>` : `<button data-gadn="${k}" data-v="${esc(t)}" type="button">${icon('trash')}Togli dalla casa</button>`}</div>`, 330);
  }
  document.addEventListener('click', e => {
    if (Date.now() < adZitto) { adZitto = 0; e.preventDefault(); e.stopPropagation(); return; } // il tocco che resta dopo aver trascinato
    if (Date.now() < zittoFino) { zittoFino = 0; if (e.target.closest('.sp')) { e.preventDefault(); e.stopPropagation(); return; } }
    if (rb && rb.el.contains(e.target)) return;
    // toccando un adesivo si vede chi l'ha messo, e i miei si girano, si ingrandiscono o si staccano
    const sp = e.detail && e.target.closest(':is(.muro, #aperto) :is(.sp-card, .ads)')?.closest('.sp');
    const a = sp && (!e.target.closest('button, a, textarea') || e.target.closest('.photo')) && [...sp.querySelectorAll('.ad')].reverse().find(x => { const q = x.getBoundingClientRect(); return e.clientX > q.left && e.clientX < q.right && e.clientY > q.top && e.clientY < q.bottom; });
    if (a) { e.preventDefault(); e.stopPropagation(); return rbAdesivo(a, sp.id.slice(5) || aperto); }
    if (ad && !e.target.closest('.ad-box, #toast, #sheet')) { e.preventDefault(); e.stopPropagation(); adChiudi(); }
  }, true);
  document.addEventListener('keydown', e => { if (ad && !rb && e.key === 'Escape') { e.stopPropagation(); adChiudi(); } }, true);
  function adStacca(id, k) {
    const path = `posts/${id}/plus/${me()}/${k}`, old = copyOf((((state.posts[id] || {}).plus || {})[me()] || {})[k] || null);
    chiudiRb();
    if (old) adCade(document.querySelector(`.muro [data-ad="${CSS.escape(k)}"]`));
    if (old) setPath(path, null).then(() => toast('Staccato', 'check', 'ok', putBack(path, old))).catch(() => {});
  }
  function adCambia(id, k, cosa, btn) {
    const o = (((state.posts[id] || {}).plus || {})[me()] || {})[k], path = `posts/${id}/plus/${me()}/${k}/`;
    if (!o) return chiudiRb();
    adSegna(btn);
    setPath(path + cosa, cosa === 'c' ? Number(btn.dataset.v) : btn.dataset.v).catch(() => {});
    requestAnimationFrame(() => requestAnimationFrame(() => adGelato(document.querySelector(`#aperto:not([hidden]) [data-ad="${CSS.escape(k)}"]`) || document.querySelector(`.muro [data-ad="${CSS.escape(k)}"]`))));
  }
  // misura e inclinazione: si vedono mentre muovi, si salvano quando lasci
  const adRa = e => { const d = e.target.dataset; return d && d.adra ? d : null; };
  document.addEventListener('input', e => { const d = adRa(e); if (d) document.querySelectorAll(`[data-ad="${CSS.escape(d.k)}"]`).forEach(x => x.style.setProperty(d.adra === 's' ? '--g' : '--r', d.adra === 's' ? e.target.value : e.target.value + 'deg')); });
  document.addEventListener('change', e => { const d = adRa(e); if (d && (((state.posts[d.id] || {}).plus || {})[me()] || {})[d.k]) setPath(`posts/${d.id}/plus/${me()}/${d.k}/${d.adra}`, Number(e.target.value)).catch(() => {}); });
  function adParola(t) {
    t = String(t || '').trim().replace(/\s+/g, ' ').slice(0, 16);
    if (!ad) return;
    ad.scrivi = false; adTab = 'parole';
    if (t) localStorage.setItem(LS_PAROLE, JSON.stringify([t, ...paroleMie().filter(x => x !== t)].slice(0, 8)));
    adPannello(); document.activeElement?.blur?.();
    const b = t && ad.box.querySelector('.ad-lw [data-adt]');
    if (b) { ad.box.querySelector('.ad-lw').scrollLeft = 0; if (moto()) b.animate([{ transform: 'scale(0) rotate(-30deg)' }, { transform: 'scale(1.2) rotate(6deg)', offset: .6 }, { transform: 'none' }], { duration: 460, easing: 'ease-out' }); }
  }
  function adElimina(f) {
    const path = `prefs/${me()}/ades/${f}`, at = ((((state.prefs || {})[me()] || {}).ades) || {})[f];
    if (!at) return;
    setPath(path, null).then(() => {
      if (ad) adPannello();
      const t = setTimeout(() => { // l'immagine si cancella solo se non è attaccata da nessuna parte
        if (adFatti().some(x => x.f === f) || Object.entries(state.posts || {}).some(([id, p]) => adDi({ ...p, id }).some(a => a.f === f))) return;
        setPath(`foto/${f}`, null, true, true).catch(() => {});
      }, 6000);
      toast('Adesivo tolto', 'check', 'ok', () => { clearTimeout(t); setPath(path, at).then(() => { if (ad) adPannello(); }).catch(() => {}); });
    }).catch(() => {});
  }
  // ---------- Fare un adesivo: scegli la foto, ci giri intorno col dito, fatto ----------
  let tg = null; // { c: la foto, modo, da, pts, cut, t }
  const TG_MODI = { dito: ['matita', 'Col dito'], tondo: ['tondo', 'Tondo'], cuore: ['cuore', 'Cuore'], tutta: ['camera', 'Tutta'] };
  const tgIn = document.createElement('input');
  tgIn.type = 'file'; tgIn.accept = 'image/*'; tgIn.hidden = true;
  document.body.append(tgIn);
  tgIn.addEventListener('change', () => { const f = tgIn.files && tgIn.files[0]; tgIn.value = ''; if (f) tgFoto(f); });
  const daDito = () => matchMedia('(pointer: coarse)').matches;
  function tgApri() {
    if (!ready || lim) return waitToast();
    if (adFatti().filter(x => x.u === me()).length >= AD_FATTI) return toast(`Ne hai già ${AD_FATTI}: togline uno e poi lo fai`, 'adesivo', 'info');
    tg = null; adChiudi(); $('#sheet').dataset.locked = '0';
    openSheet(`${foglio('adesivo', 'Fai un adesivo')}<div class="sheet-form tg-f">
      <button class="tg-pick" data-tgfoto="1" type="button"><i>${icon('camera')}</i><b>Scegli una foto</b><small>Poi la ritagli e diventa un adesivo</small></button>
      ${navigator.clipboard && navigator.clipboard.read ? `<button class="lv-step mk-bar mk-scrivi" data-tgincolla="1" type="button"><span>Hai copiato un'immagine?</span><i class="lv-go">${icon('incolla')}Incolla</i></button>` : ''}
      ${daDito() ? `<div class="tg-tip"><b>Su iPhone si ritaglia da solo</b><ol><li>In Foto tieni premuto sulla persona</li><li>Tocca Copia</li><li>Torna qui e tocca Incolla</li></ol></div>` : '<p class="tg-nota">Puoi anche trascinare un\'immagine dal computer dentro la Bacheca.</p>'}
    </div>`);
  }
  async function tgFoto(file) {
    if (!ready || lim) return waitToast();
    if (!adPosso() || cfgAd().foto === false) return toast('Gli adesivi con le foto sono spenti', 'adesivo', 'info');
    let c;
    const url = URL.createObjectURL(file);
    try { const i = await caricaImg(url), k = Math.min(1, 1000 / Math.max(i.naturalWidth, i.naturalHeight)); c = tela(i.naturalWidth * k, i.naturalHeight * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); }
    catch (e) { return toast('Questa immagine non riesco ad aprirla', 'alert', 'err'); }
    finally { URL.revokeObjectURL(url); }
    adChiudi();
    tg = { c, modo: 'dito', pts: [], cut: null, t: '' };
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let vuoti = 0;
    for (let k = 3; k < d.length; k += 4 * 37) if (d[k] < 20) vuoti++;
    if (vuoti > d.length / (4 * 37) * .04) { tg.cut = tgStringi(c); tg.gia = true; } // è già ritagliata
    tgFoglio();
  }
  async function tgIncolla() {
    try {
      for (const x of await navigator.clipboard.read()) { const t = x.types.find(y => y.startsWith('image/')); if (t) return tgFoto(await x.getType(t)); }
      toast('Non hai copiato nessuna immagine', 'info', 'info');
    } catch (e) { toast('Non riesco a incollare: prova a scegliere la foto', 'alert', 'err'); }
  }
  // via i bordi vuoti
  function tgStringi(c) {
    const w = c.width, h = c.height, d = c.getContext('2d').getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (d[(y * w + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 <= x0 || y1 <= y0) return c;
    const o = tela(x1 - x0 + 2, y1 - y0 + 2); o.getContext('2d').drawImage(c, -x0, -y0);
    return o;
  }
  function tgFoglio() {
    const fatto = !!tg.cut;
    $('#sheet').dataset.locked = '0';
    openSheet(`${foglio('adesivo', fatto ? 'Eccolo!' : 'Ritaglialo')}<form class="sheet-form tg-f" data-form="tgsalva">
      <div class="tg-s ${fatto ? 'is-fatto' : ''}"><canvas id="tgC" aria-label="${fatto ? 'Il tuo adesivo' : 'La foto da ritagliare'}"></canvas></div>
      ${fatto ? `<input class="mk-in is-box" name="t" maxlength="14" autocomplete="off" enterkeyhint="done" placeholder="Aggiungi una scritta, se vuoi" aria-label="Scritta sull'adesivo" value="${esc(tg.t)}">
      <div class="tg-b"><button data-tgrifai="1" type="button">${icon('left')}Rifallo</button><button class="mk-go" type="submit">${icon('check')}<span>Salvalo</span></button></div>`
      : `<p class="tg-nota" id="tgN">${tgDice()}</p><div class="tg-m" role="group" aria-label="Forma">${Object.entries(TG_MODI).map(([k, [ic, n]]) => `<button class="${tg.modo === k ? 'on' : ''}" data-tgmodo="${k}" aria-pressed="${tg.modo === k}" type="button">${icon(ic)}${n}</button>`).join('')}</div>`}
    </form>`);
    if (fatto) { const f = $('#sheet [data-form="tgsalva"]'); f.t.value = tg.t; tgMostra(); if (moto()) $('#tgC').animate([{ transform: 'scale(.4) rotate(-25deg)', opacity: 0 }, { transform: 'scale(1.12) rotate(6deg)', opacity: 1, offset: .55 }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.3, 0, .3, 1)' }); }
    else { const c = $('#tgC'); c.width = tg.c.width; c.height = tg.c.height; tgDisegna(); tgAscolta(c); }
  }
  const tgDice = () => tg.modo === 'dito' ? `Gira ${daDito() ? 'col dito' : 'col mouse'} intorno a quello che vuoi tenere.` : 'Parti dal centro e trascina verso fuori.';
  function tgForma() {
    const p = new Path2D(), l = tg.pts;
    if (tg.modo === 'dito') {
      if (l.length < 3) return p;
      p.moveTo((l[0][0] + l[l.length - 1][0]) / 2, (l[0][1] + l[l.length - 1][1]) / 2);
      l.forEach((a, i) => { const b = l[(i + 1) % l.length]; p.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); });
    } else if (tg.modo === 'tutta') p.roundRect ? p.roundRect(0, 0, tg.c.width, tg.c.height, Math.min(tg.c.width, tg.c.height) * .09) : p.rect(0, 0, tg.c.width, tg.c.height);
    else if (l.length > 1) {
      const [x, y] = l[0], r = Math.hypot(l[l.length - 1][0] - x, l[l.length - 1][1] - y);
      if (tg.modo === 'tondo') p.arc(x, y, r, 0, 7);
      else { p.moveTo(x, y + r); p.bezierCurveTo(x - r * 1.9, y - r * .2, x - r * .95, y - r * 1.45, x, y - r * .5); p.bezierCurveTo(x + r * .95, y - r * 1.45, x + r * 1.9, y - r * .2, x, y + r); }
    }
    p.closePath();
    return p;
  }
  function tgDisegna() {
    const c = $('#tgC'); if (!c || !tg || tg.cut) return;
    const g = c.getContext('2d'), w = c.width, h = c.height;
    g.clearRect(0, 0, w, h); g.drawImage(tg.c, 0, 0);
    if (tg.pts.length < 2) return;
    const p = tgForma(), fuori = new Path2D(); fuori.rect(0, 0, w, h); fuori.addPath(p);
    g.fillStyle = 'rgba(10, 16, 34, .55)'; g.fill(fuori, 'evenodd');
    const s = Math.max(w, h) / 1000;
    g.lineJoin = g.lineCap = 'round'; g.lineWidth = 13 * s; g.strokeStyle = 'rgba(10, 16, 34, .45)'; g.stroke(p);
    g.lineWidth = 8 * s; g.strokeStyle = '#fff'; g.setLineDash([24 * s, 18 * s]); g.stroke(p); g.setLineDash([]);
  }
  function tgAscolta(c) {
    let giu = null;
    const punto = e => { const q = c.getBoundingClientRect(); return [(e.clientX - q.left) / q.width * c.width, (e.clientY - q.top) / q.height * c.height]; };
    c.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    c.addEventListener('pointerdown', e => { if (!e.isPrimary || e.button || tg.cut) return; e.preventDefault(); giu = e.pointerId; try { c.setPointerCapture(giu); } catch (x) { /* */ } tg.pts = [punto(e)]; });
    c.addEventListener('pointermove', e => {
      if (e.pointerId !== giu) return;
      (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e]).forEach(x => { const p = punto(x), u = tg.pts[tg.pts.length - 1]; if (Math.hypot(p[0] - u[0], p[1] - u[1]) > 5) tg.pts.push(p); });
      tgDisegna();
    });
    c.addEventListener('pointerup', e => { if (e.pointerId === giu) { giu = null; tgTaglia(); } });
    c.addEventListener('pointercancel', () => { giu = null; tg.pts = []; tgDisegna(); });
  }
  function tgTaglia() {
    const { c } = tg, tutta = tg.modo === 'tutta', xs = tg.pts.map(p => p[0]), ys = tg.pts.map(p => p[1]), l = Math.min(c.width, c.height);
    const largo = tg.modo === 'dito' ? Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) : Math.hypot(xs[xs.length - 1] - xs[0], ys[ys.length - 1] - ys[0]) * 2;
    if (!tutta && (tg.pts.length < 3 || largo < l * .1)) { tg.pts = []; tgDisegna(); $('#tgN').textContent = tg.modo === 'dito' ? 'Troppo piccolo: fai un giro più largo.' : 'Troppo piccolo: trascina di più.'; return; }
    const o = tela(c.width, c.height), g = o.getContext('2d');
    g.clip(tgForma()); g.drawImage(c, 0, 0);
    tg.cut = tgStringi(o); tg.pts = [];
    if (navigator.vibrate && !calm()) navigator.vibrate(18);
    tgFoglio();
  }
  // il ritaglio col bordo bianco, come un adesivo vero, e la scritta
  function tgFinale(cut, t) {
    const B = 9, k = 240 / Math.max(cut.width, cut.height), w = cut.width * k, h = cut.height * k, fs = t ? Math.min(46, 330 / Math.max(5, t.length) * 1.15) : 0;
    const d = tela(1, 1).getContext('2d'), font = `700 ${fs}px ${getComputedStyle(document.documentElement).getPropertyValue('--fd') || 'sans-serif'}`;
    d.font = font;
    const tw = t ? d.measureText(t).width + 16 : 0, W = Math.max(w, tw) + B * 2 + 4, H = h + (t ? fs * .55 : 0) + B * 2 + 4, a = tela(W, H), g = a.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(cut, (W - w) / 2, B + 2, w, h);
    const m = tela(W, H), n = m.getContext('2d'); n.drawImage(a, 0, 0); n.globalCompositeOperation = 'source-in'; n.fillStyle = '#fff'; n.fillRect(0, 0, W, H);
    const o = tela(W, H), f = o.getContext('2d');
    for (let i = 0; i < 36; i++) f.drawImage(m, Math.cos(i / 36 * Math.PI * 2) * B, Math.sin(i / 36 * Math.PI * 2) * B);
    f.drawImage(a, 0, 0);
    if (t) { f.font = font; f.textAlign = 'center'; f.textBaseline = 'alphabetic'; f.lineJoin = 'round'; const y = H - B - fs * .2; f.lineWidth = 13; f.strokeStyle = '#fff'; f.strokeText(t, W / 2, y); f.fillStyle = '#1b2030'; f.fillText(t, W / 2, y); }
    return o;
  }
  function tgMostra() {
    const c = $('#tgC'); if (!c || !tg || !tg.cut) return;
    const o = tgFinale(tg.cut, tg.t); c.width = o.width; c.height = o.height; c.getContext('2d').drawImage(o, 0, 0);
  }
  document.addEventListener('input', e => { if (tg && tg.cut && e.target.closest?.('[data-form="tgsalva"]')) { tg.t = e.target.value.trim(); tgMostra(); } });
  function tgSalva() {
    if (!tg || !tg.cut) return;
    if (!ready || lim) return waitToast();
    const o = tgFinale(tg.cut, tg.t), id = uid(), at = Date.now();
    o.toBlob(b => {
      adFoto[id] = URL.createObjectURL(b);
      setPath(`foto/${id}`, { by: me(), at, scope: 'casa', data: adDoppia(o) }, true).then(() => setPath(`prefs/${me()}/ades/${id}`, at)).then(() => {
        tg = null; closeSheet();
        if (screen !== 'bacheca') return toast('Adesivo salvato', 'check');
        adApri();
        const n = ad && ad.box.querySelector(`[data-adfo="${id}"]`);
        if (n && moto()) n.animate([{ transform: 'scale(0) rotate(-60deg)' }, { transform: 'scale(1.5) rotate(10deg)', offset: .55 }, { transform: 'none' }], { duration: 700, delay: 260, easing: 'cubic-bezier(.3, 0, .3, 1)', fill: 'backwards' });
      }).catch(() => { delete adFoto[id]; toast('Non sono riuscito a salvarlo, riprova', 'alert', 'err'); });
    }, 'image/png');
  }
  // dal computer: un'immagine trascinata nella Bacheca, o incollata, diventa un adesivo
  const immagine = l => [...(l || [])].find(f => f.type.startsWith('image/'));
  document.addEventListener('dragover', e => { if (screen === 'bacheca' && [...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
  document.addEventListener('drop', e => { if (screen !== 'bacheca' || !e.dataTransfer?.files.length) return; e.preventDefault(); const f = immagine(e.dataTransfer.files); if (f) tgFoto(f); });
  document.addEventListener('paste', e => { const f = screen === 'bacheca' && immagine(e.clipboardData?.files); if (f && !isField(e.target)) { e.preventDefault(); tgFoto(f); } });
  // ---------- Pensieri: due parole sopra la faccia, durano un giorno (prefs/{persona}/nota) ----------
  const notaDi = u => { const n = ((state.prefs || {})[u] || {}).nota; return n && typeof n.t === 'string' && n.t && Date.now() - n.at < DAY && (cfgBa().viaN || {})[u] !== n.at ? n : null; };
  const pensieri = () => {
    const l = [me(), ...IDS.filter(u => u !== me() && notaDi(u)).sort((a, z) => notaDi(z).at - notaDi(a).at)];
    return `<div class="pz ${l.length === 1 && !notaDi(me()) ? 'solo' : ''}" role="group" aria-label="Pensieri di oggi">${l.map(u => { const n = notaDi(u), mio = u === me(); return `<button class="pz-i p-${u} ${n ? '' : 'vuoto'}" data-pensiero="${u}" data-at="${n ? n.at : 0}" style="--g:${(seme(u + (n ? n.t : '')) % 7 - 3) * .8}deg" type="button" aria-label="${n ? `${mio ? 'Il tuo pensiero' : esc(nick(u))}: ${esc(n.t)}` : 'Scrivi un pensiero'}"><span class="pz-t">${n ? esc(n.t) : 'Che ti passa per la testa?'}</span><span class="pz-a">${av(u)}<b>${mio ? 'Tu' : esc(nick(u))}</b></span></button>`; }).join('')}</div>`;
  };
  function apriPensiero(u, btn) {
    const n = notaDi(u);
    if (u !== me()) return n && apriRb(btn, 'Pensiero', `<div class="ad-chi">${av(u)}<b>${esc(nick(u))}</b></div><p class="pz-l">${esc(n.t)}</p><div class="ad-az"><button data-pzrisp="${u}" type="button">${icon('chat')}Rispondi</button>${isManager(me()) ? `<button data-gpzvia="${u}" type="button">${icon('trash')}Toglilo</button>` : ''}</div>`, 150);
    $('#sheet').dataset.locked = '0';
    openSheet(`${foglio('pensiero', 'Il tuo pensiero')}<form class="sheet-form" data-form="pensiero">
      <input class="mk-in is-box" name="t" maxlength="60" autocomplete="off" enterkeyhint="done" placeholder="Che ti passa per la testa?" aria-label="Il tuo pensiero" value="${esc(n ? n.t : '')}">
      <p class="tg-nota">Sta in cima alla Bacheca e sparisce da solo domani.</p>
      <button class="mk-go" type="submit">${icon('check')}<span>${n ? 'Cambialo' : 'Mettilo'}</span></button>
      ${n ? `<button class="btn-text g-kdel" data-pzvia="1" type="button">${icon('trash')}Toglilo</button>` : ''}
    </form>`);
    setTimeout(() => $('#sheet input[name="t"]')?.focus(), 350);
  }
  function salvaPensiero(t) {
    t = String(t || '').trim().slice(0, 60);
    setPath(`prefs/${me()}/nota`, t ? { t, at: Date.now() } : null).then(() => {
      closeSheet();
      const b = t && document.querySelector(`.pz-i[data-pensiero="${me()}"] .pz-t`);
      if (b && moto()) b.animate([{ transform: 'scale(.2) translateY(30px)' }, { transform: 'scale(1.14)', offset: .6 }, { transform: 'none' }], { duration: 520, delay: 160, easing: 'cubic-bezier(.3, 0, .3, 1)', fill: 'backwards' });
    }).catch(() => {});
  }
  // ---------- La barretta delle reazioni: esce sopra il tasto, col + si allarga ----------
  let rb = null, rbFermo = 0; // rbFermo: lo scorrimento che fa l'app non chiude il riquadro
  function chiudiRb() {
    if (!rb) return;
    const x = rb; rb = null;
    x.btn.setAttribute('aria-expanded', 'false');
    if (x.el.contains(document.activeElement)) document.activeElement.blur();
    if (!moto()) return x.el.remove();
    x.el.inert = true;
    x.el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.86)' }], { duration: 150, easing: 'ease-in', fill: 'forwards' }).onfinish = () => x.el.remove();
  }
  function apriRb(btn, nome, html, spazio) {
    const era = rb && rb.btn === btn; chiudiRb();
    if (era) return; // secondo tocco: si chiude
    const el = document.createElement('div'), q = btn.getBoundingClientRect();
    el.className = 'rb'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', nome); el.innerHTML = html;
    document.body.append(el);
    const w = el.offsetWidth, x = Math.max(10, Math.min(window.innerWidth - w - 10, q.left + q.width / 2 - 40)), su = q.top - spazio > ($('.top')?.offsetHeight || 60);
    el.style.left = x + 'px';
    if (su) el.style.bottom = window.innerHeight - q.top + 6 + 'px'; else el.style.top = q.bottom + 6 + 'px';
    const z = el.getBoundingClientRect(), giu = z.bottom - window.innerHeight + 10; // mai fuori dallo schermo
    if (!su && giu > 0) el.style.top = Math.max(10, z.top - giu) + 'px';
    el.style.transformOrigin = `${q.left + q.width / 2 - x}px ${su ? '100%' : '0'}`;
    rb = { el, btn, su };
    btn.setAttribute('aria-expanded', 'true');
    if (moto()) {
      el.animate([{ opacity: 0, transform: `translateY(${su ? 10 : -10}px) scale(.7)` }, { opacity: 1, transform: 'none' }], { duration: 300, easing: MOTO });
      el.querySelectorAll('.rb-g > *, .rb-p').forEach((y, i) => y.animate([{ opacity: 0, transform: `translateY(${su ? 14 : -14}px) scale(.5)` }, { opacity: 1, transform: 'none' }], { duration: 340, delay: 30 + i * 24, easing: 'cubic-bezier(.3, 1.3, .5, 1)', fill: 'backwards' }));
    }
    (el.querySelector('.on') || el.querySelector('button'))?.focus({ preventScroll: true });
  }
  const rbE = (id, e, mia) => `<button class="rb-e ${mia === e ? 'on' : ''}" data-react="${id}" data-r="${esc(e)}" type="button" aria-label="${esc(e)}" aria-pressed="${mia === e}">${esc(e)}</button>`;
  const miaReaz = id => emo(((state.posts[id] || {}).reacts || {})[me()] || '');
  function apriReazioni(btn, id) {
    const mia = miaReaz(id), l = mia && !quick().includes(mia) ? [...quick().slice(0, 5), mia] : quick();
    apriRb(btn, 'Reagisci', `<div class="rb-g">${l.map(e => rbE(id, e, mia)).join('')}<button class="rb-e rb-piu" data-rbpiu="${id}" type="button" aria-label="Altre emoji">${icon('plus')}</button></div>${adPosso() ? `<button class="rb-ad" data-adesivo="${id}" type="button">${icon('adesivo')}Attacca un adesivo</button>` : ''}`, 206);
  }
  function allargaRb(id) {
    const { el, su } = rb, g = el.querySelector('.rb-g'), h0 = el.offsetHeight, gia = [...g.querySelectorAll('.rb-e')].map(x => x.dataset.r);
    g.querySelector('.rb-piu').remove();
    g.insertAdjacentHTML('beforeend', EMO_ALL.filter(e => !gia.includes(e)).slice(0, 20 - gia.filter(Boolean).length).map(e => rbE(id, e, '')).join('') + `<label class="rb-in">${icon('matita')}<input data-emoin="${id}" type="text" maxlength="16" autocomplete="off" aria-label="Scrivi un'emoji dalla tastiera"></label>`);
    if (moto()) {
      const d = el.offsetHeight - h0;
      el.animate([{ clipPath: `inset(${su ? d : -4}px -4px ${su ? -8 : d}px -4px round 24px)` }, { clipPath: 'inset(-4px -4px -8px -4px round 24px)' }], { duration: 320, easing: MOTO });
    }
    g.querySelectorAll('.rb-e')[6]?.focus({ preventScroll: true });
  }
  // chi ha reagito: volto, nome, emoji
  function apriChi(btn, id) {
    const rs = Object.entries((state.posts[id] || {}).reacts || {}).filter(([u, v]) => PEOPLE[u] && v);
    apriRb(btn, 'Chi ha reagito', rs.map(([u, v]) => u === me()
      ? `<button class="rb-p" data-react="${id}" data-r="${esc(emo(v))}" type="button">${av(u)}<span><b>Tu</b><small>Tocca per togliere</small></span><i class="emo">${esc(emo(v))}</i></button>`
      : `<div class="rb-p">${av(u)}<span><b>${esc(nick(u))}</b></span><i class="emo">${esc(emo(v))}</i></div>`).join(''), rs.length * 52 + 30);
    if (rb) { const q = btn.getBoundingClientRect(), x = Math.max(10, Math.min(window.innerWidth - rb.el.offsetWidth - 10, q.right - rb.el.offsetWidth)); rb.el.style.left = x + 'px'; }
  }
  // si salva e l'emoji scelta vola sul cuore, poi esplode
  function reagisci(id, e, da) {
    const p = state.posts[id];
    if (!p) return chiudiRb();
    const cur = miaReaz(id), r0 = da && da.getBoundingClientRect(), metti = cur !== e;
    chiudiRb();
    if (metti) { poppedReact = [id, e]; navigator.vibrate?.(12); }
    setPath(`posts/${id}/reacts/${me()}`, metti ? e : null);
    if (!metti) return;
    const cuore = () => document.querySelector(`${aperto ? '#aperto ' : ''}.gm-cuore[data-react="${id}"]`), c = cuore();
    if (!c || calm()) return;
    if (!r0 || !da.classList.contains('rb-e')) return emoBurst(c, e);
    const z = c.getBoundingClientRect(), f = document.createElement('i'), x = r0.left + r0.width / 2, y = r0.top + r0.height / 2, dx = z.left + z.width / 2 - x, dy = z.top + z.height / 2 - y;
    f.className = 'emo-fly'; f.textContent = e; f.style.left = x + 'px'; f.style.top = y + 'px';
    document.body.append(f);
    f.animate([{ transform: 'translate(-50%, -50%) scale(1)' }, { transform: `translate(calc(-50% + ${dx * .5}px), calc(-50% + ${dy * .5 - 34}px)) scale(1.7)`, offset: .45 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.7)` }], { duration: 380, easing: 'ease-in-out' }).onfinish = () => { f.remove(); emoBurst(cuore(), e); };
  }
  document.addEventListener('pointerdown', e => { if (rb && !rb.el.contains(e.target) && !rb.btn.contains(e.target)) chiudiRb(); }, true);
  window.addEventListener('scroll', () => { if (rb && Date.now() > rbFermo && !rb.el.contains(document.activeElement?.closest?.('input'))) chiudiRb(); }, { passive: true });
  document.addEventListener('keydown', e => { if (rb && e.key === 'Escape') { const { btn } = rb; e.stopPropagation(); chiudiRb(); btn.focus({ preventScroll: true }); } }, true);
  document.addEventListener('input', e => {
    const inp = e.target.closest('[data-emoin]');
    if (!inp) return;
    const em = firstEmoji(inp.value);
    if (!em) { if (inp.value.trim()) inp.value = ''; return; }
    reagisci(inp.dataset.emoin, em, null);
  });
  // ---------- tenendo premuto il cuore esce la barretta delle emoji ----------
  let pressT = null, pressFired = false;
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('.gm-cuore');
    pressFired = false;
    if (!b || rb) return;
    clearTimeout(pressT);
    pressT = setTimeout(() => { pressFired = true; navigator.vibrate?.(10); apriReazioni(b, b.dataset.react); }, 380);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => document.addEventListener(t, () => clearTimeout(pressT), true));
  document.addEventListener('click', e => { if (pressFired && e.target.closest('.gm-cuore')) { e.stopPropagation(); e.preventDefault(); pressFired = false; } }, true);
  document.addEventListener('contextmenu', e => { if (e.target.closest('.gm-cuore')) e.preventDefault(); });

  // ---------- tasto fluttuante di Spesa e Bacheca, fratello di quello del Sirio ----------
  const fabEl = document.createElement('button');
  fabEl.id = 'fab'; fabEl.type = 'button'; fabEl.hidden = true;
  document.body.appendChild(fabEl);
  const adFab = document.createElement('button');
  adFab.id = 'fabAd'; adFab.type = 'button'; adFab.hidden = true; adFab.dataset.adapri = '1';
  adFab.setAttribute('aria-label', 'Adesivi'); adFab.innerHTML = icon('adesivo');
  document.body.appendChild(adFab);
  // la mia lista: capsula a sinistra, del suo colore e col lucchetto, per non confonderla con quella di tutti
  const miaEl = document.createElement('button');
  miaEl.id = 'mia'; miaEl.type = 'button'; miaEl.hidden = true; miaEl.dataset.mia = '1';
  document.body.appendChild(miaEl);
  let miaSig = '';
  // ogni riga è storta a modo suo, sempre uguale: lo decide il suo codice
  const MIA_EV = ['#ffe45c', '#c9f58a', '#ffc4de', '#bfe0ff'];
  const miaRiga = x => {
    const h = caso(x.id);
    return `<button class="miss-tap mia-r ${h % 3 ? '' : 'mia-ev'}" data-miaok="${esc(x.id)}" type="button" aria-label="Preso: ${esc(x.text)}" style="--c:${colCosa(x.text)};--e:${MIA_EV[(h >>> 5) % 4]};--g:${((h >>> 7) % 25 - 12) / 10}deg;--gi:${(h >>> 9) % 17 - 8}deg;--x:${3 + (h >>> 13) % 10}px">
      <span class="miss-box" aria-hidden="true">${icon('check')}</span><span class="miss-ic">${icon(iconFor(x.text))}</span><b><span>${esc(x.text)}</span></b></button>`;
  };
  const miaRighe = l => l.length ? l.map(miaRiga).join('') : '<p class="mia-no"><b>Vuota. Sospetto.</b>Scrivi qui sotto quello che serve solo a te.</p>';
  function updateMia(si) {
    miaEl.hidden = !si;
    if (!me()) return;
    const l = mia(), n = l.length, sig = me() + nick(me()) + l.map(x => x.id + x.text).join('|'), box = $('#miaL');
    if (sig !== miaSig || !miaEl.innerHTML) {
      miaSig = sig;
      miaEl.innerHTML = `<span class="mia-io">${av(me())}<i>${icon('lock')}</i></span><span class="sr-txt"><b>La mia lista</b><small>${n ? `${n} ${n === 1 ? 'cosa' : 'cose'}, solo tu` : 'La vedi solo tu'}</small></span>`;
    }
    if (box && box._sig !== sig) {
      // le righe che restano scivolano al posto nuovo, quelle nuove compaiono
      const prima = box._sig === undefined ? null : Object.fromEntries([...box.children].map(x => [x.dataset.miaok || '', x.offsetTop]));
      box._sig = sig; box.innerHTML = miaRighe(l);
      if (!moto()) return;
      let k = 0;
      [...box.children].forEach(x => {
        const id = x.dataset.miaok || '';
        if (!prima) return;
        if (prima[id] === undefined) return miaScritta(x, k++ * 60);
        const d = prima[id] - x.offsetTop;
        if (d) x.animate([{ translate: `0 ${d}px` }, { translate: '0 0' }], { duration: 260, easing: MOTO });
      });
    }
  }
  const miaScritta = (x, dopo) => x.animate([{ translate: '0 -8px', opacity: 0 }, { translate: '0 0', opacity: 1 }], { duration: 220, delay: dopo, easing: 'ease-out', fill: 'backwards' });
  function openMia() {
    openSheet(`<div class="ps mia-h" data-kind="mia">${av(me())}<div class="ps-t"><h2 id="sheetTitle">La mia lista</h2></div><button class="x-btn" data-close type="button" aria-label="Chiudi">${icon('x')}</button></div>
      <div class="mia-w p-${me()}"><i class="mia-sotto"></i><i class="mia-sotto due"></i>
        <div class="notepad mia-pad">
          <span class="mia-ad">${icon('lock')}La vedi solo tu</span>
          <div id="miaL"></div>
          <form class="mia-f" data-form="mia"><input name="t" maxlength="120" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" placeholder="Scrivi qui…" aria-label="Aggiungi alla tua lista"><button type="submit" aria-label="Aggiungi">${icon('plus')}</button></form>
        </div>
      </div>`);
    updateMia(!miaEl.hidden);
    if (moto()) $('#sheet .mia-pad').animate([{ transform: 'rotate(-4deg)' }, {}], { duration: 420, delay: 80, easing: MOTO, fill: 'backwards' });
  }
  // "latte, uova" sono due cose
  function miaMetti(f) {
    if (!ready || lim) return waitToast();
    const cose = f.t.value.split(',').map(x => cap(x.trim()).slice(0, 60)).filter(Boolean), at = Date.now();
    if (!cose.length) return f.t.focus();
    if (mia().length + cose.length > 100) return toast('Lista piena: togli qualcosa', 'alert');
    f.t.value = '';
    Promise.all(cose.map((text, i) => setPath(`${miaDove()}/${uid()}`, { by: me(), at: at + i, text }, true, true))).catch(() => { if (!f.t.value) f.t.value = cose.join(', '); });
    updateFab(); f.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); f.t.focus({ preventScroll: true }); // col foglio aperto la pagina sotto non si ridisegna: l'elenco si aggiorna da qui
  }
  // presa: un tratto di penna la cancella e la riga scivola via
  function miaPresa(b, id) {
    if (!ready || lim) return waitToast();
    const x = mia().find(y => y.id === id);
    if (!x || b.classList.contains('via')) return;
    const p = `${miaDove()}/${id}`, ultima = mia().length === 1, m = moto();
    b.classList.add('via');
    if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) {}
    tratto(b.querySelector('b span'));
    if (m) miaVia(b);
    setTimeout(() => {
      setPath(p, null, true, true).then(() => {
        updateFab();
        toast(`Preso: ${x.text.toLowerCase()}`, 'check', 'ok', () => setPath(p, { by: x.by, at: x.at, text: x.text }, true, true).then(updateFab).catch(() => {}));
        if (ultima) setTimeout(() => colpo(null, 'Finita!', 'check', 26), 420);
      }).catch(() => { b.classList.remove('via'); b.querySelector('.mia-sg')?.remove(); b.getAnimations().forEach(a => a.cancel()); });
    }, m ? 420 : 0);
  }
  const miaVia = (b, dopo = 0) => b.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateX(40px)', opacity: 0 }], { duration: 200, delay: 220 + dopo, easing: 'ease-in', fill: 'forwards' });
  // la penna rossa passa sopra la scritta
  function tratto(t) {
    const w = t.offsetWidth + 10, h = t.offsetHeight;
    t.insertAdjacentHTML('beforeend', `<svg class="mia-sg" viewBox="0 0 ${w} ${h}" style="width:${w}px;height:${h}px" aria-hidden="true"><path pathLength="1" d="M2 ${h * .58}Q${w * .5} ${h * .42} ${w - 2} ${h * .54}"/></svg>`);
    if (moto()) t.querySelector('.mia-sg path').animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 180, easing: 'ease-out' });
  }
  // lo stesso nella lista di tutti, poi le righe sotto salgono al loro posto
  function presaDiTutti(b, ids) {
    const righe = [...document.querySelectorAll('.notepad [data-riga]')].filter(x => ids.includes(x.dataset.riga)).map(x => x.querySelector('.miss-tap')), da = b.querySelector('.miss-box') || b;
    if (!ready || lim || !moto() || !righe.length) return takeItems(ids, da);
    if (righe.some(x => x.classList.contains('via'))) return;
    righe.forEach((x, i) => { x.classList.add('via'); tratto(x.querySelector('.miss-body b')); miaVia(x, Math.min(i, 5) * 40); });
    b.style.pointerEvents = 'none';
    setTimeout(() => {
      const era = Object.fromEntries([...document.querySelectorAll('.notepad [data-riga]')].map(x => [x.dataset.riga, x.getBoundingClientRect().top]));
      takeItems(ids, da);
      requestAnimationFrame(() => document.querySelectorAll('.notepad [data-riga]').forEach(x => { const d = era[x.dataset.riga] - x.getBoundingClientRect().top; if (d > 1) x.animate([{ translate: `0 ${d}px` }, { translate: '0 0' }], { duration: 260, easing: MOTO }); }));
    }, 420 + Math.min(righe.length - 1, 5) * 40);
  }
  let fabKind = '';
  function updateFab() {
    const k = !me() || !ready || lim ? '' : screen === 'spesa' ? (spTab === 'conti' ? 'paga' : 'lista') : screen === 'bacheca' ? 'scrivi' : '';
    updateMia(k === 'lista');
    fabEl.hidden = !k; adFab.hidden = k !== 'scrivi' || !adPosso();
    document.body.classList.toggle('has-fab', !!k);
    if (!k) { fabKind = ''; return; }
    if (k !== fabKind) {
      fabKind = k;
      const [attr, ic, t] = { lista: ['spadd', 'plus', 'Aggiungi'], paga: ['pay', 'plus', 'Nuova spesa'], scrivi: ['write', 'matita', 'Scrivi'] }[k];
      delete fabEl.dataset.spadd; delete fabEl.dataset.pay; delete fabEl.dataset.write;
      fabEl.dataset[attr] = attr === 'pay' ? 'new' : '1';
      fabEl.className = 'fab-' + k;
      fabEl.style.animation = 'none'; void fabEl.offsetWidth; fabEl.style.animation = ''; // cambia scritta e colore: riappare con la solita dissolvenza, senza scatto
      fabEl.setAttribute('aria-label', t);
      fabEl.innerHTML = `<span class="fab-ic">${icon(ic)}</span><b>${t}</b>`;
    }
  }
  window.addEventListener('resize', updateFab);

  // ---------- riga per scrivere, fissa sopra la barra in basso (chat private) ----------
  let dockMode = null;
  const bozze = {}; // quello che stavi scrivendo, per ogni chat: torna quando ci torni
  let dockDi = '';
  function updateDock() {
    const mode = !me() ? '' : lim ? '' : screen === 'chat' ? 'dm:' + chatWith : ''; // chat: la riga per scrivere
    updateFab();
    const d = $('#dock');
    if (!d || mode === dockMode) return placeDock();
    const inp = d.querySelector('.dock-in');
    if (dockMode && inp) { if (inp.value.trim()) bozze[dockDi + dockMode] = inp.value; else delete bozze[dockDi + dockMode]; }
    dockDi = me() || '';
    dockMode = mode;
    d.hidden = !mode;
    document.body.classList.toggle('has-dock', !!mode);
    d.dataset.form = mode.startsWith('dm:') ? 'dm' : mode;
    d.innerHTML = mode.startsWith('dm:')
      ? `<button class="dock-side dock-cam" data-pickphoto="${chatWith}" type="button" aria-label="Manda una foto">${icon('camera')}</button><textarea class="dock-in" name="text" rows="1" maxlength="1000" placeholder="Scrivi solo a ${esc(nick(chatWith))}…" aria-label="Scrivi a ${esc(nick(chatWith))}" enterkeyhint="send"></textarea>
         <button class="dock-send" type="submit" aria-label="Invia">${icon('send')}</button>`
      : '';
    d.classList.remove('has-text');
    const v = bozze[dockDi + mode], i2 = d.querySelector('.dock-in');
    if (v && i2) { i2.value = v; i2.dispatchEvent(new Event('input', { bubbles: true })); }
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
  // la fascia dell'orario prende il colore di quello che ha sotto (Android e iPhone meno recenti; dagli altri lo legge il telefono)
  const velo = document.createElement('div');
  velo.id = 'velo'; document.body.append(velo);
  velo.addEventListener('click', () => { if ($('#backdrop').classList.contains('open')) closeSheet(); else document.querySelector('#aperto:not([hidden]) .ap-bg')?.click(); });
  // tutto quello che scurisce la pagina: se aggiungi una finestra nuova, mettila qui o la fascia in alto resta chiara
  const VELI = '#aperto:not([hidden]) .ap-bg, #backdrop, .cf-bg, .lightbox';
  // l'iPhone rilegge il colore quando un pezzo fisso compare o cambia misura: la striscia esce e rientra, un punto più alta o più bassa.
  // Lo rifà anche poco dopo, perché se il telefono è occupato la prima volta la salta
  let veloDopo = [];
  function veloRileggi() {
    velo.style.display = 'none'; void velo.offsetHeight; velo.style.display = '';
    velo.style.setProperty('--velo', velo.style.getPropertyValue('--velo') === '15px' ? '14px' : '15px');
  }
  function veloRichiama() {
    veloRileggi(); veloDopo.forEach(clearTimeout);
    veloDopo = [160, 600, 1500].map(ms => setTimeout(veloRileggi, ms));
  }
  function tintaAlto() {
    const meta = $('meta[name="theme-color"]'), g = $('#gate'), b = document.body.classList, su = g && !g.hidden && g.dataset.stage !== 'via', bg = su && g._chi && [...g.querySelectorAll('.gk-bg')].pop();
    const st = getComputedStyle(document.documentElement), c = su ? getComputedStyle(bg || g).backgroundColor : b.contains('has-head') && !b.contains('scrolled') ? st.getPropertyValue('--top-col') : st.getPropertyValue('--bg');
    if (!c.trim()) return;
    // sotto un foglio la pagina si scurisce: lo devono sapere anche le fasce dell'iPhone, che copiano il colore di quello che sta in cima
    const num = x => x.match(/[\d.]+/g).map(Number);
    const veli = [...document.querySelectorAll(VELI)].map(x => { const y = getComputedStyle(x), v = num(y.backgroundColor); return [...v.slice(0, 3), (v[3] ?? 1) * y.opacity]; }).filter(v => v[3] > .004);
    if (velo._k === (velo._k = c + veli.join('|'))) return; // scorrendo non si rifà il conto
    velo.style.backgroundColor = c;
    const scuro = `rgb(${veli.reduce((p, v) => p.map((x, i) => x + (v[i] - x) * v[3]), num(getComputedStyle(velo).backgroundColor).slice(0, 3)).map(Math.round).join(', ')})`;
    veloRichiama();
    velo.style.backgroundColor = scuro; velo.classList.toggle('on', !!veli.length);
    document.documentElement.style.backgroundColor = veli.length ? scuro : '';
    if (meta) meta.content = scuro;
  }
  // mentre lo sfondo sfuma, il colore della striscia lo segue fotogramma per fotogramma: è sempre pieno, mai trasparente.
  // Con una dissolvenza normale l'iPhone copiava il colore a metà strada e se lo teneva.
  let veloFino = 0, veloVa = false;
  function seguiVelo() {
    veloFino = performance.now() + 480;
    if (veloVa) return;
    veloVa = true;
    const passo = () => {
      tintaAlto();
      if (performance.now() < veloFino || [...document.querySelectorAll(VELI)].some(x => x.getAnimations?.().length)) return requestAnimationFrame(passo); // su un telefono lento la sfumatura può durare di più
      veloVa = false;
      veloRichiama();
    };
    passo();
  }
  new MutationObserver(seguiVelo).observe(document.body, { childList: true }); // conferme e foto a tutto schermo che si aprono e si chiudono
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
        document.documentElement.style.setProperty('--top-col', head._col || getComputedStyle(head).backgroundColor);
        // Home: quando il riquadro di oggi è passato, la barretta esce da sotto la barra
        if (hero === head) mini = hb < th + 30;
      }
      document.body.classList.toggle('scrolled', head ? !under && !mini : y > 4);
      document.body.classList.toggle('mini-on', mini);
      tintaAlto();
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });

  // la bolla colorata della barra in basso: una sola, scivola da una voce all'altra e si allunga mentre corre
  const VOCI = ['oggi', 'turni', 'spesa', 'bacheca'];
  function navBolla(s) {
    const nav = document.querySelector('.nav'), b = nav.querySelector('.nav-b'), da = VOCI.indexOf(nav.dataset.on), a = VOCI.indexOf(s);
    if (a < 0) { delete nav.dataset.on; return; } // Profilo e altre pagine: nessuna voce accesa
    if (a === da) return;
    if (da < 0) { b.style.transition = 'none'; nav.dataset.su = s; void b.offsetWidth; b.style.transition = ''; } // era spenta: si accende al suo posto
    nav.dataset.on = nav.dataset.su = s;
    if (da < 0 || calm() || !b.animate) return;
    const f = Math.min(.1 + Math.abs(a - da) * .07, .3);
    b.firstElementChild.animate([{ transform: 'none' }, { transform: `scale(${1 + f}, ${1 - f * .55})`, offset: .32 }, { transform: 'scale(.96, 1.03)', offset: .74 }, { transform: 'none' }], { duration: 460, easing: 'ease-out' });
  }
  function bump(el, n) {
    const before = el.hidden ? 0 : Number(el.textContent);
    el.hidden = !n;
    el.textContent = n;
    if (n > before) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  }

  function go(s, day) {
    s = toScreen(s);
    if (!SCREENS[s]) return;
    chiudiAperto(s !== 'bacheca');
    if (s !== 'info') infoMod = false;
    if (s === 'bacheca' && screen === s && lastScreen === s) { ordine = null; render(); return void window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); }
    if (!ready) { startPage = startPost = ''; startChat = null; } // ha già scelto dove andare: la notifica non lo sposta più
    if (!SOTTO.includes(s)) via = [];
    else if (s !== screen) { const i = via.findIndex(x => x.s === s); if (i >= 0) via.length = i; else via.push({ s: screen, y: window.scrollY }); }
    screen = s;
    if (s === 'turni') { weekShown = weekOf(day || todayUtc()); daySel = day || null; }
    vaiY = 0;
    render(); fermaY();
  }
  // va in Bacheca su un messaggio preciso, già aperto (risp: sulle sue risposte)
  function vaiPost(id, risp) {
    const p = (state.posts || {})[id];
    if (!p) return go('bacheca'); // intanto l'hanno tolto
    if (p.type === 'manca') return go('lista');
    if (LIVE_TYPES.includes(p.type)) return go('oggi');
    const nuova = risp && rispNuove(Number(localStorage.getItem(LS_SEEN) || 0)).find(c => c.p.id === id);
    if (screen !== 'bacheca') go('bacheca');
    const ult = risp && Object.entries(p.comments || {}).sort((a, z) => a[1].at - z[1].at).pop();
    vaiMsg(id, nuova ? nuova.cid : ult ? ult[0] : '', true);
  }
  // porta su un messaggio della conversazione e lo fa notare
  function vaiMsg(id, cid, subito) {
    const p = (state.posts || {})[id];
    if (!p) return toast('Quel messaggio non c\'è più', 'alert', 'err');
    const i = inOrdine().findIndex(x => x.id === id);
    feedN = Math.max(feedN, i + 1); if (finita(p)) openRows.add(id);
    render();
    const el = document.getElementById('post-' + id);
    if (!el) return;
    el.scrollIntoView({ block: 'center', behavior: subito || calm() ? 'auto' : 'smooth' });
    document.querySelectorAll('.guarda').forEach(x => x.classList.remove('guarda')); void el.offsetWidth; el.classList.add('guarda');
    if (cid) openCommenti(id, cid);
  }
  // in Turni si arriva già sul giorno che serve (oggi, o quello toccato in Oggi)

  // ---------- Foglio dal basso ----------
  let lastFocus = null;
  let sheetTimer = null, sheetDrafts = {};
  const sheetFields = () => [...document.querySelectorAll('#sheet form [name]')].filter(el => el.form && /^(post|poll|miss|evento|swap)$/.test(el.form.dataset.form) && !el.readOnly && el.type !== 'hidden' && el.type !== 'checkbox' && el.type !== 'date' && el.type !== 'time');
  let sheetSeq = 0;
  // ---------- Il movimento dei fogli: una curva sola per tutto, e si muovono solo posizione e trasparenza (così resta fluido) ----------
  const MOTO = 'cubic-bezier(.32, .72, 0, 1)';
  const moto = () => !calm() && !!document.body.animate;
  const sheetTop = () => $('#sheet').getBoundingClientRect().top;
  const GRUPPI = '#srLista, .sr-list, .mk-grid, .lv-grid, .quick-grid, .sh-grid, #mk, #aw, .awx, .pl-g, .pl-g > div, .mk-card, .sheet-form';
  const pezzi = el => [...el.children].filter(x => !x.matches('.sheet-grip, .sh-ghost, .ps, .new-head')).flatMap(x => x.matches(GRUPPI) ? pezzi(x) : [x]);
  const entra = (l, dopo = 30) => l.forEach((x, i) => x.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 440, delay: dopo + Math.min(i, 11) * 22, easing: MOTO, fill: 'backwards' }));
  // il foglio è già alto giusto: parte da dov'era e scivola al suo posto. Torna di quanto è spostato all'inizio
  function sheetSalto(top0) {
    const sh = $('#sheet');
    sh._moto?.cancel(); sh.style.transition = 'none'; void sh.offsetHeight;
    const d = top0 - sheetTop();
    sh.style.transition = '';
    return d;
  }
  function scivola(top0, d = sheetSalto(top0)) {
    if (Math.abs(d) > 1) $('#sheet')._moto = $('#sheet').animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 460, easing: MOTO });
  }
  // cambia il contenuto di "box": il vecchio sfuma, il nuovo sale. da = elemento di partenza, a = dove arriva, intero = si allarga tutto il tasto
  function passo(box, metti, { da, a, intero } = {}) {
    const sh = $('#sheet');
    if (!moto()) { metti(); sh.scrollTop = 0; return; }
    box.querySelectorAll('.sh-ghost').forEach(x => x.remove());
    const top0 = sheetTop(), sy = sh.scrollTop, r0 = da && da.getBoundingClientRect(), g = document.createElement('div');
    g.className = 'sh-ghost'; g.inert = true; g.setAttribute('aria-hidden', 'true');
    if (da) da.style.visibility = 'hidden';
    g.append(...box.childNodes);
    g.querySelectorAll('[id], [name]').forEach(x => { x.removeAttribute('id'); x.removeAttribute('name'); });
    if (sy) g.style.marginTop = -sy + 'px';
    metti();
    box.append(g); sh.scrollTop = 0;
    const d = sheetSalto(top0), meta = a && r0 && box.querySelector(a), r1 = meta && meta.getBoundingClientRect();
    scivola(top0, d);
    g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 100, easing: 'ease-out', fill: 'forwards' });
    setTimeout(() => g.remove(), 110);
    if (box === sh) sh.querySelectorAll('.ps-t, .new-head h2').forEach(x => x.animate([{ opacity: 0, transform: 'translateX(10px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 110, easing: MOTO, fill: 'backwards' }));
    if (r1 && r1.width) {
      const su = meta.closest('.pl, .mk-t') || meta;
      su.style.position = 'relative'; su.style.zIndex = 4;
      meta.animate([{ transformOrigin: '0 0', transform: `translate(${r0.left - r1.left}px, ${r0.top - r1.top - d}px) scale(${r0.width / r1.width}, ${r0.height / r1.height})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 460, easing: MOTO }).onfinish = () => { su.style.position = su.style.zIndex = ''; };
      if (intero) [...meta.children].forEach(x => x.animate([{ opacity: 0 }, { opacity: 0, offset: .25 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' }));
      else if (su !== meta) su.querySelectorAll('b, small').forEach(x => x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' }));
    }
    entra(pezzi(box).filter(x => !(r1 && (x === meta || x.contains(meta)))), 70);
  }
  // si chiude anche trascinandolo giù dalla maniglia o dal titolo
  let trai = null;
  document.addEventListener('pointerdown', e => {
    const sh = $('#sheet');
    if (e.button || sh.dataset.locked === '1' || sh.hidden || !e.target.closest?.('#sheet > :is(.sheet-grip, .ps, .new-head, .nw-h)')) return;
    trai = { y: e.clientY, t: e.timeStamp, d: 0, id: e.pointerId };
  });
  document.addEventListener('pointermove', e => {
    if (!trai || e.pointerId !== trai.id) return;
    const sh = $('#sheet'), d = Math.max(0, e.clientY - trai.y);
    if (!trai.via && d < 8) return;
    if (!trai.via) { trai.via = true; sh._moto?.cancel(); sh.style.transition = 'none'; $('#backdrop').style.transition = 'none'; }
    trai.v = (d - trai.d) / Math.max(1, e.timeStamp - trai.t); trai.d = d; trai.t = e.timeStamp;
    sh.style.transform = `translateY(${d}px)`; $('#backdrop').style.opacity = 1 - Math.min(1, d / sh.offsetHeight) * .9; seguiVelo();
  });
  ['pointerup', 'pointercancel'].forEach(ev => document.addEventListener(ev, e => {
    if (!trai || e.pointerId !== trai.id) return;
    const { via, d, v } = trai, sh = $('#sheet'); trai = null;
    if (!via) return;
    [sh, $('#backdrop')].forEach(x => { x.style.transition = ''; void x.offsetHeight; });
    if (ev === 'pointerup' && (d > Math.min(140, sh.offsetHeight * .3) || (v > .55 && d > 24))) {
      closeSheet();
      document.addEventListener('click', x => { x.stopPropagation(); x.preventDefault(); }, { capture: true, once: true, signal: AbortSignal.timeout ? AbortSignal.timeout(60) : undefined });
    }
    sh.style.transform = ''; $('#backdrop').style.opacity = ''; seguiVelo();
  }));
  // Con la tastiera aperta il foglio sale e si appoggia lì sopra. Lasciato fermo, l'iPhone spinge su tutta la schermata
  // per far vedere la casella, e sotto spunta la pagina. #sotto riempie lo spazio dietro la tastiera
  const sotto = document.createElement('div');
  sotto.id = 'sotto'; document.body.append(sotto);
  let foglioY = null;
  function mettiFoglio() {
    const sh = $('#sheet'), vv = window.visualViewport, el = document.activeElement, su = vv && sh.classList.contains('open') && sh.contains(el) && isField(el) && tastieraAperta();
    const kb = su ? Math.max(0, Math.round(window.innerHeight - (vv.offsetTop + vv.height))) : 0, alto = su ? Math.round(vv.height - 14) : 0, era = sh._kb;
    if (!su && !era) return;
    if (!era || !su || era[0] !== kb || era[1] !== alto) {
      const top0 = sheetTop();
      sh._kb = su ? [kb, alto] : null;
      document.body.classList.toggle('foglio-su', !!su);
      sh.style.bottom = su ? kb + 'px' : ''; sh.style.maxHeight = su ? alto + 'px' : '';
      sotto.style.height = su ? `calc(100vh + ${kb}px)` : ''; if (su) sotto.style.backgroundColor = getComputedStyle(sh).backgroundColor;
      if (moto() && !trai && sh.classList.contains('open') && !era !== !su) scivola(top0);
    }
    if (su) vediNelFoglio(el); else paginaFerma();
  }
  // l'iPhone può aver spostato la pagina per arrivare alla casella: torna dov'era quando si è aperto il foglio
  function paginaFerma() {
    if (foglioY !== null && Math.abs(window.scrollY - foglioY) > 1) window.scrollTo(0, foglioY);
  }
  // la casella in cui scrivi resta in vista, sopra il tasto in fondo
  function vediNelFoglio(el) {
    const sh = $('#sheet'), z = el.getBoundingClientRect(), b = sh.getBoundingClientRect(), go = sh.querySelector('.mk-go'), fondo = b.top + sh.clientHeight - (go && go.offsetWidth && getComputedStyle(go).position === 'sticky' && !go.contains(el) ? go.offsetHeight + 24 : 16);
    if (z.bottom > fondo) sh.scrollTop += z.bottom - fondo;
    else if (z.top < b.top + 12) sh.scrollTop -= b.top + 12 - z.top;
  }
  ['resize', 'scroll'].forEach(ev => window.visualViewport?.addEventListener(ev, mettiFoglio));
  document.addEventListener('focusin', () => { if ($('#sheet')._kb) mettiFoglio(); });
  function openSheet(html) {
    clearTimeout(sheetTimer);
    // le bozze scritte in un foglio restano se si passa a un altro e si torna
    sheetFields().filter(el => !el.form.classList.contains('ed')).forEach(el => { sheetDrafts[`${el.form.dataset.form}|${el.name}`] = el.value; });
    if (!$('#sheet').classList.contains('open')) { lastFocus = document.activeElement; foglioY = window.scrollY; }
    const sh = $('#sheet'), wasOpen = sh.classList.contains('open') && !sh.hidden, prima = sh.dataset.kind || '';
    const kind = (html.match(/class="ps" data-kind="(\w+)"/) || [])[1] || (html.includes('class="new-head"') ? 'menu' : '');
    const metti = () => { sh.innerHTML = `<div class="sheet-grip"></div>${html}`; sh.classList.remove('su-dv'); sh.dataset.kind = kind; if (FOGLI[kind]) sh.dataset.f = FOGLI[kind][1]; else delete sh.dataset.f; };
    if (wasOpen && kind && prima && !(kind === prima && FOGLI[kind])) {
      // il disegno del tasto toccato vola in cima al foglio nuovo, e tornando indietro torna al suo posto
      const da = prima === 'menu' ? `[data-pk="${kind}"] .pl-ic` : '.ps-ic', a = kind === 'menu' ? `[data-pk="${prima}"] .pl-ic` : '.ps-ic';
      passo(sh, metti, prima === kind ? {} : { da: sh.querySelector(da), a });
    } else {
      const top0 = wasOpen && moto() ? sheetTop() : null;
      metti();
      if (top0 !== null) scivola(top0); else if (!wasOpen) { sh.scrollTop = 0; if (kind && moto()) entra(pezzi(sh), 90); }
    }
    sheetFields().filter(el => !el.form.classList.contains('ed')).forEach(el => { const v = sheetDrafts[`${el.form.dataset.form}|${el.name}`]; if (v && !el.value) el.value = v; });
    sh.hidden = false;
    sheetSeq++;
    void sh.offsetWidth; // si apre subito, senza aspettare il fotogramma dopo: anche su un telefono lento il primo tocco conta
    sh.classList.add('open'); $('#backdrop').classList.add('open');
    document.body.classList.add('sheet-open'); seguiVelo();
    setTimeout(() => sh.querySelector('button, input')?.focus({ preventScroll: true }), 50);
  }
  function closeSheet() {
    const sh = $('#sheet');
    if (sh.hidden || sh.dataset.locked === '1') return;
    // un editor con modifiche non salvate chiede prima di chiudersi
    const ed = sh.classList.contains('open') && sh.querySelector('.sheet-form.ed');
    if (ed && !ed.dataset.ok && ed.dataset.prima && edStato(ed) !== ed.dataset.prima) {
      conferma({ ic: 'alert', t: 'Uscire senza salvare?', s: 'Le modifiche che hai fatto vanno perse.', si: 'Esci', no: 'Resta qui' }).then(ok => { if (ok) { ed.dataset.ok = '1'; closeSheet(); } });
      return;
    }
    viaPlus = false;
    sheetSeq++;
    sh.classList.remove('open');
    $('#backdrop').classList.remove('open');
    document.body.classList.remove('sheet-open'); seguiVelo();
    if (sh._kb) { document.activeElement?.blur?.(); paginaFerma(); }
    foglioY = null;
    sheetTimer = setTimeout(() => { sh.hidden = true; }, 380);
    $('#meChip').setAttribute('aria-expanded', 'false');
    lastFocus?.focus?.({ preventScroll: true });
    const f = sh.querySelector('[data-form="pay"]'), seq = sheetSeq;
    if (f && !f.dataset.pid && !f.dataset.ok && f.amount.value.trim()) toast('Spesa non segnata', 'euro', 'info', () => { // chiusa per sbaglio con la cifra già scritta
      if (seq !== sheetSeq) return;
      clearTimeout(sheetTimer);
      sh.hidden = false; void sh.offsetWidth;
      sh.classList.add('open'); $('#backdrop').classList.add('open'); document.body.classList.add('sheet-open'); seguiVelo();
    }, 'Riapri');
  }

  // ---------- Entrata: il logo è la casa ----------
  // Tetto e lettere sono sempre gli stessi: in fila all'apertura, quattro stanze per "Chi sei?", in fila per la password, poi volano in alto.
  const TETTO = '<svg class="logo-roof" viewBox="0 0 120 22" aria-hidden="true"><path d="M4 20 60 3l56 17" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><rect x="88" y="2" width="9" height="13" rx="2" fill="currentColor"/></svg>';
  const inFila = () => { const k = p => ('DEMK'.indexOf(PEOPLE[p].ini) + 9) % 9; return [...IDS].sort((a, b) => k(a) - k(b)); };
  function gateEl() {
    let g = $('#gate');
    if (!g) {
      g = document.createElement('section');
      g.id = 'gate';
      g.className = 'gate';
      g.setAttribute('aria-label', 'Accesso a DEMK house');
      g.innerHTML = `<div class="gk">${TETTO}<div class="gk-t" role="group" aria-label="Chi sei?"></div><span class="gk-h" aria-hidden="true">house</span></div><div class="gate-hi" id="gateHi"></div><div class="gate-body"><div id="gatePan"></div></div>`;
      document.body.appendChild(g);
    }
    return g;
  }
  function gateLettere(g) {
    const l = inFila(), t = g.querySelector('.gk-t'), k = l.map(p => p + PEOPLE[p].ini + nick(p)).join();
    if (t.dataset.k === k) return;
    t.dataset.k = k; t.style.setProperty('--n', l.length);
    t.innerHTML = l.map(p => `<button class="gk-p p-${p}" data-me="${p}" type="button" aria-label="${esc(nick(p))}"><i>${esc(PEOPLE[p].ini)}</i><b>${esc(nick(p))}</b></button>`).join('');
  }
  // dov'è un pezzo adesso, anche a metà di un movimento: centro, larghezza e inclinazione
  function dove(el) {
    const q = el.getBoundingClientRect(), c = getComputedStyle(el), m = c.transform === 'none' ? new DOMMatrix() : new DOMMatrix(c.transform), sc = parseFloat(c.scale) || 1;
    return { x: q.left + q.width / 2, y: q.top + q.height / 2, w: el.offsetWidth ? el.offsetWidth * Math.hypot(m.a, m.b) * sc : q.width, rot: Math.atan2(m.b, m.a) * 180 / Math.PI, c: q.width > 0 };
  }
  const pezziCasa = g => [...g.querySelectorAll('.gk .logo-roof, .gk-p')];
  function openGate(stage, id) {
    const g = gateEl(), nuova = g.hidden || !document.body.classList.contains('gate-open'), muovi = !calm();
    const prima = !nuova && muovi ? pezziCasa(g).map(dove) : [], eraSplash = g.classList.contains('splash'), eraChi = nuova ? '' : g._chi || '';
    document.body.classList.remove('has-back'); via = [];
    if (g._volo) { g._volo = null; document.querySelector('.fly-layer')?.remove(); document.body.classList.remove('logo-flying', 'logo-flown'); g.querySelector('.gk').style.visibility = ''; }
    g.hidden = false;
    document.body.classList.add('gate-open');
    gateLettere(g);
    const splash = stage === 'splash', chi = stage === 'login' && PEOPLE[id] ? id : '', pan = $('#gatePan');
    const scrive = !!chi && !!pan.querySelector(`form[data-id="${chi}"]`); // sta già scrivendo: la password non si tocca
    g.dataset.stage = splash ? 'splash' : 'who'; g._chi = chi;
    g.classList.remove('flying', 'is-ok', 'solo');
    g.classList.toggle('splash', splash);
    g.classList.toggle('is-who', !splash && !chi);
    g.classList.toggle('has-p', !!chi);
    IDS.forEach(p => g.classList.toggle('p-' + p, p === chi));
    if (splash) { pan.innerHTML = $('#gateHi').innerHTML = ''; return; }
    const cur = fbAuth && fbAuth.currentUser ? me() : null;
    $('#gateHi').innerHTML = chi ? `<h1>Ciao ${esc(nick(chi))}</h1><p>Scrivi la tua password</p>` : '<h1>Chi sei?</h1><p>Tocca la tua lettera</p>';
    g.querySelectorAll('.gk-p').forEach(b => { const on = b.dataset.me === chi; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    if (!scrive) pan.innerHTML = chi ? gatePass(chi) : cur ? `<button class="gx-link" data-gate="cancel" type="button">${icon('left')}Torna a ${esc(nick(cur))}</button>` : (isIos || isAndroid) && instTipo() ? `<button class="gx-link" data-inst="1" type="button">${icon('scarica')}Installa l'app</button>` : '';
    g.scrollTop = 0;
    gateSfondo(g, chi, eraChi, prima); tintaAlto();
    if (!muovi) return;
    const pezzi = pezziCasa(g), entra = (x, dopo) => x.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: dopo, easing: MOTO, fill: 'backwards' });
    if (eraSplash || nuova || eraChi !== chi) entra($('#gateHi'), eraSplash ? 160 : chi && !eraChi ? 240 : 60);
    if (chi && !eraChi && !nuova && !scrive) entra(pan, 280);
    if (!chi && !nuova) g.querySelectorAll('.gk-p b').forEach((x, k) => x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 260 + k * 35, fill: 'backwards' }));
    if (nuova || prima.length !== pezzi.length || prima.some(q => !q.c)) {
      if (nuova || !prima.every(q => q.c)) pezzi.forEach((x, k) => x.animate([{ opacity: 0, transform: 'translateY(26px) scale(.9)' }, {}], { duration: 460, delay: k * 45, easing: 'cubic-bezier(.3, 1.3, .4, 1)', fill: 'backwards' }));
      return;
    }
    pezzi.map(dove).forEach((b, k) => {
      const a = prima[k];
      if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.w - b.w) < 1) return;
      pezzi[k].animate([{ transform: `translate(${a.x - b.x}px, ${a.y - b.y}px) rotate(${a.rot}deg) scale(${a.w / b.w})` }, { transform: `translate(0, 0) rotate(${b.rot}deg) scale(1)` }], { duration: 560, delay: k * 28, easing: 'cubic-bezier(.3, 1.12, .4, 1)', fill: 'backwards' });
    });
  }
  // il colore di chi entra si allarga dalla sua lettera
  function gateSfondo(g, chi, eraChi, prima) {
    if (chi === eraChi && (!chi || g.querySelector('.gk-bg'))) return;
    const vecchi = [...g.querySelectorAll('.gk-bg')], anima = !calm();
    const via2 = () => vecchi.forEach(x => x.remove());
    if (!chi) { if (!anima) return via2(); vecchi.forEach(x => x.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' }).onfinish = () => x.remove()); return; }
    const el = document.createElement('div'), k = 1 + inFila().indexOf(chi), da = prima[k] && prima[k].c ? prima[k] : dove(g.querySelector('.gk-p.on'));
    el.className = `gk-bg p-${chi}`;
    if (vecchi.length) vecchi[vecchi.length - 1].after(el); else g.prepend(el);
    if (!anima) return via2();
    const raggio = Math.hypot(Math.max(da.x, innerWidth - da.x), Math.max(da.y, innerHeight - da.y));
    el.animate([{ clipPath: `circle(${da.w / 2}px at ${da.x}px ${da.y}px)` }, { clipPath: `circle(${raggio}px at ${da.x}px ${da.y}px)` }], { duration: 520, easing: 'cubic-bezier(.4, 0, .2, 1)' }).onfinish = via2;
  }
  const gatePass = id => `<form data-form="login" data-id="${id}" class="gate-form p-${id}" action="#" method="post">
      <input class="sr-only" type="email" name="username" autocomplete="username" value="${emailOf(id)}" readonly tabindex="-1" aria-hidden="true">
      <label class="pin-wrap"><input class="input pin" name="pin" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false" maxlength="40" enterkeyhint="go" placeholder="Password" aria-label="Password di ${esc(nick(id))}"><button class="pin-eye" type="button" data-eye="1" aria-label="Mostra la password">${icon('eye')}</button></label>
      <p class="login-err" id="loginErr" role="alert"></p>
      <button class="login-go" type="submit"><span>Entra</span></button>
      <button class="gx-link" data-persa="${id}" type="button">Password dimenticata?</button>
    </form>`;
  // password dimenticata: la rifa un gestore, dalla Gestione
  function gatePersa(id) {
    let l = [];
    try { l = (localStorage.getItem('casaDemk.gestori') || '').split(','); } catch (e) {}
    l = (l.some(p => PEOPLE[p]) ? l : Object.keys(MANAGERS)).filter(p => PEOPLE[p] && p !== id);
    const chi = l.length ? l.map(p => esc(nick(p))).join(' o ') : '';
    $('#gateHi').innerHTML = '<h1>Password dimenticata</h1><p>Si rifà in un minuto</p>';
    $('#gatePan').innerHTML = `<ol class="gx-passi p-${id}">
        <li><i>1</i><span><b>Prova il telefono</b><small>Tocca il campo della password: spesso l'ha salvata lui.</small></span></li>
        ${chi ? `<li><i>2</i><span><b>Chiedi a ${chi}</b><small>Ti fa una password nuova da Gestione, Membri.</small></span></li>
        <li><i>3</i><span><b>Entra e scegli la tua</b><small>Quella che ti danno vale solo per rientrare.</small></span></li>`
        : '<li><i>2</i><span><b>Gestisci tu la casa</b><small>Da soli non si può rifare: serve un altro gestore.</small></span></li>'}
      </ol><button class="login-go p-${id}" data-me="${id}" type="button"><span>Torna alla password</span></button>`;
  }
  function leaveGate() {
    const g = $('#gate');
    if (!g || g.hidden) { unbox(); return; }
    document.activeElement?.blur?.();
    g.dataset.stage = 'via';
    const volo = g._volo = {}; // se nel frattempo si riapre l'accesso, questa uscita non conta più
    const fine = () => { if (g._volo !== volo) return; g._volo = null; g.hidden = true; g.classList.remove('flying', 'splash', 'is-ok'); g.querySelectorAll('.gk-bg').forEach(x => x.remove()); g._chi = ''; $('#gatePan').innerHTML = ''; document.body.classList.remove('gate-open', 'logo-flying'); tintaAlto(); };
    if (calm()) { fine(); unbox(); return; }
    flyLogo(g, fine);
  }
  // la casa vola in alto e si ricompone nel logo della barra, mentre il colore si alza e scopre la pagina.
  // Si muovono solo transform e opacità: resta fluido anche mentre la pagina sotto si sta disegnando.
  function flyLogo(g, fine) {
    const da = [...pezziCasa(g), g.querySelector('.gk-h')].map(el => {
      const c = getComputedStyle(el), copia = el.cloneNode(true), lettera = el.querySelector('i');
      ['backgroundColor', 'color', 'borderRadius', 'boxShadow', 'font', 'letterSpacing'].forEach(x => { copia.style[x] = c[x]; });
      if (lettera) { const l = getComputedStyle(lettera); copia.innerHTML = `<i style="position:absolute;inset:0;display:grid;place-items:center;font:${l.font.replace(/"/g, "'")};transform:${l.transform}">${lettera.textContent}</i>`; }
      const p = dove(el), lw = el.offsetWidth || p.w, lh = el.offsetHeight || el.getBoundingClientRect().height;
      return { ...p, lw, lh, h: lh * p.w / (lw || 1), copia, ini: lettera ? lettera.textContent : '' };
    });
    document.body.classList.add('logo-flying', 'logo-flown');
    unbox();
    const top = document.querySelector('.top .logo'), D = 640, layer = document.createElement('div');
    layer.className = 'fly-layer';
    const lettere = [...top.querySelectorAll('.logo-tiles i')], voli = [], usate = new Set();
    da.forEach((a, k) => {
      const dst = k === 0 ? top.querySelector('.logo-roof') : k === da.length - 1 ? top.querySelector('.logo-house') : lettere.find(x => x.textContent === a.ini && !usate.has(x));
      if (dst) usate.add(dst);
      voli.push([a, dst]);
    });
    lettere.filter(x => !usate.has(x)).forEach(x => voli.push([null, x]));
    voli.forEach(([a, dst], k) => {
      const b = dst && dove(dst), arriva = b && b.c, parte = a && a.c;
      if (!arriva && !parte) return;
      const el = document.createElement('div'), t = { duration: D, delay: Math.min(k, 5) * 22, easing: 'cubic-bezier(.5, 0, .1, 1)', fill: 'both' };
      const base = parte ? a : b, w = base.w, h = parte ? a.h : dst.offsetHeight || dst.getBoundingClientRect().height;
      Object.assign(el.style, { left: base.x - w / 2 + 'px', top: base.y - h / 2 + 'px', width: w + 'px', height: h + 'px' });
      let su = null;
      if (arriva) {
        const c = getComputedStyle(dst), bw = b.w, bh = dst.offsetHeight || dst.getBoundingClientRect().height;
        su = dst.cloneNode(true);
        ['backgroundColor', 'color', 'borderRadius', 'boxShadow', 'font', 'letterSpacing', 'display', 'placeItems', 'padding'].forEach(x => { su.style[x] = c[x]; });
        Object.assign(su.style, { boxSizing: 'border-box', width: bw + 'px', height: bh + 'px', transform: `translate(-50%, -50%) scale(${w / bw})` });
      }
      if (parte) {
        Object.assign(a.copia.style, { boxSizing: 'border-box', width: a.lw + 'px', height: a.lh + 'px', scale: 'none', transform: `translate(-50%, -50%) scale(${w / a.lw})` });
        el.appendChild(a.copia);
      }
      if (su) el.appendChild(su);
      layer.appendChild(el);
      const r0 = `translate(0px, 0px) rotate(${base.rot}deg) scale(1)`;
      voli[k].push(() => {
        if (parte && arriva) {
          el.animate([{ transform: r0 }, { transform: `translate(${b.x - a.x}px, ${b.y - a.y}px) rotate(${b.rot}deg) scale(${b.w / w})` }], t);
          su.animate([{ opacity: 0 }, { opacity: 0, offset: .25 }, { opacity: 1, offset: .75 }, { opacity: 1 }], { ...t, easing: 'linear' });
          a.copia.animate([{ opacity: 1 }, { opacity: 1, offset: .75 }, { opacity: 0 }], { ...t, easing: 'linear' });
        } else if (arriva) el.animate([{ opacity: 0, transform: `translateX(-10px) rotate(${b.rot}deg)` }, { opacity: 1, transform: `translateX(0) rotate(${b.rot}deg)` }], { duration: 260, delay: D - 200, easing: MOTO, fill: 'both' });
        else el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'both' });
      });
      if (su && parte) su.style.opacity = 0; else if (su) el.style.opacity = 0;
    });
    document.body.appendChild(layer);
    g.querySelector('.gk').style.visibility = 'hidden';
    // si parte quando la pagina nuova è già disegnata, così non si perdono i primi fotogrammi
    let partito = false;
    const parti = () => {
      if (partito || !layer.isConnected) return;
      partito = true;
      g.classList.add('flying');
      g.querySelector('.gk').style.visibility = '';
      voli.forEach(v => v[2] && v[2]());
      g.querySelectorAll('.gk-bg').forEach(x => x.animate([{ transform: 'none', borderRadius: '0 0 0 0' }, { transform: 'translateY(-101%)', borderRadius: '0 0 60px 60px' }], { duration: D - 40, easing: 'cubic-bezier(.5, 0, .1, 1)', fill: 'forwards' }));
      setTimeout(() => { fine(); layer.remove(); }, D + 130);
    };
    requestAnimationFrame(() => requestAnimationFrame(parti));
    setTimeout(parti, 400); // se il telefono non disegna (app in secondo piano) si parte lo stesso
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
    }, calm() ? 0 : 900);
    setTimeout(maybeNews, calm() ? 300 : 1200);
  }
  // aperta da una notifica di chat privata (?chat=nome): dopo l'apertura si va dritti in quella chat
  let startChat = new URLSearchParams(location.search).get('chat');
  if (startChat) history.replaceState(null, '', location.pathname);
  // aperta da una notifica: Spesa o chat (serve che i dati ci siano già)
  function openStart() {
    if (startPost && me() && ready) { const id = startPost; startPost = startPage = ''; startChat = null; vaiPost(id, startRisp); return true; }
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
  // su questo telefono di solito entra sempre la stessa persona
  const primoAccesso = () => { const u = localStorage.getItem('casaDemk.ultimo'); return u && IDS.includes(u) ? openGate('login', u) : openGate('who'); };
  function boot() {
    if (calm()) { me() ? unbox() : primoAccesso(); return; }
    openGate('splash');
    const t0 = Date.now(), min = 700;
    // il logo resta finché arrivano i dati, al massimo 6 secondi (o finché si tocca)
    const go2 = e => {
      if (!e && me() && !ready && !lim && Date.now() - t0 < 6000) return;
      onReady = null;
      clearTimeout(timer); clearTimeout(late);
      gateEl().removeEventListener('click', go2);
      if (!gateEl().classList.contains('splash')) return; // nel frattempo si è aperta la password
      if (me()) leaveGate(); else primoAccesso();
    };
    const timer = setTimeout(go2, min), late = setTimeout(go2, 6000);
    onReady = () => { if (!gateEl().classList.contains('splash')) { onReady = null; if (lim) { if ($('#gate')?.hidden !== false) { screen = 'turni'; render(); } return; } return firstData(); } if (Date.now() - t0 >= min) go2(); };
    gateEl().addEventListener('click', go2);
  }

  // Conferma: un foglietto sopra a tutto, quello sotto resta com'è. Risponde sì o no: if (!(await conferma({...}))) return;
  function conferma({ ic, f = 'rosso', t, s = '', si, no = 'Lascia così' }) {
    $('#cf')?._fine(false);
    return new Promise(ok => {
      const el = document.createElement('div'), prima = document.activeElement, sotto = [...document.body.children].filter(x => x.matches('main, .top, .nav, #sheet') && !x.inert);
      el.id = 'cf'; el.className = 'cf'; el.dataset.f = f;
      el.innerHTML = `<div class="cf-bg"></div><section role="alertdialog" aria-modal="true" aria-labelledby="cfT" aria-describedby="cfS"><div class="ps"><span class="ps-ic">${icon(ic)}</span><div class="ps-t"><h2 id="cfT">${t}</h2></div></div>
        <p class="es-txt" id="cfS">${s}</p><div class="cf-b"><button class="es-no" type="button">${no}</button><button class="cf-si" type="button">${si}</button></div></section>`;
      const tasti = e => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fine(false); }
        if (e.key === 'Tab') { e.preventDefault(); const l = [...el.querySelectorAll('button')]; l[document.activeElement === l[0] ? 1 : 0].focus(); }
      };
      let chiuso = false;
      const fine = v => {
        if (chiuso) return;
        chiuso = true;
        document.removeEventListener('keydown', tasti, true);
        sotto.forEach(x => { x.inert = false; });
        el.classList.remove('on'); el.removeAttribute('id'); el.inert = true; seguiVelo();
        setTimeout(() => el.remove(), calm() ? 0 : 320);
        prima?.focus?.({ preventScroll: true });
        ok(v);
      };
      el._fine = fine;
      el.addEventListener('click', e => { e.stopPropagation(); if (e.target.closest('.cf-si')) fine(true); else if (e.target.closest('.es-no, .cf-bg')) fine(false); });
      document.body.append(el);
      sotto.forEach(x => { x.inert = true; });
      document.addEventListener('keydown', tasti, true);
      void el.offsetHeight; el.classList.add('on'); seguiVelo();
      el.querySelector('.es-no').focus({ preventScroll: true });
    });
  }
  function openEsci() {
    $('#sheet').dataset.locked = '0'; viaPlus = false;
    openSheet(`${newHead('esci', 'Vuoi uscire?')}
      <p class="es-txt">Per rientrare ti serve la password. Finché sei fuori, su questo telefono non arrivano gli avvisi.</p>
      <div class="es-b"><button class="es-no" data-close type="button">Resto qui</button><button class="mk-go" data-esci="1" type="button">${icon('logout')}<span>Esci</span></button></div>
      <button class="es-no es-altro" data-menu="who" type="button">${icon('swap')}Entra con un altro nome</button>`);
  }
  function logout() {
    localStorage.removeItem(LS_ME);
    clearTimeout(copyT); localStorage.removeItem(LS_COPY); localStorage.removeItem(LS_COPYAT);
    if (fbAuth) dropToken().then(() => { if (!me()) fbAuth.signOut(); }); // se intanto è già entrato qualcuno non lo si butta fuori
    screen = 'oggi'; via = []; gTab = null; // chi entra dopo parte dalla Home
    $('#sheet').dataset.locked = '0';
    closeSheet();
    openGate('who');
  }

  // tendina del profilo, in alto a destra
  // profilo: tessera con i numeri del mese e riquadri da toccare
  function profCommon() {
    const id = me();
    const t = todayUtc();
    const month = keyOf(t).slice(0, 7);
    const aw = awayOf(id) && awayOf(id).to >= t ? awayOf(id) : null;
    const ps = pushState();
    return { id, t, month, st: myStats(id, month), aw, ps, day: document.documentElement.dataset.theme === 'day', isCalm: localStorage.getItem(LS_CALM) === '1' };
  }
  // righe delle impostazioni: icona, nome, valore
  const setGrp = (t, rows, col = '') => `<section class="set ${col}">${t ? `<h2 class="section-title">${t}</h2>` : ''}<div class="set-card">${rows}</div></section>`;
  const setRow = (attr, ic, t, val = '', cls = '') => `<button class="set-row ${cls}" ${attr} type="button"><span class="set-ic">${icon(ic)}</span><span class="set-t">${t}${val ? `<small>${val}</small>` : ''}</span>${icon('right')}</button>`;
  // interruttore: acceso o spento, con una riga che spiega
  const setTog = (attr, ic, t, on, sub = '') => `<button class="set-row" ${attr} type="button" role="switch" aria-checked="${on}"><span class="set-ic">${icon(ic)}</span><span class="set-t">${t}${sub ? `<small>${sub}</small>` : ''}</span><span class="set-sw ${on ? 'on' : ''}"><i></i></span></button>`;
  // iPhone: chi ha messo l'icona prima che la pagina partisse sotto l'orario ha ancora la fascia sfocata. Si toglie solo rimettendo l'icona
  const iconaVecchia = () => isIos && isInstalled() && innerHeight > innerWidth && parseFloat(getComputedStyle($('.top')).paddingTop) > 25;
  function openNitida() {
    $('#sheet').dataset.locked = '0';
    openSheet(`${foglio('installa', 'Parte alta nitida')}<ol class="gx-passi is-inst">${[['x', 'Elimina l\'icona', 'Tieni premuta DEMK house e tocca Elimina. Turni, spesa e conti restano salvati.'], ['scarica', 'Rimettila da Safari', 'Apri il sito, tocca Condividi e poi Aggiungi alla schermata Home.'], ['lock', 'Entra di nuovo', 'Serve la tua password. Poi riaccendi le notifiche dal Profilo.']].map(([ic, t, sub], i) => `<li><i>${i + 1}</i><span><b>${t}</b><small>${sub}</small></span><em>${icon(ic)}</em></li>`).join('')}</ol>`);
  }
  function renderProfilo() {
    const { id, t, st, aw, ps, day } = profCommon(), via = viaNow().filter(p => p !== id), vivo = ready && !lim;
    const nx = vivo ? nextTaskFor(id) : null, saldo = vivo ? Math.round(Object.values(balances()).reduce((a, v) => a + v, 0)) : 0, pari = Math.abs(saldo) < 1;
    const conto = (ic, n, uno, piu) => `<span class="pf-f"><i>${icon(ic)}</i><b>${n}</b><em>${n === 1 ? uno : piu}</em></span>`;
    const fuori = aw && aw.from <= t, mese = vivo ? `<div class="pf-mese"><small>${cap(MONTHS_LONG[new Date(t).getUTCMonth()])}</small>${conto('scopa', st.turni, 'turno', 'turni')}${conto('cart', st.spesa, 'acquisto', 'acquisti')}</div>` : '';
    const box = (attr, ic, l, v, cls = '', b = '') => `<button class="pf-b" ${attr} type="button"><small>${icon(ic)}${l}</small><b class="${cls}" ${b}>${v}</b></button>`;
    return `<div class="screen prof p-${id}">
      ${pageHead('io', '', '', `<div class="pf-top"><div class="pf-casa" aria-hidden="true">${TETTO}${av(id)}</div><div class="pf-chi"><h1 class="ph-title">${esc(nick(id))}</h1><p class="ph-sub">${vivo ? `<span class="pf-dove ${fuori ? 'is-via' : ''}">${fuori ? 'Fuori casa' : 'In casa'}</span>` : 'In casa DEMK'}</p></div>${mese}</div>
        ${vivo ? `<div class="pf-n">${box(nx ? `data-go="turni" data-day="${nx.t}"` : 'data-go="turni"', 'calendario', 'Prossimo turno', nx ? `${nx.tasks.map(x => esc(KINDS[x.kind].label)).join(' + ')}, ${nx.inDays === 0 ? 'oggi' : nx.inDays === 1 ? 'domani' : nx.inDays < 7 ? DOW_LONG[dowOf(nx.t)] : dnum(nx.t)}` : 'Nessuno')}${box('data-go="conti"', 'euro', pari ? 'I tuoi conti' : saldo > 0 ? 'Ti devono' : 'Devi dare', pari ? 'Sei in pari' : segno(saldo), pari ? '' : saldo > 0 ? 'si' : 'no', pari ? '' : `data-conta="${saldo}"`)}</div>` : ''}`)}
      <div class="mk-grid pf-g ${isManager(id) ? 'is-3' : ''}">${[
        ['data-menu="away"', 'valigia', 'Fuori casa', aw ? (aw.from > t ? `Parti ${giorno(aw.from)}` : `Fino a ${giorno(aw.to)}`) : via.length === 1 ? `${esc(nick(via[0]))} è via` : via.length ? `${via.length} sono via` : ready && !lim ? 'Tutti a casa' : 'Segna i giorni', 't-via'],
        ['data-menu="info"', 'casa', 'Info casa', 'Wifi e numeri', 't-info'],
        ...(isManager(id) ? [['data-menu="gestione"', 'utenti', 'Gestione', 'Chi fa cosa', 't-gest']] : [])].map((x, i) => shTile(...x.slice(0, 4), i, x[4])).join('')}</div>
      ${iconaVecchia() ? `<button class="pf-avv" data-menu="nitida" type="button"><span class="set-ic">${icon('scarica')}</span><span class="set-t">La parte alta è sfocata?<small>Si sistema rimettendo l'icona. Ti spiego come</small></span>${icon('right')}</button>` : ''}
      ${setGrp('Aspetto',
        `<div class="tm" role="group" aria-label="Tema">${[['day', 'sole', 'Giorno'], ['night', 'luna', 'Notte']].map(([v, ic, t]) => { const on = day === (v === 'day'); return `<button class="tm-b tm-${v} ${on ? 'on' : ''}" data-menu="${on ? 'fermo' : 'theme'}" data-val="${v}" type="button" aria-pressed="${on}"><span class="tm-f" aria-hidden="true"><i></i><i></i><i></i><i></i></span><b>${icon(on ? 'check' : ic)}${t}</b></button>`; }).join('')}</div>` +
        setTog('data-menu="calm"', 'stella', 'Animazioni', localStorage.getItem(LS_CALM) !== '1') +
        setRow('data-menu="lamiahome"', 'casa', 'La tua Home', 'Scegli cosa vedere'))}
      ${ps === 'off' && !FB_ON ? '' : setGrp('Avvisi e accesso',
        (ps === 'off' ? '' : setRow('data-menu="push"', 'alert', 'Notifiche', ps === 'granted' ? (myPrefs().zitto?.on ? `Silenzio dalle ${esc(myPrefs().zitto.da)} alle ${esc(myPrefs().zitto.a)}` : 'Accese') : ps === 'denied' ? 'Bloccate dal telefono' : 'Spente')) +
        (FB_ON ? setRow('data-menu="pass"', 'lock', 'Password') : ''))}
      ${setGrp('L\'app',
        setRow('data-menu="news"', 'fiamma', 'Novità', 'Cosa è cambiato') +
        (isInstalled() ? '' : setRow('data-inst="1"', 'scarica', 'Installa l\'app', isIos || isAndroid ? 'Sul telefono' : 'Sul computer')))}
      <button class="pf-esci" data-menu="logout" type="button">${icon('logout')}Esci</button>
      ${ready && !lim ? '' : `<p class="menu-foot"><span class="dot"></span>${lim ? netTitle() : 'Mi sto collegando…'}</p>`}
    </div>`;
  }
  // quali notifiche ricevere (casa/prefs/{persona}): le legge il "postino" prima di mandarle
  const NTF = [['turni', 'Turni e faccende', 'Promemoria, cambi, richiami'], ['spesa', 'Spesa', 'Cosa manca, chi è al super'], ['bacheca', 'Bacheca', 'Messaggi, eventi, sondaggi, ospiti'], ['chat', 'Chat private', 'Chi ti scrive in privato'], ['bollette', 'Soldi e bollette', 'Pagamenti da confermare, bollette in arrivo']];
  const myPrefs = () => (state.prefs || {})[me()] || {};
  function ntfInner() {
    const p = myPrefs(), z = p.zitto || {}, ps = pushState();
    const NI = { turni: 'scopa', spesa: 'cart', bacheca: 'chat', chat: 'lock', bollette: 'grafico', zitto: 'luna' }, tog = (k, on, t, sub) => setTog(`data-ntf="${k}"`, NI[k], t, on, sub);
    return `<div class="ntf">
      ${ps === 'granted' ? '' : `<div class="ntf-off"><p>${ps === 'denied' ? 'Su questo telefono le notifiche sono bloccate: riattivale nelle impostazioni del telefono.' : ps === 'install' ? 'Su iPhone le notifiche arrivano solo se l\'app è installata.' : ps === 'no' ? 'Questo telefono non supporta le notifiche.' : 'Su questo telefono le notifiche sono spente.'}</p>${ps === 'install' ? `<button class="btn btn-white" data-inst="1" type="button">${icon('scarica')}Installa l'app</button>` : ''}${ps === 'default' ? `<button class="btn btn-block" data-ntfon="1" type="button">${icon('alert')}Attivale</button>` : ''}</div>`}
      <p class="sp-kick">Cosa vuoi ricevere</p>
      <div class="set-card">${NTF.filter(([k]) => k !== 'chat' || chatsOn()).map(([k, t, sub]) => tog(k, p[k] !== false, t, sub)).join('')}</div>
      <p class="sp-kick">Silenzio</p>
      <div class="set-card">${tog('zitto', !!z.on, 'Orario di silenzio', z.on ? 'Quello che arriva te lo dico dopo' : 'Per esempio di notte')}</div>
      ${z.on ? `<div class="field-row"><label class="field"><span>Dalle</span><input class="input" type="time" data-ntfora="da" value="${esc(z.da)}"></label><label class="field"><span>Alle</span><input class="input" type="time" data-ntfora="a" value="${esc(z.a)}"></label></div>` : ''}
      <p class="g-hint">Vale per tutti i tuoi telefoni. L'avviso della tua lavatrice arriva sempre, tranne durante il silenzio.</p></div>`;
  }
  function openNtf() { $('#sheet').dataset.locked = '0'; openSheet(`${foglio('avvisi', 'Notifiche')}${ntfInner()}`); }
  document.addEventListener('change', e => {
    const k = e.target.dataset?.ntfora;
    if (!k || !e.target.value) return;
    if (!ready || lim) return waitToast();
    setPath(`prefs/${me()}/zitto/${k}`, e.target.value).then(() => toast('Salvato', 'check')).catch(() => {});
  });
  // Impostazioni → La tua Home
  function homeInner() {
    const top = homeTop(), pre = { turni: '<i class="hv-turni"><u></u><u></u><u></u><u></u><u></u></i>', semplice: '' };
    const tog = (k, col, ic, t) => mioNo(k) ? '' : setTog(`data-hno="${k}"`, ic, t, mio(k));
    return `<div class="hp"><p class="sp-kick">In alto</p>
      <div class="hv-row hv-2" role="radiogroup" aria-label="In alto">${HOME_TOP.map(([k, t]) => `<button class="hv ${top === k ? 'on' : ''}" data-htop="${k}" type="button" role="radio" aria-checked="${top === k}"><span class="hv-pic hv-${k}"><b></b><em></em>${pre[k]}</span><span class="hv-t">${top === k ? icon('check') : ''}${t}</span></button>`).join('')}</div>
      <p class="sp-kick">Cosa vuoi vedere</p>
      <div class="set-card">${tog('icona', 'yellow', 'scopa', 'Icona del turno di oggi')}${tog('altri', 'orange', 'utenti', 'Chi pulisce oggi')}${tog('prossimo', 'green', 'calendario', 'Il tuo prossimo turno')}${tog('breve', 'purple', 'grafico', 'La casa in breve')}
        ${mio('breve') ? `<div class="hp-chips" role="group" aria-label="Riquadri">${HOME_TILES.filter(([k]) => !mioNo(k)).map(([k, t]) => `<button class="hp-chip ${mio(k) ? 'on' : ''}" data-hno="${k}" type="button" aria-pressed="${mio(k)}">${mio(k) ? icon('check') : icon('plus')}${t}</button>`).join('')}</div>` : ''}
        ${mio('breve') && mio('bacheca') ? tog('lastmsg', 'blue', 'chat', 'Ultimo messaggio') : ''}${tog('adesso', 'orange', 'casa', 'In casa adesso')}${mio('adesso') ? tog('eventi', 'orange', 'festa', 'Cene ed eventi') : ''}${riquadri().some(x => riqVivo(x) && x.tipo !== 'cartello') ? tog('conto', 'blue', 'clock', 'Conti alla rovescia') : ''}${tog('sirio', 'red', 'tram', 'Tasto del Sirio')}</div>
      <p class="sp-kick">Movimento</p>

      <p class="g-hint">Vale solo per te. Quello che aspetta una tua risposta si vede sempre.</p></div>`;
  }
  function openHomePrefs() { $('#sheet').dataset.locked = '0'; openSheet(`${foglio('miahome', 'La tua Home')}${homeInner()}`); }
  // fogli aperti che seguono i dati: storico e notifiche
  function refreshSheet() {
    const sh = $('#sheet');
    if (sh.hidden) return;
    const st = sh.querySelector('.sto'), nt = sh.querySelector('.ntf');
    const ev = sh.querySelector('.evs');
    const put = (el, html) => { if (el._h !== html) { el.outerHTML = html; const n = sh.querySelector('.' + el.className); if (n) n._h = html; } };
    if (ev) { if (evLive((state.posts || {})[ev.dataset.id])) put(ev, evInner(ev.dataset.id)); else closeSheet(); }
    const hp = sh.querySelector('.hp');
    if (hp) put(hp, homeInner());
    const cc = sh.querySelector('.cc');
    if (cc) put(cc, ccHtml(cc.dataset.p));
    if (st && document.activeElement?.id !== 'stQ') put(st, storicoInner());
    if (nt && !nt.contains(document.activeElement?.closest?.('input'))) put(nt, ntfInner());
  }
  // cambio tema: il nuovo colore si allarga a cerchio dal riquadro toccato
  function switchTheme(val, from) {
    const apply = () => { localStorage.setItem(LS_THEME, val); applyPrefs(); renderMenu(); updateTop(); };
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
  function renderMenu() { if (screen === 'profilo') render(); }
  function openProfile() { closeSheet(); if (screen !== 'profilo') go('profilo'); }
  // testata comune dei fogli: indietro (se si arriva dal "+"), titolo, chiudi
  // ---------- Novità: schede da scorrere col dito, si aprono da sole una volta dopo un aggiornamento ----------
  // solo le cose che interessano a tutti, scritte come le direbbe Kiril. Per un nuovo giro: cambia le schede, VERSIONE e alza NEWS_VER.
  // [colore, titolo, testo, dove porta, un pezzetto vero dell'app]. Nel pezzetto, .nw-pop salta fuori quando la scheda arriva al centro.
  const VERSIONE = '1.5', NEWS_VER = 19, LS_NEWS = 'casaDemk.newsSeen';
  let newsOra = false; // una volta sola per ogni apertura dell'app
  const newsAncora = () => nvCasa() ? Number(localStorage.getItem(LS_NOVCASA) || 0) < Number(nvCasa().pub) : Number(localStorage.getItem(LS_NEWS) || 0) < NEWS_VER;
  const nwChi = k => IDS.filter(p => p !== me())[k % Math.max(1, IDS.length - 1)] || me(), nwN = k => esc(nick(nwChi(k)));
  const nwR = (sx, t, sub, dx = '') => `<div class="nw-r">${sx}<span><b>${t}</b><small>${sub}</small></span>${dx}</div>`;
  // I pezzi di interfaccia che si possono mettere in una scheda: [icona, nome, [scritta 1, di partenza], [scritta 2, di partenza], disegno]
  const NV_COL = [['#c01f6c', 'Fucsia'], ['#2f63d8', 'Blu'], ['#b8500c', 'Arancio'], ['#7a3fd0', 'Viola'], ['#0c7a6d', 'Verde acqua'], ['#2b7a0b', 'Verde'], ['#c9302c', 'Rosso'], ['#2b3a9e', 'Notte']];
  const NV_VAI = { '': 'Nessuna', oggi: 'Oggi', turni: 'Turni', lista: 'Spesa', conti: 'Conti', bacheca: 'Bacheca', ruota: 'Ruota' };
  const NV_PEZZI = {
    adesivi: ['adesivo', 'Adesivo', ['Messaggio', 'Il lavello l\'ho lavato io'], ['Adesivo', 't:bugia'], (a, b) => `<div class="nw-c">${nwR(av(nwChi(0)), nwN(0), a)}<em class="nv-ad nw-pop">${riqAdesivo(b)}</em></div>`],
    messaggio: ['chat', 'Messaggio', ['Messaggio', 'Stasera pizza?'], ['Risposta', 'Io due'], (a, b) => `<div class="nw-c">${nwR(av(nwChi(1)), nwN(1), a, `<i class="nw-cuo nw-pop">${icon('cuore')}</i>`)}</div>${b ? `<div class="nw-c nw-ris nw-pop">${av(nwChi(2))}<b>${b}</b></div>` : ''}`],
    guasto: ['attrezzi', 'Avviso', ['Scritta', 'Il forno non chiude'], ['Tasto', 'Ci penso io'], (a, b) => `<div class="nw-c nw-rosso"><b>${a}</b><div>${b ? `<u>${b}</u>` : ''}<span class="nw-sti nw-pop">chi ci pensa?</span></div></div>`],
    spesa: ['cart', 'Spesa', ['Cosa presa', 'Carta igienica'], ['Cosa che manca', 'Caffè'], (a, b) => `<div class="nw-c">${nwR(`<i class="nw-ok nw-pop">${icon('check')}</i>`, a, `Presa da ${nwN(0)}`, '<span class="rec-p nw-pop">3,20 €</span>')}${b ? nwR('<i class="nw-ok is-no"></i>', b, 'Manca ancora') : ''}</div>`],
    conti: ['euro', 'Conti', ['Ti devono', '+12,50 €'], ['Devi tu', '−8,00 €'], (a, b) => `<div class="nw-c">${nwR(av(nwChi(0)), nwN(0), 'Ti deve', `<b class="nw-si nw-pop">${a}</b>`)}${b ? nwR(av(nwChi(1)), nwN(1), 'Gli devi', `<b class="nw-no nw-pop">${b}</b>`) : ''}</div>`],
    turno: ['scopa', 'Turno', ['Turno', 'Oggi tocca a te'], ['Che cosa', 'Bagno'], (a, b) => `<div class="nw-c">${nwR(`<i class="nv-ic">${icon('bagno')}</i>`, a, b, `<span class="nv-fat nw-pop">${icon('check')}Fatto</span>`)}</div>`],
    casella: ['stella', 'Casella', ['Titolo', 'Capodanno'], ['Testo', 'Si mangia alle 21'], (a, b) => `<div class="nv-cas"><b>${a}</b>${b ? `<small>${b}</small>` : ''}<em class="nw-pop">${riqAdesivo('t:i:corona')}</em></div>`],
    tasto: ['plus', 'Tasto', ['Scritta sul tasto', 'Scrivi'], null, a => `<div class="nv-tas nw-pop">${icon('matita')}<b>${a}</b></div>`],
    ruota: ['ruota', 'Ruota', null, null, () => `<div class="nw-ruo"><div>${[...Array(4)].map((_, k) => `<i style="rotate:${45 + k * 90}deg">${av(IDS[k % IDS.length])}</i>`).join('')}</div></div>`],
    foto: ['camera', 'Foto', null, null, (a, b, x) => /^\w+$/.test(x.foto || '') ? `<div class="nv-foto nw-pop"><img data-fid="${x.foto}" alt="" ${typeof photoCache[x.foto] === 'string' && photoCache[x.foto] !== 'x' ? `src="${photoCache[x.foto]}"` : ''}></div>` : `<div class="nv-foto is-no">${icon('camera')}</div>`],
    niente: ['x', 'Solo testo', null, null, () => '']
  };
  // le schede di partenza: c colore, t titolo, x testo, v dove porta, p pezzo, a e b le sue scritte
  const NV_BASE = [
    { c: 0, t: 'Gli adesivi', x: 'Li trascini sui messaggi degli altri. Puoi farne uno da una foto, colorarlo e farlo ballare.', v: 'bacheca', p: 'adesivi', a: 'Il lavello l\'ho lavato io', b: 't:bugia' },
    { c: 1, t: 'La Bacheca è un social', x: 'Foto, commenti, reazioni e quello che ti passa per la testa.', v: 'bacheca', p: 'messaggio', a: 'Stasera pizza?', b: 'Io due' },
    { c: 2, t: 'Si è rotto il forno?', x: 'Lo vedi subito in Oggi, bello grande, con chi ci pensa.', v: 'oggi', p: 'guasto', a: 'Il forno non chiude', b: 'Ci penso io' },
    { c: 3, t: 'La spesa', x: 'Segni cosa manca. Se uno è al super gli scrivi al volo cosa prendere.', v: 'lista', p: 'spesa', a: 'Carta igienica', b: 'Caffè' },
    { c: 4, t: 'I conti', x: 'In verde quello che ti devono, in rosso quello che devi tu.', v: 'conti', p: 'conti', a: '+12,50 €', b: '−8,00 €' },
    { c: 5, t: 'Decidi tu', x: 'Chi va a prendere la pizza? Gira la ruota e non si discute.', v: 'ruota', p: 'ruota' }
  ];
  // Quelle scritte dal gestore: config/novitaB è la bozza, config/novita quelle pubblicate = { titolo, ver, schede, pub, base }.
  // Se esce un aggiornamento dell'app con novità sue (NEWS_VER più alto di base) tornano a vedersi quelle.
  const LS_NOVCASA = 'casaDemk.novitaCasa', NV_MAX = 10;
  const nvPuliti = n => ({ titolo: String(n.titolo ?? '').slice(0, 26), ver: String(n.ver ?? '').slice(0, 5), schede: Object.values(n.schede || {}).filter(x => x && NV_PEZZI[x.p]).map(x => ({ c: NV_COL[x.c] ? Number(x.c) : 0, t: String(x.t || ''), x: String(x.x || ''), v: x.v in NV_VAI ? x.v : '', p: x.p, a: String(x.a || ''), b: String(x.b || ''), foto: x.foto || '', fby: x.fby || '' })) });
  const nvPartenza = () => nvPuliti({ titolo: 'È arrivata la', ver: VERSIONE, schede: NV_BASE });
  const nvCasa = () => { const n = cfg().novita; return n && n.pub && Number(n.base) >= NEWS_VER && nvPuliti(n).schede.length ? n : null; };
  const nvAttive = () => nvCasa() ? { ...nvPuliti(nvCasa()), pub: Number(nvCasa().pub) } : nvPartenza();
  const nvBozza = () => nvPuliti(cfg().novitaB || nvAttive());
  const nvCambiata = () => JSON.stringify(nvBozza()) !== JSON.stringify(nvPuliti(nvAttive()));
  const nvScheda = (x, fuori = 'button') => { const P = NV_PEZZI[x.p], d = P[4](esc(x.a), x.p === 'adesivi' ? x.b : esc(x.b), x), via = x.v === 'ruota' ? 'data-ruota="1"' : x.v ? `data-nvgo="${x.v}"` : 'data-nwpiu="1"';
    return `<${fuori} class="nw-s ${d ? '' : 'nv-solo'}" ${fuori === 'button' ? `${via} type="button"` : ''} style="--c:${NV_COL[x.c][0]}">${d ? `<span class="nw-m" aria-hidden="true">${d}</span>` : ''}<b class="nw-t">${esc(x.t)}</b><span class="nw-x">${esc(x.x)}</span></${fuori}>`; };
  // l'annuncio parte una volta sola, da un gestore: resta in Oggi e in Bacheca, e arriva la notifica a tutti
  const annTesto = `È arrivata la versione ${VERSIONE} di casa DEMK!`;
  const daDire = () => isManager(me()) && !lim && !nvCasa() && cfg().detto !== VERSIONE;
  function annuncia(b) {
    if (!daDire()) return;
    b.disabled = true;
    setPath(`posts/v${VERSIONE.replace(/\D/g, '')}`, { type: 'post', avviso: true, pinned: true, text: annTesto, author: me(), at: Date.now() }).then(() => {
      setPath('config/detto', VERSIONE).catch(() => {});
      closeSheet(); colpo(null, 'Ora lo sanno tutti!', 'send', 30); toast('Avviso e notifica mandati', 'check');
    }).catch(() => { b.disabled = false; });
  }
  function openNewsSheet(bozza) {
    const n = bozza ? nvBozza() : nvAttive(), L = ['d', 'e', 'm', 'k'];
    $('#sheet').dataset.locked = '0';
    if (!bozza) { localStorage.setItem(LS_NEWS, String(NEWS_VER)); if (n.pub) localStorage.setItem(LS_NOVCASA, String(n.pub)); }
    openSheet(`<div class="nw-h"><h2 id="sheetTitle">${esc(n.titolo)}${n.ver ? `<span class="nw-v" aria-label="${esc(n.ver)}">${[...n.ver].map((x, i) => x === '.' ? '<u></u>' : `<i class="l-${L[(i * 3 / 2 | 0) % 4]}">${esc(x)}</i>`).join('')}</span>` : ''}</h2><button class="x-btn" data-close type="button" aria-label="Chiudi">${icon('x')}</button></div>
      <div class="nw-l" tabindex="0" role="group" aria-label="Le novità, scorri di lato">${n.schede.map(x => nvScheda(x)).join('')}</div>
      <div class="nw-p" aria-hidden="true">${n.schede.map(() => '<i></i>').join('')}</div>
      ${!bozza && daDire() ? `<button class="btn btn-block nw-dillo" data-annuncia="1" type="button">${icon('send')}Dillo a tutti con una notifica</button>` : ''}
      <button class="btn btn-block nw-ok2" data-nwpiu="1" type="button"></button>`);
    fillPhotos();
    const l = $('#sheet .nw-l'), ss = [...l.children], p = [...$('#sheet .nw-p').children], ok = $('#sheet .nw-ok2');
    let at = -1;
    const segna = () => {
      if (!l.isConnected || !l.clientWidth) return;
      const x = l.scrollLeft + l.clientWidth / 2, k = l.scrollLeft + l.clientWidth > l.scrollWidth - 4 ? ss.length - 1 : ss.reduce((a, y, i) => Math.abs(y.offsetLeft + y.offsetWidth / 2 - x) < Math.abs(ss[a].offsetLeft + ss[a].offsetWidth / 2 - x) ? i : a, 0);
      if (k === at) return;
      const prima = at; at = k;
      p.forEach((y, i) => y.classList.toggle('on', i === k)); ss.forEach((y, i) => y.classList.toggle('on', i === k));
      ok.textContent = k === ss.length - 1 ? 'Ok, bello' : 'Avanti';
      if (moto()) nwScena(ss[k], prima < 0 ? 320 : 60);
    };
    l.addEventListener('scroll', segna, { passive: true }); segna();
    if (moto()) document.querySelectorAll('#sheet .nw-v > *').forEach((y, i) => y.animate([{ translate: '0 -60px', rotate: '-40deg', opacity: 0 }, { translate: '0 5px', scale: '1.2 .8', opacity: 1, offset: .6 }, { translate: '0 -4px', scale: '.95 1.06', offset: .8 }, {}], { duration: 620, delay: 260 + i * 110, easing: 'ease-out', fill: 'backwards' }));
  }
  function nwScena(x, dopo) {
    x.querySelectorAll('.nw-pop').forEach((y, i) => y.animate([{ transform: 'scale(0) rotate(-25deg)', opacity: 0 }, { transform: 'scale(1.3) rotate(8deg)', opacity: 1, offset: .55 }, { transform: 'scale(.92)', offset: .8 }, { transform: getComputedStyle(y).transform }], { duration: 520, delay: dopo + 120 + i * 150, easing: 'ease-out', fill: 'backwards' }));
    x.querySelector('.nw-ruo > div')?.animate([{ rotate: '-1080deg' }, { rotate: '0deg' }], { duration: 2200, delay: dopo, easing: 'cubic-bezier(.1, .7, .1, 1)', fill: 'backwards' });
  }
  function nwAvanti() {
    const l = $('#sheet .nw-l'), n = l && l.querySelector('.on')?.nextElementSibling;
    if (!n) return closeSheet();
    l.scrollTo({ left: n.offsetLeft - (l.clientWidth - n.offsetWidth) / 2, behavior: calm() ? 'auto' : 'smooth' });
  }
  // la schermata libera: un annuncio che si apre da solo una volta su ogni telefono, senza toccare le Novità
  const LS_LAVY = 'casaDemk.schermata';
  // la scrive il gestore (config/schermata); di partenza presenta Lavy. v sale quando la si fa riapparire a tutti
  const SCH_BASE = { disegno: 'lavy', emoji: '📣', col: 'blu', titolo: 'Lavy-amo tutto!!', sotto: 'È arrivata la piccola Lavy', testo: 'Scegli il programma, premi Avvia e quando ha finito ti avviso.', e1: '12 programmi', e2: 'fino a 7 kg', e3: '1200 giri', va: 'lav', bt: 'Conosci Lavy', fx: '', forza: '', piove: '', luci: false, bg: '', el: {}, ver: '', pa: '', pb: '', pad: 't:i:corona', foto: '', fby: '' };
  const lavyCfg = () => ({ ...SCH_BASE, v: 1, ...((state.config || {}).schermata || {}) });
  const SCH_ARTE = () => [['lavy', 'bolle', 'Lavy'], ['emoji', 'festa', 'Emoji'], ...Object.entries(NV_PEZZI).map(([k, [ic, t]]) => [k, ic, k === 'niente' ? 'Niente' : t])];
  const SCH_VAI = () => [['no', 'Chiude'], ['lav', 'Lavatrice'], ...Object.entries(NV_VAI).filter(([k]) => k)];
  // un pezzo di interfaccia, lo stesso delle schede Novità
  function schPezzo(x) {
    const P = NV_PEZZI[x.disegno], a = x.pa || (P[2] ? P[2][1] : ''), b = x.disegno === 'adesivi' ? x.pad : x.pb || (P[3] ? P[3][1] : '');
    const d = P[4](esc(a), x.disegno === 'adesivi' ? b : esc(b), x);
    return d ? `<div class="scr-pz" aria-hidden="true"><span class="nw-m">${d}</span></div>` : '';
  }
  function schHtml(x, prova) {
    const col = CD_COLS.some(([k]) => k === x.col) ? x.col : 'blu', bg = RIQ_BG.some(([k]) => k && k === x.bg) ? x.bg : '';
    const cls = `${RIQ_FX.some(([k]) => k && k === x.fx) ? 'fx-' + x.fx : ''} ${x.forza === 'piano' || x.forza === 'tanto' ? 'fz-' + x.forza : ''} ${bg ? 'bg-' + bg : ''} ${x.luci ? 'con-luci' : ''}`;
    const emo = firstEmoji(x.emoji) || '📣';
    const arte = NV_PEZZI[x.disegno] ? schPezzo(x) : x.disegno === 'emoji'
      ? `<div class="scr-emobox" data-lavyhop="1" aria-hidden="true"><span class="scr-emo">${esc(emo)}</span></div>`
      : `<div class="lavy-m" data-lavyhop="1" aria-hidden="true">${'<i class="lavy-b"></i>'.repeat(5)}${'<i class="lavy-st">✦</i>'.repeat(4)}<span class="lavy-floor"></span>
        <div class="lavy-box"><span class="lavy-top"><u></u><u></u><em></em></span><span class="lavy-obo"><span class="lavy-water"></span><span class="lavy-water w2"></span><span class="lavy-face"><i></i><i></i><b></b></span></span><span class="lavy-feet"></span></div></div>`;
    const chips = [x.e1, x.e2, x.e3].filter(Boolean), dove = x.va === 'lav' ? 'Lavatrice' : x.va !== 'no' && x.va ? NV_VAI[x.va] : '';
    const bt = esc(x.bt || (dove ? `Apri ${dove}` : 'Ho capito'));
    const via = x.va === 'lav' ? 'data-lavygo="1"' : x.va === 'ruota' ? 'data-ruota="1"' : `data-nvgo="${x.va}"`, ico = { lav: 'bolle', ruota: 'ruota' }[x.va] || 'right';
    const ver = x.ver ? `<span class="scr-ver" aria-label="${esc(x.ver)}">${[...x.ver].map((c, i) => c === ' ' ? '<u></u>' : `<i style="--i:${i}">${esc(c)}</i>`).join('')}</span>` : '';
    return `<div class="lavy">
      <article class="cdy rq scr-card cdy-${col} ${cls}">
        ${bg === 'eco' ? `<span class="rq-eco" aria-hidden="true">${`<i>${riqAdesivo('t:' + emo)}</i>`.repeat(6)}</span>` : ''}
        ${riqFx(x)}
        ${riqEl(x, 'disegno', arte)}
        ${riqEl(x, 'titolo', `<h2 ${prova ? '' : 'id="sheetTitle"'}>${esc(x.titolo || 'Senza titolo')}</h2>`)}
        ${riqEl(x, 'ver', ver)}
        ${riqEl(x, 'sotto', x.sotto ? `<p class="lavy-s">${esc(x.sotto)}</p>` : '')}
        ${riqEl(x, 'chips', chips.length ? `<div class="lavy-chips">${chips.map((t, i) => `<i style="--i:${i}">${esc(t)}</i>`).join('')}</div>` : '')}
        ${riqEl(x, 'testo', x.testo ? `<p class="lavy-x">${richText(x.testo)}</p>` : '')}
      </article>
      ${prova ? '' : dove ? `<button class="btn btn-block lavy-go" ${via} type="button">${icon(ico)}${bt}</button>
      <button class="btn btn-block lavy-no" data-close="1" type="button">Dopo</button>` : `<button class="btn btn-block lavy-go" data-close="1" type="button">${icon('check')}${bt}</button>`}
    </div>`;
  }
  function openLavyEdit() {
    if (!isManager(me())) return;
    const x = lavyCfg(), campo = (n, l, max, ph) => `<label class="field"><span>${l}</span><input class="input" name="${n}" maxlength="${max}" value="${esc(x[n])}" placeholder="${ph || ''}" autocomplete="off"></label>`;
    $('#sheet').dataset.locked = '0';
    const scelta = edScelta;
    riqSel = ''; riqF = { id: x.foto || '', data: '', by: x.fby || '' };
    const ades = [...new Set([x.pad, ...Object.keys(AD_DIS).map(t => 't:i:' + t), ...adFatti().map(y => 'f:' + y.f), ...adParole().map(t => 't:' + t)])].filter(Boolean);
    openSheet(`${foglio('riquadro', 'Schermata libera')}<form class="sheet-form ed" data-form="glavy">
      <input type="hidden" name="el" value="${esc(JSON.stringify(x.el || {}))}">
      <div class="ed-top"><div id="scrP" class="scr-prova"></div>
      <div id="rqB" class="rq-barra"></div>
      ${edTabs([['testi', 'matita', 'Testi'], ['disegno', 'camera', 'Disegno'], ['stile', 'stella', 'Stile'], ['effetti', 'festa', 'Effetti']])}</div>
      ${edPan('testi', edG('matita', 'Le scritte', `
        ${campo('titolo', 'Titolo', 40, 'Es. Sabato pizza!')}${campo('ver', 'Numero o parola nei tasselli', 8, 'Es. 2027')}${campo('sotto', 'Sottotitolo', 60, 'Se vuoi')}
        <label class="field"><span>Testo</span><textarea class="input textarea" name="testo" maxlength="300" rows="2" placeholder="Se vuoi">${esc(x.testo)}</textarea></label>
        <p class="g-lbl">Etichette</p>
        <div class="sch-et">${['e1', 'e2', 'e3'].map((n, i) => `<input class="input" name="${n}" maxlength="20" value="${esc(x[n])}" placeholder="${i + 1}ª" aria-label="Etichetta ${i + 1}" autocomplete="off">`).join('')}</div>`)
        + edG('check', 'Il bottone', `<div class="nv-pz nv-vai">${SCH_VAI().map(([k, t]) => `<label><input type="radio" name="va" value="${k}" ${k === (x.va || 'no') ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>${campo('bt', 'Scritta sul bottone', 24, 'Ho capito')}`)
        + `<button class="g-add sch-nuova" data-schnuova="1" type="button">${icon('plus')}Scrivine una nuova</button>`, true)}
      ${edPan('disegno', edG('camera', 'Cosa si vede', `<div class="nv-pz">${SCH_ARTE().map(([k, ic, t]) => `<label><input type="radio" name="disegno" value="${k}" ${k === x.disegno ? 'checked' : ''}><span>${icon(ic)}${t}</span></label>`).join('')}</div>
        <div class="scr-em">${campo('emoji', 'Emoji grande', 8, '🎉')}</div>
        <label class="field" data-pz="a"><span></span><input class="input" name="pa" maxlength="40" value="${esc(x.pa)}" autocomplete="off"></label>
        <label class="field" data-pz="b"><span></span><input class="input" name="pb" maxlength="40" value="${esc(x.pb)}" autocomplete="off"></label>
        <div class="rq-ads" data-pz="ad">${ades.map(t => `<label><input type="radio" name="pad" value="${esc(t)}" ${t === x.pad ? 'checked' : ''}><span>${riqAdesivo(t)}</span></label>`).join('')}</div>
        <div class="rq-fo ${x.foto ? 'ha' : ''}" id="rqF" data-pz="foto"><button class="rq-fb" data-pickphoto="griq" type="button">${icon('camera')}<span>${x.foto ? 'Cambia foto' : 'Aggiungi una foto'}</span></button><button class="rq-fv" data-griqvia="1" type="button">${icon('trash')}Togli</button></div>`))}
      ${edPan('stile', edG('stella', 'Colore', edColori(x.col)) + edG('adesivo', 'Sfondo', edSfondi(x.bg, x.col), '#0b7a6e'))}
      ${edPan('effetti', edG('festa', 'Effetti', edFx(x)))}
      ${edTg('accesa', 'Schermata accesa', !x.off)}
      <input type="hidden" name="ri" value="no">
      <button class="btn-text ed-zitta" type="submit" data-schri="no">Salva senza mostrarla</button>
      <div class="ed-foot"><button class="btn btn-block" type="submit" data-schri="si">${icon('send')}Salva e mostra a tutti</button></div></form>`);
    const f = $('#sheet [data-form="glavy"]');
    schProva(f); adRiempi(); f.style.setProperty('--wh', (f.clientWidth - 12) + 'px');
    f.dataset.prima = edStato(f);
  }
  function schDaForm(f) {
    const o = Object.fromEntries(Object.keys(SCH_BASE).map(n => [n, n === 'foto' ? riqF.id : n === 'fby' ? riqF.by : n === 'el' ? riqElDaForm(f) : n === 'luci' ? f.luci.checked : f[n].value.trim()]));
    return o;
  }
  function schProva(f) {
    const o = schDaForm(f), box = $('#scrP');
    box.innerHTML = schHtml(o, true);
    if (riqSel) box.querySelector(`[data-el="${riqSel}"]`)?.classList.add('scelto');
    edMini(f, o.col); riqBarra(f, o); fillPhotos();
    // si vedono solo i campi che servono al disegno scelto
    const P = NV_PEZZI[o.disegno] || [], campo = (k, l) => {
      const el = f.querySelector(`[data-pz="${k}"]`);
      el.hidden = !l;
      if (l && l !== true) { el.querySelector('span').textContent = l[0]; el.querySelector('input').placeholder = l[1]; }
    };
    campo('a', P[2]); campo('b', o.disegno === 'adesivi' ? null : P[3]); campo('ad', o.disegno === 'adesivi'); campo('foto', o.disegno === 'foto');
  }
  function lavySalva(f) {
    const o = schDaForm(f);
    if (!o.titolo) { schTab(f, 'testi'); return f.titolo.focus(); }
    const old = lavyCfg(), { id: fid, data } = riqF;
    if (o.disegno === 'foto' && !o.foto) { schTab(f, 'disegno'); return toast('Scegli una foto', 'camera', 'info'); }
    if (o.disegno !== 'foto') o.foto = o.fby = '';
    o.v = old.v + (f.ri.value === 'si' ? 1 : 0); o.off = !f.accesa.checked;
    if (data && o.foto) toast('Salvo la foto…', 'camera', 'info');
    (data && o.foto ? setPath(`foto/${fid}`, { by: me(), at: Date.now(), scope: 'casa', data }, true) : Promise.resolve()).then(() => setPath('config/schermata', o)).then(() => { if (old.foto && old.foto !== o.foto && old.fby === me()) setPath(`foto/${old.foto}`, null, true, true).catch(() => {}); edSalvato(); closeSheet(); render(); toast(f.ri.value === 'si' && !o.off ? 'Salvata, la vedranno tutti' : 'Schermata salvata', 'check'); }).catch(() => {});
  }
  document.addEventListener('input', e => {
    const f = e.target.closest?.('[data-form="glavy"]');
    if (!f) return;
    if (e.target.dataset.elgr) riqElMetti(f, riqSel, { s: Number(e.target.value) / 100 });
    schProva(f);
  });
  document.addEventListener('click', e => {
    const t = e.target.closest?.('[data-schtab]'), r = e.target.closest?.('[data-schri]');
    if (t) return schTab(t.closest('form'), t.dataset.schtab);
    if (r) { r.closest('form').ri.value = r.dataset.schri; return; }
    const f = e.target.closest?.('[data-schnuova]')?.closest('form');
    if (!f) return;
    ['titolo', 'sotto', 'testo', 'e1', 'e2', 'e3', 'bt', 'piove', 'ver', 'pa', 'pb'].forEach(n => { f[n].value = ''; });
    f.disegno.value = 'emoji'; f.va.value = 'no'; f.fx.value = 'festa'; f.accesa.checked = true;
    schProva(f); f.titolo.focus();
  });
  function openLavySheet() {
    $('#sheet').dataset.locked = '0';
    openSheet(schHtml(lavyCfg()));
    fillPhotos();
  }
  document.addEventListener('click', e => {
    const l = e.target.closest?.('[data-lavyhop]');
    if (l && !l.closest('.calm')) l.querySelector('.lavy-box, .scr-emo').animate([{ translate: '0 0', scale: '1 1' }, { translate: '0 4px', scale: '1.1 .88' }, { translate: '0 -28px', scale: '.94 1.08' }, { translate: '0 0', scale: '1.06 .94' }, { translate: '0 0', scale: '1 1' }], { duration: 650, easing: 'ease-out' });
  });
  function maybeNews() {
    if (!me() || !ready || lim || $('#gate')?.hidden === false) return;
    // al primo ingresso (e a ogni apertura finché non è fatto) si sceglie la propria password
    if (needPass() && !passAsked && !$('#sheet').classList.contains('open')) { passAsked = true; return openPassSheet(true); }
    if (passAsked || newsOra) return;
    let lavy = false;
    const lavyNow = lavyCfg();
    try { lavy = !lavyNow.off && localStorage.getItem(LS_LAVY) !== String(lavyNow.v); } catch (e) {}
    if (!lavy && !newsAncora()) return;
    if ($('#sheet').classList.contains('open')) return;
    if (lavy) { newsOra = true; localStorage.setItem(LS_LAVY, String(lavyNow.v)); return openLavySheet(); }
    newsOra = true;
    openNewsSheet();
  }

  // back: dove porta la freccia, es. 'data-new="back"'
  const backBtn = b => b ? `<button class="x-btn" ${b} type="button" aria-label="Indietro">${icon('left')}</button>` : '';
  // gli altri fogli: [disegno, colore]. Prendono lo stesso aspetto di quelli di "Che si fa?"
  const FOGLI = { pareggia: ['swap', 'viola'], mandaconto: ['send', 'viola'], contocon: ['euro', 'viola'], fissa: ['calendario', 'viola'], comprato: ['check', 'viola'], storico: ['grafico', 'viola'], chiedi: ['chat', 'viola'], preso: ['check', 'viola'], pagabol: ['doc', 'viola'], avvisi: ['alert', 'viola'], miahome: ['casa', 'viola'],
    pw: ['lock', 'blu'], msg: ['chat', 'blu'], faccenda: ['scopa', 'blu'], conto: ['clock', 'blu'], turno: ['calendario', 'blu'], persona: ['utenti', 'blu'], infocasa: ['wifi', 'blu'], numero: ['telefono', 'blu'], nota: ['casa', 'blu'], installa: ['scarica', 'blu'], forn: ['lampadina', 'blu'], contratto: ['doc', 'blu'],
    premio: ['corona', 'rosa'], riquadro: ['stella', 'blu'], novita: ['regalo', 'rosa'], adesivo: ['adesivo', 'rosa'], pensiero: ['chat', 'blu'],
    mia: ['lock', 'mia'], sirio: ['tram', 'rosso'], giorno: ['calendario', 'rosso'] };
  const foglio = (kind, title, back = '') => newHead(kind, title, back);
  // i fogli del "+": [icona, colore]. Il colore è quello del gruppo nella schermata "Che si fa?"
  const PLUS = { manca: 'carta', super: 'cart', lav: 'bolle', evento: 'festa', voto: 'grafico', insieme: 'spugna', post: 'chat', ospiti: 'utenti', fuori: 'valigia', cambio: 'swap', guasto: 'attrezzi', avviso: 'alert', paga: 'euro', bolletta: 'doc', esci: 'logout', chiave: 'lock', uscita: 'porta', ruota: 'ruota' };
  let viaPlus = false; // aperto da "Che si fa?": la freccia torna lì
  function newHead(kind, title, back, sub = '') {
    const b = back != null ? back : viaPlus ? 'data-new="back"' : '';
    return `<div class="ps" data-kind="${kind}">${backBtn(b)}<span class="ps-ic">${icon(PLUS[kind] || FOGLI[kind][0])}</span><div class="ps-t"><h2 id="sheetTitle">${title}</h2>${sub ? `<small>${sub}</small>` : ''}</div><button class="x-btn" data-close type="button" aria-label="Chiudi">${icon('x')}</button></div>`;
  }
  function openNewSheet() {
    $('#sheet').dataset.locked = '0';
    const n = openMisses().length;
    const todo = tasksOn(todayUtc()).filter(x => x.who === me() && !state.done[x.id]);
    const myLav = lavatrici().find(p => p.author === me()), atShop = liveSuper().some(p => p.author === me());
    viaPlus = true;
    const lav = myLav || lavatrici()[0], end = lav && Date.now() >= lav.fine;
    const rotti = guaList().length, sapere = avvList().length;
    const fuori = IDS.filter(p => isAway(p, todayUtc()));
    const tile = (k, col, attr, t, sub, live, cls = '') => `<button class="pl pg-${col} ${cls}" data-pk="${k}" ${attr} type="button" ${sub ? `aria-label="${t}, ${sub}"` : ''}><span class="pl-ic">${icon(PLUS[k])}${live ? '<i></i>' : ''}</span><b>${t}</b>${sub && cls ? `<small>${sub}</small>` : ''}</button>`;
    const big = (...a) => tile(...a, 'pl-big');
    openSheet(`<div class="new-head"><h2 id="sheetTitle">Che si fa, ${nick(me())}?</h2><button class="x-btn" data-close type="button" aria-label="Chiudi">${icon('x')}</button></div>
      ${todo[0] ? `<button class="pl-done" data-done="${todo[0].id}" type="button"><span class="pl-ic">${icon(KINDS[todo[0].kind].icon)}</span><span><small>Oggi tocca a te</small><b>${KINDS[todo[0].kind].label}</b></span><em>${icon('check')}Fatto</em></button>` : ''}
      <section class="pl-g pl-top"><div>${[
        big('manca', 'purple', 'data-new="manca"', 'Manca qualcosa', n ? `${n} in lista` : 'La lista è vuota', 0),
        big('lav', 'purple', 'data-lav="open"', 'Lavatrice', !lav ? 'Libera' : end ? 'Da stendere' : `Fino alle ${hm(lav.fine)}`, lav),
        big('super', 'purple', 'data-super="1"', 'Sono al super', atShop ? 'Lo sanno già' : 'Avvisa gli altri', atShop),
        big('fuori', 'blue', 'data-menu="away"', 'Fuori casa', !fuori.length ? 'Tutti a casa' : fuori.length === 1 ? `${fuori[0] === me() ? 'Sei' : `${esc(nick(fuori[0]))} è`} fuori` : `${fuori.length} sono fuori`, 0)].join('')}</div></section>
      <section class="pl-g"><h3>Dillo a tutti</h3><div>${[
        tile('post', 'blue', 'data-new="post"', 'Scrivi'),
        tile('guasto', 'teal', 'data-guasto="1"', 'Si è rotto', rotti ? `${rotti} da aggiustare` : '', rotti),
        tile('avviso', 'teal', 'data-avviso="1"', 'Avviso', sapere ? `${sapere} in Home` : '', sapere),
        tile('evento', 'orange', 'data-new="evento"', 'Organizza'),
        tile('voto', 'orange', 'data-poll="1"', 'Sondaggio'),
        tile('ospiti', 'blue', 'data-ospiti="1"', 'Ho ospiti')].join('')}</div></section>
      <button class="pl pl-ruo" data-pk="ruota" data-ruota="1" type="button"><span class="pl-ic">${icon('ruota')}</span><span><b>Decidi tu</b><small>Gira la ruota: chi ordina, chi paga, chi lava</small></span></button>`);
  }
  // ---------- Decidi tu: una ruota con chi vuoi tu, coinquilini e amici ----------
  const RUO_Q = ['Chi ordina la pizza?', 'Chi paga e poi riscuote?', 'Chi lava i piatti?', 'Chi butta la spazzatura?', 'Chi va a fare la spesa?', 'Chi sceglie il film?'];
  const RUO_COL = [['#d6247a', '#fff'], ['#0b71aa', '#fff'], ['#ffd21f', '#2f2400'], ['#c4390c', '#fff'], ['#0c7a6d', '#fff'], ['#1b2030', '#fff']], LS_AMICI = 'casaDemk.amici', RUO_MAX = 10;
  let ruo = null; // { q, no: chi non gioca, amici, g: gradi della ruota, gira, chi }
  const ruoAmici = () => { try { return JSON.parse(localStorage.getItem(LS_AMICI) || '[]').filter(x => typeof x === 'string').slice(0, 8); } catch (e) { return []; } };
  // chi gioca: [chiave, nome, colore, colore del testo]
  function ruoChi() {
    return [...IDS.map(p => { const e = document.body.appendChild(Object.assign(document.createElement('i'), { className: `p-${p}`, hidden: true })), c = getComputedStyle(e), o = [p, nick(p), c.getPropertyValue('--p').trim() || '#5b6478', c.getPropertyValue('--on').trim() || '#fff']; e.remove(); return o; }),
      ...ruo.amici.map((n, i) => ['a:' + n, n, ...RUO_COL[i % RUO_COL.length]])];
  }
  const ruoDentro = () => ruoChi().filter(x => !ruo.no.has(x[0])).slice(0, RUO_MAX);
  const ruoP = (g, d) => { const a = (g - 90) * Math.PI / 180; return `${(Math.cos(a) * d).toFixed(2)} ${(Math.sin(a) * d).toFixed(2)}`; };
  // il bordo con le lampadine sta fermo, gli spicchi girano
  const RUO_BORDO = `<circle r="109" fill="none" stroke="#6d0f3b" stroke-width="18"/><circle r="117" fill="none" stroke="#fff" stroke-width="5"/>${Array.from({ length: 24 }, (_, i) => `<circle class="ruo-l${i % 2}" r="3.6" transform="translate(${ruoP(i * 15 + 7.5, 108.5)})"/>`).join('')}`;
  function ruoSvg(l) {
    const n = l.length, P = ruoP, vinto = !ruo.gira && ruo.chi;
    const spicchio = ([id, nome, c, on], i) => {
      const a = i * 360 / n, b = (i + 1) * 360 / n, m = (a + b) / 2, max = n === 6 ? 7 : 9, corto = nome.length > max ? nome.slice(0, max - 1) + '…' : nome;
      const dentro = n > 6
        ? `<text transform="rotate(${m - 90}) translate(90 0)" text-anchor="end" dominant-baseline="central" fill="${on}" font-size="12">${esc(corto)}</text>`
        : `<g transform="rotate(${m}) translate(0 -${n > 4 ? 78 : 72})"><rect x="-15" y="-12" width="30" height="30" rx="9" fill="rgba(0,0,0,.24)"/><rect x="-15" y="-15" width="30" height="30" rx="9" fill="#fff"/><text text-anchor="middle" dominant-baseline="central" y="1" fill="#1b2030" font-size="21">${esc([...nome][0].toUpperCase())}</text><text class="ruo-n" text-anchor="middle" y="${n > 4 ? 31 : 34}" fill="${on}" font-size="${n > 5 ? 11.5 : n > 4 ? 13 : 16}">${esc(corto)}</text></g>`;
      return `<g class="${!vinto ? '' : ruo.chi === id ? 'vinto' : 'perso'}">${n === 1 ? `<circle r="100" fill="${c}"/>` : `<path d="M0 0L${P(a, 100)}A100 100 0 ${b - a > 180 ? 1 : 0} 1 ${P(b, 100)}Z" fill="${c}"/>`}${dentro}</g>`;
    };
    // chi ha vinto si disegna per ultimo: quando si allarga sta sopra gli altri
    const ordine = l.map((x, i) => [x, i]).sort((x, y) => (x[0][0] === vinto) - (y[0][0] === vinto));
    return ordine.map(([x, i]) => spicchio(x, i)).join('') + (n > 1 ? l.map((_, i) => `<circle r="3" fill="#fff" transform="translate(${P(i * 360 / n, 96)})"/>`).join('') : '');
  }
  function ruoRidisegna() {
    const box = $('#ruo');
    if (!box) return;
    const tutti = ruoChi(), l = ruoDentro(), vince = ruo.chi && tutti.find(x => x[0] === ruo.chi);
    box.querySelector('.ruo-g').innerHTML = ruoSvg(l);
    box.querySelector('.ruo-p').innerHTML = tutti.map(([k, n, c, on]) => `<button class="${ruo.no.has(k) ? '' : 'on'}" data-ruochi="${esc(k)}" type="button" aria-pressed="${!ruo.no.has(k)}" style="--c:${c};--o:${on}"><i>${esc([...n][0].toUpperCase())}</i><span>${esc(n)}</span></button>`).join('') + `<button class="ruo-piu" data-ruopiu="1" type="button"><i>${icon('plus')}</i><span>Amico</span></button>`;
    box.querySelectorAll('[data-ruoq]').forEach(b => b.classList.toggle('on', b.dataset.ruoq === ruo.q));
    const e = box.querySelector('.ruo-e'), nome = vince ? (vince[0] === me() ? 'Tocca a te!' : `Tocca a ${esc(vince[1])}!`) : '';
    e.innerHTML = ruo.gira ? '<small>Vediamo…</small>' : vince ? `<div class="ruo-v" style="--c:${vince[2]};--o:${vince[3]}"><i>${esc([...vince[1]][0].toUpperCase())}</i><b>${nome}</b></div>` : `<small>${l.length < 2 ? 'Servono almeno due persone' : 'Tocca la ruota per farla girare'}</small>`;
    const w = box.querySelector('.ruo-w');
    w.classList.toggle('gira', ruo.gira); w.classList.toggle('ferma', !ruo.gira && l.length < 2); w.classList.toggle('esce', !!vince && !ruo.gira);
    box.querySelector('.ruo-quanti').textContent = `${l.length} in gioco`;
    const v = box.querySelector('.mk-go'); v.disabled = ruo.gira || l.length < 2; v.lastElementChild.textContent = vince ? 'Gira ancora' : 'Gira la ruota';
    box.querySelector('.ruo-d').hidden = !vince || ruo.gira;
  }
  function openRuota(back) {
    ruo = { q: RUO_Q[0], no: new Set(IDS.filter(p => isAway(p, todayUtc()))), amici: ruoAmici(), g: 0, gira: false, chi: '' };
    ruo.amici.forEach(n => ruo.no.add('a:' + n)); // gli amici dell'altra volta si toccano solo se ci sono
    openSheet(`${newHead('ruota', 'Decidi tu', back)}<div id="ruo">
      <div class="ruo-q">${RUO_Q.map(q => `<button data-ruoq="${q}" type="button">${q}</button>`).join('')}</div>
      <div class="ruo-box">
        <form class="ruo-dom" data-form="ruoq"><input name="q" maxlength="60" value="${esc(ruo.q)}" autocomplete="off" enterkeyhint="done" aria-label="Cosa bisogna decidere">${icon('matita')}</form>
        <div class="ruo-w"><i class="ruo-t"></i><svg viewBox="-120 -120 240 240" aria-hidden="true">${RUO_BORDO}<g class="ruo-g"></g></svg><button class="ruo-c" data-ruovai="1" type="button" tabindex="-1" aria-hidden="true"><span>Gira</span></button></div>
        <div class="ruo-e" role="status"></div>
      </div>
      <p class="sp-kick">Chi gioca <span class="ruo-quanti"></span></p>
      <div class="ruo-p" role="group" aria-label="Chi gioca"></div>
      <form class="ruo-f ruo-a" data-form="ruoa" hidden><input name="n" maxlength="14" autocomplete="off" enterkeyhint="done" placeholder="Come si chiama?" aria-label="Aggiungi un amico"><button type="submit" aria-label="Aggiungi">${icon('plus')}</button></form>
      <div class="ruo-b"><button class="ruo-d" data-ruodillo="1" type="button" hidden>${icon('chat')}Scrivilo a tutti</button><button class="mk-go" data-ruovai="1" type="button">${icon('ruota')}<span>Gira la ruota</span></button></div>
    </div>`);
    ruoRidisegna();
  }
  function ruoGira() {
    const l = ruoDentro(), n = l.length;
    if (!ruo || ruo.gira || n < 2) return;
    document.activeElement?.blur?.();
    const caso = crypto.getRandomValues(new Uint32Array(2)), i = caso[0] % n, fetta = 360 / n, io = ruo;
    const fine = -(i + .5) * fetta + (caso[1] / 2 ** 32 - .5) * fetta * .76, da = ruo.g, a = da + 1800 + (((fine - da) % 360) + 360) % 360;
    ruo.g = a; ruo.gira = true; ruo.chi = l[i][0];
    ruoRidisegna();
    const g = $('#ruo .ruo-g'), w = $('#ruo .ruo-w'), arriva = () => {
      if (ruo !== io) return;
      ruo.gira = false; g.style.transform = `rotate(${a % 360}deg)`; ruoRidisegna();
      if (navigator.vibrate && !calm()) navigator.vibrate([20, 60, 40]);
      if (innerHeight < 760) $('#ruo .ruo-box').scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' }); // sui telefoni bassi il nome finirebbe sotto i tasti
      if (!moto()) return;
      // prima esce lo spicchio, poi arriva il nome, poi i coriandoli
      $('#ruo .vinto')?.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.1)', offset: .5 }, { transform: 'scale(1.05)' }], { duration: 320, easing: 'ease-out' });
      $('#ruo .ruo-v')?.animate([{ transform: 'translateY(-26px) scale(.5)', opacity: 0 }, { transform: 'translateY(3px) scale(1.06)', opacity: 1, offset: .65 }, { transform: 'none', opacity: 1 }], { duration: 340, delay: 140, easing: 'ease-out', fill: 'backwards' });
      setTimeout(() => ruo === io && w.isConnected && coriandoli($('#ruo .ruo-v') || w, 24, [l[i][2], '#ffd21f', '#fff', l[i][2]]), 260);
    };
    w.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
    if (!moto()) return arriva();
    // prende la rincorsa, gira, passa di poco il punto e torna indietro
    const DUR = 3900, giro = x => ({ transform: `rotate(${x}deg)` }), oltre = Math.min(3, fetta * .09);
    g.animate([{ ...giro(da), easing: 'ease-out' }, { ...giro(da - 16), offset: .07, easing: 'cubic-bezier(.22, .55, .12, 1)' }, { ...giro(a + oltre), offset: .93, easing: 'ease-in-out' }, giro(a)], { duration: DUR }).onfinish = arriva;
    // la linguetta la spostano i pioli: tanto quando va veloce, un colpetto quando sta per fermarsi
    const t = $('#ruo .ruo-t'); let ult = null, prima = null, ora0 = 0;
    const batti = ora => {
      if (ruo !== io || !ruo.gira || !t.isConnected) return;
      const m = getComputedStyle(g).transform.match(/matrix\(([^,]+), ([^,]+)/), x = m ? (Math.atan2(m[2], m[1]) * 180 / Math.PI + 360) % 360 : 0, k = Math.floor(x / fetta);
      const v = prima === null ? 0 : ((x - prima + 540) % 360 - 180) / Math.max(1, ora - ora0); // gradi al millisecondo
      if (ult !== null && k !== ult && Math.abs(v) < 1.2) t.animate([{ transform: `rotate(${v < 0 ? 10 : -Math.min(26, 12 + v * 40)}deg)` }, { transform: 'none' }], { duration: 170, easing: 'ease-out' });
      t.classList.toggle('trema', Math.abs(v) >= 1.2);
      ult = k; prima = x; ora0 = ora;
      requestAnimationFrame(batti);
    };
    requestAnimationFrame(batti);
  }
  // Scrivi alla casa: un foglio vero, con qualche idea pronta
  // "Pizza o sushi?" → domanda + opzioni
  function pollFrom(text) {
    const q = String(text || '').trim();
    const parts = q.replace(/\?+\s*$/, '').split(/\s+o\s+|\s*,\s*/i).map(x => x.trim()).filter(Boolean);
    const ok = parts.length >= 2 && parts.length <= 4 && parts.every(x => x.length <= 30);
    return [q, ok ? parts.map(cap) : []];
  }
  function openPostSheet(prefill = '', back) {
    $('#sheet').dataset.locked = '0';
    openSheet(`${newHead('post', 'Scrivi a tutti', back)}<form class="sheet-form" data-form="post">
          <textarea class="textarea" name="text" maxlength="500" rows="4" placeholder="Scrivi qui… usa @ per chiamare qualcuno" aria-label="Messaggio per la casa">${esc(prefill)}</textarea>
          <div class="smart" data-smart></div>
          <button class="lv-step mk-bar mk-scrivi" data-pickphoto="casa" type="button"><span>Aggiungi una foto</span><i class="lv-go">${icon('camera')}Foto</i></button>
          <button class="lv-step mk-bar mk-scrivi" data-poll="1" type="button"><span>Fai scegliere gli altri</span><i class="lv-go">${icon('grafico')}Sondaggio</i></button>
          <button class="mk-go" type="submit">${icon('send')}<span>Scrivi a tutti</span></button>
          <p class="field-help" data-lung hidden><span data-count>${prefill.length}</span>/500</p>
        </form>`);
    setTimeout(() => { const f = $('#sheet textarea'); if (f && !f.value) f.focus(); else updateSmart($('#sheet textarea')); }, 350);
  }
  // ---------- menzioni e suggerimenti mentre scrivi ----------
  // "@Nome": vale il soprannome, il nome vero o l'id di chi abita in casa
  const nameKeys = () => Object.fromEntries(Object.entries(PEOPLE).flatMap(([id, v]) => [[id, id], [String(v.nick || '').toLowerCase(), id], ...(v.real ? [[v.real.toLowerCase(), id]] : [])]).filter(([k]) => /^[\wà-ù]+$/i.test(k)));
  const nameRe = () => new RegExp(`@(${Object.keys(nameKeys()).sort((a, b) => b.length - a.length).join('|') || 'zzz'})\\b`, 'gi');
  const idOfName = n => nameKeys()[n.toLowerCase()] || null;
  const mentionsIn = t => [...new Set([...String(t || '').matchAll(nameRe())].map(m => idOfName(m[1])).filter(Boolean))];
  const conNomi = t => esc(t).replace(nameRe(), (m, n) => `<b class="mention ${idOfName(n) === me() ? 'is-me' : ''}">@${nick(idOfName(n))}</b>`);
  // gli indirizzi scritti nei messaggi si toccano
  function richText(t) {
    const x = String(t ?? '');
    let o = '', i = 0;
    for (const m of x.matchAll(/(?:https?:\/\/|\bwww\.)[^\s<>"']+/gi)) {
      let u = m[0].replace(/[.,;:!?»]+$/, '');
      if (/\)$/.test(u) && !u.includes('(')) u = u.replace(/\)+[.,;:!?]*$/, '');
      const v = u.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
      if (!/[a-z0-9]\.[a-z]{2}/i.test(v)) continue;
      o += `${conNomi(x.slice(i, m.index))}<a class="lnk" href="${esc(/^http/i.test(u) ? u : 'https://' + u)}" target="_blank" rel="noopener noreferrer">${esc(v.length > 38 ? v.slice(0, 37) + '…' : v)}</a>`;
      i = m.index + u.length;
    }
    return o + conNomi(x.slice(i));
  }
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
  const openSwapSheet = pre => mkOpen('cambio', pre || '');

  function openMissSheet(back) {
    $('#sheet').dataset.locked = '0';
    openSheet(`${newHead('manca', 'Manca qualcosa', back)}
      ${quickGrid()}
      ${shKick('Un\'altra cosa')}
      <form class="lv-step mk-bar" data-form="miss"><input class="mk-in" name="item" maxlength="40" placeholder="Es. Aceto" aria-label="Cosa manca" autocomplete="off"><button class="lv-go" type="submit">${icon('plus')}Aggiungi</button></form>
      <button class="lv-step mk-bar mk-scrivi" data-spadd="preso" type="button"><span>L'hai già comprato?</span><i class="lv-go">${icon('euro')}Metti il prezzo</i></button>`);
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
  // in cima alla Home è intero; appena si scorre restano l'icona e tra quanto passa
  function updateSirio() {
    const n = !!me() && screen === 'oggi' && !lim && mio('sirio') ? sirioNext('emi') : null; // durante l'ingresso lo nasconde il CSS (gate-open)
    sirioEl.hidden = !n;
    document.body.classList.toggle('has-sirio', !!n);
    if (!n) return;
    const soon = n.k === 0 && n.wait <= 3;
    const sig = `${n.t}|${n.k}|${sirioWait(n)}`;
    if (sig === sirioSig) return;
    const changed = sirioSig && sirioSig.split('|')[0] !== n.t;
    sirioSig = sig;
    sirioEl.classList.toggle('soon', soon);
    sirioEl.setAttribute('aria-label', `Sirio verso Emiciclo ${sirioWhen(n)}${sirioWait(n) ? ', ' + sirioWait(n) : ''}. Tocca per tutti gli orari`);
const w = n.k !== 0 ? '' : n.wait <= 0 ? 'Adesso' : cap(sirioWait(n).replace('tra ', ''));
    sirioEl.innerHTML = `<span class="sr-ic">${icon('tram')}</span><span class="sr-txt"><b>${w || cap(sirioWhen(n)).replace(' alle', '')}</b><small>${w ? `Sirio alle ${n.t}${n.after ? '' : ', è l\'ultimo'}` : 'Prossimo Sirio'}</small></span>`;
    if (changed && !calm()) { sirioEl.classList.remove('flip'); void sirioEl.offsetWidth; sirioEl.classList.add('flip'); }
  }
  setInterval(() => { if (!document.hidden) updateSirio(); }, 15000);
  window.addEventListener('resize', () => { sirioSig = ''; updateSirio(); });
  // il foglio: prima l'orario e quanto manca, poi dove vai e da dove parti, sotto gli orari che restano
  function sirioDati(dir, st, tutti) {
    const now = new Date(), nowM = now.getHours() * 60 + now.getMinutes(), n = sirioNext(dir, st, now), svc = sirioDay(now);
    if (!n) return { hero: '<div class="sr-hero"><div class="sr-h1"><b>Nessuna corsa</b><span>Nei prossimi giorni il Sirio non passa</span></div></div>', lista: '' };
    const oggi = n.k === 0, giorno = sirioDay(n.date), corse = sirioTimes(dir, st).filter(x => inBands(giorno, sMin(x.t)));
    const passata = x => oggi && sMin(x.t) < nowM, poi = corse.filter(x => sMin(x.t) > sMin(n.t)).slice(0, 2).map(x => x.t);
    const attesa = !oggi ? (n.k === 1 ? 'Domani' : cap(GIORNI[n.day])) : n.wait <= 0 ? 'Adesso' : cap(sirioWait(n).replace('tra ', ''));
    const perche = oggi ? '' : svc.off ? (svc.sp ? `Oggi non passa${svc.why !== 'non passa' ? `: ${svc.why}` : ''}` : svc.why) : 'Per oggi le corse sono finite';
    const ore = {};
    corse.filter(x => tutti || !passata(x)).forEach(x => { const h = x.t.split(':')[0]; (ore[h] = ore[h] || []).push(x); });
    const via = corse.filter(passata).length;
    return {
      hero: `<div class="sr-hero">
        <div class="sr-h1"><small>Da ${SIRIO_ST[st][0]} verso ${SIRIO_DIR[dir][0]}</small><b>${n.t}</b><span>${!oggi ? attesa : n.wait <= 0 ? 'Sta passando adesso' : sirioWait(n)}${n.note ? `, ${n.note}` : ''}</span></div>
        <span class="sr-hero-ic">${icon('tram')}</span>
        ${perche ? `<p>${esc(perche)}</p>` : poi.length ? `<p>Poi ${poi.map(t => `<i>${t}</i>`).join('')}</p>` : '<p>È l\'ultimo di oggi</p>'}
      </div>${!svc.off && svc.bands ? `<p class="sr-warn">${icon('alert')}Oggi passa solo ${bandsTxt(svc)}${svc.nota ? `: ${esc(svc.nota)}` : ''}</p>` : ''}`,
      lista: `<div class="sr-cap"><p class="sp-kick sr-kick">${oggi ? tutti ? 'Tutti gli orari di oggi' : 'Ancora oggi' : n.k === 1 ? 'Domani' : cap(GIORNI[n.day])}</p>${via ? `<button class="sr-past" data-sirio="${dir}" data-st="${st}" data-past="${tutti ? '' : 1}" type="button">${tutti ? 'Nascondi i passati' : 'Vedi i passati'}</button>` : ''}</div>
        <div class="sr-list">${Object.entries(ore).map(([h, ts]) => `<div class="sr-row"><span class="sr-h">${h}</span>${ts.map(x => `<span class="sr-t ${passata(x) ? 'past' : ''} ${oggi && x.t === n.t ? 'next' : ''}">${x.t}${x.note ? '<i>*</i>' : ''}</span>`).join('')}</div>`).join('')}</div>
        <p class="sr-foot">Non passa la domenica e nei giorni di festa.${corse.some(x => x.note) ? ' * Arriva solo alla Stazione FS.' : ''} Orari ARST di dicembre 2026.</p>`
    };
  }
  let srVista = null;
  // il numero grande gira come un contatore: il vecchio esce in alto, il nuovo entra da sotto
  function srGira(b, prima) {
    if (!b || b.textContent === prima) return;
    const v = document.createElement('i'), k = { duration: 420, easing: MOTO, fill: 'both' };
    v.textContent = prima; v.setAttribute('aria-hidden', 'true');
    const n = document.createElement('i'); n.textContent = b.textContent;
    b.replaceChildren(n, v);
    v.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(-100%)', opacity: 0 }], k);
    n.animate([{ transform: 'translateY(100%)', opacity: 0 }, { transform: 'none', opacity: 1 }], k);
    setTimeout(() => v.remove(), 420);
  }
  // il tram arriva dal lato giusto e frena
  function srArriva(dir, dopo = 0) {
    const x = dir === 'emi' ? -1 : 1, h = $('#srHero');
    h.querySelector('.sr-hero-ic .ic')?.animate([{ transform: `translateX(${x * 62}px)` }, { transform: `translateX(${x * -4}px) skewX(${x * 7}deg)`, offset: .7 }, { transform: 'none' }], { duration: 760, delay: dopo, easing: 'cubic-bezier(.2, .8, .3, 1)', fill: 'backwards' });
    h.querySelectorAll('.sr-hero p i').forEach((c, i) => c.animate([{ opacity: 0, transform: 'scale(.7)' }, { opacity: 1, transform: 'scale(1.06)', offset: .65 }, { transform: 'none' }], { duration: 340, delay: dopo + 140 + i * 70, easing: 'ease-out', fill: 'backwards' }));
  }
  // come: 'giro' ha cambiato direzione · 'ferma' ha cambiato fermata · 'lista' mostra o nasconde i passati · '' passa il tempo
  function srAggiorna(come) {
    const [dir, st, tutti] = srVista, d = sirioDati(dir, st, tutti), h = $('#srHero'), l = $('#srLista'), prima = h.querySelector('b').textContent;
    const top0 = come && moto() ? sheetTop() : null, nuovaLista = l._era !== d.lista;
    if (h._era !== d.hero) {
      h._era = d.hero; h.innerHTML = d.hero;
      if (moto()) { srGira(h.querySelector('b'), prima); if (come === 'giro' || come === 'ferma') srArriva(dir); }
    }
    if (nuovaLista) { l._era = d.lista; l.innerHTML = d.lista; if (come && moto()) entra([...l.querySelectorAll('.sr-row')].slice(0, 12), 20); }
    if (top0 !== null) scivola(top0);
  }
  function openSirioSheet(dir = 'emi', st = 'ann', tutti = false) {
    $('#sheet').dataset.locked = '0';
    if (dir === st) dir = dir === 'emi' ? 'smp' : 'emi'; // dal capolinea si parte solo dall'altra parte
    const solo = st === 'emi' || st === 'smp', era = $('#sheet.open #srHero') && srVista;
    srVista = [dir, st, tutti];
    const segna = () => {
      const s = $('#srDove'), seg = s.querySelector('.seg'); seg.dataset.d = dir; s.classList.toggle('no', solo); s.inert = solo;
      seg.querySelectorAll('.seg-b').forEach(b => { b.dataset.st = st; b.classList.toggle('on', b.dataset.sirio === dir); b.setAttribute('aria-selected', b.dataset.sirio === dir); });
      const row = $('#sheet .sr-stops');
      row.querySelectorAll('.sr-stop').forEach(b => { b.dataset.sirio = dir; b.classList.toggle('on', b.dataset.st === st); b.setAttribute('aria-pressed', b.dataset.st === st); });
      const on = row.querySelector('.on');
      row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: era && !calm() ? 'smooth' : 'auto' });
    };
    if (era) { segna(); srAggiorna(era[1] !== st ? 'ferma' : era[0] !== dir ? 'giro' : 'lista'); return; }
    const d = sirioDati(dir, st, tutti);
    openSheet(`${foglio('sirio', 'Sirio')}
      <div id="srHero">${d.hero}</div>
      <div id="srDove"><div><p class="sp-kick sr-kick">Dove vai?</p>
      <div class="seg" role="tablist">${Object.entries(SIRIO_DIR).map(([k, [short]]) => `<button class="seg-b" data-sirio="${k}" type="button" role="tab">${icon(k === 'emi' ? 'right' : 'left')}${short}</button>`).join('')}</div></div></div>
      <p class="sp-kick sr-kick">Da dove parti?</p>
      <div class="sr-stops">${Object.entries(SIRIO_ST).map(([k, [, short]]) => `<button class="sr-stop" data-st="${k}" type="button">${k === 'ann' ? icon('casa') : ''}${short}</button>`).join('')}</div>
      <div id="srLista">${d.lista}</div>`);
    $('#srHero')._era = d.hero; $('#srLista')._era = d.lista;
    segna();
    if (moto()) srArriva(dir, 260);
  }
  // a foglio aperto i minuti scendono da soli
  setInterval(() => { if (!document.hidden && $('#sheet.open #srHero')) srAggiorna(''); }, 5000);
  // giorni speciali (scioperi, feste con corse ridotte, domeniche con servizio): li scrive il gestore
  function openSirioDaySheet(ymd) {
    const v = sirioSpecials()[ymd] || {}, isNew = !sirioSpecials()[ymd];
    $('#sheet').dataset.locked = '0';
    openSheet(`${foglio('giorno', isNew ? 'Giorno speciale' : 'Modifica giorno')}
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
  // doppio tocco: mentre un foglio si sta chiudendo il secondo tocco non conta (se no la spesa si segna due volte)
  ['click', 'submit'].forEach(ev => window.addEventListener(ev, e => {
    const sh = $('#sheet');
    if (!sh.hidden && !sh.classList.contains('open') && sh.contains(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true));
  // finché non ci sono i dati: quello che si scrive resta nel campo e niente si salva a metà
  const hold = e => { e.preventDefault(); e.stopImmediatePropagation(); waitToast(); };
  document.addEventListener('submit', e => { if ((!ready || lim) && !['login', 'pass'].includes(e.target.dataset.form)) hold(e); }, true);
  // senza rete si può solo guardare: turni, Sirio, info casa, tema
  const LIM_OK = '.cf button, [data-go], [data-week], [data-sel], [data-tgrid], [data-sirio], [data-close], #meChip, #indietro, [data-icopy], [data-wfshow], [data-wfqr], [data-netretry], .lb-x, [data-menu="theme"], [data-menu="calm"], [data-menu="info"], [data-menu="news"], [data-nvnext], [data-nvprev], [data-nvno]';
  document.addEventListener('click', e => { const b = lim && e.target.closest('button'); if (b && !b.closest('#gate') && !b.matches(LIM_OK)) hold(e); }, true);
  document.addEventListener('click', e => { if (!ready && !lim && e.target.closest('#plusBtn, [data-new], [data-pickphoto], [data-super], [data-plus], [data-insieme], [data-guasto], [data-lav], [data-poll], [data-smartmiss], [data-menu="away"], [data-menu="gestione"]')) hold(e); }, true);
  document.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) { if (e.target.id === 'backdrop') closeSheet(); return; }
    const d = b.dataset;

    if (d.avvx) return avvVia();
    if (d.avvapri) return avvApri();
    if (d.undo) { const fn = undoFn; undoFn = null; $('#toast').classList.remove('show'); if (fn) fn(); return; }
    if (d.netretry) return retryNet(b);
    if (lim && (d.done || d.nudge || d.rsvp)) return waitToast();
    if (d.go) {
      if (d.post) return vaiPost(d.post, !!d.risp);
      if (d.blgo) { billOpen = d.blgo; coOpen.add('bollette'); } // dalla Home: la bolletta scaduta si trova già aperta
      go(d.go, d.day ? Number(d.day) : undefined);
      if (d.blgo) document.getElementById('bollette')?.scrollIntoView({ block: 'center' });
      return;
    }
    if (d.sirio) return openSirioSheet(d.sirio, d.st, !!d.past);
    if (d.gsir) { if (isManager(me())) openSirioDaySheet(d.gsir); return; }
    if (d.gsirdel) {
      if (!isManager(me())) return;
      const old = copyOf(sirioSpecials()[d.gsirdel] || null), p = `config/sirio/${d.gsirdel}`;
      closeSheet(); setPath(p, null).then(() => toast('Giorno tolto', 'trash', 'ok', putBack(p, old))).catch(() => {});
      return;
    }
    if (d.htop) return void setPath(`prefs/${me()}/home/top`, d.htop).then(() => { render(); refreshSheet(); }).catch(() => {});
    if (d.hno) return void setPath(`prefs/${me()}/home/no/${d.hno}`, mio(d.hno) ? true : null).then(() => { render(); refreshSheet(); updateSirio(); }).catch(() => {});
    if (d.storico) return openStorico(d.storico);
    if (d.contocon) return openContoCon(d.contocon);
    if (d.pareggia) return openPareggia([d.pareggia]);
    if (d.parichiedi) {
      const l = d.parichiedi.split(',').filter(p => contoCon(p).si && !contoCon(p).rich);
      closeSheet();
      if (!l.length) return toast('Il conto è appena cambiato, riguardalo', 'euro', 'info');
      // tra: solo io, così anche chi ha l'app vecchia non lo conta come una spesa
      return void Promise.all(l.map(p => { const v = Math.round(contoCon(p).v), pid = uid(); return setPath(`pays/${pid}`, { type: 'pari', by: me(), from: me(), to: p, tra: [me()], amount: Math.min(500000, Math.abs(v)), netto: v, at: Date.now(), attesa: true }).then(() => pid); }))
        .then(ids => { render(); toast(`Chiesto a ${listNames(l)}`, 'send', 'ok', () => Promise.all(ids.map(pid => setPath(`pays/${pid}`, null))).then(() => toast('Richiesta tolta', 'trash')).catch(() => {})); }).catch(() => {});
    }
    if (d.pariok || d.parino) {
      const pid = d.pariok || d.parino, x = (state.pays || {})[pid];
      if (!x || x.type !== 'pari' || x.ok) { refreshSheet(); return toast('Questa richiesta non c\'è più', 'alert'); }
      const p = x.from === me() ? x.to : x.from;
      if (d.parino) return void setPath(`pays/${pid}`, null).then(() => { refreshSheet(); toast(x.from === me() ? 'Richiesta tolta' : 'Ok, resta tutto com\'era', 'x'); }).catch(() => {});
      return void setPath(`pays/${pid}/ok`, Date.now()).then(() => { refreshSheet(); colpo(null, 'Affare fatto!', 'swap', 26, SOLDI); toast(resta(contoCon(p).v, nick(p)), 'swap', 'ok', () => setPath(`pays/${pid}/ok`, null).then(() => refreshSheet()).catch(() => {})); }).catch(() => {});
    }
    if (d.quosi || d.quono) {
      const x = fisse().find(y => y.id === (d.quosi || d.quono)), q = x && fisQuote(x);
      if (!q || !q.io || q.mio === !!d.quosi) return render();
      const via = () => setPath(`pays/${q.k}`, null).then(() => { render(); toast('Segnato come da pagare', 'clock'); }).catch(() => {});
      if (d.quono) return void via();
      return void setPath(`pays/${q.k}`, { type: 'quota', by: me(), tra: [me()], amount: Math.max(1, Math.round(quotaDi(x, me()))), what: x.nome, at: Date.now() }, false, true).then(() => { render(); colpo(null, 'Pagato!', 'euro', 24, SOLDI); toast(`${x.nome} di ${q.mese}: pagato`, 'check', 'ok', via); }).catch(() => {});
    }
    if (d.fissa) return openFissaSheet(d.fissa);
    if (d.fissan !== undefined) return openFissaSheet('new', d.fissan);
    if (d.fissadel) {
      if (!isManager(me())) return;
      const path = `config/fisse/${d.fissadel}`, old = copyOf(((state.config || {}).fisse || {})[d.fissadel] || null);
      closeSheet(); setPath(path, null).then(() => { render(); toast(old && old.ognuno ? 'Tolta' : 'Tolta: quelle già segnate restano', 'trash', 'ok', putBack(path, old)); }).catch(() => {});
      return;
    }
    if (d.ricdeb) {
      const p = d.ricdeb, v = Math.round(balances()[p] || 0);
      if (v < 1 || soldiNudge(me(), p)) return refreshSheet();
      return void setPath(`nudges/soldi_${me()}_${p}_${uid()}`, { by: me(), to: p, soldi: v, at: Date.now() }).then(() => { refreshSheet(); toast(`Promemoria mandato a ${nick(p)}`, 'alert', 'ok'); }).catch(() => {});
    }
    if (d.stwho) { if (document.activeElement?.id === 'stQ') document.activeElement.blur(); const x = $('#sheet .st-tabs')?.scrollLeft || 0; stWho = d.stwho === '*' ? '' : d.stwho; refreshSheet(); const n = $('#sheet .st-tabs'); if (n) { n.scrollLeft = x; n.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } return; }
    if (d.stopen) { stOpen.add(d.stopen); return refreshSheet(); }
    if (d.evopen) return openEvSheet(d.evopen);
    if (d.insieme) return openInsSheet();
    if (d.guasto) return mkOpen('guasto');
    if (d.avviso) return mkOpen('avviso');
    if (d.saptutti) { sapTutti = true; return render(); }
    if (d.passato) {
      const id = d.passato, q = state.posts[id];
      if (!q || q.solvedBy) return;
      if (ready && !lim) butta(b);
      setPath(`posts/${id}/solvedBy`, me()).then(() => setPath(`posts/${id}/solvedAt`, Date.now()))
        .then(() => toast('Tolto dalla Home di tutti', 'check', 'ok', () => setPath(`posts/${id}/solvedAt`, null).then(() => setPath(`posts/${id}/solvedBy`, null)).catch(() => {}))).catch(() => {});
      return;
    }
    if (d.mkdove) { mk.dove = mk.dove === d.mkdove ? '' : d.mkdove; return mkPaint('dove'); }
    if (d.mknofoto) { mk.foto = ''; return mkPaint('foto'); }
    if (d.guachi) { if (ready && !lim) { const q = riqDi(b); colpo(q, 'Grande!', 'attrezzi'); facciaVola(q, d.guachi); } setPath(`posts/${d.guachi}/markedBy`, me()).then(() => toast('Ok, ci pensi tu', 'attrezzi', 'ok', () => setPath(`posts/${d.guachi}/markedBy`, null).catch(() => {}))).catch(() => {}); return; }
    if (d.gualascia) { setPath(`posts/${d.gualascia}/markedBy`, null).then(() => toast('Ok, ci pensa qualcun altro', 'attrezzi')).catch(() => {}); return; }
    if (d.guafatto) {
      const id = d.guafatto;
      if (ready && !lim) { colpo(riqDi(b), 'Aggiustato!', 'attrezzi', 20); butta(b); }
      setPath(`posts/${id}/solvedBy`, me()).then(() => setPath(`posts/${id}/solvedAt`, Date.now()))
        .then(() => toast('Aggiustato!', 'check', 'ok', () => setPath(`posts/${id}/solvedAt`, null).then(() => setPath(`posts/${id}/solvedBy`, null)).catch(() => {}))).catch(() => {});
      return;
    }
    if (d.insdone || d.insundo) {
      const id = d.insdone || d.insundo, p = state.posts[id];
      if (!p) return;
      const undo = () => setPath(`posts/${id}/solvedAt`, null).then(() => setPath(`posts/${id}/solvedBy`, null)).then(() => toast('Di nuovo da fare', 'clock')).catch(() => {});
      if (d.insundo) { if (p.solvedBy === me()) undo(); return; }
      if (p.solvedBy) { toast('Già segnato', 'check'); return; }
      setPath(`posts/${id}/solvedBy`, me()).then(() => setPath(`posts/${id}/solvedAt`, Date.now())).then(() => { emojiParty(PARTY.altro); colpo(null, 'Bravi tutti!', 'stella', 24); toast('Fatto, bravi tutti!', 'check', 'ok', undo); }).catch(() => {});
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
    if (d.gfac) return openFacSheet(d.gfac, d.idea);
    if (d.gwk) { gWk = Number(d.gwk); return render(); }
    if (d.gpremio) return openPremioSheet(d.gpremio);
    if (d.gpremiooff || d.gpremiodel) {
      const id = d.gpremiooff || d.gpremiodel, x = premi().find(y => y.id === id);
      if (!isManager(me()) || !x) return;
      const { id: _, off, ...v } = x, vecchio = copyOf(((state.config || {}).premi || {})[id] || null);
      closeSheet();
      return void setPath(`config/premi/${id}`, d.gpremiodel ? null : off ? v : { ...v, off: true }).then(() => { render(); toast(d.gpremiodel ? 'Premio tolto' : off ? 'Riacceso' : 'Spento', 'corona', 'ok', putBack(`config/premi/${id}`, vecchio)); }).catch(() => {});
    }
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
    if (d.annuncia) return annuncia(b);
    if (d.ruopiu) { const f = $('#ruo .ruo-a'); f.hidden = !f.hidden; if (!f.hidden) f.n.focus({ preventScroll: false }); return; }
    if (d.mia) return openMia();
    if (d.miaok) return miaPresa(b, d.miaok);
    if (d.nwpiu) return nwAvanti();
    if (d.nvgo) { closeSheet(); return go(d.nvgo); }
    if (d.gtab === 'info') return go('info');
    if ('gtab' in d) { gTab = d.gtab || null; vaiY = 0; render(); return fermaY(); }
    if (b.id === 'indietro') return indietro();
    if (d.gfacmetti) return gFaccia(d.gfacmetti, d.e);
    if (gestTocca(d, b)) return;
    if (d.infomod) { infoMod = !infoMod; return render(); }
    if (d.wfqr) return openWfQr();
    if (d.iedit) return openInfoSheet(d.iedit);
    if (d.inum) return openInfoSheet('num', d.inum);
    if (d.inota) return openInfoSheet('nota', d.inota);
    if (d.iforn) return openInfoSheet('forn', d.iforn);
    if (d.ibill) return openInfoSheet('bill', d.ibill);
    if ('blt' in d) {
      if (!d.blt) { bl.su = false; return blPaint({ da: b.querySelector('.lv-drum'), a: `[data-blt="${bl.forn ? 'f:' + bl.forn : 'c:' + bl.cosa.join()}"] .mk-ic` }); }
      const [t, x] = d.blt.split(':');
      Object.assign(bl, { su: true, forn: t === 'f' ? x : '', cosa: t === 'c' ? x.split(',') : [] });
      return blPaint({ da: b, a: '.mk-hero', intero: true });
    }
    if (d.blper) { bl.altro = d.blper === 'altro'; if (!bl.altro) [bl.da, bl.a] = d.blper.split(','); return blPaint(); }
    if (d.blscad) { bl.scad = ''; return blPaint(); }
    if (d.docadd) return docIn.click();
    if (d.docdel) { docFotos.splice(+d.docdel, 1); return drawDocThumbs(); }
    if (d.utpick) {
      const on = !b.classList.contains('on');
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
      return;
    }
    if (d.idel) {
      if (!isManager(me())) return;
      const [che, id] = d.idel.split('/'), o = { bollette: ['doc', 'Togliere la bolletta?', billPay(id) ? 'La spesa nei Conti resta.' : 'Non la vede più nessuno.'], numeri: ['telefono', 'Togliere il numero?', 'Non lo vede più nessuno.'], note: ['casa', 'Togliere questa cosa?', 'Non la vede più nessuno.'], forn: ['lampadina', 'Togliere il fornitore?', 'Non lo vede più nessuno.'] }[che] || ['trash', 'Togliere davvero?', ''];
      conferma({ ic: o[0], t: o[1], s: o[2], si: 'Togli' }).then(ok => ok && setPath(`config/info/${d.idel}`, null).then(() => { closeSheet(); render(); })).catch(() => {});
      return;
    }
    if (d.icopy) { navigator.clipboard?.writeText(d.icopy).then(() => toast('Copiato', 'copia', 'ok')).catch(() => toast('Non riesco a copiare', 'alert', 'err')); return; }
    if (d.wfshow) { const c = $('[data-wfpass]'); const hid = c.textContent.startsWith('•'); c.textContent = hid ? c.dataset.wfpass : '••••••••'; b.innerHTML = icon(hid ? 'eyeoff' : 'eye') + (hid ? 'Nascondi' : 'Mostra'); return; }
    if (d.gchats) {
      if (!isManager(me())) return;
      const on = !chatsOn();
      setPath('config/chats', on).then(() => { toast(on ? 'Chat private accese' : 'Chat private spente', 'chat', 'ok'); render(); }).catch(() => {});
      return;
    }
    if (d.chat) { if (!chatsOn()) return; chatWith = d.chat; return go('chat'); }
    if (d.pinopen) { vaiMsg(d.pinopen); return; }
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

    if ('alall' in d) { alAll = !alAll; return render(); }
    if (d.od) return odToggle(b.closest('.od'));
    if (d.nudge) {
      const task = findTask(d.nudge);
      if (!task || state.done[d.nudge] || (state.nudges || {})[nudgeKey(task)]) return;
      const qN = riqDi(b);
      setPath(`nudges/${nudgeKey(task)}`, { by: me(), to: task.who, kindLabel: KINDS[task.kind].label, dayLabel: dayLabel(task.t), at: Date.now() });
      timbra(qN, 'Toc toc!', 'giallo', ''); toast(`Ho ricordato a ${nick(task.who)}`, 'send');
      return;
    }
    if (d.payper) { const w = b.closest('form').what; w.value = w.value === d.payper ? '' : d.payper; w.dispatchEvent(new Event('input', { bubbles: true })); return; }
    if (d.pay === 'new') return openPaySheet();
    if (d.pay === 'foto') { openPaySheet(); return payIn.click(); }
    if (d.dvapri) return dvApri(b.closest('form'));
    if (d.dvfatto) return dvFatto(b.closest('form'));
    if (d.dvamico) { const f = b.closest('form'); dvAmico(f); return f.amico.focus({ preventScroll: true }); }
    if (d.conto) return openConto(d.conto, `data-payedit="${d.conto}"`);
    if (d.mesefoto) return void openMese(d.mesefoto);
    if (d.contomanda) {
      if (!contoFile) return;
      if (d.contomanda === 'share') return void navigator.share({ files: [contoFile] }).catch(e => { if (e.name !== 'AbortError') { b.dataset.contomanda = 'file'; b.querySelector('span').textContent = 'Scarica la foto'; } });
      const a = Object.assign(document.createElement('a'), { href: contoUrl, download: contoFile.name });
      document.body.appendChild(a); a.click(); a.remove();
      return toast('Foto scaricata', 'check', 'ok');
    }
    if (d.dvm) {
      const f = b.closest('form');
      f.querySelector('.dv').dataset.modo = d.dvm;
      b.parentElement.querySelectorAll('.mk-c').forEach(x => x.classList.toggle('on', x === b));
      return dvMostra(f);
    }
    if (d.payedit) { const x = (state.pays || {})[d.payedit]; return x && openPaySheet(Object.values(x.cose || {}).filter(id => (state.posts || {})[id]), d.payedit, b.closest('#sheet') ? 'data-storico="1"' : ''); }
    if (d.write) return openPostSheet('', d.write === 'menu' ? 'data-new="post"' : '');
    if (d.spadd) return d.spadd === 'preso' ? openBought() : openMissSheet('');
    if (d.pay === 'took') return openPaySheet(tookList().map(p => p.id));
    if (d.tookx) { justTook = []; return render(); }
    if (d.payfoto) { if (d.payfoto === 'del') { payFoto = null; payVecchia = ''; return drawPayFoto(); } return payIn.click(); }
    if (d.scontrino) return openScontrino(d.scontrino);
    if (d.sptab) { spTab = d.sptab; vaiY = 0; render(); return fermaY(); }
    if (d.bl) { billOpen = billOpen === d.bl ? '' : d.bl; return render(); }
    if (d.ricsi) {
      const x = findTask(d.ricsi);
      if (!x || x.orig !== x.who || state.done[x.id] || (state.swaps || {})[x.id]) return render();
      setPath(`swaps/${x.id}`, { from: x.who, to: me(), at: Date.now(), grazie: true })
        .then(() => toast(`${cap(quando(x.t))} ci pensi tu`, 'cuore', 'ok', () => setPath(`swaps/${x.id}`, null).then(() => toast(`Il turno resta a ${nick(x.orig)}`, 'check')).catch(() => {}))).catch(() => {});
      return;
    }
    if (d.ricno) return void setPath(`prefs/${me()}/ricambi/${d.ricno}`, Date.now()).then(() => toast('Va bene così', 'check')).catch(() => {});
    if (d.ricvisto) {
      // si tengono solo quelli ancora da venire
      const v = Object.fromEntries(Object.keys(myPrefs().visti || {}).filter(k => k.slice(0, 10) >= keyOf(todayUtc())).map(k => [k, true]));
      return void setPath(`prefs/${me()}/visti`, { ...v, [d.ricvisto]: true }).catch(() => {});
    }
    if (d.brow) { openRows.has(d.brow) ? openRows.delete(d.brow) : openRows.add(d.brow); return render(); }
    if (d.feedpiu) { feedN += 30; render(); return; }
    if (d.recall) { recAll = !recAll; return render(); }
    if (d.coap) { const era = b.getAttribute('aria-expanded') === 'true'; coOpen.clear(); coOpen.add(era ? '-' : d.coap); return render(); } // una per volta: la pagina resta corta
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
    if (d.lav === 'open') { lavEdit = false; return openLavSheet(); }
    if (d.lavygo) { lavEdit = false; return openLavSheet(); }
    if (d.lavedit) { lavEdit = true; return openLavSheet(); }
    if (d.lavsave) {
      const t = {};
      document.querySelectorAll('[data-lavt]').forEach(i => { const m = Math.round(+i.value); if (m > 0) t[i.dataset.lavt] = Math.min(300, m); });
      return void setPath('config/lavatrice', Object.keys(t).length ? t : null).then(() => { lavEdit = false; toast('Tempi salvati', 'check'); if (!$('#sheet').hidden) openLavSheet(); }).catch(() => {});
    }
    if (d.lavsel) {
      lavSel = d.lavsel; $('#lvPick').innerHTML = lavPick(lavSel);
      document.querySelectorAll('.lvg-t').forEach(x => { const on = x.dataset.lavsel === lavSel; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
      return;
    }
    if (d.lavstep) {
      const box = b.closest('.lv-step'), m = Math.max(5, Math.min(300, +box.dataset.min + Number(d.lavstep)));
      box.dataset.min = m; $('#lvVal').textContent = lvDur(m); $('#lvVal').animate?.([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: document.body.closest('.calm') ? 0 : 220, easing: 'ease-out' }); $('#lvEnd').textContent = 'fino alle ' + hm(Date.now() + m * 60000);
      return;
    }
    if (d.lavavv) {
      const p = state.posts[d.lavavv], on = p && (p.going || {})[me()] === true;
      if (!p) return openLavSheet();
      return void setPath(`posts/${d.lavavv}/going/${me()}`, on ? null : true).then(() => { toast(on ? 'Ok, niente avviso' : 'Ok, ti avviso quando si libera', on ? 'x' : 'bolle'); if (!$('#sheet').hidden && $('#sheet').dataset.kind === 'lav') openLavSheet(); }).catch(() => {});
    }
    if (d.lavmore) {
      const p = state.posts[d.lavmore];
      if (!p || p.author !== me()) return;
      const fine = Math.max(p.fine, Date.now()) + 10 * 60000;
      setPath(`posts/${uid()}`, { type: 'lavatrice', author: me(), at: p.at, fine, ...(p.prog ? { prog: p.prog } : {}), ...(p.going ? { going: p.going } : {}) }).then(() => setPath(`posts/${d.lavmore}`, null)).then(() => { toast(`Ok, ti avviso alle ${hm(fine)}`, 'bolle'); if (!$('#sheet').hidden) openLavSheet(); }).catch(() => {});
      return;
    }
    if (d.lavgo) {
      const card = b.closest('.lvs');
      if (card && !b.closest('.calm') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        if (card.classList.contains('is-go')) return;
        card.classList.add('is-go');
        const min = +b.closest('.lv-step').dataset.min;
        return void setTimeout(() => lavAvvia(min, d.prog), 550);
      }
    }
    if (d.lav || d.lavgo) {
      const m = d.lavgo ? +b.closest('.lv-step').dataset.min : Number(d.lav);
      return lavAvvia(m, d.prog);
    }
    if (d.ospiti) return openOspitiSheet();
    if (mk && $('#mk')) {
      if (d.mk !== undefined) return mkScegli(d.mk, b);
      if (d.new === 'back' && mk.k) return mkScegli('');
      if (d.mkda) { mk.da = noon(Date.now(), +d.mkda); return mkPaint('da'); }
      if (d.mksett) { mk.sett = +d.mksett; return mkPaint('da'); }
      if (d.mkaltro) { const v = mk.txt.trim(); return v ? mkScegli('altro', b.closest('.mk-bar'), v) : $('#mkTxt').focus(); }
      if (d.mkchi) { mk.chi = d.mkchi === '-' ? '' : d.mkchi; return mkPaint('chi'); }
      if (d.mkperso) { mk.txt = mk.txt === d.mkperso ? '' : d.mkperso; return mkPaint('perso'); }
      if (d.mkwhy) { const w = SWAP_WHY[+d.mkwhy]; mk.txt = mk.txt === w ? '' : w; return mkPaint('perche'); }
      if (d.mkora) { mk.ora = d.mkora === '-' || mk.ora === d.mkora ? '' : d.mkora; return mkPaint('ora'); }
      if (d.mkstep) { const [k, v] = d.mkstep.split(':'); mk[k] = Math.min(k === 'n' ? 9 : 30, Math.max(1, mk[k] + +v)); return mkPaint(k); }
      if (d.mkopz) { mk.opz[+d.mkopz][1] = !mk.opz[+d.mkopz][1]; mkPaint(); return; }
      if (d.mkagg) return votoAggiungi();
      if (d.mkfine) { mk.fine = mk.fine === d.mkfine ? '' : d.mkfine; return mkPaint('fine'); }
      if (d.mkgo) return mkVai();
    }
    if (d.delpost) {
      const p = state.posts[d.delpost];
      if (!p || p.author !== me()) return;
      const old = copyOf(p); delete old.id;
      if (d.closeafter) closeSheet();
      if (p.type === 'lavatrice' && lavCoda(p).length && Date.now() < p.fine + 6 * 60000) {
        // qualcuno aspettava: resta un segno, così il postino lo avvisa subito
        const tid = uid();
        setPath(`posts/${tid}`, { type: 'lavatrice', author: me(), at: p.at, fine: Date.now(), tolta: true, going: p.going }).then(() => setPath(`posts/${d.delpost}`, null))
          .then(() => toast(`Tolta: avviso ${listNames(lavCoda(p))}`, 'bolle', 'ok', () => setPath(`posts/${tid}`, null).then(putBack(`posts/${d.delpost}`, old)).catch(() => {}))).catch(() => {});
        return;
      }
      setPath(`posts/${d.delpost}`, null).then(() => toast(p.type === 'lavatrice' ? 'Lavatrice tolta' : 'Tolto', p.type === 'lavatrice' ? 'bolle' : 'trash', 'ok', putBack(`posts/${d.delpost}`, old))).catch(() => {});
      return;
    }
    if (d.delpay) {
      const x = (state.pays || {})[d.delpay];
      if (!x || x.ok || (x.by !== me() && x.addedBy !== me())) return;
      if (d.delpay.startsWith('bol_') && (infoOf().bollette || {})[d.delpay.slice(4)]) {
        if (!isManager(me())) { toast('È una bolletta: chiedi a un gestore di toglierla', 'lock'); return; }
        return billUnpay(d.delpay.slice(4));
      }
      const old = copyOf(x);
      if (d.closeafter) closeSheet();
      setPath(`pays/${d.delpay}`, null).then(() => {
        // lo scontrino si cancella davvero solo quando non si può più annullare
        const drop = x.foto && (x.addedBy || x.by) === me() && setTimeout(() => setPath(`foto/${x.foto}`, null, true).catch(() => {}), 5500);
        toast(x.type === 'saldo' ? 'Pagamento annullato' : 'Spesa tolta', 'trash', 'ok', () => { clearTimeout(drop); putBack(`pays/${d.delpay}`, old)(); });
      }).catch(() => {});
      return;
    }
    if (d.payok || d.payno) {
      const pid = d.payok || d.payno, x = (state.pays || {})[pid];
      if (!inAttesa(x) || x.to !== me()) return;
      const n = nick(x.from);
      if (d.payok) return void setPath(`pays/${pid}/ok`, Date.now()).then(() => colpo(null, 'Arrivati!', 'euro', 28, SOLDI)).then(() => toast(`${euro(x.amount)} arrivati da ${n}`, 'check', 'ok', () => setPath(`pays/${pid}/ok`, null).then(() => toast('Di nuovo da confermare', 'clock')).catch(() => {}))).catch(() => {});
      conferma({ ic: 'euro', t: 'Non ti sono arrivati?', s: `${esc(n)} dice di averti dato ${euro(x.amount)}. Se non li hai, il debito resta aperto.`, si: 'Non arrivati', no: 'Ricontrollo' })
        .then(ok => { const y = (state.pays || {})[pid]; if (ok && y && inAttesa(y)) return setPath(`pays/${pid}`, null).then(() => toast(`${n} ti deve ancora ${euro(y.amount)}`, 'euro', 'info')); }).catch(() => {});
      return;
    }
    if (d.settle) {
      const v = balances()[d.settle] || 0;
      if (Math.abs(v) < 1) return;
      const amount = Math.round(Math.abs(v)), pid = uid(), n = nick(d.settle);
      if (attese().some(x => x.from === d.settle || x.to === d.settle)) return;
      const conf = v < 0 && IDS.includes(d.settle); // chi non abita più qui non può confermare
      conferma({ ic: 'euro', f: 'verde', t: v > 0 ? `${esc(n)} ti ha dato ${euro(amount)}?` : `Hai dato ${euro(amount)} a ${esc(n)}?`, s: conf ? `Quando ${esc(n)} conferma siete pari.` : 'Il conto torna a zero.', si: v > 0 ? 'Sì, ricevuti' : 'Sì, dati', no: 'Non ancora' }).then(ok => {
        if (!ok) return;
        if (Math.round(balances()[d.settle] || 0) !== Math.round(v) || attese().some(x => x.from === d.settle || x.to === d.settle)) return toast('Il conto è appena cambiato, riguardalo', 'euro', 'info'); // intanto è arrivata un'altra spesa
        setPath(`pays/${pid}`, { type: 'saldo', by: me(), from: v > 0 ? d.settle : me(), to: v > 0 ? me() : d.settle, amount, at: Date.now(), ...(conf ? { attesa: true } : {}) })
          .then(() => { if (conf) timbra(null, 'Mandato!', 'giallo', 'euro'); else colpo(null, 'Siete pari!', 'euro', 28, SOLDI); }).then(() => toast(conf ? `Chiesto a ${n} di confermare` : `Pari con ${n}`, conf ? 'clock' : 'check', 'ok', () => setPath(`pays/${pid}`, null).then(() => toast('Pagamento annullato', 'check')).catch(() => {}))).catch(() => {});
      });
      return;
    }
    if (d.uscita) return openUscita();
    if (d.uscivisto) {
      const id = d.uscivisto;
      setPath(`posts/${id}/solvedBy`, me()).then(() => toast('Bentornati a casa!', 'casa', 'ok', () => setPath(`posts/${id}/solvedBy`, null).catch(() => {}))).catch(() => {});
      return;
    }
    if (d.awayclear) {
      // a casa prima del previsto: i giorni già passati fuori restano segnati
      const p = d.awayclear, a = awayOf(p), ieri = todayUtc() - DAY, inSheet = b.closest('#sheet');
      if (!a) return;
      const old = copyOf(a);
      setPath(`away/${p}`, a.from <= ieri ? { from: a.from, to: Math.min(a.to, ieri), by: me() } : null).then(() => {
        toast(p === me() ? 'Bentornato!' : `${nick(p)} è di nuovo a casa`, 'casa', 'ok', putBack(`away/${p}`, { ...old, by: me() }));
        if (inSheet && p !== me()) { awPick(p); awDraw(); }
      }).catch(() => {});
      if (inSheet && p === me()) closeSheet();
      return;
    }
    if (d.awwho) { awPick(d.awwho); awDraw(aw.v === 'ok' && 'su'); return; }
    if (d.awq !== undefined || (d.new === 'back' && aw && aw.v !== 'tasti' && $('#sheet .awx'))) {
      const q = d.awq || '', pr = awPronti()[q];
      if (pr) Object.assign(aw, { v: 'ok', from: pr[2], to: pr[3], daOra: '', aOra: '', start: mondayOf(weekOf(pr[2])) });
      else aw.v = q || 'tasti';
      return awDraw(b.matches('.mk-t') ? b : 'su');
    }
    if (d.awmove) { aw.start += Number(d.awmove) * 7 * DAY; awDraw(); return; }
    if (d.awd) { if (e.detail === 0) { awDown(Number(d.awd)); awDrag = null; } return; } // da tastiera; il dito passa dal trascinamento
    if (d.sel) { daySel = Number(d.sel); render(); document.querySelector('.turni .tsel')?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' }); return; }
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
      const q = riqDi(b);
      if (cur === want) timbra(q, 'Tolto', 'no', '');
      else if (want) { colpo(q, p.type === 'insieme' ? 'Ci stai!' : 'Ci sei!'); facciaVola(q, d.rsvp); }
      else timbra(q, 'Peccato!', 'no', '');
      if (cur !== want) toast(want ? `Ci sei: ${p.titolo}` : 'Ok, segnato che non ci sei', want ? 'check' : 'calendario', want ? 'ok' : 'info');
      return;
    }
    if (d.new === 'back') return mk && mk.t === 'insieme' && $('#mk') ? openEventSheet() : openNewSheet(); // la pulizia sta dentro Organizza
    if (d.new === 'post') return mkOpen('post');

    if (d.poll) {
      return mkOpen('voto', d.poll === '1' ? '' : d.poll);
    }
    if (d.mention) return insertMention(b.closest('form')?.querySelector('textarea'), d.mention, !!d.replace);
    if (d.smartmiss) { reportMissing(d.smartmiss, b); b.remove(); return; }
    if (d.vote) {
      const p = state.posts[d.vote];
      if (!p) return;
      if (votoChiuso(p)) { toast('Il voto è chiuso', 'grafico'); return render(); }
      const cur = (p.votes || {})[me()];
      const o = Number(d.o);
      barreVoto(d.vote);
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
      if (d.fill === 'text' || d.fill === 'titolo') el.focus();
      return;
    }
    if (b.id === 'meChip') return openProfile();
    if (d.menu) {
      const a = d.menu;
      if (a === 'fermo') return;
      if (a === 'theme') return switchTheme(d.val, b);
      if (a === 'push') return openNtf();
      if (a === 'calm') { localStorage.setItem(LS_CALM, localStorage.getItem(LS_CALM) === '1' ? '0' : '1'); applyPrefs(); refreshSheet(); renderMenu(); if (moto()) $('.prof [data-menu="calm"] .set-sw i')?.animate([{ transform: 'none' }, { transform: 'translateX(20px)' }], { duration: 260, easing: MOTO }); return; }
      $('#meChip').setAttribute('aria-expanded', 'false');
      if (a === 'away') return openAwaySheet(d.p);
      if (a === 'nitida') return openNitida();
      if (a === 'news') return openNewsSheet();
      if (a === 'pass') return openPassSheet();
      if (a === 'profile') return openProfile();
      if (a === 'logout') return openEsci();
      closeSheet();
      if (a === 'who') return openGate('who');
      if (a === 'gestione') { gDraft = null; gTab = null; return go('gestione'); }
      if (a === 'info') return go('info');
      if (a === 'lamiahome') return openHomePrefs();
      return;
    }
    if ('close' in d) return closeSheet();

    if (d.me) { openGate('login', d.me); $('#gatePan .pin')?.focus({ preventScroll: true }); return; } // subito, se no l'iPhone non apre la tastiera
    if (d.persa) return gatePersa(d.persa);
    if (d.inst) return void installa();
    if (d.instno === 'gate') return openGate('who');
    if (d.instno) { try { localStorage.setItem(LS_INST, '1'); } catch (e) {} lastSig = ''; render(); return toast('Ok. Se cambi idea è nel Profilo', 'check'); }
    if (d.eye) { const inp = b.parentElement.querySelector('.pin'); const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; b.innerHTML = icon(show ? 'eyeoff' : 'eye'); b.setAttribute('aria-label', show ? 'Nascondi la password' : 'Mostra la password'); inp.focus(); return; }
    if (d.gate === 'who') return openGate('who');
    if (d.gate === 'cancel') return leaveGate();
    if ('logout' in d) return openEsci();
    if (d.esci) return logout();
    if (d.week) {
      weekShown = d.week === '0' ? weekOf(todayUtc()) : Math.max(weekMin(), weekShown + Number(d.week));
      daySel = null;
      return render();
    }

    if (d.done) {
      const qF = riqDi(b);
      if (b.closest('#sheet')) closeSheet();
      const task = findTask(d.done);
      // pulsante "Fatto" rimasto indietro: il turno è già segnato, non va tolto
      if (state.done[d.done] && b.getAttribute('aria-pressed') !== 'true') { toast('Già segnato', 'check'); lastSig = ''; return render(); }
      if (state.done[d.done]) {
        if (state.done[d.done].by !== me()) { toast(`L'ha segnato ${nick(state.done[d.done].by)}: può toglierlo solo chi l'ha segnato`, 'lock'); return; }
        const old = copyOf(state.done[d.done]);
        setPath(`done/${d.done}`, null).then(() => toast('Segnato come non fatto', 'x', 'info', putBack(`done/${d.done}`, old))).catch(() => {});
      } else if (task && task.who !== me() && !canCover(task)) {
        toast(`È il turno di ${nick(task.who)}: lo segna chi lo fa`, 'lock');
      } else if (task) {
        justDone = true;
        justDoneTask = d.done;
        setPath(`done/${d.done}`, { who: me(), by: me(), at: Date.now() }); // conta per chi l'ha fatto davvero
        toast(CHEERS[Math.floor(Math.random() * CHEERS.length)], 'stella', 'ok', () => setPath(`done/${d.done}`, null).then(() => toast('Ok, non è più segnato', 'check')).catch(() => {}));
        coriandoli(qF, 22); emojiParty(partyFor(task.kind)); esulta(me());
        if (settimanaFatta(d.done)) setTimeout(() => colpo(null, 'Settimana finita!', 'corona', 30), 1950);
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
      if (p.author === me()) return;
      if (state.done[p.taskId] || (state.swaps || {})[p.taskId]) { toast(state.done[p.taskId] ? 'Questo turno è già fatto' : 'L\'ha già preso qualcuno', 'check', 'info'); return render(); }
      if (p.to && p.to !== me()) { toast(`L'ha chiesto a ${nick(p.to)}`, 'swap', 'info'); return; }
      if (((findTask(p.taskId) || {}).t || 0) < todayUtc()) { toast('Questo turno è già passato', 'clock', 'info'); return; }
      // si chiede prima: chi l'ha chiesto riceve subito la notifica, un "Annulla" dopo arriverebbe tardi
      // poi prima il turno: se due toccano insieme, il secondo si ferma qui
      conferma({ ic: 'swap', f: 'verde', t: 'Lo fai tu?', s: `${esc(p.kindLabel)} di ${esc(p.dayLabel)}, al posto di ${esc(nick(p.author))}.`, si: 'Sì, lo faccio io', no: 'No' }).then(ok => {
        if (!ok) return;
        if ((state.swaps || {})[p.taskId] || !state.posts[d.accept]) { toast('L\'ha già preso qualcuno', 'check', 'info'); return render(); }
        return setPath(`swaps/${p.taskId}`, { from: p.author, to: me(), at: Date.now() })
        .then(() => setPath(`posts/${d.accept}/acceptedAt`, Date.now()))
        .then(() => setPath(`posts/${d.accept}/acceptedBy`, me()))
        // ripreso dopo un "non posso più": il postino avvisa una volta sola per l'accettazione, quindi lo dice una risposta
        .then(() => Object.values(p.comments || {}).some(c => c && c.back) ? setPath(`posts/${d.accept}/comments/${uid()}`, { author: me(), text: 'Lo faccio io', at: Date.now() }) : null)
        .then(() => { colpo(null, 'Che amico!', 'cuore', 24); toast(`Fatto: ${p.kindLabel.toLowerCase()} di ${p.dayLabel} è tuo`, 'swap'); });
      }).catch(() => {});
      return;
    }
    if (d.miss) {
      reportMissing(d.miss, b);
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
    if (d.gpreset) return openReset(d.gpreset);
    if (d.gpfai) return faiPass(d.gpfai, b);
    if (d.gpmanda) return void (navigator.share ? navigator.share({ text: d.gpmanda }).catch(() => {}) : navigator.clipboard?.writeText(d.gpmanda).then(() => toast('Copiata', 'copia', 'ok')).catch(() => {}));
    if (d.gkdel) {
      if (Object.keys(gDraft.kinds).length <= 1) { toast('Serve almeno un tipo di turno', 'alert', 'err'); return; }
      delete gDraft.kinds[d.gkdel]; gDraft.grid = genGrid(gDraft); gDraft.dirty = true; closeSheet(); return render();
    }
    if (d.gsave) return saveDraft();
    if (d.greset) { gDraft = null; return render(); }
    if (d.solve) {
      if (b.closest('.notepad')) return presaDiTutti(b, d.solve === '*' ? openMisses().map(m => m.id) : [d.solve]);
      return takeItems(d.solve === '*' ? openMisses().map(m => m.id) : [d.solve], b.querySelector('.miss-box') || b);
    }
    if (d.rispa || d.nonrisp) {
      const id = d.rispa || d.nonrisp;
      return rispondiA(id, d.rispa ? d.c : '');
    }
    if (d.commenti) return openCommenti(d.commenti);
    if (d.apchiudi) return chiudiAperto();
    if (d.vaiatt) { const l = attesa(); if (l.length) vaiMsg(l[attesaK++ % l.length].id); return; }
    if (d.cuore) {
      const c = state.posts[d.cuore]?.comments?.[d.c];
      if (!c || c.author === me()) return;
      const on = !(c.cuori || {})[me()];
      if (on) { emoBurst(b, '❤️', 9); navigator.vibrate?.(12); }
      return void setPath(`posts/${d.cuore}/comments/${d.c}/cuori/${me()}`, on ? true : null).catch(() => {});
    }
    if (d.delreply) {
      const c = state.posts[d.delreply]?.comments?.[d.c];
      if (c && c.author === me()) { const old = copyOf(c), path = `posts/${d.delreply}/comments/${d.c}`; setPath(path, null).then(() => toast(c.ask ? 'Richiesta tolta' : 'Risposta eliminata', 'trash', 'ok', putBack(path, old))).catch(() => {}); }
      return;
    }
    if (d.ics) return state.posts[d.ics] && addToCalendar({ ...state.posts[d.ics], id: d.ics });
    if (d.postmenu) return openPostMenu(d.postmenu);
    if (d.editpost) return openEditSheet(d.editpost);
    if (d.pin) {
      const p = state.posts[d.pin];
      if (!p || p.author !== me()) return;
      closeSheet();
      if (fissoG(d.pin) || (cfgBa().soloG && !isManager(me()))) return toast('L\'ha deciso il gestore: chiedi a lui', 'lock');
      setPath(`posts/${d.pin}/pinned`, p.pinned ? null : true).then(() => toast(p.pinned ? 'Tolto dai fissati' : 'Fissato in Bacheca e in Home', 'check')).catch(() => {});
      return;
    }
    if (d.emopick) return apriReazioni(b, d.emopick);
    if (d.ruota) return openRuota();
    if (d.ruoq) { ruo.q = d.ruoq; ruo.chi = ''; $('#ruo [name=q]').value = d.ruoq; return ruoRidisegna(); }
    if (d.ruochi) { if (ruo.gira) return; ruo.no.has(d.ruochi) ? ruo.no.delete(d.ruochi) : ruo.no.add(d.ruochi); ruo.chi = ''; ruo.g = 0; $('#ruo svg g').style.transform = ''; return ruoRidisegna(); }
    if (d.ruovai) return ruoGira();
    if (d.ruodillo) {
      if (!ready || lim) return waitToast();
      const v = ruoChi().find(x => x[0] === ruo.chi), id = uid();
      if (!v) return;
      closeSheet(); ultimaMia = id;
      return void setPath(`posts/${id}`, { type: 'post', author: me(), at: Date.now(), text: `${ruo.q} La ruota ha scelto ${v[1]}.` }).then(() => toast('Scritto in Bacheca', 'chat', 'ok')).catch(() => {});
    }
    if (d.adesivo) return adApri(d.adesivo);
    if (d.adno) return adChiudi();
    if (d.adt && ad) return adTocca({ t: d.adt, r: storto(), s: 1 }, b);
    if (d.adfo && ad) return ad.togli ? adElimina(d.adfo) : adTocca({ t: 'foto', f: d.adfo, r: storto(), s: 1 }, b);
    if (d.adcrea) { adTab = 'foto'; return tgApri(); }
    if (d.adtab && ad) { adTab = d.adtab; ad.scrivi = false; adPannello(); adEntra(ad.box); return ad.box.querySelector('.ad-tab .on').focus({ preventScroll: true }); }
    if (d.adtogli && ad) { ad.togli = !ad.togli; return adPannello(); }
    if (d.adscrivi && ad) { ad.scrivi = true; adPannello(); return ad.box.querySelector('input').focus(); }
    if (d.adst) return adCambia(d.id, d.k, d.adst, b);
    if (d.gadst) return rbStile(b);
    if (d.gadcol) { adSegna(b); const x = adKey({ t: d.t, f: d.f }); return setPath(`config/ades/stili/${x}/${d.gadcol}`, d.gadcol === 'c' ? Number(d.v) : d.v || null).catch(() => {}); }
    if (d.adapri) return ad ? adChiudi() : adApri();
    if (d.tgfoto) return tgIn.click();
    if (d.tgincolla) return tgIncolla();
    if (d.tgrifai && tg) { if (tg.gia) return tgApri(); tg.cut = null; tg.pts = []; return tgFoglio(); }
    if (d.tgmodo && tg) { tg.modo = d.tgmodo; tg.pts = []; if (tg.modo === 'tutta') return tgTaglia(); b.parentElement.querySelectorAll('button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); $('#tgN').textContent = tgDice(); return tgDisegna(); }
    if (d.pensiero) return apriPensiero(d.pensiero, b);
    if (d.pzrisp) { chiudiRb(); return openPostSheet(`@${nick(d.pzrisp)} `); }
    if (d.pzvia) return salvaPensiero('');
    if (d.adsu) return adStacca(d.id, d.adsu);
    if (d.rbpiu) return allargaRb(d.rbpiu);
    if (d.whoreact) return apriChi(b, d.whoreact);
    if (d.react) return reagisci(d.react, d.r, b);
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

  document.addEventListener('input', e => { if (ruo && e.target.closest('[data-form="ruoq"]')) { ruo.q = e.target.value.trim() || 'Chi tocca?'; ruo.chi = ''; ruoRidisegna(); } });
  document.addEventListener('submit', e => {
    const f = e.target;
    e.preventDefault();
    if (f.dataset.form === 'ruoq') return f.q.blur();
    if (f.dataset.form === 'mia') return miaMetti(f);
    if (f.dataset.form === 'ruoa') { // un amico nuovo entra subito in gioco, e resta tra i nomi per la prossima volta
      const n = cap(f.n.value.trim().slice(0, 14));
      if (!n || ruo.gira) return;
      if (ruoDentro().length >= RUO_MAX) return toast(`Al massimo ${RUO_MAX} persone`, 'alert');
      ruo.amici = [n, ...ruo.amici.filter(x => x !== n)].slice(0, 8); ruo.no.delete('a:' + n); ruo.chi = ''; ruo.g = 0; $('#ruo svg g').style.transform = '';
      try { localStorage.setItem(LS_AMICI, JSON.stringify(ruo.amici)); } catch (e) {}
      f.n.value = ''; return ruoRidisegna();
    }
    if (f.dataset.form !== 'login' && (!ready || lim)) return waitToast(); // senza rete quello che hai scritto resta lì
    if (f.classList.contains('is-dv')) return dvFatto(f); // Invio dalla schermata "Chi divide?"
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
        localStorage.setItem('casaDemk.ultimo', id);
        try { navigator.storage?.persist?.(); } catch (_) {}
        $('#gate')?.classList.add('is-ok');
        setTimeout(leaveGate, calm() ? 0 : 350);
      };
      if (FB_ON) {
        // con Firebase la password la controlla Firebase (account vero per ognuno)
        if (!fbAuth) { err.textContent = 'Un attimo, mi sto collegando…'; return; }
        f.querySelector('button[type="submit"]').disabled = true;
        f.classList.add('busy'); err.classList.remove('on'); err.textContent = '';
        const altro = fbAuth.currentUser && idOfEmail(fbAuth.currentUser.email) !== id; // entra un'altra persona sullo stesso telefono
        (altro ? dropToken() : Promise.resolve()).then(() => fbAuth.signInWithEmailAndPassword(emailOf(id), pin))
          .then(ok)
          .catch(e2 => fail(e2 && e2.code === 'auth/network-request-failed' ? 'Niente connessione, riprova' : e2 && e2.code === 'auth/too-many-requests' ? 'Troppi tentativi: aspetta qualche minuto' : 'Password sbagliata, riprova'))
          .finally(() => { const bt = f.querySelector('button[type="submit"]'); if (bt) bt.disabled = false; f.classList.remove('busy'); });
        return;
      }
      fail('Accesso non disponibile: manca Firebase');
      return;
    }
    if (f.dataset.form === 'pass') return void changePass(f);
    if (f.dataset.form === 'gperson') return savePerson(f);
    if (f.dataset.form === 'adesivo') return adParola(f.t.value);
    if (f.dataset.form === 'tgsalva') return tgSalva();
    if (f.dataset.form === 'pensiero') return salvaPensiero(f.t.value);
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
    if (/^i(casa|num|nota|forn|con|bill)$/.test(f.dataset.form)) {
      if (!isManager(me())) return;
      const k = f.dataset.form, id = f.dataset.id === 'new' ? uid() : f.dataset.id;
      const v = x => (f[x] ? f[x].value.trim() : '');
      let path, val;
      if (k === 'icasa') { path = 'config/info'; val = null; Promise.all([setPath('config/info/indirizzo', v('indirizzo').slice(0, 90)), setPath('config/info/wifiNome', v('wifiNome').slice(0, 40)), setPath('config/info/wifiPass', v('wifiPass').slice(0, 63))]).then(() => { toast('Salvato', 'check', 'ok'); render(); }).catch(() => {}); closeSheet(); return; }
      if (k === 'inum') { path = `config/info/numeri/${id}`; val = { nome: v('nome').slice(0, 40), tel: v('tel').slice(0, 24) }; }
      if (k === 'inota') {
        if (!v('nome') || !v('txt')) return;
        path = `config/info/note/${id}`; val = { nome: v('nome').slice(0, 40), txt: v('txt').slice(0, 240) };
      }
      if (k === 'iforn') {
        const cosa = [...f.querySelectorAll('[data-utpick].on')].map(x => x.dataset.utpick);
        if (!cosa.length) { $('#ifErr').textContent = 'Scegli almeno gas, luce, acqua o fibra'; return; }
        path = `config/info/forn/${id}`; val = { nome: v('nome').slice(0, 30), cosa, tel: v('tel').slice(0, 24), codice: v('codice').slice(0, 30) };
      }
      if (k === 'icon') { path = 'config/info/contratto'; val = { fotos: docFotos.slice(0, 12), affitto: parseCents(v('affitto')) || 0, scad: v('scad'), note: v('note').slice(0, 120), at: Date.now(), by: me() }; }
      if (k === 'ibill') {
        if (!bl.forn && !bl.cosa.length) { $('#ibErr').textContent = 'Scegli di cosa è la bolletta'; return; }
        if (bl.altro && bl.da && bl.a && bl.a < bl.da) { $('#ibErr').textContent = 'Controlla i mesi: il secondo viene prima del primo'; return; }
        path = `config/info/bollette/${id}`; val = { forn: bl.forn, cosa: bl.forn ? [] : bl.cosa, fotos: docFotos.slice(0, 12), da: v('da'), a: v('a') || v('da'), importo: parseCents(v('importo')) || 0, scad: v('scad'), pagata: !!billPay(id) || !!(f.pagata && f.pagata.checked), at: Date.now(), by: me() };
      }
      // la bolletta nuova si annuncia a tutti, le correzioni no
      setPath(path, val, false, f.dataset.id !== 'new' || val.pagata).then(() => { toast(k === 'ibill' && f.dataset.id === 'new' && !val.pagata ? 'Salvata: avviso gli altri' : 'Salvato', 'check', 'ok'); render(); }).catch(() => {});
      closeSheet();
      return;
    }
    if (f.dataset.form === 'billpay') {
      if (!isManager(me())) return;
      const id = f.dataset.id, b = (infoOf().bollette || {})[id], cents = parseCents(f.importo.value), err = $('#bpErr'), dv = dvLeggi(f);
      const tra = dv.tra, who = (f.querySelector('[name="chi"]:checked') || {}).value;
      if (!b) return closeSheet();
      if (!(cents > 0)) { err.textContent = 'Scrivi una cifra, es. 84,20'; return; }
      if (cents > 500000) { err.textContent = 'Nei Conti entrano al massimo 5.000 € per volta'; return; }
      if (dv.err) return dvErr(f, dv.err);
      if (!who) { err.textContent = 'Scegli chi l\'ha pagata'; return; }
      const oldImp = b.importo || 0;
      closeSheet();
      // prima la spesa: se qualcuno l'ha appena segnata, il database rifiuta e la bolletta non cambia
      setPath(`pays/bol_${id}`, { type: 'spesa', tra, ...(dv.quote ? { quote: dv.quote } : {}), by: who, amount: cents, what: `Bolletta ${billCosa(b).toLowerCase()}`.trim().slice(0, 40), at: Date.now(), ...(who !== me() ? { addedBy: me() } : {}) })
        .then(() => Promise.all([setPath(`config/info/bollette/${id}/pagata`, true), cents !== oldImp ? setPath(`config/info/bollette/${id}/importo`, cents) : null]))
        .then(() => { render(); toast(dv.quote ? `Pagata e divisa in ${tra.length} nei Conti` : `Pagata: ${euro(cents / tra.length)} a testa nei Conti`, 'check', 'ok', () => billUnpay(id, oldImp)); }).catch(() => {});
      return;
    }
    if (f.dataset.form === 'gfissa') {
      if (!isManager(me())) return;
      const err = $('#gfisErr'), cents = parseCents(f.amount.value), dv = dvLeggi(f), nome = f.what.value.trim().slice(0, 40), by = (f.querySelector('[name="chi"]:checked') || {}).value, da = f.da.value;
      const id = f.dataset.id === 'new' ? uid() : f.dataset.id, old = ((state.config || {}).fisse || {})[id];
      if (!(cents > 0) || cents > 500000) { err.textContent = cents > 500000 ? 'Al massimo 5.000 € per volta' : 'Scrivi una cifra, es. 29,90'; return; }
      if (dv.err) return dvErr(f, dv.err);
      const ognuno = by === '*';
      if (!ognuno && !dv.tra.some(p => p !== by)) return dvErr(f, 'Scegli chi altro divide');
      if (!nome) { err.textContent = 'Scrivi per cosa è'; return; }
      if (!da || da < keyOf(todayUtc())) { err.textContent = 'Scegli un giorno da oggi in poi'; return; }
      closeSheet();
      // se il giorno non cambia resta quello di partenza (il 31 nei mesi corti diventa l'ultimo)
      setPath(`config/fisse/${id}`, { nome, amount: cents, by: ognuno ? me() : by, ...(ognuno ? { ognuno: true } : {}), tra: dv.tra, ...(dv.quote ? { quote: dv.quote } : {}), da: old && !!old.ognuno === ognuno && keyOf(fisPross({ id, ...old })) === da ? old.da : da, creata: me() })
        .then(() => { render(); toast(old ? 'Salvata' : ognuno ? `Salvata: ve la ricordo per il ${fmt(utcKey(da))}` : `Salvata: si segna da sola il ${fmt(utcKey(da))}`, 'calendario', 'ok'); }).catch(() => {});
      return;
    }
    if (f.dataset.form === 'gpremio') {
      const n = f.n.value.trim().slice(0, 28);
      if (!isManager(me()) || !n) return;
      const id = f.dataset.id === 'new' ? uid() : f.dataset.id;
      closeSheet();
      return void setPath(`config/premi/${id}`, { n, ic: f.ic.value || 'corona', dato: f.dato.value, verso: f.verso.value }).then(() => { render(); toast('Salvato, vale per tutti', 'corona', 'ok'); }).catch(() => {});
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
    if (/^g(riq|adn|facce|novt?|lavy)$/.test(f.dataset.form)) return gestForm(f);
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
      const vecchio = f.dataset.pid, vx = vecchio ? copyOf((state.pays || {})[vecchio] || null) : null;
      if (f.amico.value.trim()) dvAmico(f); // nome scritto ma non aggiunto
      const dv = dvLeggi(f), tra = dv.tra, amici = dv.ospiti, inN = dv.ids.length;
      if (vecchio && !vx) { closeSheet(); return toast('Questa spesa non c\'è più', 'alert'); }
      const cents = parseCents(f.amount.value), typed = f.amount.value.trim(), who = (f.querySelector('[name="chi"]:checked') || {}).value || me();
      const ids = (f.dataset.ids || '').split(',').filter(id => id && (state.posts[id] || {}).solvedBy === me());
      const move = ids.length && who !== me(); // le ha prese un altro: passano a lui
      const prima = balances(); // per capire dopo con chi si può pareggiare
      if (typed || !move || vx ? !(cents > 0) || cents > 500000 : false) { $('#payErr').textContent = cents > 500000 ? 'Al massimo 5.000 € per volta' : 'Scrivi una cifra, es. 4,50'; f.amount.focus(); return; }
      if (cents > 0 && dv.err) return dvErr(f, dv.err);
      if (cents > 0 && !amici.length && !tra.some(p => p !== who)) return dvErr(f, `${who === me() ? 'Hai' : `${nick(who)} ha`} pagato solo per sé: scegli chi altro divide`);
      const what = f.what.value.trim().slice(0, 40) || 'Spesa', foto = payFoto, tieni = vx && !foto ? payVecchia : '', pid = /^fis_/.test(vecchio || '') ? vecchio + 'c' : uid(), at = vx ? vx.at : Date.now(), cose = vx ? Object.values(vx.cose || {}) : ids;
      payFoto = null;
      justTook = justTook.filter(x => !ids.includes(x));
      f.dataset.ok = '1'; closeSheet();
      if (move) ids.forEach(id => setPath(`posts/${id}/solvedAt`, null).then(() => setPath(`posts/${id}/solvedBy`, null)).then(() => setPath(`posts/${id}/markedBy`, me())).then(() => setPath(`posts/${id}/solvedBy`, who)).then(() => setPath(`posts/${id}/solvedAt`, at)).catch(() => {}));
      if (!(cents > 0)) { render(); toast(`Segnato: le ha prese ${nick(who)}`, 'check'); return; }
      if (foto) toast('Salvo lo scontrino…', 'camera', 'info');
      let fid = '';
      Promise.resolve(foto).then(data => {
        if (!data) return;
        const id = uid();
        return setPath(`foto/${id}`, { by: me(), at, scope: 'casa', data }, true).then(() => { photoCache[id] = data; fid = id; });
      }).catch(() => 'senza').then(ko => setPath(`pays/${pid}`, { type: 'spesa', tra, ...(dv.quote ? { quote: dv.quote } : {}), ...(amici.length ? { ospiti: amici } : {}), by: who, amount: dv.casa, what, at, ...(cose.length ? { cose } : {}), ...(fid || tieni ? { foto: fid || tieni } : {}), ...(who !== me() ? { addedBy: me() } : {}) }, false, !!vx)
        // correzione: prima si scrive la nuova, poi si toglie la vecchia; se non si può togliere, la nuova se ne va
        .then(() => vx ? setPath(`pays/${vecchio}`, null).catch(er => setPath(`pays/${pid}`, null).then(() => { throw er; })) : null).then(() => {
        render();
        if (vx) {
          // lo scontrino vecchio si cancella davvero solo quando non si può più annullare
          const drop = vx.foto && vx.foto !== tieni && setTimeout(() => setPath(`foto/${vx.foto}`, null, true).catch(() => {}), 5500);
          toast(`${ko ? 'Foto non salvata, il resto sì' : 'Corretta'}: ${euro(cents)} in ${inN}`, 'check', 'ok', () => { clearTimeout(drop); setPath(`pays/${vecchio}`, vx).then(() => setPath(`pays/${pid}`, null)).then(() => toast('Rimessa com\'era', 'check')).catch(() => {}); if (fid) setPath(`foto/${fid}`, null, true).catch(() => {}); });
          return;
        }
        colpo(null, euro(cents), 'euro', 22, SOLDI);
        toast(`${ko ? 'Foto non salvata, cifra sì' : 'Segnato'}: ${euro(cents)}, ${dv.quote ? `diviso in ${inN}` : inN > 1 ? `${euro(cents / inN)} a testa` : `tutto a ${nick(tra[0])}`}`, 'cart', 'ok', () => { if (/^(mandaconto|pareggia)$/.test($('#sheet').dataset.kind)) closeSheet(); setPath(`pays/${pid}`, null).then(() => toast('Spesa tolta', 'trash')).catch(() => {}); if (fid) setPath(`foto/${fid}`, null, true).catch(() => {}); });
        if (amici.length && !$('#sheet').classList.contains('open')) openConto(pid); // c'è qualcuno fuori casa: il conto è pronto da mandare
        else if (who === me() && !$('#sheet').classList.contains('open')) openPareggia(daPareggiare(prima), true);
      })).catch(() => {});
      return;
    }
    if (f.dataset.form === 'editpost') {
      const v = f.text.value.trim(), id = f.dataset.id;
      if (!v || !canEdit(state.posts[id])) return closeSheet();
      closeSheet();
      setPath(`posts/${id}/text`, v).then(() => setPath(`posts/${id}/editedAt`, Date.now())).then(() => toast('Modificato', 'check')).catch(() => {});
      return;
    }
    if (f.dataset.form === 'uscita') {
      const scelte = [...f.querySelectorAll('[name="fa"]:checked')].map(x => x.value), aperti = daChiudere().filter(x => scelte.includes(x.k)), nota = f.nota.value.trim();
      const p0 = f.dataset.id && state.posts[f.dataset.id], giro = USCITA.map(x => x[0]);
      const fatte = [...new Set([...(p0 ? listaDi(p0.fatte).filter(x => !giro.includes(x)) : []), ...aperti.map(x => x.n), ...giro.filter(x => scelte.includes(x))])];
      if (!fatte.length && !nota) { $('#usErr').textContent = 'Tocca almeno una cosa che hai fatto'; return; }
      const id = p0 ? f.dataset.id : uid(), resta = giro.filter(x => !scelte.includes(x)), at = Date.now();
      const v = { type: 'uscita', author: me(), at: p0 ? p0.at : at, fatte, resta, ...(nota ? { nota } : {}), text: `Ho chiuso casa.${fatte.length ? ` ${fatte.join(', ')}.` : ''}${nota ? ` ${nota}` : ''}` };
      closeSheet();
      Promise.all(aperti.map(x => setPath(x.path, { who: x.who, by: me(), at }).catch(() => {})))
        .then(() => p0 ? setPath(`posts/${id}`, null) : null).then(() => setPath(`posts/${id}`, v, false, !!p0))
        .then(() => { toast(p0 ? 'Aggiornato' : 'Casa chiusa, lo sanno tutti', 'porta', 'ok'); if (!p0) emojiParty(PARTY.altro); }).catch(() => {});
      return;
    }
    if (f.dataset.form === 'away') {
      const { p, from, to, daOra, aOra } = aw, err = $('#awayErr');
      if (from == null) return;
      if (to - from > 60 * DAY) { err.textContent = 'Massimo due mesi'; return; }
      if (from === to && daOra && aOra && aOra <= daOra) { err.textContent = 'Il ritorno è prima della partenza'; return; }
      const w = setPath(`away/${p}`, { from, to, by: me(), at: Date.now(), ...(daOra ? { daOra } : {}), ...(aOra ? { aOra } : {}) });
      if (p !== me()) { w.then(() => { toast(`${nick(p)}: fuori fino a ${giorno(to)}`, 'valigia'); awPick(p); aw.v = 'tasti'; awDraw('su'); }).catch(() => {}); return; } // il foglio resta aperto: si segna subito il prossimo
      const cambi = f.swap && f.swap.checked;
      closeSheet();
      w.then(() => {
        let n = 0;
        if (cambi) for (let t = Math.max(from, todayUtc()); t <= to; t += DAY) { // i giorni passati non si chiedono più
          if (vuotaIl(t)) continue; // non c'è nessuno a cui chiederlo
          tasksOn(t).filter(x => x.who === me() && x.orig === x.who && !state.done[x.id] && !pendingSwap(x.id)).forEach(task => {
            setPath(`posts/${uid()}`, { type: 'cambio', taskId: task.id, kindLabel: KINDS[task.kind].label, dayLabel: dayLabel(task.t), author: me(), at: Date.now() }).catch(() => {});
            n++;
          });
        }
        if (ultimoFuori() === me() && !uscitaOra() && !$('#sheet').classList.contains('open')) openUscita(); // esce per ultimo: segna subito cosa ha fatto
        toast(n ? `Buon viaggio! ${n === 1 ? 'Chiesto 1 cambio' : `Chiesti ${n} cambi`}` : 'Buon viaggio!', 'check');
      }).catch(() => {});
      return;
    }
    if (f.dataset.form === 'miss') {
      const v = f.item.value;
      if (!v.trim()) return;
      f.item.value = '';
      if (f.id !== 'dock') f.item.blur();
      f.classList.remove('has-text');
      reportMissing(v, f);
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
      const v = f.reply.value.trim(), p = state.posts[f.dataset.id], id = uid(), a = rispA[f.dataset.id];
      if (!v) return;
      if (!p) return toast('Quel post non c\'è più', 'alert', 'err');
      delete rispA[p.id || f.dataset.id];
      const nelFoglio = apEl.contains(f);
      f.reply.value = ''; f.reply.blur(); cfAlta(f.reply); f.querySelector('.cmf-q').innerHTML = ''; ultimaMia = id;
      setPath(`posts/${f.dataset.id}/comments/${id}`, { author: me(), text: v, at: Date.now(), ...(a && (p.comments || {})[a] ? { a } : {}) })
        .catch(() => { if (nelFoglio && f.isConnected) { if (!f.reply.value) { f.reply.value = v; cfAlta(f.reply); if (a) rispondiA(f.dataset.id, a); } return; } keptDrafts[`reply|${f.dataset.id}|reply`] = v; lastSig = ''; render(); }); // non salvato: il testo torna nella casella
      return;
    }
    if (f.dataset.form === 'photo') {
      if (!pendingPhoto) return;
      const v = f.text.value.trim(), data = pendingPhoto;
      f.querySelector('[type="submit"]').disabled = true;
      savePhoto(data, 'casa').then(fid => setPath(`posts/${uid()}`, { type: 'post', ...(v ? { text: v } : {}), foto: fid, author: me(), at: Date.now() }))
        .then(() => { pendingPhoto = null; photoText = ''; closeSheet(); if (screen !== 'bacheca') go('bacheca'); toast('Foto pubblicata in Bacheca', 'camera'); })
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
      ultimaMia = uid();
      setPath(`posts/${ultimaMia}`, { type: 'post', text: v, author: me(), at: Date.now() }).then(() => toast('Pubblicato in Bacheca', 'send')).catch(() => openPostSheet(v));
      if (f.closest('#sheet')) { closeSheet(); if (screen !== 'bacheca') go('bacheca'); }
    }
  });

  document.addEventListener('change', e => {
    if (!mk || !/^mk(Da|Ora)$/.test(e.target.id)) return;
    if (e.target.id === 'mkOra') { mk.ora = e.target.value; return mkPaint('ora'); }
    const [y, m, g] = e.target.value.split('-').map(Number), t = y ? new Date(y, m - 1, g, 12).getTime() : 0;
    if (t >= noon(Date.now())) mk.da = t;
    mkPaint('da');
  });
  document.addEventListener('input', e => {
    if (!mk || !/^mk(Txt|Agg)$/.test(e.target.id)) return;
    mk[e.target.id === 'mkTxt' ? 'txt' : 'agg'] = e.target.value;
    const go = $('#mk .mk-go'); if (go) go.disabled = !mkOk();
    const h = mk.k && e.target.id === 'mkTxt' && $('#mk .mk-hero b'); if (h) h.innerHTML = mkTesta()[1]; // il riquadro in alto segue quello che scrivi
    if (h) document.querySelectorAll('#mk [data-mkperso]').forEach(x => x.classList.toggle('on', x.dataset.mkperso === mk.txt));
  });
  document.addEventListener('keydown', e => { if (mk && e.key === 'Enter' && /^mk(Txt|Agg)$/.test(e.target.id)) { e.preventDefault(); if (e.target.id === 'mkAgg' && mk.agg.trim()) votoAggiungi(); else if (!mk.k) $('#mk [data-mkaltro]').click(); else e.target.blur(); } });
  document.addEventListener('click', e => { if (/^mk(Da|Ora)$/.test(e.target.id)) try { e.target.showPicker(); } catch (x) {} });
  // contatore dei caratteri nel foglio "Scrivi alla casa"
  document.addEventListener('input', e => {
    const c = e.target.form?.querySelector('[data-count]');
    const lu = e.target.form?.querySelector('[data-lung]'); if (lu) lu.hidden = e.target.value.length < 400; // il conto si vede solo quando serve
    if (c && e.target.name === 'text') c.textContent = e.target.value.length;
  });
  // Android, app installata o browser: il tasto Indietro del telefono chiude il foglio o torna alla pagina prima, invece di uscire
  if (isAndroid) {
    const foto = () => document.querySelector('.lightbox'), foglioSu = () => $('#sheet').classList.contains('open') && $('#sheet').dataset.locked !== '1';
    const segna = () => { if ((foto() || foglioSu() || aperto || (state.config && screen !== 'oggi')) && !(history.state || {}).demk) history.pushState({ demk: 1 }, ''); };
    document.addEventListener('click', () => setTimeout(segna, 60));
    window.addEventListener('popstate', () => {
      if ((history.state || {}).demk) return;
      if (foto()) foto().remove(); else if (foglioSu() && $('#sheet').classList.contains('su-dv')) dvPasso($('#sheet form'), false); else if (foglioSu()) closeSheet(); else if (aperto) chiudiAperto(); else if (document.body.classList.contains('has-back')) indietro(); else if (screen !== 'oggi') go('oggi');
      segna();
    });
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { const lb = document.querySelector('.lightbox'); if (lb) return lb.remove(); document.querySelector('.burst')?.click(); if (aperto && $('#sheet').hidden) return chiudiAperto(); closeSheet(); } });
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

  // ---------- Campi di testo: gli stessi gesti dappertutto ----------
  const CAMPO = 'input.input:not([type]), input.input[type="text"], input.input[type="tel"], input.mk-in, input.dock-in';
  const xBtn = document.createElement('button');
  xBtn.type = 'button'; xBtn.className = 'campo-x'; xBtn.tabIndex = -1; xBtn.setAttribute('aria-label', 'Cancella quello che hai scritto'); xBtn.innerHTML = icon('x');
  function campoX(el) { // la x per svuotare, solo nel campo che stai usando
    document.querySelectorAll('.con-x').forEach(x => { if (x !== el) x.classList.remove('con-x'); });
    if (!el || !el.matches?.(CAMPO) || el.readOnly || !el.value || el.closest('.px-big')) { xBtn.remove(); el?.classList?.remove('con-x'); return; }
    const p = el.parentElement;
    if (getComputedStyle(p).position === 'static') p.style.position = 'relative';
    if (xBtn.parentElement !== p) p.append(xBtn);
    el.classList.add('con-x');
    xBtn.style.top = `${el.offsetTop + el.offsetHeight / 2}px`; xBtn.style.left = `${el.offsetLeft + el.offsetWidth - 40}px`;
  }
  xBtn.addEventListener('pointerdown', e => e.preventDefault()); // la tastiera resta aperta
  xBtn.addEventListener('click', e => {
    e.stopPropagation(); e.preventDefault();
    const el = xBtn.parentElement?.querySelector('.con-x');
    if (!el) return;
    el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); el.focus({ preventScroll: true });
  });
  const largo = el => { if (el && el.closest('.px-big')) el.style.width = `${Math.max(1.4, [...(el.value || '0,00')].reduce((n, c) => n + (/[.,]/.test(c) ? .3 : .62), .15))}em`; }; // la cifra resta al centro col suo €
  new MutationObserver(() => { const el = $('#sheet .px-big .input'); if (el && !el.style.width) largo(el); }).observe($('#sheet'), { childList: true, subtree: true });
  const cresci = t => { if (!t.matches('#sheet .textarea')) return; t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight + 2, innerHeight * .4) + 'px'; };
  const scrivibili = f => [...f.querySelectorAll('input.input, textarea')].filter(x => !x.readOnly && !x.disabled && !/^(date|time|month|checkbox|radio|hidden)$/.test(x.type) && x.offsetParent && !x.classList.contains('sr-only'));
  const dopo = el => { const l = el.form && el.closest('#sheet') ? scrivibili(el.form) : [], i = l.indexOf(el); return i < 0 ? null : l.slice(i + 1).find(x => !x.value) || null; };
  const vediCampo = el => { const v = window.visualViewport, z = el.getBoundingClientRect(); if (v && document.activeElement === el && (z.bottom > v.offsetTop + v.height - 12 || z.top < v.offsetTop)) el.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' }); };
  document.addEventListener('focusin', e => {
    const el = e.target;
    if (!el.matches?.('input, textarea')) return campoX(null);
    campoX(el);
    if (el.matches('.input-eur') && !el.readOnly && el.value) setTimeout(() => { if (document.activeElement === el) el.select(); }, 0); // si riscrive subito la cifra
    if (el.matches('#sheet input.input')) el.setAttribute('enterkeyhint', dopo(el) ? 'next' : 'done');
    if (el.matches('.textarea')) cresci(el);
    if (el.closest('#sheet, #gate')) setTimeout(() => { mettiFoglio(); if (!$('#sheet')._kb) vediCampo(el); }, 420);
  });
  document.addEventListener('focusout', e => {
    const el = e.target;
    setTimeout(() => { if (!document.activeElement?.matches?.(CAMPO)) campoX(null); }, 0);
    if (!el.matches?.('.input-eur') || el.readOnly) return;
    const c = parseCents(el.value); // 4.5 diventa 4,50
    if (c > 0) { el.value = (c / 100).toFixed(2).replace('.', ','); el.dispatchEvent(new Event('input', { bubbles: true })); }
  });
  document.addEventListener('input', e => {
    const el = e.target;
    if (!el.matches?.('input, textarea')) return;
    if (document.activeElement === el) campoX(el);
    largo(el);
    if (el.matches('.textarea')) cresci(el);
    if (el.classList.contains('no')) { el.classList.remove('no'); el.removeAttribute('aria-invalid'); el.nextElementSibling?.matches('.campo-no') && el.nextElementSibling.remove(); }
    const err = el.form?.querySelector('.login-err'); // l'errore va via appena correggi
    if (err && err.textContent) { err.textContent = ''; err.classList.remove('on'); }
  });
  // Invio porta al campo dopo; all'ultimo salva
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing || !e.target.matches?.('#sheet input.input')) return;
    const n = dopo(e.target);
    if (n) { e.preventDefault(); n.focus(); }
  });
  // manca qualcosa: lo dice sotto il campo, non con la finestrella del telefono
  let noAt = 0;
  document.addEventListener('invalid', e => {
    const el = e.target, v = el.validity;
    if (!el.matches('input, textarea, select') || !el.offsetParent) return;
    e.preventDefault();
    if (!el.classList.contains('no')) el.insertAdjacentHTML('afterend', `<small class="campo-no" role="alert">${v.valueMissing ? 'Manca questo' : v.tooShort ? `Almeno ${el.minLength} caratteri` : v.rangeUnderflow || v.rangeOverflow ? `Da ${el.min} a ${el.max}` : 'Controlla questo'}</small>`);
    el.classList.add('no'); el.setAttribute('aria-invalid', 'true');
    if (Date.now() - noAt > 200) { noAt = Date.now(); el.focus(); if (moto()) el.animate([{ transform: 'none' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'none' }], { duration: 300 }); }
  }, true);

  boot();
  startFirebase();
  planCheck(navigator.onLine === false ? 300 : 3500);
  // "?post=…", "?go=conti", "?chat=davide": apre quella cosa
  function apriDa(page) {
    if (!me()) return false;
    const [pid, risp] = postDi(page), g = goPage(page), c = new URLSearchParams(page || '').get('chat');
    if (pid) { closeSheet(); vaiPost(pid, risp); return true; }
    if (g) { closeSheet(); go(g); return true; }
    if (c && chatsOn() && PEOPLE[c] && c !== me()) { closeSheet(); chatWith = c; go('chat'); return true; }
    return false;
  }
  navigator.serviceWorker?.addEventListener('message', e => {
    if (!ready) { const q = new URLSearchParams((e.data && e.data.page) || ''); startPage = goPage(e.data && e.data.page); [startPost, startRisp] = postDi(e.data && e.data.page); startChat = q.get('chat'); return; }
    apriDa(e.data && e.data.page);
  });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('firebase-messaging-sw.js').catch(() => {}));
    setTimeout(keepFiles, 9000);
  }
})();

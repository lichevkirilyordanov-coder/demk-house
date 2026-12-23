/* DEMK house: lavora in background sul telefono.
   1) Notifiche anche a sito chiuso (Firebase Cloud Messaging).
   2) Apertura istantanea e funzionamento senza rete: tiene una copia dei file del sito. */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');
importScripts('config.js');

// toccando la notifica: si apre (o torna in primo piano) il sito
// (prima di Firebase: se arriva prima lui, si limita ad aprire l'app e non dice dove andare)
self.addEventListener('notificationclick', e => {
  e.stopImmediatePropagation();
  e.notification.close();
  const url = self.registration.scope;
  const fcm = (e.notification.data && e.notification.data.FCM_MSG) || {};
  // di cosa parla l'avviso: "risposta-abc" = le risposte del messaggio abc
  const m = /^(post|risposta|evento|insieme|guasto|sondaggio|cambio)-([\w-]+)$/.exec(e.notification.tag || '');
  const page = (fcm.data && fcm.data.page) || (m ? `?post=${m[2]}${m[1] === 'risposta' ? '&r=1' : ''}` : ''); // es. "?chat=davide": si apre quella chat
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const w = list.find(c => c.url.startsWith(url));
    if (w) { if (page) w.postMessage({ page }); return w.focus(); }
    return clients.openWindow(url + page);
  }));
});

if (self.CASA_CONFIG && self.CASA_CONFIG.firebase && self.CASA_CONFIG.firebase.apiKey) {
  firebase.initializeApp(self.CASA_CONFIG.firebase);
  firebase.messaging(); // le notifiche con titolo e testo le mostra Firebase da solo
}

const CACHE = 'demk-v2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  const lib = url.hostname === 'www.gstatic.com' || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!same && !lib) return; // database, login, Cloudflare: sempre dalla rete
  // la pagina: prima la rete (così si vede subito la versione nuova), senza rete la copia
  // (se la rete c'è ma non risponde, dopo 4 secondi si apre la copia)
  if (req.mode === 'navigate') {
    const copy = () => caches.match(url.origin + url.pathname, { ignoreVary: true }).then(r => r || caches.match('./', { ignoreVary: true }));
    const net = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(ca => ca.put(url.origin + url.pathname, c)); } return r; });
    e.respondWith(new Promise(ok => {
      const t = setTimeout(() => copy().then(r => r && ok(r)), 4000);
      net.then(r => { clearTimeout(t); ok(r); }, () => { clearTimeout(t); copy().then(r => ok(r || Response.error())); });
    }));
    return;
  }
  // file con versione (?v=), immagini, librerie e font: dalla copia, subito; la rete aggiorna in sottofondo
  e.respondWith(caches.open(CACHE).then(ca => ca.match(req, { ignoreVary: true }).then(hit => {
    const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') ca.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  })));
});

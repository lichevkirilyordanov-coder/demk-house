/* DEMK house: lavora in background sul telefono.
   1) Notifiche anche a sito chiuso (Firebase Cloud Messaging).
   2) Apertura istantanea e funzionamento senza rete: tiene una copia dei file del sito. */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');
importScripts('config.js');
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
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(ca => ca.put(req, c)); } return r; })
      .catch(() => caches.match(req).then(r => r || caches.match('./'))));
    return;
  }
  // file con versione (?v=), immagini, librerie e font: dalla copia, subito; la rete aggiorna in sottofondo
  e.respondWith(caches.open(CACHE).then(ca => ca.match(req).then(hit => {
    const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') ca.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  })));
});

// toccando la notifica: si apre (o torna in primo piano) il sito
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = self.registration.scope;
  const fcm = (e.notification.data && e.notification.data.FCM_MSG) || {};
  const page = (fcm.data && fcm.data.page) || ''; // es. "?chat=davide": si apre quella chat
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const w = list.find(c => c.url.startsWith(url));
    if (w) { if (page) w.postMessage({ page }); return w.focus(); }
    return clients.openWindow(url + page);
  }));
});

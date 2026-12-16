/* DEMK house: riceve le notifiche anche a sito chiuso (Firebase Cloud Messaging). */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');
importScripts('config.js');
firebase.initializeApp(self.CASA_CONFIG.firebase);
firebase.messaging(); // le notifiche con titolo e testo le mostra Firebase da solo

// toccando la notifica: si apre (o torna in primo piano) il sito
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = self.registration.scope;
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const w = list.find(c => c.url.startsWith(url));
    return w ? w.focus() : clients.openWindow(url);
  }));
});

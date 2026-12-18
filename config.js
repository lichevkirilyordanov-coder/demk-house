/* ============================================================
   CASA TURNI · CONFIGURAZIONE
   Senza Firebase il sito funziona lo stesso, ma i dati restano
   solo su questo telefono. Per condividerli tra tutti e 4:
   1. crea un progetto NUOVO su https://console.firebase.google.com
      (non quello del Fanta!)
   2. attiva "Realtime Database"
   3. incolla qui sotto la configurazione web del progetto
   ============================================================ */
self.CASA_CONFIG = {
  // ognuno entra su Firebase come  nome@demk.house  (marco, davide, kiril, enrico)
  emailDomain: 'demk.house',
  firebase: {
    apiKey: "AIzaSyAXFuyY0V8GR3PWjovn2KVSUpV3e4rmkAg",
    authDomain: "demk-house.firebaseapp.com",
    databaseURL: "https://demk-house-default-rtdb.europe-west1.firebasedatabase.app",
    projectId: "demk-house",
    appId: "1:410923055382:web:97eb324052cb9a6e32b837",
    messagingSenderId: "410923055382"
  },
  // NOTIFICHE: chiave "Web Push" (Impostazioni progetto → Cloud Messaging → Certificati push web)
  // NOTIFICHE: indirizzo del "postino" su Cloudflare (lo scrive Claude dopo averlo messo online)
  notifyUrl: "https://demk-notifiche.demk-notifiche.workers.dev",
  vapidKey: "BCm3nTCTpaXl1xzIErc5DgsynEDpoi0EkFjF0-96YBDIxbxpbZmTWyT1QOJxx0vRpaMWyz1C7QrgA_pTH5BTCHM"
};

/* ============================================================
   EVENTI CON COUNTDOWN (in Oggi, sotto il tuo turno)
   - countdownTo: data e ora di arrivo
   - logo: immagine (facoltativa); tapImage: si apre a tutto schermo al tocco
   - fineTesto: cosa scrivere quando arriva a zero
   - active: false per nasconderlo
   ============================================================ */
self.CASA_EVENTS = [
  {
    id: 'capodanno-2027',
    active: true,
    tema: 'stelle', // sfondo notturno con le stelline
    titolo: 'Capodanno 2027',
    sottotitolo: 'Casa DEMK · mezzanotte del 31 dicembre',
    countdownTo: '2027-01-01T00:00:00', // ora italiana
    fineTesto: 'Buon anno, casa DEMK!',
    nascondiDopoGiorni: 1
  },
  {
    id: 'avengers-doomsday',
    active: false, // finito: tenuto qui come esempio
    titolo: 'Avengers: Doomsday',
    sottotitolo: 'Casa DEMK al cinema · 16 dic, ore 22:40',
    countdownTo: '2026-12-16T22:40:00', // ora italiana: inizio del film
    logo: 'img/evento-avengers-doomsday.png',
    tapImage: 'img/evento-avengers-tocco.webp',
    fineTesto: 'Si parte! Buona visione, casa DEMK',
    nascondiDopoGiorni: 1 // dopo l'inizio del film il riquadro resta ancora 1 giorno, poi sparisce
  }
];

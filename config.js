/* ============================================================
   CASA TURNI · CONFIGURAZIONE
   Senza Firebase il sito funziona lo stesso, ma i dati restano
   solo su questo telefono. Per condividerli tra tutti e 4:
   1. crea un progetto NUOVO su https://console.firebase.google.com
      (non quello del Fanta!)
   2. attiva "Realtime Database"
   3. incolla qui sotto la configurazione web del progetto
   ============================================================ */
window.CASA_CONFIG = {
  // ognuno entra su Firebase come  nome@demk.house  (marco, davide, kiril, enrico)
  emailDomain: 'demk.house',
  firebase: {
    apiKey: "",
    authDomain: "",
    databaseURL: "",
    projectId: "",
    appId: ""
  }
};

/* ============================================================
   EVENTI CON COUNTDOWN (in Oggi, sotto il tuo turno)
   - countdownTo: data e ora di arrivo
   - logo: immagine (facoltativa); tapImage: si apre a tutto schermo al tocco
   - fineTesto: cosa scrivere quando arriva a zero
   - active: false per nasconderlo
   ============================================================ */
window.CASA_EVENTS = [
  {
    id: 'avengers-doomsday',
    active: true,
    titolo: 'Avengers: Doomsday',
    sottotitolo: 'Al cinema dal 16 dicembre',
    countdownTo: '2026-12-16T00:00:00',
    logo: 'img/evento-avengers-doomsday.png',
    tapImage: 'img/evento-avengers-tocco.webp',
    fineTesto: 'È uscito! Si va al cinema?',
    nascondiDopoGiorni: 3 // dopo l'uscita il riquadro resta ancora 3 giorni, poi sparisce
  }
];

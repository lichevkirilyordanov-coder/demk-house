/* ============================================================
   CASA DEMK · icone disegnate (24×24, tratto 2, angoli tondi)
   Uso: icon('scopa')  →  <svg …>
   ============================================================ */
window.ICONS = {
  // pulizie
  scopa:   '<path d="M20.8 3.2 13.4 10.6"/><path fill="currentColor" fill-opacity=".28" d="M9.9 9.6l4.5 4.5c.2 3-2.9 6.6-10.9 6.9.3-8 3.4-11.6 6.4-11.4z"/><path d="M6.6 17.6l2.6-2.6M10.6 18.2l1-2.2"/>',
  mocio:   '<path d="M18.6 2.6 15.4 9.6"/><path fill="currentColor" fill-opacity=".28" d="M4.2 9.6h15.6l-1.5 9.9a1.8 1.8 0 0 1-1.8 1.5h-9a1.8 1.8 0 0 1-1.8-1.5z"/><path d="M5 14.2c1.4-1.1 2.7-1.1 4.1 0s2.7 1.1 4.1 0 2.7-1.1 4.1 0 1.2.8 1.7.7"/>',
  bagno:   '<path d="M5 3h5.6v7.2H5z"/><path fill="currentColor" fill-opacity=".28" d="M3.6 10.2h16.8c0 4-3.1 7-7.2 7h-2.4c-4.1 0-7.2-3-7.2-7z"/><path d="M8.6 17l-.9 4h8.6l-.9-4M7.8 5.8v1"/>',
  stella:  '<path d="M12 3.2l2.1 5.7 5.7 2.1-5.7 2.1L12 18.8l-2.1-5.7L4.2 11l5.7-2.1z"/><path d="M19 17.5v3M17.5 19h3"/>',
  divano:  '<path d="M5 11V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3"/><path d="M3.5 11.5a2 2 0 0 1 3.5 1.3V15h10v-2.2a2 2 0 1 1 3.5 1.3V18H3.5z"/><path d="M5.5 18v2M18.5 18v2"/>',
  bolle:   '<circle cx="9" cy="14" r="5"/><circle cx="17" cy="7.5" r="3"/><circle cx="18" cy="16.5" r="1.6"/><path d="M7 12.5a2.5 2.5 0 0 1 2-1.5"/>',
  forbici: '<circle cx="6" cy="6.5" r="2.8"/><circle cx="6" cy="17.5" r="2.8"/><path d="M8.2 8.3L20 18.5M8.2 15.7L20 5.5"/>',
  incolla: '<path d="M8.5 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-1.5"/><path d="M9 3h6v4H9z"/>',
  tondo:   '<circle cx="12" cy="12" r="8.5"/>',
  adesivo: '<path d="M20 12.5V7a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h5.5z"/><path d="M12.5 20v-4.5a3 3 0 0 1 3-3H20"/>',
  ruota:   '<circle cx="12" cy="13" r="8"/><path d="M12 13V5M12 13l6.9 4M12 13l-6.9 4"/><path d="M10 2.2h4L12 5.4z"/>',
  corona:  '<path d="M4 17.5L3 7.5l5 4 4-6.5 4 6.5 5-4-1 10z"/><path d="M4.5 20.5h15"/>',
  fantasma:'<path d="M5 20V11a7 7 0 0 1 14 0v9l-2.4-1.8L14.3 20 12 18.2 9.7 20l-2.3-1.8z"/><path d="M9.5 11h.01M14.5 11h.01"/>',
  // interfaccia
  check:   '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x:       '<path d="M6 6l12 12M18 6 6 18"/>',
  left:    '<path d="M15 5l-7 7 7 7"/>',
  right:   '<path d="M9 5l7 7-7 7"/>',
  scarica: '<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M12 7v7M9 11.5l3 3 3-3"/>',
  condividi: '<path d="M12 14.5V3M8 6.5 12 2.8l4 3.7"/><path d="M8 10H6.5A1.5 1.5 0 0 0 5 11.5v8A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-8a1.5 1.5 0 0 0-1.5-1.5H16"/>',
  cerca:   '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  swap:    '<path d="M7 4 3.5 7.5 7 11"/><path d="M3.5 7.5H16a4 4 0 0 1 4 4"/><path d="M17 20l3.5-3.5L17 13"/><path d="M20.5 16.5H8a4 4 0 0 1-4-4"/>',
  plus:    '<path d="M12 5v14M5 12h14"/>',
  trash:   '<path d="M4.5 7h15M10 3.5h4M6.5 7l1 12.5a1.5 1.5 0 0 0 1.5 1.5h6a1.5 1.5 0 0 0 1.5-1.5l1-12.5"/>',
  logout:  '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 8l-4 4 4 4M6 12h10"/>',
  clock:   '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  calendario: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4M8.5 14.5h.01M12 14.5h.01M15.5 14.5h.01"/>',
  lock:    '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><path d="M12 14.5v2"/>',
  alert:   '<path d="M10.3 4.2 2.9 17a2 2 0 0 0 1.7 3h14.8a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4"/><path d="M12 16.8h.01"/>',
  cart:    '<path d="M2.5 3.5h2.2l2.4 11.2a1.5 1.5 0 0 0 1.5 1.2h8.6a1.5 1.5 0 0 0 1.5-1.1L20.5 8H6"/><circle cx="9" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/>',
  chat:    '<path d="M20.5 11.5c0 4.1-3.8 7.5-8.5 7.5a9.6 9.6 0 0 1-3.2-.5L4 20l1.3-3.7A7.1 7.1 0 0 1 3.5 11.5C3.5 7.4 7.3 4 12 4s8.5 3.4 8.5 7.5z"/>',
  camera:  '<path d="M4 8.5h3.2L9 6h6l1.8 2.5H20v10.5H4z"/><circle cx="12" cy="13.5" r="3.4"/>',
  casa:    '<path d="M4 11 12 4.5l8 6.5"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>',
  tram:    '<path d="M9 2.5h6M12 2.5v3"/><rect x="5" y="5.5" width="14" height="12.5" rx="3"/><path d="M5 11.5h14"/><path d="M8.5 14.8h.01M15.5 14.8h.01"/><path d="M8 18l-2 3.5M16 18l2 3.5"/>',
  send:    '<path d="M4 12 20 4l-5 16-3.5-6.5z"/><path d="M11.5 13.5 20 4"/>',
  luna:    '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  utenti:  '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 5.2a3.5 3.5 0 0 1 0 6.6M18 14a6.5 6.5 0 0 1 3.5 6"/>',
  // spesa
  carta:   '<ellipse cx="8" cy="12" rx="4" ry="7.5"/><path d="M8 4.5h8.5c2.2 0 4 3.4 4 7.5s-1.8 7.5-4 7.5H8"/><circle cx="8" cy="12" r="1.4"/>',
  scottex: '<rect x="6.5" y="3" width="11" height="18" rx="2.5"/><path d="M6.5 8h11M6.5 13h11"/><path d="M17.5 13v6.5h3V13z"/>',
  olio:    '<path d="M10 3h4v3.2l2 3V20a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9.2l2-3z"/><path d="M8 13.5h8"/><path d="M12 16.2c-.9 0-1.4.6-1.4 1.3s.6 1.2 1.4 1.2 1.4-.5 1.4-1.2-.5-1.3-1.4-1.3z"/>',
  piatti:  '<path d="M9 8.5h6V20a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1z"/><path d="M10.5 8.5V5.5h3.5M14 5.5l2.5-1.5"/><path d="M9 13h6"/>',
  sacchi:  '<path d="M8 7C5 11 4.2 15.8 6 19.2a2 2 0 0 0 1.8 1.3h8.4a2 2 0 0 0 1.8-1.3c1.8-3.4 1-8.2-2-12.2"/><path d="M8 7l2-3.5h4L16 7z"/><path d="M10 12c1 .7 3 .7 4 0"/>',
  sapone:  '<rect x="6.5" y="10" width="11" height="11" rx="2.5"/><path d="M12 10V6.5h4.5M9.5 6.5H14"/><path d="M9.5 15.5h5"/>',
  candeggina: '<path d="M7.5 8h7l3.5 4V20a1 1 0 0 1-1 1H7.5a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><path d="M9 8V4.5h4V8"/><path d="M14.5 8 18 4.5"/><path d="M9.5 15h5"/>',
  sale:    '<path d="M8 10h8l-1.2 10.5H9.2z"/><path d="M8 10a4 4 0 0 1 8 0"/><path d="M11 6.8h.01M13 6.8h.01M12 5h.01"/>',
  caffe:   '<path d="M4 9.5h12V15a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 11h1.8a2.2 2.2 0 0 1 0 4.4H16"/><path d="M8 3.5c-.8 1 .8 2 0 3M12 3.5c-.8 1 .8 2 0 3"/>',
  spugna:  '<rect x="3" y="8" width="18" height="10" rx="3"/><path d="M3 12.5h18"/><path d="M7 15.3h.01M11 15.6h.01M15 15.2h.01M18 15.6h.01"/>',
  bucato:  '<path d="M8.5 3.5 3.5 6.5l2 4 2.5-1V20.5h8V9.5l2.5 1 2-4-5-3a3.5 3.5 0 0 1-7 0z"/>',
  pasta:   '<path d="M3 11.5h18a9 9 0 0 1-18 0z"/><path d="M7 11.5c0-3.5 2.2-6 5-6s5 2.5 5 6"/><path d="M10 11.5c0-2 .8-3.5 2-3.5s2 1.5 2 3.5"/>',
  pacco:   '<path d="M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="M3.5 7.5 12 11.5l8.5-4M12 11.5v9"/>',
  // reazioni
  up:      '<path d="M7.5 11v9.5H4V11z"/><path d="M7.5 11 11 3.5a2.2 2.2 0 0 1 2.2 2.2V9.5h5.2a2 2 0 0 1 2 2.3l-1.2 6.9a2.2 2.2 0 0 1-2.2 1.8H7.5"/>',
  cuore:   '<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/>',
  ride:    '<circle cx="12" cy="12" r="8.5"/><path d="M7.5 13h9a4.5 4.5 0 0 1-9 0z"/><path d="M8.3 9.2l1.7 1M15.7 9.2l-1.7 1"/>',
  bleah:   '<circle cx="12" cy="12" r="8.5"/><path d="M8 16c1.3-1.2 2.7 1 4 0s2.7 1.2 4 0"/><path d="M8 9.5h2.2M13.8 9.5H16"/>'
};

window.icon = function (name, cls) {
  return '<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (window.ICONS[name] || window.ICONS.pacco) + '</svg>';
};

// icone per eventi e azioni al volo (niente emoji: tutto disegnato nello stesso stile)
Object.assign(window.ICONS, {
  cena:    '<path d="M7 3v7a2 2 0 0 0 2 2v9"/><path d="M5 3v5M9 3v5M7 3v5"/><path d="M17 21V3c-2.2 1.2-3.5 3.6-3.5 7v4H17"/>',
  film:    '<rect x="3.5" y="9" width="17" height="11" rx="2"/><path d="M3.5 9 19 4.5l.8 2.8L4.3 11.8"/><path d="M8 5.8l2.2 3M13 4.4l2.2 3"/>',
  festa:   '<path d="M4 20l4.5-12 7.5 7.5z"/><path d="M14 4.5c.6 1.4.4 2.6-.6 3.5M19.5 10c-1.4-.6-2.6-.4-3.5.6"/><path d="M17 3.5v1.5M20.5 7H19M10.5 3l.6 1.4"/>',
  palla:   '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5l3.4 2.5-1.3 4h-4.2l-1.3-4z"/><path d="M12 3.5v4M15.4 10l4.3-1.5M14.1 14l2.6 3.6M9.9 14l-2.6 3.6M8.6 10 4.3 8.5"/>',
  fuochi:  '<path d="M12 12V3M12 12l6.4-6.4M12 12h9M12 12l6.4 6.4M12 12v9M12 12l-6.4 6.4M12 12H3M12 12 5.6 5.6"/><circle cx="12" cy="12" r="2"/>',
  eye:     '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff:  '<path d="M4 4l16 16"/><path d="M9.9 5.8A9.7 9.7 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.7 3.5M6.6 6.9C3.9 8.6 2.5 12 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.1-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  more:    '<circle cx="5.5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18.5" cy="12" r="1.6"/>',
  pin:     '<path d="M9 3.5h6l-1 5.5 3.5 3.5v1.5h-11V12.5L10 9z"/><path d="M12 14v6.5"/>',
  matita:  '<path d="M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5z"/><path d="M13.5 7l3 3"/>',
  grafico: '<path d="M4 20h16"/><rect x="5.5" y="11" width="3.5" height="6.5" rx="1"/><rect x="10.25" y="6" width="3.5" height="11.5" rx="1"/><rect x="15" y="13.5" width="3.5" height="4" rx="1"/>',
  sole:    '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>',
  valigia: '<rect x="3.5" y="7.5" width="17" height="12.5" rx="2.5"/><path d="M9 7.5V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5v2"/><path d="M8 7.5v12.5M16 7.5v12.5"/>',
  fiamma:  '<path d="M12 21c-3.6 0-6.5-2.6-6.5-6.2 0-3.3 2.4-5.4 3.8-8.3.4 1.9 1.3 3 2.4 3.6.3-2.8 1.6-5 3.3-6.6.2 3.2 3.5 5.6 3.5 10.4C18.5 18.1 15.6 21 12 21z"/><path d="M12 21c-1.6 0-2.8-1.2-2.8-2.8 0-1.8 1.5-2.6 2.2-4.2.9 1 1.2 1.6 1.6 2.6.5-.5.9-1 1.1-1.7.5.9.7 1.9.7 3.3 0 1.6-1.2 2.8-2.8 2.8z"/>',
  lampadina: '<path d="M9 17.5h6M9.8 20.5h4.4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V17h5.2v-1.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/>',
  goccia:  '<path d="M12 3.2s6 6.6 6 11.1a6 6 0 0 1-12 0c0-4.5 6-11.1 6-11.1z"/><path d="M9.2 14.8a3 3 0 0 0 2.6 2.7"/>',
  nowifi:  '<path d="M3 9.2a13.5 13.5 0 0 1 5-3.2"/><path d="M12.5 5.2A13.5 13.5 0 0 1 21 9.2"/><path d="M6.2 12.6a8.8 8.8 0 0 1 4.3-2.2"/><path d="M15.6 11.2a8.8 8.8 0 0 1 2.2 1.4"/><path d="M9.4 16a4.2 4.2 0 0 1 5.2 0"/><circle cx="12" cy="19.2" r="1.1"/><path d="M4.5 3.5l15 17"/>',
  faccina: '<circle cx="12" cy="12" r="8.5"/><path d="M8.6 14.2a4.2 4.2 0 0 0 6.8 0"/><path d="M9.2 9.6v.4"/><path d="M14.8 9.6v.4"/>',
  wifi:    '<path d="M3 9.2a13.5 13.5 0 0 1 18 0"/><path d="M6.2 12.6a8.8 8.8 0 0 1 11.6 0"/><path d="M9.4 16a4.2 4.2 0 0 1 5.2 0"/><circle cx="12" cy="19.2" r="1.1"/>',
  telefono: '<path d="M6.6 3.8h2.6l1.4 4-2 1.4a11.5 11.5 0 0 0 6.2 6.2l1.4-2 4 1.4v2.6a2 2 0 0 1-2 2A15.6 15.6 0 0 1 4.6 5.8a2 2 0 0 1 2-2z"/>',
  doc:     '<path d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8z"/><path d="M14 3.5V8h4.5M8.8 12.5h6.4M8.8 16h4.2"/>',
  mappa:   '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
  attrezzi: '<path d="M20.3 7.4a4.7 4.7 0 0 1-6.3 5l-6.3 6.3a2 2 0 0 1-2.9-2.9l6.3-6.3a4.7 4.7 0 0 1 5-6.3l-2.7 2.7.6 2.6 2.6.6z"/>',
  euro:    '<path d="M17.5 7a6.8 6.8 0 1 0 0 10"/><path d="M4 10.3h9.5M4 13.7h8.5"/>',
  porta:   '<path d="M6 20.5v-16a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v16"/><path d="M3.5 20.5h17"/><circle cx="14.6" cy="12.4" r="1"/>',
  copia:   '<rect x="8.5" y="8.5" width="11" height="11" rx="2.2"/><path d="M15.5 8.5V6.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2"/>'
});

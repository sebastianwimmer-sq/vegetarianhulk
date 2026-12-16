/* Start: drei Welten als drei Türen, die Wahl ist der erste Schritt des Wegs. Das Schild trägt immer den Namen der Welt;
   wer schon unterwegs ist, liest darunter, wo es weitergeht. */
(function () {
  // Die Türen reichen bis an den Falz: Resthöhe unter der Reihe messen
  var reihe = document.querySelector('.zimmer-reihe');
  function rest() { if (!reihe) return; var oben = reihe.getBoundingClientRect().top + window.scrollY; document.documentElement.style.setProperty('--rest', Math.round(window.innerHeight - oben - 14) + 'px'); }
  rest(); addEventListener('resize', rest); if (document.fonts) document.fonts.ready.then(rest);
})();
(function () {
  var EN = (document.documentElement.lang || '').indexOf('en') === 0;
  var zimmer = document.querySelectorAll('.zimmer[data-welt]'); if (!zimmer.length || VB.istBeispiel()) return;
  var w = VB.weg(), jetzt = VB.welt();
  [].forEach.call(zimmer, function (a) {
    var id = a.getAttribute('data-welt'), tun = a.querySelector('.ztun'), welt = VB.welten.filter(function (x) { return x.id === id; })[0], zusatz = '';
    if (w.fertig) { a.href = welt.datei; if (id === jetzt) zusatz = EN ? 'your board' : 'dein Board'; }
    else if (w.schritt > 1 && id === jetzt) zusatz = w.schritt <= 6 ? (EN ? 'continue at area ' + w.schritt : 'weiter bei Bereich ' + w.schritt) : (EN ? 'almost done' : 'fast fertig');
    if (!zusatz) return;
    var z = document.createElement('span'); z.className = 'zweiter'; z.textContent = zusatz; tun.insertAdjacentElement('afterend', z);
    a.classList.add('deins');
  });
})();

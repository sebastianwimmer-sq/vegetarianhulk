/* Start: drei Welten, die Wahl ist der erste Schritt des Wegs. Halb gegangen → in jeder Welt dort weiter; fertig → zum eigenen Board. */
(function () {
  var EN = (document.documentElement.lang || '').indexOf('en') === 0;
  var zimmer = document.querySelectorAll('.zimmer[data-welt]'); if (!zimmer.length || VB.istBeispiel()) return;
  var w = VB.weg(), jetzt = VB.welt();
  [].forEach.call(zimmer, function (a) {
    var id = a.getAttribute('data-welt'), tun = a.querySelector('.ztun'), welt = VB.welten.filter(function (x) { return x.id === id; })[0];
    if (w.fertig) { a.href = welt.datei; tun.textContent = id === jetzt ? (EN ? 'Open your board' : 'Zu deinem Board') : (EN ? 'See it here' : 'Hier ansehen'); return; }
    if (w.schritt > 1 && id === jetzt) tun.textContent = w.schritt <= 6 ? (EN ? 'Continue with area ' + w.schritt : 'Weiter bei Bereich ' + w.schritt) : (EN ? 'Continue' : 'Weiter');
    else if (w.schritt > 1) tun.textContent = EN ? 'Continue here' : 'Hier weiter';
  });
})();

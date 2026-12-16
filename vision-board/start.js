/* Start: eine Handlung. Neu → Weg von vorn; halb gegangen → dort weiter; fertig → zum eigenen Board. */
(function () {
  var EN = (document.documentElement.lang || '').indexOf('en') === 0, a = document.getElementById('los'); if (!a || VB.istBeispiel()) return;
  var w = VB.weg(), ziel = VB.welten.filter(function (x) { return x.id === VB.welt(); })[0] || VB.welten[0];
  if (w.fertig) { a.href = ziel.datei; a.textContent = (EN ? 'Open your board · ' : 'Zu deinem Board · ') + ziel.name; return; }
  if (w.schritt > 1) a.textContent = w.schritt <= 6 ? (EN ? 'Continue with area ' + w.schritt + ' of 6' : 'Weiter bei Bereich ' + w.schritt + ' von 6') : (EN ? 'Continue' : 'Weiter, fast fertig');
})();

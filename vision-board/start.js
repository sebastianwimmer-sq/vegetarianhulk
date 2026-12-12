(function () {
  var w = VB.welt(), ziel = VB.welten.filter(function (x) { return x.id === w; })[0];
  if (!ziel) return;
  var a = document.getElementById('weiter-a'); a.href = ziel.datei; a.textContent = ((document.documentElement.lang || '').indexOf('en') === 0 ? 'Continue in ' : 'Weiter in ') + ziel.name;
  document.getElementById('weiter').classList.add('da');
  var karte = document.querySelector('.welt[data-welt="' + w + '"]'); if (karte) karte.classList.add('zuletzt');
})();

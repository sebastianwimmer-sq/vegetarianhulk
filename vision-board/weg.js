/* Vision Board 2027 · geführter Weg (Plan 16.12., Sebis Ja „Passt, Klick-Entwurf bauen“).
   Ein Schirm je Schritt: 1–6 die Bereiche (Bild, Wunsch, Hindernis, Wenn-dann), 7 Bucket List, 8 Welt mit dem eigenen
   Inhalt wählen, 9 fertig mit dem Sperrbild als Hauptknopf. Der Stand liegt in VB (gleicher Speicher wie die Welten). */
(function () {
  'use strict';
  var EN = (document.documentElement.lang || '').indexOf('en') === 0;
  var T = EN ? {
    bereich: 'Area', von: 'of', weiter: 'Next', zurueck: 'Back', ueberspringen: 'Skip',
    listeTitel: 'What do you want to experience in 2027?', listeUnter: 'Things you want to do once. You tick them off when they have happened.',
    listePlatz: ['Watch the sunrise from a summit', 'Sleep one night in a winter room', 'Swim in a mountain lake in October'], listeSchon: 'Already on your list',
    weltTitel: 'Where should your board hang?', weltUnter: 'All three carry what you just wrote. You can switch later.',
    welten: { huette: 'Prints on the wooden wall of a hut', nebel: 'Pictures floating above the valley', buch: 'A linen book with a stamp for each area' },
    malt: 'Painting your lock screen …',
    fertigTitel: 'Your year is set.', fertigUnter: 'Save the lock screen. On the iPhone: open the image, Share, Use as Wallpaper.',
    speichern: 'Save lock screen', zumBoard: 'Open your board', andereWelt: 'Other world',
    wieder: 'Come back when you have done something. Then you tick it off on your board.',
    leer: 'still open', schritt: 'Step', liste: 'Bucket List', welt: 'World', fertig: 'Done'
  } : {
    bereich: 'Bereich', von: 'von', weiter: 'Weiter', zurueck: 'Zurück', ueberspringen: 'Überspringen',
    listeTitel: 'Was willst du 2027 erleben?', listeUnter: 'Dinge, die du einmal machen willst. Du hakst sie ab, wenn es passiert ist.',
    listePlatz: ['Sonnenaufgang auf einem Gipfel', 'Eine Nacht im Winterraum', 'Im Oktober in einem Bergsee baden'], listeSchon: 'Schon auf deiner Liste',
    weltTitel: 'Wo soll dein Board hängen?', weltUnter: 'Alle drei tragen, was du gerade geschrieben hast. Wechseln kannst du später.',
    welten: { huette: 'Abzüge an der Holzwand einer Hütte', nebel: 'Bilder schweben über dem Tal', buch: 'Ein Leinenbuch mit Stempel je Bereich' },
    malt: 'Dein Sperrbild wird gemalt …',
    fertigTitel: 'Dein Jahr steht.', fertigUnter: 'Speicher das Sperrbild. Auf dem iPhone: Bild öffnen, Teilen, Als Hintergrund.',
    speichern: 'Sperrbild speichern', zumBoard: 'Zu deinem Board', andereWelt: 'Andere Welt',
    wieder: 'Komm wieder, wenn du etwas geschafft hast. Dann hakst du es auf deinem Board ab.',
    leer: 'noch offen', schritt: 'Schritt', liste: 'Bucket List', welt: 'Welt', fertig: 'Fertig'
  };
  // Beispiele als graue Platzhalter (Plan: „Beispiel als grauer Platzhalter“), nie als vorausgefüllter Text
  var PLATZ = EN ? {
    berg: ['Walk the Jubiläumsgrat in August, in a single day.', 'After work I have no drive during the week.', 'When I get home on Tuesdays, I put my running shoes on before I sit down.'],
    arbeit: ['A project of my own that keeps running without me.', 'I start too many things at once.', 'When a new idea comes up, I put it on the list and finish what I started.'],
    menschen: ['One evening a month with the lads, no phones.', 'Finding a date costs me more energy than the evening.', 'When the month starts, I send the date before anyone asks.'],
    glaube: ['Ten minutes of quiet with the Bible every morning.', 'My phone lies next to the bed and is quicker.', 'When the alarm goes off, my phone goes to the kitchen first.'],
    orte: ['Three nights in a hut I have never been to.', 'I plan too late and everything is booked.', 'When January starts, I book the hut first.'],
    gefuehl: ['Stay calmer when things get tight.', 'I answer straight away instead of breathing.', 'When my pulse goes up, I count to five before I say anything.']
  } : {
    berg: ['Im August den Jubiläumsgrat gehen, an einem Tag.', 'Nach der Arbeit fehlt mir unter der Woche der Antrieb.', 'Wenn ich dienstags heimkomme, ziehe ich sofort die Laufschuhe an.'],
    arbeit: ['Ein eigenes Projekt, das ohne mich weiterläuft.', 'Ich fange zu viel gleichzeitig an.', 'Wenn eine neue Idee kommt, schreibe ich sie auf und mache erst das Angefangene fertig.'],
    menschen: ['Einmal im Monat ein Abend mit den Jungs, ohne Handy.', 'Termine finden kostet mich mehr Kraft als das Treffen.', 'Wenn der Monat anfängt, schicke ich den Termin, bevor jemand fragt.'],
    glaube: ['Jeden Morgen zehn Minuten Stille mit der Bibel.', 'Das Handy liegt neben dem Bett und ist schneller.', 'Wenn der Wecker klingelt, kommt das Handy zuerst in die Küche.'],
    orte: ['Drei Nächte auf einer Hütte, die ich noch nicht kenne.', 'Ich plane zu spät und alles ist ausgebucht.', 'Wenn der Januar anfängt, reserviere ich zuerst die Hütte.'],
    gefuehl: ['Ruhiger werden, wenn es eng wird.', 'Ich antworte sofort, statt durchzuatmen.', 'Wenn mein Puls steigt, zähle ich bis fünf, bevor ich etwas sage.']
  };
  var BEREICHE = 6, LISTE = 7, WELT = 8, FERTIG = 9;
  var buehne = document.getElementById('buehne'), stufe = document.getElementById('stufe'), leiste = document.getElementById('leiste');
  var vor = document.getElementById('vor'), rueck = document.getElementById('rueck');
  var vorschau = {};   // Sperrbild je Welt als Blob-URL, einmal gemalt je Besuch von Schritt 8

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function ruhig() { return VB.ruhig(); }

  if (VB.nurLesen()) { location.replace('./'); return; }
  if (VB.istBeispiel()) VB.leeren();   // der Weg beginnt mit einem eigenen, leeren Board; das Beispiel steht nur als Platzhalter da
  var schritt = VB.weg().schritt || 1;

  function stufeZeigen() {
    stufe.textContent = schritt <= BEREICHE ? T.bereich + ' ' + schritt + ' ' + T.von + ' ' + BEREICHE : schritt === LISTE ? T.liste : schritt === WELT ? T.welt : T.fertig;
    leiste.style.setProperty('--teil', Math.min(schritt, FERTIG) / FERTIG);
  }

  function bereichSchirm(b) {
    var k = el('article', 'karte'), p = PLATZ[b.id] || ['', '', ''];
    var abzug = el('div', 'abzug'), img = el('img'); img.src = b.bild; img.alt = ''; img.width = 900; img.height = 600; abzug.appendChild(img); k.appendChild(abzug);
    var foto = el('div', 'foto'); foto.setAttribute('data-vb-foto', b.id); k.appendChild(foto);
    var h = el('h1', 'name', b.name); h.id = 'titel'; k.appendChild(h);
    VB.felder.forEach(function (f, i) {
      var id = 'f-' + f.id, lab = el('label', 'feld'); lab.htmlFor = id;
      lab.appendChild(el('span', 't', f.titel)); lab.appendChild(el('span', 'h', f.hilfe));
      var ta = el('textarea'); ta.id = id; ta.rows = 2; ta.maxLength = 280; ta.value = b[f.id] || ''; ta.placeholder = p[i] || '';
      ta.addEventListener('input', function () { VB.setze(b.id, f.id, ta.value); });
      k.appendChild(lab); k.appendChild(ta);
    });
    return k;
  }

  function listeSchirm() {
    var k = el('article', 'karte karte-liste');
    var h = el('h1', 'name', T.listeTitel); h.id = 'titel'; k.appendChild(h); k.appendChild(el('p', 'unter', T.listeUnter));
    var da = VB.liste();
    if (da.length) {
      k.appendChild(el('p', 'schon', T.listeSchon));
      var ol = el('ul', 'schon-liste'); da.forEach(function (e) { ol.appendChild(el('li', '', e.t)); }); k.appendChild(ol);
    }
    T.listePlatz.forEach(function (ph, i) {
      var inp = el('input', 'eintrag'); inp.type = 'text'; inp.maxLength = VB.listeText; inp.placeholder = ph; inp.setAttribute('aria-label', T.liste + ' ' + (i + 1));
      inp.addEventListener('input', knopfText); k.appendChild(inp);
    });
    return k;
  }
  function listeUebernehmen() {
    buehne.querySelectorAll('input.eintrag').forEach(function (i) { if (i.value.trim()) VB.listeNeu(i.value); });
  }

  function weltSchirm() {
    var k = el('div', 'welten-wahl');
    var h = el('h1', 'name hell', T.weltTitel); h.id = 'titel'; k.appendChild(h); k.appendChild(el('p', 'unter hell', T.weltUnter));
    var reihe = el('div', 'reihe');
    VB.welten.forEach(function (w) {
      var a = el('button', 'welt'); a.type = 'button'; a.dataset.welt = w.id;
      var rahmen = el('span', 'handy'), img = el('img'); img.alt = ''; img.width = 1179; img.height = 2556;
      img.src = vorschau[w.id] || ''; if (!vorschau[w.id]) rahmen.classList.add('malt');
      rahmen.appendChild(img); rahmen.appendChild(el('span', 'uhr', '7:30')); a.appendChild(rahmen);
      a.appendChild(el('span', 'wn', w.name)); a.appendChild(el('span', 'wt', T.welten[w.id]));
      a.addEventListener('click', function () { try { localStorage.setItem('vb2027-welt', w.id); } catch (e) {} gehe(FERTIG); });
      reihe.appendChild(a);
    });
    k.appendChild(reihe);
    malen(reihe);
    return k;
  }
  // Nacheinander malen, nie drei große Leinwände zugleich (iPhone-Speicher)
  function malen(reihe) {
    VB.welten.reduce(function (kette, w) {
      return kette.then(function () {
        if (vorschau[w.id]) return null;
        return VB.sperrbild(w.id).then(function (blob) {
          vorschau[w.id] = URL.createObjectURL(blob);
          var r = reihe.querySelector('[data-welt="' + w.id + '"] .handy'); if (!r) return;
          r.querySelector('img').src = vorschau[w.id]; r.classList.remove('malt');
        });
      });
    }, Promise.resolve()).catch(function () { /* Vorschau fehlt: die Wahl geht trotzdem */ });
  }

  function gewaehlt() { var w = VB.welt(); return VB.welten.filter(function (x) { return x.id === w; })[0] || VB.welten[0]; }
  function fertigSchirm() {
    var w = gewaehlt(), k = el('div', 'fertig');
    var rahmen = el('span', 'handy gross'), img = el('img'); img.alt = ''; img.width = 1179; img.height = 2556; rahmen.appendChild(img); rahmen.appendChild(el('span', 'uhr', '7:30'));
    if (vorschau[w.id]) img.src = vorschau[w.id]; else { rahmen.classList.add('malt'); VB.sperrbild(w.id).then(function (b) { vorschau[w.id] = URL.createObjectURL(b); img.src = vorschau[w.id]; rahmen.classList.remove('malt'); }); }
    var text = el('div', 'text');
    var h = el('h1', 'name hell', T.fertigTitel); h.id = 'titel'; text.appendChild(h); text.appendChild(el('p', 'unter hell', T.fertigUnter));
    var sp = el('button', 'haupt', T.speichern); sp.type = 'button'; sp.id = 'speichern';
    sp.addEventListener('click', function () {
      sp.disabled = true; sp.textContent = T.malt;
      VB.sperrbildSpeichern(w.id).then(function (t) { sp.textContent = t; setTimeout(function () { sp.textContent = T.speichern; sp.disabled = false; }, 2400); });
    });
    text.appendChild(sp);
    var neben = el('p', 'neben');
    var zum = el('a', '', T.zumBoard + ' · ' + w.name); zum.href = w.datei; neben.appendChild(zum);
    var andere = el('button', 'leise', T.andereWelt); andere.type = 'button'; andere.addEventListener('click', function () { gehe(WELT); }); neben.appendChild(andere);
    text.appendChild(neben);
    text.appendChild(el('p', 'wieder hell', T.wieder));
    k.appendChild(rahmen); k.appendChild(text);
    VB.wegSetze({ fertig: true });
    return k;
  }

  function knopfText() {
    if (schritt !== LISTE) return;
    var etwas = [].some.call(buehne.querySelectorAll('input.eintrag'), function (i) { return i.value.trim(); });
    vor.textContent = etwas || VB.liste().length ? T.weiter : T.ueberspringen;
  }

  function bauen() {
    if (schritt <= BEREICHE) return bereichSchirm(VB.bereiche()[schritt - 1]);
    if (schritt === LISTE) return listeSchirm();
    if (schritt === WELT) return weltSchirm();
    return fertigSchirm();
  }
  function zeigen(richtung) {
    var alt = buehne.firstElementChild, neu = bauen();
    neu.classList.add('schirm'); document.body.dataset.schritt = schritt <= BEREICHE ? 'bereich' : schritt === LISTE ? 'liste' : schritt === WELT ? 'welt' : 'fertig';
    if (alt && !ruhig()) {
      alt.classList.add(richtung < 0 ? 'geht-rechts' : 'geht-links');
      neu.classList.add(richtung < 0 ? 'kommt-links' : 'kommt-rechts');
      setTimeout(function () { if (alt.parentNode) alt.remove(); }, 520);
    } else if (alt) alt.remove();
    buehne.appendChild(neu);
    stufeZeigen();
    vor.hidden = schritt >= WELT; rueck.hidden = schritt === 1 || schritt === FERTIG;
    vor.textContent = T.weiter; knopfText();
    var t = document.getElementById('titel'); if (t && alt) { t.tabIndex = -1; t.focus({ preventScroll: true }); }
    window.scrollTo(0, 0);
  }
  function gehe(n) {
    var r = n < schritt ? -1 : 1;
    schritt = Math.max(1, Math.min(FERTIG, n));
    VB.wegSetze({ schritt: schritt });
    zeigen(r);
  }
  vor.addEventListener('click', function () { if (schritt === LISTE) listeUebernehmen(); gehe(schritt + 1); });
  rueck.addEventListener('click', function () { gehe(schritt - 1); });
  zeigen(1);
})();

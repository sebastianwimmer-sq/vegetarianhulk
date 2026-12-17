/* Vision Board 2027 · geführter Weg (Plan 16.12., Sebis Ja „Passt, Klick-Entwurf bauen“).
   Ein Schirm je Schritt: 1–6 die Bereiche (Bild, Wunsch, Hindernis, Wenn-dann), 7 Bucket List, 8 Welt mit dem eigenen
   Inhalt wählen, 9 fertig mit dem Sperrbild als Hauptknopf. Der Stand liegt in VB (gleicher Speicher wie die Welten). */
(function () {
  'use strict';
  var EN = (document.documentElement.lang || '').indexOf('en') === 0;
  var T = EN ? {
    bereich: 'Area', von: 'of', weiter: 'Next', zurueck: 'Back', ueberspringen: 'Skip',
    listeTitel: 'What do you want to experience in 2027?', listeUnter: 'Things you want to do once. You tick them off when they have happened.',
    listePlatz: ['Sunrise on a summit', 'Sleep one night in a winter room', 'Swim in a lake in October'], listeSchon: 'Already on your list',
    weltTitel: 'Where should your board hang?', weltUnter: 'All three carry what you just wrote. You can switch later.',
    welten: { huette: 'Prints on the wooden wall of a hut', nebel: 'Pictures floating above the valley', buch: 'A linen book with a stamp for each area' },
    malt: 'Painting your lock screen …',
    fertigTitel: 'Your year is set.',
    was: 'Put it on your lock screen and you see your six areas every time you pick up your phone.',
    gespeichertJetzt: 'Saved, it is in your photos. One more step: on an iPhone open it, Share, Use as Wallpaper. On Android: open it, Set as wallpaper.',
    speichern: 'Save lock screen', zumBoard: 'Open your board', andereWelt: 'Switch world', waehlen: 'Hang it here',
    alle: 'All six areas have a plan.', teils: function (n) { return n + ' of 6 areas have a plan.'; }, keine: 'Your six areas are still waiting for you, you can fill them in on your board any time.',
    listeZahl: function (n) { return n === 1 ? ' One thing is on your bucket list.' : n ? ' ' + n + ' things are on your bucket list.' : ''; },
    start: 'Back to the start',
    leer: 'still open', schritt: 'Step', liste: 'Bucket List', welt: 'World', fertig: 'Arrived',
    zaehler: function (n) { return 'Area ' + n + ' of 6'; }, letzter: 'Then your lock screen is ready',
    zettel: 'Your photo goes here', karteHinweis: 'One sentence per line is enough, and you can leave any of it empty.',
    beispiel: 'This is what a finished area looks like: your photo in front, your plan on the back.', beispielSatz: 'Three nights in a hut I have never been to.',
    hand: 'Your board waits for you in this browser. Open this address again and everything is there.',
    spaeter: ['Done something? Tick it off on your board.', 'Other photo or text: tap a picture on your board.', 'Another world: Switch world, here or on your board under More.']
  } : {
    bereich: 'Bereich', von: 'von', weiter: 'Weiter', zurueck: 'Zurück', ueberspringen: 'Überspringen',
    listeTitel: 'Was willst du 2027 erleben?', listeUnter: 'Dinge, die du einmal machen willst. Du hakst sie ab, wenn es passiert ist.',
    listePlatz: ['Sonnenaufgang am Gipfel', 'Eine Nacht im Winterraum', 'Im Oktober im Bergsee baden'], listeSchon: 'Schon auf deiner Liste',
    weltTitel: 'Wo soll dein Board hängen?', weltUnter: 'Alle drei tragen, was du gerade geschrieben hast. Wechseln kannst du später.',
    welten: { huette: 'Abzüge an der Holzwand einer Hütte', nebel: 'Bilder schweben über dem Tal', buch: 'Ein Leinenbuch mit Stempel je Bereich' },
    malt: 'Dein Sperrbild wird gemalt …',
    fertigTitel: 'Dein Jahr steht.',
    was: 'Leg es als Sperrbild aufs Handy, dann siehst du deine sechs Bereiche jedes Mal, wenn du draufschaust.',
    gespeichertJetzt: 'Gespeichert, es liegt in deinen Fotos. Jetzt noch setzen: am iPhone Bild öffnen, Teilen, Als Hintergrundbild. Bei Android: Bild öffnen, Als Hintergrund festlegen.',
    speichern: 'Sperrbild speichern', zumBoard: 'Dein Board ansehen', andereWelt: 'Welt wechseln', waehlen: 'Hier aufhängen',
    alle: 'Alle sechs Bereiche haben einen Plan.', teils: function (n) { return n + ' von 6 Bereichen haben einen Plan.'; }, keine: 'Deine sechs Bereiche warten noch auf dich, ausfüllen kannst du sie jederzeit auf deinem Board.',
    listeZahl: function (n) { return n === 1 ? ' Auf deiner Bucket List steht eine Sache.' : n ? ' Auf deiner Bucket List stehen ' + n + ' Dinge.' : ''; },
    start: 'Zurück zum Anfang',
    leer: 'noch offen', schritt: 'Schritt', liste: 'Bucket List', welt: 'Welt', fertig: 'Angekommen',
    zaehler: function (n) { return 'Bereich ' + n + ' von 6'; }, letzter: 'Danach wartet dein Sperrbild',
    zettel: 'Dein Foto kommt hier hin', karteHinweis: 'Ein Satz je Zeile reicht, und leer lassen geht auch.',
    beispiel: 'So sieht ein fertiger Bereich aus: vorn dein Foto, hinten dein Plan.', beispielSatz: 'Drei Nächte auf einer Hütte, die ich noch nicht kenne.',
    hand: 'Dein Board wartet hier in diesem Browser auf dich. Öffne dieselbe Adresse wieder, und alles ist da.',
    spaeter: ['Etwas geschafft? Auf deinem Board hakst du es ab.', 'Anderes Foto oder anderer Text: tipp auf dem Board ein Bild an.', 'Andere Welt: Welt wechseln, hier oder auf dem Board unter Mehr.']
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
  // Aufstieg zum Wendelstein (GPS-Spur 04.10.2026, touren/wendelstein): Tal bis Gipfel, x 0…120, y 34 unten … 0 oben.
  var SPUR = [[0,30.9],[9,26.2],[14.4,25.7],[18.9,24.5],[23.5,21.5],[28,17.3],[32.5,16.3],[37.9,14.9],[42.4,12.9],[46.9,9.7],[51.4,6.9],[56.8,4.3],[60.5,3]]
    .map(function (p) { return [p[0] * 120 / 60.5, p[1]]; });
  var SVGNS = 'http://www.w3.org/2000/svg';
  var buehne = document.getElementById('buehne'), stufe = document.getElementById('stufe'), aufstieg = document.getElementById('aufstieg');
  var vor = document.getElementById('vor'), rueck = document.getElementById('rueck');
  rueck.classList.add('vb-zurueck');   // derselbe weiße Wegweiser wie in jedem Blatt (vb.js)
  var vorschau = {};   // Sperrbild je Welt als Blob-URL, einmal gemalt je Besuch von Schritt 8

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function sv(tag, attr) { var e = document.createElementNS(SVGNS, tag); for (var k in attr) e.setAttribute(k, attr[k]); return e; }
  function ruhig() { return VB.ruhig(); }

  if (VB.nurLesen()) { location.replace('./'); return; }
  if (VB.istBeispiel()) VB.leeren();   // der Weg beginnt mit einem eigenen, leeren Board; das Beispiel steht nur als Platzhalter da
  var IDS = VB.welten.map(function (w) { return w.id; });
  var frage = (location.search.match(/[?&]welt=([a-z]+)/) || [])[1];
  if (frage && IDS.indexOf(frage) >= 0) { try { localStorage.setItem('vb2027-welt', frage); } catch (e) {} }
  function weltId() { var w = VB.welt(); return IDS.indexOf(w) >= 0 ? w : 'huette'; }
  document.documentElement.dataset.welt = weltId();
  var schritt = VB.weg().schritt || 1;
  if (schritt === WELT) schritt = FERTIG;   // die Welt wird jetzt am Start gewählt; ein alter Stand auf Schritt 8 geht zum Ende

  // Höhe auf der Spur bei x (linear zwischen den Messpunkten)
  function hoehe(x) {
    for (var i = 1; i < SPUR.length; i++) if (x <= SPUR[i][0]) { var a = SPUR[i - 1], b = SPUR[i], f = (x - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * f; }
    return SPUR[SPUR.length - 1][1];
  }
  function pfad(bisX) {
    var p = SPUR.filter(function (q) { return q[0] <= bisX; }).map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); });
    p.push(bisX.toFixed(1) + ',' + hoehe(bisX).toFixed(1));
    return 'M' + p.join(' L');
  }
  var haltX = []; for (var h = 0; h < FERTIG; h++) haltX.push(h * 120 / (FERTIG - 1));
  var linieGegangen, halte = [];
  (function aufstiegBauen() {
    var s = sv('svg', { viewBox: '-3 -3 126 40', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' });
    s.appendChild(sv('path', { class: 'rest', d: pfad(120) }));
    linieGegangen = sv('path', { class: 'gegangen', d: pfad(0) }); s.appendChild(linieGegangen);
    haltX.forEach(function (x) { var c = sv('ellipse', { class: 'halt', cx: x, cy: hoehe(x), rx: 1.6, ry: 3.4 }); halte.push(c); s.appendChild(c); });
    s.classList.add('nur-nebel'); aufstieg.insertBefore(s, stufe);
    // Hütte: eine Leiste mit Nägeln, an jedem hängt der Abzug, sobald der Bereich dran war
    var wand = el('ol', 'naegel nur-huette'); wand.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < FERTIG; i++) { var li = el('li'); if (i < BEREICHE) { var im = el('img'); im.alt = ''; im.src = VB.bereiche()[i].bild; li.appendChild(im); } else li.className = i === LISTE - 1 ? 'zettel' : 'ziel'; wand.appendChild(li); }
    aufstieg.insertBefore(wand, stufe);
    // Gipfelbuch: Registerreiter am Seitenrand, der aktuelle steht vor
    var reiter = el('ol', 'reiter nur-buch'); reiter.setAttribute('aria-hidden', 'true');
    for (var j = 0; j < FERTIG; j++) reiter.appendChild(el('li'));
    aufstieg.insertBefore(reiter, stufe);
  })();

  function stufeZeigen() {
    var name = schritt <= BEREICHE ? VB.bereiche()[schritt - 1].name : schritt === LISTE ? T.liste : schritt === WELT ? T.welt : T.fertig;
    stufe.textContent = name;
    // Fortschritt als Zahl sichtbar (Sebi 17.12.: „wie macht er jz progress“), nicht nur als Nägel/Spur/Reiter
    if (schritt <= BEREICHE) stufe.appendChild(el('span', 'zaehler', T.zaehler(schritt)));
    else if (schritt === LISTE) stufe.appendChild(el('span', 'zaehler', T.letzter));
    var x = haltX[schritt - 1];
    document.documentElement.style.setProperty('--p', (x / 120).toFixed(3));
    linieGegangen.setAttribute('d', pfad(x));
    halte.forEach(function (c, i) { c.classList.toggle('da', i < schritt - 1); c.classList.toggle('jetzt', i === schritt - 1); });
    [].forEach.call(aufstieg.querySelectorAll('.naegel li,.reiter li'), function (li, i) { li.classList.toggle('da', i < schritt - 1); li.classList.toggle('jetzt', i === schritt - 1); });
    document.documentElement.style.setProperty('--licht', (schritt / FERTIG).toFixed(3));
  }

  function bereichSchirm(b) {
    var s = el('section', 'bereich'), p = PLATZ[b.id] || ['', '', ''];
    var abzug = el('figure', 'abzug'), bild = el('div', 'bild'), img = el('img'); img.src = b.bild; img.alt = ''; img.width = 900; img.height = 900;
    bild.appendChild(img);
    // Der Bildplatz selbst sagt, dass hier dein Foto hingehört (wie ein leerer Rahmen bei Canva/Fotobuch); getippt wird aufs ganze Bild
    var zettel = el('span', 'foto-zettel', T.zettel); zettel.setAttribute('aria-hidden', 'true'); bild.appendChild(zettel);
    abzug.appendChild(bild);
    var cap = el('figcaption'), h = el('h1', '', b.name); h.id = 'titel'; cap.appendChild(h);
    var foto = el('div', 'foto'); foto.setAttribute('data-vb-foto', b.id); cap.appendChild(foto);
    abzug.appendChild(cap); s.appendChild(abzug);
    var k = el('div', 'karte');
    if (b.id === VB.bereiche()[0].id) {
      // Einmal zeigen, worauf man hinarbeitet (cc 17.12.): ein fertiger Abzug im Kleinen, Foto vorn, Satz dahinter
      var bsp = el('div', 'beispiel'), mini = el('figure', 'mini-abzug'), mi = el('img'); mi.src = VB.bereiche()[3].bild; mi.alt = ''; mi.width = 120; mi.height = 120;
      mini.appendChild(mi); mini.appendChild(el('figcaption', '', T.beispielSatz)); bsp.appendChild(mini);
      var bt = el('div', 'beispiel-text'); bt.appendChild(el('p', '', T.beispiel)); bt.appendChild(el('p', 'karte-hinweis', T.karteHinweis)); bsp.appendChild(bt);
      k.appendChild(bsp);
    }
    VB.felder.forEach(function (f, i) {
      var id = 'f-' + f.id, z = el('label', 'zeile'); z.htmlFor = id;
      z.appendChild(el('span', 'frage', f.titel)); z.appendChild(el('span', 'hilfe', f.hilfe));
      var ta = el('textarea', 'schrift'); ta.id = id; ta.rows = 2; ta.maxLength = 280; ta.value = b[f.id] || ''; ta.placeholder = p[i] || '';
      ta.addEventListener('input', function () { VB.setze(b.id, f.id, ta.value); wachsen(ta); });
      z.appendChild(ta); k.appendChild(z);
      requestAnimationFrame(function () { wachsen(ta); });
    });
    s.appendChild(k);
    abstandHalten(s);
    return s;
  }
  // Die Karte beginnt dort, wo der Abzug endet, gemessen statt geschätzt (Titel und Foto-Zeile sind je Bereich verschieden lang)
  var BREIT = window.matchMedia('(min-width: 900px)');
  function abstandHalten(s) {
    var a = s.querySelector('.abzug'), k = s.querySelector('.karte');
    function setzen() { if (!s.isConnected) return; k.style.paddingTop = BREIT.matches ? '' : Math.max(40, a.offsetTop + a.offsetHeight - k.offsetTop + 20) + 'px'; }
    requestAnimationFrame(setzen); if (document.fonts) document.fonts.ready.then(setzen);
    if (window.ResizeObserver) new ResizeObserver(setzen).observe(a);
  }
  // Die Linierung wächst mit dem Text, kein Scrollbalken im Feld
  function wachsen(ta) { ta.style.height = 'auto'; ta.style.height = Math.max(ta.scrollHeight, 64) + 'px'; }

  function listeSchirm() {
    var k = el('section', 'buchseite'); k.setAttribute('data-reiter', T.liste);
    var h = el('h1', '', T.listeTitel); h.id = 'titel'; k.appendChild(h); k.appendChild(el('p', 'unter', T.listeUnter));
    var ul = el('ul', 'eintraege');
    VB.liste().forEach(function (e) { var li = el('li'); li.appendChild(el('span', 'kasten')); li.appendChild(el('span', 'schon', e.t)); ul.appendChild(li); });
    T.listePlatz.forEach(function (ph, i) {
      var li = el('li'); li.appendChild(el('span', 'kasten'));
      var inp = el('input', 'eintrag schrift'); inp.type = 'text'; inp.maxLength = VB.listeText; inp.placeholder = ph; inp.setAttribute('aria-label', T.liste + ' ' + (i + 1));
      inp.addEventListener('input', knopfText); li.appendChild(inp); ul.appendChild(li);
    });
    k.appendChild(ul);
    return k;
  }
  function listeUebernehmen() {
    buehne.querySelectorAll('input.eintrag').forEach(function (i) { if (i.value.trim()) VB.listeNeu(i.value); });
  }

  function handy() {
    var r = el('span', 'handy'), img = el('img'); img.alt = ''; img.width = 1179; img.height = 2556;
    r.appendChild(img); r.appendChild(el('span', 'uhr', '7:30')); return r;
  }
  function weltSchirm() {
    var k = el('section', 'welten-wahl');
    var kz = el('div', 'kopfzeile'), h = el('h1', '', T.weltTitel); h.id = 'titel'; kz.appendChild(h); kz.appendChild(el('p', 'unter', T.weltUnter)); k.appendChild(kz);
    var reihe = el('div', 'raeume');
    VB.welten.forEach(function (w) {
      var raum = el('article', 'raum'); raum.dataset.welt = w.id;
      raum.appendChild(el('span', 'grund'));
      var hy = handy(), img = hy.querySelector('img');
      if (vorschau[w.id]) img.src = vorschau[w.id]; else hy.classList.add('malt');
      raum.appendChild(hy);
      var unten = el('div', 'unten'); unten.appendChild(el('h2', '', w.name)); unten.appendChild(el('p', '', T.welten[w.id]));
      var b = el('button', 'haupt welt', T.waehlen); b.type = 'button'; b.dataset.welt = w.id; b.setAttribute('aria-label', T.waehlen + ': ' + w.name);
      b.addEventListener('click', function () { try { localStorage.setItem('vb2027-welt', w.id); } catch (e) {} document.documentElement.dataset.welt = w.id; gehe(FERTIG); });
      unten.appendChild(b); raum.appendChild(unten);
      reihe.appendChild(raum);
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
    var w = gewaehlt(), k = el('section', 'fertig');
    var rahmen = el('div', 'rahmen'), hy = handy(), img = hy.querySelector('img');
    rahmen.appendChild(el('span', 'sonnenball nur-nebel'));
    var cluster = el('span', 'cluster nur-huette'); VB.bereiche().forEach(function (b, i) { var a = el('span', 'mini'), m = el('img'); m.alt = ''; m.src = b.bild; a.style.setProperty('--i', i); a.appendChild(m); cluster.appendChild(a); }); rahmen.appendChild(cluster);
    rahmen.appendChild(hy);
    rahmen.appendChild(el('span', 'stempel-gross nur-buch', '2027'));
    if (vorschau[w.id]) img.src = vorschau[w.id]; else { hy.classList.add('malt'); VB.sperrbild(w.id).then(function (b) { vorschau[w.id] = URL.createObjectURL(b); img.src = vorschau[w.id]; hy.classList.remove('malt'); }); }
    /* Endkarte (Sebi 17.12.: „endcard … besser strukturiert“). Reihenfolge wie bei Bestätigungsseiten üblich (ServiceNow, Alberta DS):
       was du jetzt hast · die eine Haupthandlung · Nebenhandlungen sichtbar leiser · wie es weitergeht und wo man ändert. */
    var text = el('div', 'text');
    var h = el('h1', '', T.fertigTitel); h.id = 'titel'; text.appendChild(h);
    var n = VB.fortschritt(), l = VB.liste().length;
    text.appendChild(el('p', 'was', T.was));
    var sp = el('button', 'haupt', T.speichern); sp.type = 'button'; sp.id = 'speichern';
    // Nach dem Speichern bleibt sichtbar, dass es geklappt hat und was jetzt noch zu tun ist (cc 17.12.)
    var bestaetigt = el('p', 'hinweis gespeichert'); bestaetigt.setAttribute('aria-live', 'polite'); bestaetigt.hidden = true;
    sp.addEventListener('click', function () {
      sp.disabled = true; sp.textContent = T.malt;
      VB.sperrbildSpeichern(w.id).then(function (t) { var ok = /^(Gespeichert|Saved)$/.test(t); sp.textContent = t;
        if (ok) { bestaetigt.textContent = T.gespeichertJetzt; bestaetigt.hidden = false; }
        setTimeout(function () { sp.textContent = T.speichern; sp.disabled = false; }, 2400); });
    });
    text.appendChild(sp);
    text.appendChild(bestaetigt);
    // Stand unter der Haupthandlung, damit „Sperrbild speichern“ auch am iPhone SE ohne Scrollen erreichbar bleibt (E2E 17.12.)
    text.appendChild(el('p', 'unter bilanz', (n === 6 ? T.alle : n ? T.teils(n) : T.keine) + T.listeZahl(l)));
    var danach = el('div', 'danach');
    var zum = el('a', 'zweit', T.zumBoard); zum.href = w.datei; danach.appendChild(zum);
    var andere = el('button', 'leise', T.andereWelt); andere.type = 'button'; andere.addEventListener('click', function () { gehe(WELT); }); danach.appendChild(andere);
    text.appendChild(danach);
    // Was du jetzt in der Hand hast und was später geht (Sebi 17.12.: Erstbesucher mitnehmen), statt Fußnote
    text.appendChild(el('p', 'hand', T.hand));
    var sp2 = el('ul', 'spaeter'); T.spaeter.forEach(function (s) { sp2.appendChild(el('li', '', s)); }); text.appendChild(sp2);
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
  function zeigen() {
    // alle Schirme, die noch da sind, gehen: bei schnellem Zurück/Weiter liegt der gehende noch vorn, der sichtbare dahinter
    var alte = [].slice.call(buehne.children), alt = alte[alte.length - 1], neu = bauen();
    neu.classList.add('schirm');
    document.body.dataset.schritt = schritt <= BEREICHE ? 'bereich' : schritt === LISTE ? 'liste' : schritt === WELT ? 'welt' : 'fertig';
    if (alt && !ruhig()) {
      alte.forEach(function (a) { a.classList.add('geht'); setTimeout(function () { if (a.parentNode) a.remove(); }, 440); });
      neu.classList.add('kommt');
    } else { alte.forEach(function (a) { a.remove(); }); neu.classList.add('kommt'); }
    buehne.appendChild(neu);
    stufeZeigen();
    // 17.12.: Zurück auf jedem Schritt, auch auf dem ersten (zum Anfang) und am Ende (zur Bucket List)
    vor.hidden = schritt >= WELT; rueck.hidden = false; rueck.textContent = schritt === 1 ? T.start : T.zurueck;
    vor.textContent = T.weiter; knopfText();
    var t = neu.querySelector('#titel') || document.getElementById('titel'); if (t && alt) { t.tabIndex = -1; t.focus({ preventScroll: true }); }
    window.scrollTo(0, 0);
  }
  /* Jeder Schritt ist ein Eintrag im Verlauf: Browser-Zurück und Wischen gehen einen Schritt zurück wie der Knopf (17.12.).
     Was auf der Bucket List getippt, aber noch nicht übernommen ist, wird vor jedem Wechsel übernommen, nie verworfen. */
  function gehe(n, ausVerlauf) {
    if (schritt === LISTE) listeUebernehmen();
    schritt = Math.max(1, Math.min(FERTIG, n));
    VB.wegSetze({ schritt: schritt });
    try { if (!ausVerlauf) history.pushState({ vbSchritt: schritt }, ''); } catch (e) {}
    zeigen();
  }
  vor.addEventListener('click', function () { gehe(schritt === LISTE ? FERTIG : schritt + 1); });
  rueck.addEventListener('click', function () {
    if (schritt === 1) { location.href = './'; return; }
    gehe(schritt === FERTIG || schritt === WELT ? LISTE : schritt - 1);
  });
  window.addEventListener('popstate', function (e) {
    var n = e.state && e.state.vbSchritt;
    if (n && n !== schritt) gehe(n, true);
  });
  // Seite verlassen (Tab zu, Link, Neuladen): Getipptes der Liste bleibt
  window.addEventListener('pagehide', function () { if (schritt === LISTE) { listeUebernehmen(); buehne.querySelectorAll('input.eintrag').forEach(function (i) { i.value = ''; }); } });
  try { history.replaceState({ vbSchritt: schritt }, ''); } catch (e) {}
  zeigen();
})();

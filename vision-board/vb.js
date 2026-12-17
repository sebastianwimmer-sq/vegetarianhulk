/* Vision Board 2027 · Kern für alle drei Welten (Hüttenwand, Nebelmeer, Gipfelbuch).
   Sebi 09.12.: „für den nutzer … selbst entscheiden bzw. offen bleiben“ → eine Datenquelle, drei Häute, jederzeit wechselbar.
   Je Bereich: Wunsch, Hindernis, Wenn-dann-Plan (WOOP, Evidenz VB3/VB4). Text in localStorage (mit Version),
   eigene Fotos in IndexedDB (auf 1600 px verkleinert). Später: eigener Link, Inhalt im Browser verschlüsselt (VB7/VB8). */
(function () {
  'use strict';
  /* Eine Datei für DE (/vision-board/) und EN (/en/vision-board/): Sprache aus <html lang>, Bilder relativ zu dieser Datei. */
  var EN = (document.documentElement.lang || '').indexOf('en') === 0;
  var SKRIPT = document.currentScript, BASIS = SKRIPT && SKRIPT.src ? SKRIPT.src.replace(/[^/]*$/, '') : '';
  var T = EN ? {
    welten: 'Choose world', foto: 'Choose your own photo', fotoAnders: 'Choose another photo', fotoWeg: 'Use the original picture',
    fotoLaeuft: 'Placing it …', fotoKaputt: 'That image could not be read. Use a JPG or PNG.', fotoNurJetzt: 'This photo stays only until you close the page. This browser does not store photos here.',
    sperr: 'As lock screen', sperrKurz: 'Lock screen', malt: 'Painting …', gespeichert: 'Saved', nicht: 'Not saved', geht: 'Not possible here', titel: 'My year 2027', zurueck: 'Back', sicher: 'This replaces your board. Tap again'
  } : {
    welten: 'Welt wechseln', foto: 'Eigenes Foto wählen', fotoAnders: 'Anderes Foto wählen', fotoWeg: 'Bild aus der Bildwelt nehmen',
    fotoLaeuft: 'Wird eingesetzt …', fotoKaputt: 'Das Bild ließ sich nicht lesen. Nimm ein JPG oder PNG.', fotoNurJetzt: 'Das Foto bleibt nur, bis du die Seite schließt. Dieser Browser legt hier keine Fotos ab.',
    sperr: 'Als Sperrbild', sperrKurz: 'Sperrbild', malt: 'Wird gemalt …', gespeichert: 'Gespeichert', nicht: 'Nicht gespeichert', geht: 'Ging hier nicht', titel: 'Mein Jahr 2027', zurueck: 'Zurück', sicher: 'Das ersetzt dein Board. Nochmal tippen'
  };
  var SCHLUESSEL = 'vb2027', ALT = 'vb2027-entwurf', VERSION = 2, WELT_SCHLUESSEL = 'vb2027-welt';
  var WELTEN = [
    { id: 'huette', name: EN ? 'Hut wall' : 'Hüttenwand', kurz: EN ? 'Hut' : 'Hütte', datei: 'huette.html' },
    { id: 'nebel', name: EN ? 'Sea of fog' : 'Nebelmeer', kurz: EN ? 'Fog' : 'Nebel', datei: 'nebel.html' },
    { id: 'buch', name: EN ? 'Summit book' : 'Gipfelbuch', kurz: EN ? 'Book' : 'Buch', datei: 'buch.html' }
  ];
  var BEISPIEL = [
    { id: 'berg', name: 'Berg & Sport', bild: 'bild/berg.webp',
      wunsch: 'Im August den Jubiläumsgrat gehen, an einem Tag.',
      hindernis: 'Nach der Arbeit fehlt mir unter der Woche der Antrieb.',
      plan: 'Wenn ich dienstags heimkomme, ziehe ich sofort die Laufschuhe an, bevor ich mich hinsetze.' },
    { id: 'arbeit', name: 'Arbeit', bild: 'bild/arbeit.webp',
      wunsch: 'Ein eigenes Projekt, das ohne mich weiterläuft.',
      hindernis: 'Ich fange zu viel gleichzeitig an.',
      plan: 'Wenn eine neue Idee kommt, schreibe ich sie auf die Liste und mache erst das Angefangene fertig.' },
    { id: 'menschen', name: 'Menschen', bild: 'bild/menschen.webp',
      wunsch: 'Einmal im Monat ein Abend mit den Jungs, ohne Handy.',
      hindernis: 'Termine finden kostet mich mehr Kraft als das Treffen selbst.',
      plan: '' },
    { id: 'glaube', name: 'Glaube', bild: 'bild/glaube.webp',
      wunsch: 'Jeden Morgen zehn Minuten Stille mit der Bibel.',
      hindernis: 'Das Handy liegt neben dem Bett und ist schneller.',
      plan: 'Wenn der Wecker klingelt, lege ich das Handy in die Küche und schlage zuerst die Bibel auf.' },
    { id: 'orte', name: 'Orte', bild: 'bild/orte.webp',
      wunsch: 'Drei Nächte auf einer Hütte, die ich noch nicht kenne.',
      hindernis: 'Ich plane zu spät und alles ist ausgebucht.',
      plan: 'Wenn der Januar anfängt, reserviere ich die Hütte, bevor ich irgendetwas anderes für den Sommer plane.' },
    { id: 'gefuehl', name: 'Gefühl', bild: 'bild/gefuehl.webp',
      wunsch: 'Ruhiger werden, wenn es eng wird.',
      hindernis: '',
      plan: '' }
  ];
  var BEISPIEL_EN = {
    berg: ['Mountains & sport', 'Walk the Jubiläumsgrat in August, in a single day.', 'After work I have no drive during the week.', 'When I get home on Tuesdays, I put my running shoes on straight away, before I sit down.'],
    arbeit: ['Work', 'A project of my own that keeps running without me.', 'I start too many things at once.', 'When a new idea comes up, I put it on the list and finish what I started first.'],
    menschen: ['People', 'One evening a month with the lads, no phones.', 'Finding a date costs me more energy than the evening itself.', ''],
    glaube: ['Faith', 'Ten minutes of quiet with the Bible every morning.', 'My phone lies next to the bed and is quicker.', 'When the alarm goes off, I put my phone in the kitchen and open the Bible first.'],
    orte: ['Places', 'Three nights in a mountain hut I have never been to.', 'I plan too late and everything is booked.', 'When January starts, I book the hut before I plan anything else for the summer.'],
    gefuehl: ['Feeling', 'Stay calmer when things get tight.', '', '']
  };
  BEISPIEL.forEach(function (b) {
    b.bild = BASIS + b.bild;
    if (EN) { var e = BEISPIEL_EN[b.id]; b.name = e[0]; b.wunsch = e[1]; b.hindernis = e[2]; b.plan = e[3]; }
  });
  var VORLAGE = {}; BEISPIEL.forEach(function (b) { VORLAGE[b.id] = b; });
  /* Bucket List (Sebi 16.12.: „Zum Vision Board Builder auch bucket List Option“): Dinge, die man erleben will, abhaken,
     wenn es passiert ist. Gehört zum selben Board (gleicher Speicher, gleicher Link, aufs Sperrbild), keine eigene Welt.
     Je Eintrag Text und Tag des Abhakens (am, JJJJ-MM-TT); so lösen es iBucket, Just Bucket und Bucket List Pro (App Store, 16.12.). */
  var LISTE_MAX = 24, LISTE_TEXT = 120;
  var BEISPIEL_LISTE = EN
    ? ['Watch the sunrise from a summit, up with a headlamp', 'Sleep one night in a winter room of a mountain hut', 'A week in the mountains without my phone', 'Climb my dad\'s favourite mountain with him', 'Swim in a mountain lake in October']
    : ['Sonnenaufgang auf einem Gipfel, mit Stirnlampe hoch', 'Eine Nacht im Winterraum einer Hütte schlafen', 'Eine Woche in den Bergen ohne Handy', 'Mit meinem Vater auf seinen Lieblingsberg', 'Im Oktober in einem Bergsee baden'];
  function listeVorlage() { return BEISPIEL_LISTE.map(function (x) { return { t: x, am: '' }; }); }
  function listeSauber(roh) {
    if (!Array.isArray(roh)) return null;
    return roh.slice(0, LISTE_MAX).filter(function (e) { return e && typeof e.t === 'string' && e.t.trim(); })
      .map(function (e) { return { t: e.t.slice(0, LISTE_TEXT), am: /^\d{4}-\d{2}-\d{2}$/.test(e.am || '') ? e.am : '' }; });
  }
  var FELDER = [
    { id: 'wunsch', titel: EN ? 'This is what I want' : 'Das will ich', hilfe: EN ? 'One sentence, concrete enough that you can picture it.' : 'Ein Satz, so konkret, dass du ein Bild davon hast.' },
    { id: 'hindernis', titel: EN ? 'This gets in my way' : 'Das steht mir im Weg', hilfe: EN ? 'What holds you back inside, not the weather.' : 'Was in dir selbst bremst, nicht das Wetter.' },
    { id: 'plan', titel: EN ? 'If …, then …' : 'Wenn …, dann …', hilfe: EN ? 'A situation and what you do then.' : 'Eine Situation und das, was du dann tust.' }
  ];
  var TEXT_MAX = 280, FOTO_KANTE = 1600;
  // Fürs Teilen: jedes Foto höchstens 220 KB (als data:-URL). So bleibt ein ganzes Board sicher unter 2 MB (Worker MAX_BYTES),
  // auch bei sehr detailreichen Fotos (Laub, Kies), die bei 1000 px und 80 % sonst bis 830 KB groß werden.
  var LINK_FOTO_MAX = 220 * 1024, LINK_STUFEN = [[1000, .8], [1000, .7], [1000, .6], [800, .6], [800, .5], [640, .5], [480, .5]];
  function linkBild(img) {
    var url = '';
    for (var i = 0; i < LINK_STUFEN.length; i++) {
      var s = Math.min(1, LINK_STUFEN[i][0] / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); url = c.toDataURL('image/jpeg', LINK_STUFEN[i][1]);
      if (url.length <= LINK_FOTO_MAX) return url;
    }
    return url.length <= LINK_FOTO_MAX ? url : null;   // nie größer als die Grenze: lieber ohne dieses Foto teilen
  }

  function kopie(b) { var v = VORLAGE[b.id] || b; return { id: b.id, name: v.name, bild: v.bild, wunsch: b.wunsch || '', hindernis: b.hindernis || '', plan: b.plan || '', geschafft: /^\d{4}-\d{2}-\d{2}$/.test(b.geschafft || '') ? b.geschafft : '' }; }
  function heute() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  /* Geführter Weg (Plan 16.12., Sebis Ja): wo man steht und ob man durch ist. Fehlt bei alten Ständen, dann gilt: noch nicht gegangen. */
  function wegSauber(w) { w = w || {}; return { schritt: Math.max(0, Math.min(9, parseInt(w.schritt, 10) || 0)), fertig: !!w.fertig }; }
  function gueltig(roh) { return roh && Array.isArray(roh.bereiche) && roh.bereiche.length === BEISPIEL.length; }
  // Ältere Stände (vb2027-entwurf ohne Version) werden übernommen, nie verworfen.
  function laden() {
    try {
      var roh = JSON.parse(localStorage.getItem(SCHLUESSEL) || 'null');
      if (gueltig(roh)) { roh.version = VERSION; roh.liste = listeSauber(roh.liste) || (roh.beispiel ? listeVorlage() : []); roh.weg = wegSauber(roh.weg); return roh; }
      var alt = JSON.parse(localStorage.getItem(ALT) || 'null');
      // Unverändertes Beispiel immer in der Sprache der Seite zeigen (DE und EN teilen sich den Speicher)
      if (gueltig(alt)) return { version: VERSION, beispiel: !!alt.beispiel, bereiche: (alt.beispiel ? BEISPIEL : alt.bereiche).map(kopie), liste: alt.beispiel ? listeVorlage() : [] };
    } catch (e) { /* kaputter Speicher: Beispiel */ }
    return { version: VERSION, beispiel: true, bereiche: BEISPIEL.map(kopie), liste: listeVorlage() };
  }
  /* Fremdes Board (eigener Link, #b=<id>.<schlüssel>): vb-teilen.js entschlüsselt es einmal und legt es nur für diesen Tab ab. */
  var ANSICHT = (function () {
    var m = /^#b=([A-Za-z0-9_-]{22})\./.exec(location.hash); if (!m) return null;
    try { return JSON.parse(sessionStorage.getItem('vb2027-ansicht:' + m[1]) || 'null'); } catch (e) { return null; }
  })();
  var stand = laden(), hoerer = [], fotos = {}, nurLesen = false;   // nurLesen: fremdes Board über den eigenen Link, nie gespeichert

  function speichern() {
    if (!nurLesen) try { localStorage.setItem(SCHLUESSEL, JSON.stringify(stand)); } catch (e) { /* privat: nur im Speicher */ }
    hoerer.forEach(function (f) { f(stand); });
    if (document.body) abgleich();
  }
  function voll(b) { return FELDER.every(function (f) { return (b[f.id] || '').trim().length > 2; }); }
  function bereich(id) { return stand.bereiche.filter(function (b) { return b.id === id; })[0]; }
  // Die Welten bauen immer mit dem Pfad der Bildwelt; abgleich() setzt das eigene Foto ein (und nimmt es wieder heraus).
  function sicht(b) { var s = kopie(b); s.eigenesFoto = !!fotos[b.id]; return s; }

  /* Eigene Fotos: IndexedDB, Schlüssel = Bereich. Ohne IndexedDB (privater Modus) bleibt die Bildwelt. */
  // Eine Verbindung je Seite statt einer je Zugriff; geht sie verloren, wird neu geöffnet.
  // Ein abgebrochener Vorgang (onabort) zählt als Fehler, sonst hinge das Laden still (Firefox 17.12.: eigenes Foto fehlte einmal auf dem Board).
  var dbOffen = null;
  function db() {
    if (dbOffen) return dbOffen;
    dbOffen = new Promise(function (ja, nein) {
      if (!window.indexedDB) return nein(new Error('kein IndexedDB'));
      var r = indexedDB.open('vb2027-fotos', 1);
      r.onupgradeneeded = function () { r.result.createObjectStore('fotos'); };
      r.onsuccess = function () { var d = r.result; d.onclose = function () { dbOffen = null; }; d.onversionchange = function () { d.close(); dbOffen = null; }; ja(d); };
      r.onerror = function () { nein(r.error); }; r.onblocked = function () { nein(new Error('IndexedDB blockiert')); };
    });
    dbOffen.catch(function () { dbOffen = null; });
    return dbOffen;
  }
  function txEinmal(art, f) {
    return db().then(function (d) {
      return new Promise(function (ja, nein) {
        var t; try { t = d.transaction('fotos', art); } catch (e) { dbOffen = null; return nein(e); }
        var q = f(t.objectStore('fotos'));
        t.oncomplete = function () { ja(q && q.result); }; t.onerror = function () { nein(t.error); }; t.onabort = function () { nein(t.error || new Error('abgebrochen')); };
      });
    });
  }
  function tx(art, f) {   // ein zweiter Versuch nach kurzer Pause, dann erst aufgeben
    return txEinmal(art, f).catch(function () { return new Promise(function (w) { setTimeout(w, 250); }).then(function () { return txEinmal(art, f); }); });
  }
  function verkleinern(datei) {
    return new Promise(function (ja, nein) {
      var url = URL.createObjectURL(datei), img = new Image();
      img.onload = function () {
        var m = Math.min(1, FOTO_KANTE / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * m); c.height = Math.round(img.naturalHeight * m);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? ja(b) : nein(new Error('Bild nicht lesbar')); }, 'image/jpeg', 0.86);
      };
      img.onerror = function () { URL.revokeObjectURL(url); nein(new Error('Bild nicht lesbar')); };
      img.src = url;
    });
  }
  // Gespeichert werden Bytes statt Blob: WebKit lehnt Blobs in IndexedDB im privaten Modus ab (10.12., E2E iPhone);
  // ältere Einträge sind noch Blobs und werden weiter gelesen.
  function alsBlob(w) { return !w ? null : w instanceof Blob ? w : w.daten ? new Blob([w.daten], { type: w.typ || 'image/jpeg' }) : null; }
  var FOTOS_WEG = 'vb2027-fotos-weg';
  function fotosLeeren() {
    return tx('readwrite', function (s) { return s.clear(); }).then(function () { try { localStorage.removeItem(FOTOS_WEG); } catch (e) {} });
  }
  function fotosLaden() {
    var weg = false; try { weg = localStorage.getItem(FOTOS_WEG) === '1'; } catch (e) {}
    if (weg) return fotosLeeren().catch(function () {});
    return tx('readonly', function (s) { return s.getAllKeys(); }).then(function (keys) {
      return Promise.all((keys || []).map(function (k) {
        return tx('readonly', function (s) { return s.get(k); }).then(function (wert) { var blob = alsBlob(wert); if (blob && !nurLesen) fotos[k] = URL.createObjectURL(blob); });
      }));
    }).catch(function () { /* ohne Fotos weiter */ });
  }

  /* Welt: gemerkt, oben jederzeit wechselbar. Der Inhalt wandert mit, weil alle Welten denselben Stand lesen. */
  var skript = document.currentScript, welt = skript && skript.dataset.welt;
  if (welt) try { localStorage.setItem(WELT_SCHLUESSEL, welt); } catch (e) {}

  function schalter() {
    if (!welt || document.getElementById('vb-welten')) return;
    var css = document.createElement('style');
    css.textContent = '.vb-welten{position:fixed;left:max(14px,env(safe-area-inset-left));bottom:max(14px,env(safe-area-inset-bottom));z-index:40;display:flex;gap:2px;padding:4px;border-radius:10px;' +
      'background:rgba(14,16,14,.62);-webkit-backdrop-filter:blur(14px) saturate(1.3);backdrop-filter:blur(14px) saturate(1.3);border:1px solid rgba(255,255,255,.14);' +
      'box-shadow:0 1px 0 rgba(255,255,255,.08) inset,0 18px 40px -16px rgba(0,0,0,.85);font:500 14px/1 Inter,system-ui,sans-serif}' +
      '.vb-welten a{display:flex;align-items:center;min-height:44px;padding:0 16px;border-radius:6px;color:rgba(242,238,228,.78);text-decoration:none;white-space:nowrap;transition:background .3s,color .3s}' +
      '.vb-welten .vb-recht{display:flex;align-items:center;margin-left:4px;padding-left:4px;border-left:1px solid rgba(255,255,255,.14)}' +
      '.vb-welten .vb-recht a{min-height:44px;padding:0 10px;font-size:12px;color:rgba(242,238,228,.62)}.vb-welten .vb-recht a:hover{color:#f2eee4}' +
      '.vb-recht-oben{display:none}@media (min-width:761px){.vb-welten .vb-recht{display:none}.vb-recht-oben{display:flex;position:fixed;top:max(10px,env(safe-area-inset-top));right:14px;z-index:4;gap:2px;border-radius:8px;background:rgba(10,8,6,.42);padding:2px;font:500 12px/1 Inter,system-ui,sans-serif}' +
      '.vb-recht-oben a{display:flex;align-items:center;min-height:44px;padding:0 10px;border-radius:6px;color:rgba(242,238,228,.72);text-decoration:none}.vb-recht-oben a:hover{color:#f2eee4}.vb-recht-oben a:focus-visible{outline:2px solid #e9c98a;outline-offset:2px}}' +
      '@media (max-width:760px){.vb-welten{right:max(14px,env(safe-area-inset-right));overflow-x:auto;scrollbar-width:none;overscroll-behavior-x:contain}.vb-welten::-webkit-scrollbar{display:none}.vb-welten>*{flex:none}}' +
      '.vb-welten a:hover,.vb-welten .vb-sperr:hover{color:#f2eee4;background:rgba(255,255,255,.07)}.vb-welten .vb-sperr{font:inherit;min-height:44px;padding:0 16px;border:0;border-left:1px solid rgba(255,255,255,.14);border-radius:0 6px 6px 0;margin-left:4px;background:none;color:rgba(242,238,228,.78);cursor:pointer;white-space:nowrap}.vb-welten .vb-sperr:focus-visible{outline:2px solid #e9c98a;outline-offset:2px}.vb-welten a[aria-current]{color:#16120c;background:#e9c98a}' +
      '.vb-welten a:focus-visible{outline:2px solid #e9c98a;outline-offset:2px}.vb-welten .k{display:none}@media (max-width:820px){.halt{bottom:calc(max(14px,env(safe-area-inset-bottom)) + 60px)!important}.vb-welten .vb-sperr{padding:0 13px}.vb-welten a{padding:0 13px;font-size:13px}.vb-welten .l{display:none}.vb-welten .k{display:inline}}';
    document.head.appendChild(css);
    var nav = document.createElement('nav'); nav.id = 'vb-welten'; nav.className = 'vb-welten'; nav.setAttribute('aria-label', T.welten);
    WELTEN.forEach(function (w) {
      var a = document.createElement('a'); a.href = w.datei + (nurLesen ? location.hash : ''); a.setAttribute('aria-label', w.name);
      a.innerHTML = '<span class="l">' + w.name + '</span><span class="k" aria-hidden="true">' + w.kurz + '</span>';
      if (w.id === welt) a.setAttribute('aria-current', 'page');
      nav.appendChild(a);
    });
    sperrbildKnopf(nav);
    document.body.appendChild(nav);
    // Impressum und Datenschutz von jeder Welt aus erreichbar (§ 5 DDG: unmittelbar erreichbar), am Ende der Leiste:
    // dort verdecken sie nie Inhalt (10.12.: oben rechts lagen sie auf dem iPhone SE über dem Buchtitel)
    // Die Links stehen fest im HTML (#vb-recht), damit sie auch ohne Skript und für jede Prüfung am Quelltext da sind; hier werden sie nur verteilt
    var fest = document.getElementById('vb-recht'), recht;
    if (fest) { recht = fest.cloneNode(true); recht.removeAttribute('id'); recht.className = 'vb-recht'; }
    else { recht = document.createElement('span'); recht.className = 'vb-recht';
      recht.innerHTML = '<a href="/impressum.html">' + (EN ? 'Imprint' : 'Impressum') + '</a><a href="/datenschutz.html#vision-board">' + (EN ? 'Privacy' : 'Datenschutz') + '</a>'; }
    nav.insertBefore(recht, null);
    // Breit: oben rechts statt in der Leiste (dort würde sie breiter und läge über Bildunterschriften der Hüttenwand).
    // Zwei Orte, je Breite ist genau einer sichtbar (display:none nimmt den anderen auch dem Vorleser).
    var oben = fest || recht.cloneNode(true); oben.className = 'vb-recht vb-recht-oben'; document.body.appendChild(oben);
  }
  /* Eigene Fotos sichtbar machen, in jeder Welt gleich: jedes Bild eines Bereichs (img oder Hintergrund) zeigt das eigene Foto.
     Die Welten bauen ihre Bilder aus VB.bereich().bild; was vor dem Laden der Fotos gebaut wurde, holt dieser Abgleich nach. */
  function abgleich() {
    BEISPIEL.forEach(function (b) {
      var eigen = fotos[b.id];
      document.querySelectorAll('img').forEach(function (img) {
        var war = img.dataset.vbBild || (img.getAttribute('src') === b.bild ? b.bild : null);
        if (war !== b.bild) return;
        img.dataset.vbBild = b.bild; var soll = eigen || b.bild; if (img.getAttribute('src') !== soll) img.setAttribute('src', soll);
      });
      document.querySelectorAll('[style*="background-image"]').forEach(function (el) {
        var war = el.dataset.vbBild || (el.style.backgroundImage.indexOf(b.bild) >= 0 ? b.bild : null);
        if (war !== b.bild) return;
        el.dataset.vbBild = b.bild; var soll = 'url("' + (eigen || b.bild) + '")'; if (el.style.backgroundImage !== soll) el.style.backgroundImage = soll;
      });
    });
    document.querySelectorAll('[data-vb-foto]').forEach(fotoFeld);
    if (nurLesen) document.querySelectorAll('textarea[data-feld], input[data-feld]').forEach(function (e) { e.readOnly = true; });
  }
  /* Bedienung: „Eigenes Foto“ / „Bild aus der Bildwelt“. Die Welt setzt nur data-vb-foto="<bereich>" an eine Stelle im Bearbeiten-Blatt. */
  var fotoHinweis = {};   // je Bereich; überlebt den Neubau des Feldes nach dem Einsetzen
  function fotoFeld(platz) {
    var id = platz.getAttribute('data-vb-foto'), b = bereich(id); if (!b) return;
    if (nurLesen) { platz.innerHTML = ''; platz.dataset.vbStand = ''; return; }
    var zustand = id + (fotos[id] ? ':eigen' : ':welt');
    if (platz.dataset.vbStand === zustand) return; platz.dataset.vbStand = zustand;
    platz.classList.add('vb-foto'); platz.innerHTML = '';
    var wahl = document.createElement('label'); wahl.className = 'vb-foto-wahl';
    var eingabe = document.createElement('input'); eingabe.type = 'file'; eingabe.accept = 'image/*';
    var text = document.createElement('span'); text.textContent = fotos[id] ? T.fotoAnders : T.foto;
    wahl.appendChild(eingabe); wahl.appendChild(text); platz.appendChild(wahl);
    var meldung = document.createElement('span'); meldung.className = 'vb-foto-meldung'; meldung.setAttribute('aria-live', 'polite'); meldung.textContent = fotoHinweis[id] || ''; platz.appendChild(meldung);
    // Das Feld wird nach einem Bereichswechsel erst im nächsten Bild neu gebaut: gehandelt wird immer für den Bereich,
    // der JETZT am Platz steht (10.12. E2E: Foto ging sonst an den vorigen Bereich, „Bild aus der Bildwelt“ hätte dessen Foto entfernt)
    function jetzt() { return platz.getAttribute('data-vb-foto'); }
    function melden(z, s) { fotoHinweis[z] = s; var m = platz.querySelector('.vb-foto-meldung'); if (m && jetzt() === z) m.textContent = s; }
    eingabe.addEventListener('change', function () {
      var f = eingabe.files && eingabe.files[0]; if (!f) return;
      var z = jetzt(); melden(z, T.fotoLaeuft);
      VB.fotoSetzen(z, f).then(function (gesichert) { melden(z, gesichert ? '' : T.fotoNurJetzt); fotoFeld(platz); }).catch(function () { melden(z, T.fotoKaputt); });
    });
    if (fotos[id]) {
      var weg = document.createElement('button'); weg.type = 'button'; weg.className = 'vb-foto-weg'; weg.textContent = T.fotoWeg;
      weg.addEventListener('click', function () { var z = jetzt(); fotoHinweis[z] = ''; if (fotos[z]) VB.fotoWeg(z); fotoFeld(platz); }); platz.appendChild(weg);
    }
  }
  /* Sperrbild (Plan Schritt 5): 1179×2556 (iPhone 15/16 Pro), oberes Drittel frei für Uhr und Datum.
     Gezeichnet aus demselben Stand wie die Welt, mit eigenen Fotos; jede Welt hat ihren Grund. */
  var SB = { b: 1179, h: 2556 };
  function bildLaden(src) { return new Promise(function (ja) { var i = new Image(); i.onload = function () { ja(i); }; i.onerror = function () { ja(null); }; i.src = src; }); }
  function deckend(ctx, img, x, y, w, h) {
    if (!img) { ctx.fillStyle = '#2a2a24'; ctx.fillRect(x, y, w, h); return; }
    var s = Math.max(w / img.naturalWidth, h / img.naturalHeight), sw = w / s, sh = h / s;
    ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
  }
  function zeilen(ctx, text, max, n) {
    var w = String(text || '').split(/\s+/), z = [], akt = '';
    w.forEach(function (x) { var t = akt ? akt + ' ' + x : x; if (ctx.measureText(t).width > max && akt) { z.push(akt); akt = x; } else akt = t; });
    if (akt) z.push(akt); if (z.length > n) { z = z.slice(0, n); z[n - 1] = z[n - 1].replace(/\s*\S*$/, '') + ' …'; } return z;
  }
  var GRUND = {
    huette: { bild: BASIS + 'bild/wand.webp', dunkel: 'rgba(14,9,5,.55)', rahmen: BASIS + 'material/papier-huette.webp', schrift: '#2a2118', kopf: '#f4ecdc', dreh: [-2.2, 1.6, 1.2, -1.4, -1, 2], liste: '#efe4cc', listeSchrift: '#2a2118' },
    nebel: { bild: BASIS + 'bild/nebel.webp', dunkel: 'rgba(10,18,24,.35)', rahmen: null, schrift: '#f2eee4', kopf: '#f6efe2', dreh: [0, 0, 0, 0, 0, 0], liste: 'rgba(18,28,34,.62)', listeSchrift: '#f2eee4' },
    buch: { bild: BASIS + 'material/leinen-buch.webp', kachel: true, dunkel: 'rgba(0,0,0,.12)', rahmen: BASIS + 'material/papier-buch.webp', schrift: '#2a2118', kopf: '#e9dcbd', dreh: [0, 0, 0, 0, 0, 0], liste: '#f1e9d6', listeSchrift: '#2a2118' }
  };
  function sperrbild(wid) {
    var g = GRUND[wid] || GRUND.nebel, c = document.createElement('canvas'); c.width = SB.b; c.height = SB.h; var ctx = c.getContext('2d');
    var liste = stand.bereiche;
    return Promise.all([bildLaden(g.bild), g.rahmen ? bildLaden(g.rahmen) : null, document.fonts ? document.fonts.ready : null].concat(liste.map(function (b) { return bildLaden(fotos[b.id] || b.bild); })))
      .then(function (r) {
        var grund = r[0], rahmen = r[1], bilder = r.slice(3);
        if (g.kachel && grund) { var m = ctx.createPattern(grund, 'repeat'); ctx.fillStyle = m; ctx.fillRect(0, 0, SB.b, SB.h); } else deckend(ctx, grund, 0, 0, SB.b, SB.h);
        ctx.fillStyle = g.dunkel; ctx.fillRect(0, 0, SB.b, SB.h);
        var v = ctx.createLinearGradient(0, SB.h * .3, 0, SB.h); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.45)'); ctx.fillStyle = v; ctx.fillRect(0, 0, SB.b, SB.h);
        ctx.fillStyle = g.kopf; ctx.textAlign = 'center'; ctx.font = '500 84px "Playfair Display", Georgia, serif';
        ctx.fillText(T.titel, SB.b / 2, 960);
        var spalten = 3, rand = 64, luecke = 34, kw = (SB.b - 2 * rand - 2 * luecke) / spalten, bh = kw * 0.92, kh = bh + 196, oben = 1040;   // unten bleibt frei für Taschenlampe und Kamera
        liste.forEach(function (b, i) {
          var x = rand + (i % spalten) * (kw + luecke), y = oben + Math.floor(i / spalten) * (kh + 44);
          ctx.save(); ctx.translate(x + kw / 2, y + kh / 2); ctx.rotate((g.dreh[i] || 0) * Math.PI / 180); ctx.translate(-kw / 2, -kh / 2);
          ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 18;
          if (rahmen) { ctx.drawImage(rahmen, 0, 0, Math.min(rahmen.naturalWidth, 1024), Math.min(rahmen.naturalHeight, 1024), 0, 0, kw, kh); }
          else { ctx.fillStyle = 'rgba(18,28,34,.55)'; ctx.fillRect(0, 0, kw, kh); }
          ctx.shadowColor = 'transparent';
          var p = rahmen ? 14 : 0; deckend(ctx, bilder[i], p, p, kw - 2 * p, bh - p);
          ctx.textAlign = 'left'; ctx.fillStyle = g.schrift; ctx.font = '500 38px "Playfair Display", Georgia, serif'; ctx.fillText(b.name, 20, bh + 54);
          ctx.font = '400 25px Inter, system-ui, sans-serif'; ctx.globalAlpha = .85;
          zeilen(ctx, b.wunsch, kw - 40, 3).forEach(function (z, k) { ctx.fillText(z, 20, bh + 98 + k * 32); }); ctx.globalAlpha = 1;
          ctx.restore();
        });
        listeMalen(ctx, g, oben + 2 * (kh + 44) - 14);
        return new Promise(function (ja) { c.toBlob(ja, 'image/png'); });
      });
  }
  /* Bucket List aufs Sperrbild: eine Karte in der Mitte zwischen Taschenlampe (links) und Kamera (rechts), bis zu drei offene
     Einträge mit je zwei Zeilen, erlebte zählen mit. Die Ecken unten (je 340 px) bleiben frei, das misst der E2E am Bild. */
  function listeMalen(ctx, g, y) {
    var l = stand.liste || []; if (!l.length) return;
    var erlebt = l.filter(function (e) { return e.am; }).length, offen = l.filter(function (e) { return !e.am; }).slice(0, 3);
    var w = 440, x = (SB.b - w) / 2;
    ctx.font = '400 25px Inter, system-ui, sans-serif';
    var zl = offen.map(function (e) { return zeilen(ctx, e.t, w - 96, 2); });
    var h = 84 + zl.reduce(function (s, z) { return s + z.length * 32 + 16; }, 0) + (offen.length ? 0 : 40);
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 12;
    ctx.fillStyle = g.liste; ctx.fillRect(x, y, w, h); ctx.restore();
    ctx.textAlign = 'left'; ctx.fillStyle = g.listeSchrift; ctx.font = '500 34px "Playfair Display", Georgia, serif';
    ctx.fillText('Bucket List', x + 26, y + 50);
    ctx.textAlign = 'right'; ctx.font = '500 24px Inter, system-ui, sans-serif'; ctx.globalAlpha = .8;
    ctx.fillText(erlebt + (EN ? ' of ' : ' von ') + l.length + (EN ? ' done' : ' erlebt'), x + w - 26, y + 48); ctx.globalAlpha = 1;
    ctx.textAlign = 'left'; ctx.font = '400 25px Inter, system-ui, sans-serif';
    var sy = y + 104;
    zl.forEach(function (z) {
      var sx = x + 26;
      ctx.strokeStyle = g.listeSchrift; ctx.lineWidth = 2.5; ctx.strokeRect(sx, sy - 22, 26, 26);
      z.forEach(function (zeile, k) { ctx.fillText(zeile, sx + 42, sy + k * 32); });
      sy += z.length * 32 + 16;
    });
  }
  /* Malt das Sperrbild und legt es ab; liefert den Text für den Knopf (gespeichert, nicht gespeichert, ging nicht). */
  function sperrbildSpeichern(wid) {
    var name = (EN ? 'my-year-2027-' : 'mein-jahr-2027-') + wid + '.png';
    return sperrbild(wid).then(function (blob) {
      // In der Claude-Vorschau speichert nur die Plattform (downloads), auf der eigenen Seite der normale Download.
      var plattform = window.claude && typeof window.claude.use === 'function' ? window.claude.use('downloads') : Promise.resolve(null);
      return plattform.then(function (dl) {
        if (dl) return dl.save({ filename: name, data: blob }).then(function () { return T.gespeichert; }, function (e) { return e && e.code === 'declined' ? T.nicht : T.geht; });
        var url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name;
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        return T.gespeichert;
      });
    }).catch(function () { return T.geht; });
  }
  function sperrbildKnopf(nav) {
    var k = document.createElement('button'); k.type = 'button'; k.className = 'vb-sperr'; k.innerHTML = '<span class="l">' + T.sperr + '</span><span class="k">' + T.sperrKurz + '</span>';
    k.addEventListener('click', function () {
      var vorher = k.innerHTML; k.disabled = true; k.textContent = T.malt;
      sperrbildSpeichern(welt).then(function (text) { k.textContent = text; setTimeout(function () { k.innerHTML = vorher; k.disabled = false; }, 2400); });
    });
    nav.appendChild(k);
  }
  function beobachten() {
    var css = document.createElement('style');
    css.textContent = '.vb-foto{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin:10px 0 4px;font:500 14px/1.3 Inter,system-ui,sans-serif}' +
      '.vb-foto label.vb-foto-wahl{margin:0;font:inherit;letter-spacing:0;text-transform:none;color:inherit}.vb-foto .vb-foto-wahl{position:relative;display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:6px;border:1px solid currentColor;cursor:pointer;opacity:.9}' +
      '.vb-foto-wahl:hover{opacity:1}.vb-foto-wahl input{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%}' +
      '.vb-foto-wahl:focus-within{outline:2px solid #e9c98a;outline-offset:2px}' +
      '.vb-foto-weg{font:inherit;min-height:44px;padding:0 4px;background:none;border:0;color:inherit;opacity:.75;text-decoration:underline;text-underline-offset:3px;cursor:pointer}' +
      '.vb-foto-meldung:empty{display:none}';
    document.head.appendChild(css);
    var wartet = false;
    new MutationObserver(function () { if (wartet) return; wartet = true; requestAnimationFrame(function () { wartet = false; abgleich(); }); })
      .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-vb-foto'] });
    abgleich();
  }
  /* Zurück (Sebi 17.12.: „zurück button“ fehlte): auf jedem Schirm und in jedem Blatt dasselbe Teil an derselben Stelle,
     der Wegweiser vom Weiter-Knopf, nur weiß und mit der Spitze nach links (Wanderweg-Tafeln: gelb = Ziel, weiß = zurück).
     Browser-Zurück und Wischen schließen ein offenes Blatt, statt die Seite zu verlassen (Material/Fiori: Schließen oben, immer gleich). */
  var ZURUECK_CSS = '.vb-zurueck{position:relative;display:inline-flex;align-items:center;min-height:44px;padding:0 16px 0 14px;margin-left:16px;border:0;border-radius:0 2px 2px 0;cursor:pointer;' +
    'font:600 15px/1 Inter,system-ui,sans-serif;color:#1b1710;background:#f1ece2 linear-gradient(180deg,rgba(255,255,255,.45),transparent 45%,rgba(0,0,0,.05));' +
    'filter:drop-shadow(0 0 .5px rgba(40,32,18,.55)) drop-shadow(0 6px 7px rgba(0,0,0,.38));text-decoration:none;transition:transform .25s cubic-bezier(.25,1,.5,1)}' +
    '.vb-zurueck::before{content:"";position:absolute;top:0;left:-15px;width:16px;height:100%;background:inherit;clip-path:polygon(100% 0,0 50%,100% 100%)}' +
    '.vb-zurueck:hover{transform:translateX(-3px)}.vb-zurueck:active{transform:translateX(-1px) translateY(1px)}' +
    '.vb-zurueck:focus-visible{outline:2px solid #e9c98a;outline-offset:4px}' +
    '.vb-blatt-kopf{position:sticky;top:-34px;z-index:2;display:flex;align-items:center;margin:-34px calc(-1 * clamp(20px,4vw,40px)) 10px;padding:12px clamp(20px,4vw,40px) 10px;background:inherit}' +
    '.vb-karte-kopf{display:flex;margin:0 0 14px}dialog h2:focus,.vb-dlg h2:focus,[tabindex="-1"]:focus{outline:none}' +
    '@media (prefers-reduced-motion:reduce){.vb-zurueck{transition:none}}';
  function zurueckKnopf(text, klick) {
    var k = document.createElement(klick && klick.href ? 'a' : 'button');
    k.className = 'vb-zurueck'; k.textContent = text || T.zurueck;
    if (klick && klick.href) k.href = klick.href; else { k.type = 'button'; if (klick) k.addEventListener('click', klick); }
    return k;
  }
  // Ein Blatt ist ein Eintrag im Verlauf. Öffnet ein Blatt das nächste (Mehr → Bucket List), bleibt der Eintrag und gehört dem neuen.
  var offenesBlatt = null, blattKey = null, gehtZurueck = false;
  function eintragen() { try { if (!(history.state && history.state.vbBlatt)) history.pushState({ vbBlatt: 1 }, ''); } catch (e) {} }
  function blattAuf(schliessen, key) {
    offenesBlatt = schliessen; blattKey = key || schliessen;
    if (!gehtZurueck) eintragen();
  }
  function blattZu(key) {
    if (!offenesBlatt || (key && key !== blattKey)) return;
    offenesBlatt = null; blattKey = null;
    try { if (history.state && history.state.vbBlatt) { gehtZurueck = true; history.back(); } } catch (e) {}
  }
  window.addEventListener('popstate', function () {
    if (gehtZurueck) { gehtZurueck = false; if (offenesBlatt) eintragen(); return; }
    if (offenesBlatt) { var f = offenesBlatt; offenesBlatt = null; blattKey = null; f(); }
  });

  function start() {
    schalter(); beobachten();
    var css = document.createElement('style'); css.textContent = ZURUECK_CSS; document.head.appendChild(css);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  window.VB = {
    version: VERSION,
    welten: WELTEN,
    welt: function () { try { return localStorage.getItem(WELT_SCHLUESSEL); } catch (e) { return null; } },
    felder: FELDER,
    bereiche: function () { return stand.bereiche.map(sicht); },
    bereich: function (id) { var b = bereich(id); return b ? sicht(b) : undefined; },
    istBeispiel: function () { return stand.beispiel; },
    setze: function (id, feld, wert) {
      var b = bereich(id); if (nurLesen || !b || FELDER.every(function (f) { return f.id !== feld; })) return;
      b[feld] = String(wert).slice(0, TEXT_MAX); stand.beispiel = false; speichern();
    },
    // Ersetzen nur mit zweitem Tippen, sobald eigener Text da ist (10.12.: ein Klick löschte ein ausgefülltes Board)
    sicher: function (knopf, aktion) {
      var alt = knopf.textContent, frist = null;
      knopf.addEventListener('click', function () {
        var eigenes = !stand.beispiel && (stand.bereiche.some(function (b) { return b.wunsch || b.hindernis || b.plan; }) || (stand.liste || []).length > 0);
        if (eigenes && !frist) { knopf.textContent = T.sicher; frist = setTimeout(function () { knopf.textContent = alt; frist = null; }, 5000); return; }
        clearTimeout(frist); frist = null; knopf.textContent = alt; aktion();
      });
    },
    leeren: function () {
      if (nurLesen) return;
      stand = { version: VERSION, beispiel: false, bereiche: BEISPIEL.map(function (b) { return { id: b.id, name: b.name, bild: b.bild, wunsch: '', hindernis: '', plan: '', geschafft: '' }; }), liste: [], weg: wegSauber() };
      // 17.12.: neu beginnen heißt auch die eigenen Fotos (vorher blieben sie im Browser und kamen auf dem leeren Board wieder)
      // Merker zuerst (synchron): bricht ein Neuladen oder der Sprung in den Weg das Löschen ab, holt der nächste Start es nach
      Object.keys(fotos).forEach(function (id) { URL.revokeObjectURL(fotos[id]); }); fotos = {};
      try { localStorage.setItem(FOTOS_WEG, '1'); } catch (e) {}
      fotosLeeren().catch(function () {});   // ohne IndexedDB (privates Fenster) gibt es keine Fotos zu löschen
      speichern();
    },
    beispielLaden: function () {
      if (nurLesen) return;
      try { localStorage.removeItem(SCHLUESSEL); localStorage.removeItem(ALT); } catch (e) {}
      stand = laden(); speichern();
    },
    fotoSetzen: function (id, datei) {
      if (nurLesen || !bereich(id)) return Promise.reject(new Error('unbekannter Bereich'));
      if (!datei || !/^image\//.test(datei.type)) return Promise.reject(new Error('kein Bild'));
      return verkleinern(datei).then(function (blob) { return blob.arrayBuffer().then(function (daten) { return { blob: blob, daten: daten }; }); }).then(function (v) {
        var blob = v.blob;
        // Darf der Browser keine Fotos ablegen (privater Modus, eingebettete Vorschau), gilt das Foto bis zum Schließen.
        return tx('readwrite', function (s) { return s.put({ typ: blob.type, daten: v.daten }, id); }).then(function () { return true; }, function () { return false; }).then(function (gesichert) {
          if (fotos[id]) URL.revokeObjectURL(fotos[id]);
          fotos[id] = URL.createObjectURL(blob); speichern(); return gesichert;
        });
      });
    },
    fotoWeg: function (id) {
      if (nurLesen) return Promise.resolve();
      return tx('readwrite', function (s) { return s.delete(id); }).catch(function () {}).then(function () {
        if (fotos[id]) URL.revokeObjectURL(fotos[id]); delete fotos[id]; speichern();
      });
    },
    nurLesen: function () { return nurLesen; },
    /* Für den eigenen Link (vb-teilen.js): Text + Fotos (1000 px, JPEG) als ein Objekt, das verschlüsselt wird. */
    fuerLink: function () {
      var ids = Object.keys(fotos);
      return Promise.all(ids.map(function (id) {
        return bildLaden(fotos[id]).then(function (img) {
          if (!img) return null;
          var url = linkBild(img); return url ? [id, url] : null;
        });
      })).then(function (paare) {
        var f = {}; paare.forEach(function (p) { if (p) f[p[0]] = p[1]; });
        return { v: VERSION, bereiche: stand.bereiche.map(kopie), fotos: f, liste: listeSauber(stand.liste) || [] };
      });
    },
    /* Fremdes Board ansehen: nur im Speicher, alles Schreiben ist aus. Felder werden wie bei setze() geprüft. */
    ansicht: function (d) {
      if (!d || !Array.isArray(d.bereiche) || d.bereiche.length !== BEISPIEL.length) return false;
      var ok = d.bereiche.every(function (b, i) { return b && b.id === BEISPIEL[i].id; }); if (!ok) return false;
      nurLesen = true;
      stand = { version: VERSION, beispiel: false, bereiche: BEISPIEL.map(function (b, i) { var e = d.bereiche[i], n = { id: b.id, name: b.name, bild: b.bild };
        FELDER.forEach(function (f) { n[f.id] = String(e[f.id] || '').slice(0, TEXT_MAX); }); return n; }), liste: listeSauber(d.liste) || [] };
      fotos = {};
      Object.keys(d.fotos || {}).forEach(function (id) { var u = d.fotos[id]; if (bereich(id) && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(u)) fotos[id] = u; });
      document.documentElement.classList.add('vb-ansicht');
      speichern(); return true;
    },
    sperrbild: function (w) { return sperrbild(w || welt || 'nebel'); },
    /* Bucket List: lesen und ändern. Jede Änderung speichert und meldet sich bei allen Hörern (wie setze). */
    liste: function () { return (stand.liste || []).map(function (e) { return { t: e.t, am: e.am }; }); },
    listeMax: LISTE_MAX, listeText: LISTE_TEXT,
    listeNeu: function (text) {
      var t = String(text || '').trim().slice(0, LISTE_TEXT); stand.liste = stand.liste || [];
      if (nurLesen || !t || stand.liste.length >= LISTE_MAX) return false;
      stand.liste.push({ t: t, am: '' }); stand.beispiel = false; speichern(); return true;
    },
    listeSetze: function (i, text) {
      var e = (stand.liste || [])[i], t = String(text || '').slice(0, LISTE_TEXT); if (nurLesen || !e || !t.trim()) return;
      e.t = t; stand.beispiel = false; speichern();
    },
    listeErlebt: function (i, ja) {
      var e = (stand.liste || [])[i]; if (nurLesen || !e) return;
      e.am = ja ? heute() : '';
      stand.beispiel = false; speichern();
    },
    listeWeg: function (i) { if (nurLesen || !(stand.liste || [])[i]) return; stand.liste.splice(i, 1); stand.beispiel = false; speichern(); },
    sperrbildSpeichern: function (w) { return sperrbildSpeichern(w || welt || 'nebel'); },
    weg: function () { return wegSauber(stand.weg); },
    wegSetze: function (w) { if (nurLesen) return; stand.weg = wegSauber(Object.assign(wegSauber(stand.weg), w)); speichern(); },
    geschafft: function (id, ja) { var b = bereich(id); if (nurLesen || !b) return; b.geschafft = ja ? heute() : ''; stand.beispiel = false; speichern(); },
    voll: voll,
    fortschritt: function () { return stand.bereiche.filter(voll).length; },
    hoere: function (f) { hoerer.push(f); },
    /* Zurück und Blätter: ein Teil für alle Schirme (siehe zurueckKnopf) */
    zurueckKnopf: zurueckKnopf, blattAuf: blattAuf, blattZu: blattZu,
    // Haken als Tintenstrich, mit der Hand gezogen (17.12.: der gleichmäßige Strich-Haken war ein Bibliotheks-Icon)
    haken: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.4 9.3c1.5.5 2.7 1.6 3.7 3.1.3.5 1 .4 1.2-.1 1.4-3.9 3.6-6.9 6.6-9.1.4-.3 0-.9-.4-.7-3.1 1.6-5.6 4.4-7.3 7.8-.9-1.2-2.1-2-3.6-2.3-.6-.1-.9.8-.2 1.3z" fill="currentColor"/></svg>',
    ruhig: function () { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; },
    feinZeiger: function () { return window.matchMedia('(pointer: fine)').matches; }
  };
  if (ANSICHT && !window.VB.ansicht(ANSICHT)) ANSICHT = null;
  // Eigene Fotos kommen asynchron: danach sehen alle Welten sie über denselben Weg wie jede Änderung.
  fotosLaden().then(function () { if (Object.keys(fotos).length) { hoerer.forEach(function (f) { f(stand); }); if (document.body) abgleich(); } });
})();

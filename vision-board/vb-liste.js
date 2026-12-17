/* Vision Board 2027 · Bucket List (Sebi 16.12.2026: „Zum Vision Board Builder auch bucket List Option mit dazu fügen“).
   Eine Fläche im selben Board, in jeder Welt in deren Material: Hüttenwand = angehefteter Zettel, Nebelmeer = Glastafel,
   Gipfelbuch = Buchseite mit Stempel. Daten und Speichern liegen im Kern (VB.liste…), hier nur Bedienung.
   Vorbild (App Store, gelesen 16.12.): iBucket, Just Bucket, Bucket List Pro: Eintrag anlegen, abhaken, Tag festhalten. */
(function () {
  'use strict';
  if (!window.VB) return;
  var EN = (document.documentElement.lang || '').indexOf('en') === 0;
  var T = EN ? {
    knopf: 'Bucket list', kurz: 'List', titel: 'Bucket list', unter: 'What you want to experience. Tick it off when it has happened.',
    neu: 'What do you want to experience?', dazu: 'Add', zu: 'Back to the board', weg: 'Remove', streichen: 'Remove', voll: 'The list is full (24).',
    erlebt: 'Done', von: ' of ', fertig: ' done', leer: 'Nothing on it yet. Write down the first thing.', abhaken: 'Tick off', offen: 'Mark as not done yet', eintrag: 'Entry'
  } : {
    knopf: 'Bucket List', kurz: 'Liste', titel: 'Bucket List', unter: 'Was du erleben willst. Abhaken, wenn es passiert ist.',
    neu: 'Was willst du erleben?', dazu: 'Dazu', zu: 'Zurück zum Board', weg: 'Entfernen', streichen: 'Streichen', voll: 'Die Liste ist voll (24).',
    erlebt: 'Erlebt', von: ' von ', fertig: ' erlebt', leer: 'Noch nichts drauf. Schreib das Erste auf.', abhaken: 'Abhaken', offen: 'Wieder offen', eintrag: 'Eintrag'
  };
  var MONATE = EN ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    : ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];
  function tag(iso) { var p = iso.split('-'); return EN ? MONATE[+p[1] - 1] + ' ' + (+p[2]) + ', ' + p[0] : (+p[2]) + '. ' + MONATE[+p[1] - 1] + ' ' + p[0]; }
  var SKRIPT = document.currentScript, BASIS = SKRIPT && SKRIPT.src ? SKRIPT.src.replace(/[^/]*$/, '') : '';
  var WS = document.querySelector('script[data-welt]'), welt = WS ? WS.dataset.welt : 'nebel';

  var CSS =
    '.vbl{position:fixed;inset:0;z-index:60;display:grid;place-items:center;padding:max(16px,env(safe-area-inset-top)) 14px calc(max(14px,env(safe-area-inset-bottom)) + 70px);border:0;margin:0;width:100%;height:100%;max-width:none;max-height:none;background:transparent;color:inherit}' +
    '.vbl:not([open]){display:none}.vbl::backdrop{background:rgba(6,6,5,.62);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}' +
    '.vbl-blatt{position:relative;width:min(560px,100%);max-height:100%;overflow:auto;overscroll-behavior:contain;padding:34px clamp(20px,4vw,40px) 26px;border-radius:4px;font:400 16px/1.5 Inter,system-ui,sans-serif}' +
    '.vbl h2{font:500 clamp(32px,5vw,42px)/1 "Playfair Display",Georgia,serif;letter-spacing:-.01em}' +
    '.vbl-unter{margin-top:8px;opacity:.78;font-size:15px}.vbl-stand{margin-top:14px;font:600 14px/1 Inter,system-ui,sans-serif;letter-spacing:.01em}' +
    '.vbl ol{list-style:none;padding:0;margin:20px 0 0}.vbl li{position:relative;display:grid;grid-template-columns:44px 1fr 44px;align-items:center;gap:4px 8px;padding:6px 0;border-bottom:1px solid var(--vbl-linie)}' +
    '.vbl-haken{width:44px;height:44px;display:grid;place-items:center;padding:0;border:0;background:none;color:inherit;cursor:pointer}' +
    '.vbl-haken span{width:24px;height:24px;border:2px solid currentColor;border-radius:3px;display:grid;place-items:center;transition:background .25s,transform .25s cubic-bezier(.16,1,.3,1)}' +
    '.vbl-haken svg{width:16px;height:16px;opacity:0;transform:scale(.4);transition:opacity .2s,transform .35s cubic-bezier(.16,1,.3,1)}' +
    '.vbl li.da .vbl-haken svg{opacity:1;transform:none}.vbl-haken:active span{transform:scale(.9)}' +
    '.vbl-text{width:100%;min-height:44px;padding:8px 6px;border:0;border-radius:3px;background:transparent;color:inherit;font:400 19px/1.35 "Playfair Display",Georgia,serif;resize:none}' +
    '.vbl-text:focus{outline:none;background:var(--vbl-feld)}' +
    '.vbl li.da .vbl-text{opacity:.72}' +
    '.vbl-stempel{grid-column:2;justify-self:start;margin:-2px 0 6px 6px;font:500 14px/1 "Playfair Display",Georgia,serif;color:var(--vbl-stempel);border:1.5px solid currentColor;border-radius:3px;padding:5px 10px;transform:rotate(-3deg)}' +
    '.vbl li{grid-template-columns:44px minmax(0,1fr) auto}' +
    '.vbl-weg{min-width:44px;height:44px;padding:0 4px;border:0;background:none;color:inherit;opacity:.6;cursor:pointer;font:500 13px/1 Inter,system-ui,sans-serif;text-decoration:underline;text-decoration-color:color-mix(in srgb,currentColor 35%,transparent);text-underline-offset:4px}.vbl-weg:hover{opacity:1}' +
    '.vbl-neu{display:flex;gap:10px;margin-top:18px}.vbl-neu input{flex:1;min-width:0;min-height:48px;padding:0 14px;border-radius:6px;border:1px solid var(--vbl-linie);background:var(--vbl-feld);color:inherit;font:400 16px Inter,system-ui,sans-serif}' +
    '.vbl-neu input::placeholder{color:inherit;opacity:.55}' +
    '.vbl-dazu,.vbl-zu{min-height:48px;padding:0 20px;border-radius:6px;border:0;font:600 15px Inter,system-ui,sans-serif;cursor:pointer}' +
    '.vbl-dazu{background:#e9c98a;color:#17120a;box-shadow:0 10px 22px -12px rgba(0,0,0,.7)}' +
    '.vbl-zu{display:block;margin:22px auto 0;background:none;color:inherit;border:1px solid currentColor;opacity:.85}' +
    '.vbl-meldung{margin-top:8px;font-size:14px;opacity:.8}.vbl-meldung:empty{display:none}.vbl-leer{padding:14px 6px;opacity:.7}' +
    '.vbl button:focus-visible,.vbl input:focus-visible,.vbl textarea:focus-visible{outline:2px solid #e9c98a;outline-offset:2px}' +
    'html.vb-ansicht .vbl-neu,html.vb-ansicht .vbl-weg{display:none}' +
    '.vb-welten .vb-liste{border-radius:0}' +
    /* Hüttenwand: Zettel aus demselben Papier wie die Abzüge, mit Messing-Nadel, leicht schief, Licht von oben */
    '.vbl-huette .vbl-blatt{color:#2a2118;--vbl-linie:rgba(42,33,24,.18);--vbl-feld:rgba(255,250,236,.7);--vbl-stempel:#7a2e14;transform:rotate(-.6deg);' +
    'background:url(' + BASIS + 'material/papier-huette.webp) center/cover,#efe4cc;box-shadow:0 1px 0 rgba(255,255,255,.5) inset,7px 9px 0 -2px #d9c9a4,7px 9px 3px -1px rgba(0,0,0,.35),0 2px 3px rgba(0,0,0,.4),0 30px 60px -20px rgba(0,0,0,.85),0 60px 120px -50px #000}' +
    '.vbl-huette .vbl-blatt::after{content:"";position:absolute;top:12px;left:50%;width:18px;height:18px;margin-left:-9px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#fff6d8 0 12%,#d9b25b 30%,#8a6420 70%,#4a3410);box-shadow:0 3px 4px rgba(0,0,0,.55),3px 6px 8px rgba(0,0,0,.35)}' +
    /* Nebelmeer: Glastafel über dem Nebel, Licht oben links */
    '.vbl-nebel .vbl-blatt{color:#f2eee4;--vbl-linie:rgba(255,255,255,.14);--vbl-feld:rgba(255,255,255,.08);--vbl-stempel:#e9c98a;border-radius:12px;' +
    'background:linear-gradient(160deg,rgba(255,255,255,.14),rgba(255,255,255,0) 40%),rgba(14,26,32,.72);-webkit-backdrop-filter:blur(18px) saturate(1.2);backdrop-filter:blur(18px) saturate(1.2);' +
    'border:1px solid rgba(255,255,255,.16);box-shadow:0 1px 0 rgba(255,255,255,.16) inset,0 40px 80px -30px rgba(0,0,0,.9)}' +
    /* Gipfelbuch: eine Buchseite, Leinenkante links, Stempel in Waldgrün wie „Eingetragen“ */
    '.vbl-buch .vbl-blatt{color:#2a2118;--vbl-linie:rgba(42,33,24,.16);--vbl-feld:rgba(255,250,236,.75);--vbl-stempel:#045927;border-left:14px solid #1f3a26;' +
    'background:url(' + BASIS + 'material/papier-buch.webp) center/cover,#f1e9d6;box-shadow:-1px 0 0 rgba(255,255,255,.2) inset,5px 5px 0 -1px #e2d6ba,6px 6px 0 -1px #cdbf9f,0 2px 3px rgba(0,0,0,.35),0 34px 70px -24px rgba(0,0,0,.85)}' +
    '@media (prefers-reduced-motion:no-preference){.vbl[open] .vbl-blatt{animation:vblAuf .55s cubic-bezier(.16,1,.3,1) both}.vbl-stempel.neu{animation:vblStempel .45s cubic-bezier(.2,1.4,.4,1) both}' +
    '@keyframes vblAuf{from{opacity:0;transform:translateY(30px) rotate(1.5deg) scale(.98)}}@keyframes vblStempel{from{opacity:0;transform:rotate(-3deg) scale(1.6)}}}';

  var dlg, liste, stand, eingabe, meldung, zuletzt = -1;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  // Haken als Tintenstrich mit der Hand gezogen (17.12.: der Strich-Haken aus der Icon-Bibliothek war „slop“); VB.haken für alle Blätter
  var HAKEN = VB.haken;

  function zeichnen() {
    var l = VB.liste(), n = l.filter(function (e) { return e.am; }).length;
    stand.textContent = n + T.von + l.length + T.fertig;
    liste.innerHTML = '';
    if (!l.length) { var leer = el('li', 'vbl-leer', T.leer); leer.style.display = 'block'; liste.appendChild(leer); }
    l.forEach(function (e, i) {
      var li = el('li', e.am ? 'da' : ''); li.dataset.i = i;
      var h = el('button', 'vbl-haken'); h.type = 'button'; h.setAttribute('aria-pressed', e.am ? 'true' : 'false');
      h.setAttribute('aria-label', (e.am ? T.offen : T.abhaken) + ': ' + e.t); h.innerHTML = '<span>' + HAKEN + '</span>';
      h.addEventListener('click', function () { zuletzt = e.am ? -1 : i; VB.listeErlebt(i, !e.am); });
      var t = el('textarea', 'vbl-text'); t.rows = 1; t.value = e.t; t.maxLength = VB.listeText; t.setAttribute('aria-label', T.eintrag + ' ' + (i + 1));
      t.readOnly = VB.nurLesen();
      t.addEventListener('change', function () { if (t.value.trim()) VB.listeSetze(i, t.value); else t.value = e.t; });
      t.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); t.blur(); } });
      var w = el('button', 'vbl-weg', T.streichen); w.type = 'button'; w.setAttribute('aria-label', T.weg + ': ' + e.t);
      w.addEventListener('click', function () { VB.listeWeg(i); var n2 = liste.querySelector('.vbl-haken'); (n2 || eingabe).focus(); });
      li.appendChild(h); li.appendChild(t); li.appendChild(w);
      if (VB.nurLesen()) { h.disabled = true; }
      if (e.am) { var s = el('span', 'vbl-stempel' + (i === zuletzt ? ' neu' : ''), T.erlebt + ' · ' + tag(e.am)); li.appendChild(s); }
      liste.appendChild(li);
    });
    zuletzt = -1;
    requestAnimationFrame(function () { liste.querySelectorAll('.vbl-text').forEach(hoehe); });
  }
  function hoehe(t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }

  function bauen() {
    dlg = el('dialog', 'vbl vbl-' + welt); dlg.id = 'vb-liste'; dlg.setAttribute('aria-labelledby', 'vbl-titel');
    var blatt = el('div', 'vbl-blatt');
    var kopf = el('div', 'vb-blatt-kopf'); kopf.appendChild(VB.zurueckKnopf(T.zu, function () { dlg.close(); })); blatt.appendChild(kopf);
    var h = el('h2', '', T.titel); h.id = 'vbl-titel';
    blatt.appendChild(h); blatt.appendChild(el('p', 'vbl-unter', T.unter));
    stand = el('p', 'vbl-stand'); stand.setAttribute('aria-live', 'polite'); blatt.appendChild(stand);
    liste = el('ol'); blatt.appendChild(liste);
    var form = el('form', 'vbl-neu'); eingabe = el('input'); eingabe.type = 'text'; eingabe.maxLength = VB.listeText; eingabe.placeholder = T.neu; eingabe.setAttribute('aria-label', T.neu);
    var dazu = el('button', 'vbl-dazu', T.dazu); dazu.type = 'submit'; form.appendChild(eingabe); form.appendChild(dazu);
    meldung = el('p', 'vbl-meldung'); meldung.setAttribute('aria-live', 'polite');
    form.addEventListener('submit', function (ev) {
      ev.preventDefault(); meldung.textContent = '';
      if (!eingabe.value.trim()) { eingabe.focus(); return; }
      if (VB.liste().length >= VB.listeMax) { meldung.textContent = T.voll; return; }
      if (VB.listeNeu(eingabe.value)) { eingabe.value = ''; eingabe.focus(); }
    });
    blatt.appendChild(form); blatt.appendChild(meldung);
    dlg.appendChild(blatt);
    dlg.addEventListener('close', function () { VB.blattZu(dlg); });
    dlg.addEventListener('click', function (ev) { if (ev.target === dlg) dlg.close(); });   // Klick auf den Rand schließt
    document.body.appendChild(dlg);
    VB.hoere(function () { if (dlg.open) zeichnen(); });
  }
  function oeffnen(knopf) {
    if (!dlg) bauen();
    zeichnen(); dlg.showModal(); VB.blattAuf(function () { dlg.close(); }, dlg);
    dlg.addEventListener('close', function () { knopf.focus(); }, { once: true });
    // Fokus auf den Titel: kein vorgewählter Haken, keine Tastatur, die am Handy aufspringt (17.12.)
    var h = dlg.querySelector('h2'); h.tabIndex = -1; h.focus();
  }
  function knopf() {
    var nav = document.getElementById('vb-welten'); if (!nav || nav.querySelector('.vb-liste')) return !!nav;
    var k = el('button', 'vb-sperr vb-liste'); k.type = 'button'; k.setAttribute('aria-haspopup', 'dialog');
    k.innerHTML = '<span class="l">' + T.knopf + '</span><span class="k">' + T.kurz + '</span>';
    k.addEventListener('click', function () { oeffnen(k); });
    // gleich nach den Welten: die Liste ist Teil des Boards, Teilen und Sperrbild nehmen sie mit
    var nach = nav.querySelector('.vb-sperr'); nav.insertBefore(k, nach || null);
    return true;
  }
  // Material sofort laden: der Rückkehr-Modus (vb-mehr.js) baut Abhaken und Mehr aus denselben Blättern
  function material() { if (document.getElementById('vbl-css')) return; var css = el('style'); css.id = 'vbl-css'; css.textContent = CSS; document.head.appendChild(css); }
  function start() { material(); if (!knopf()) { var n = 0, t = setInterval(function () { if (knopf() || ++n > 40) clearInterval(t); }, 50); } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

/* Vision Board 2027 · Wiederkommen (Plan 16.12., Schritt „Leiste auf drei Einträge“).
   Wer den Weg zu Ende gegangen ist, sieht in jeder Welt nur noch: Abhaken · Teilen · Mehr.
   Abhaken: Bereiche und Bucket List auf einem Blatt im Material der Welt. Mehr: Welt wechseln, Liste bearbeiten,
   Sperrbild, Weg nochmal, neu beginnen, Staub/Nebel, Impressum und Datenschutz. Wer den Weg nicht gegangen ist, behält die alte Leiste. */
(function () {
  'use strict';
  if (!window.VB || VB.nurLesen() || !VB.weg().fertig) return;
  var EN = (document.documentElement.lang || '').indexOf('en') === 0;
  var T = EN ? {
    abhaken: 'Tick off', mehr: 'More', titel: 'What have you done?', unter: 'Tick off an area when it has happened. The day is kept.',
    bereiche: 'Your six areas', liste: 'Bucket list', zu: 'Back to the board', geschafft: 'Done', offen: 'Mark as not done yet',
    wechseln: 'Switch world', listeBearbeiten: 'Edit bucket list', sperr: 'Save lock screen', wegNochmal: 'Go through the steps again',
    neu: 'Start again', recht: 'Imprint', daten: 'Privacy', mehrTitel: 'More', hier: 'you are here', seite: 'vegetarianhulk.de', fragen: 'Questions', von: ' of ', erledigt: ' done', leer: 'Nothing on your list yet.'
  } : {
    abhaken: 'Abhaken', mehr: 'Mehr', titel: 'Was hast du geschafft?', unter: 'Hak einen Bereich ab, wenn er passiert ist. Der Tag bleibt stehen.',
    bereiche: 'Deine sechs Bereiche', liste: 'Bucket List', zu: 'Zurück zum Board', geschafft: 'Geschafft', offen: 'Wieder offen',
    wechseln: 'Welt wechseln', listeBearbeiten: 'Bucket List bearbeiten', sperr: 'Sperrbild speichern', wegNochmal: 'Schritte nochmal durchgehen',
    neu: 'Neu beginnen', recht: 'Impressum', daten: 'Datenschutz', mehrTitel: 'Mehr', hier: 'hängt hier', seite: 'vegetarianhulk.de', fragen: 'Fragen', von: ' von ', erledigt: ' geschafft', leer: 'Noch nichts auf deiner Liste.'
  };
  var MONATE = EN ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] : ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];
  function tag(iso) { var p = iso.split('-'); return EN ? MONATE[+p[1] - 1] + ' ' + (+p[2]) + ', ' + p[0] : (+p[2]) + '. ' + MONATE[+p[1] - 1] + ' ' + p[0]; }
  var WS = document.querySelector('script[data-welt]'), welt = WS ? WS.dataset.welt : 'nebel';
  var HAKEN = '<span>' + VB.haken + '</span>';
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  document.documentElement.classList.add('vb-ruhig');
  var css = el('style');
  css.textContent =
    // Alles, was jetzt hinter „Mehr“ liegt, verlässt die Leiste und die Wand
    'html.vb-ruhig .vb-welten>a,html.vb-ruhig .vb-welten .vb-liste,html.vb-ruhig .vb-welten .vb-sperr:not(.vb-teilen):not(.vb-abhaken):not(.vb-mehr),html.vb-ruhig .vb-welten .vb-recht,' +
    'html.vb-ruhig #leeren,html.vb-ruhig #beispiel,html.vb-ruhig .halt{display:none!important}' +
    'html.vb-ruhig .vb-welten{left:50%;right:auto;transform:translateX(-50%)}html.vb-ruhig .vb-welten .vb-abhaken{border-left:0;border-radius:6px 0 0 6px;margin-left:0;color:#16120c;background:#e9c98a}' +
    '.vbm h3{margin:22px 0 2px;font:600 15px/1.3 Inter,system-ui,sans-serif;opacity:.8}' +
    '.vbm li .vbm-name{font:500 20px/1.2 "Playfair Display",Georgia,serif}.vbm li .vbm-wunsch{display:block;font:400 14px/1.35 Inter,system-ui,sans-serif;opacity:.75}' +
    '.vbm li{grid-template-columns:44px 1fr!important}.vbm li.da .vbm-name{opacity:.75}' +
    '.vbm-menue{list-style:none;padding:0;margin:16px 0 0}.vbm-menue li{display:block!important;padding:0!important}' +
    '.vbm-menue a,.vbm-menue button{display:flex;align-items:center;width:100%;min-height:52px;padding:0 6px;border:0;background:none;color:inherit;font:500 17px/1.2 Inter,system-ui,sans-serif;text-align:left;text-decoration:none;cursor:pointer}' +
    '.vbm-menue a[aria-current]{font-weight:700}.vbm-hier{margin-left:auto;padding-left:12px;font:400 13px/1 Inter,system-ui,sans-serif;opacity:.7}' +
    '.vbm-menue .klein a{min-height:44px;font-size:14px;opacity:.75;display:inline-flex;width:auto;margin-right:16px}' +
    '.vbm-menue a:focus-visible,.vbm-menue button:focus-visible{outline:2px solid #e9c98a;outline-offset:-2px}' +
    // Gestaltungsrunde 16.12.: Abhaken ist Stempeln. Offen ein gestrichelter Kreis, geschafft ein Tintenstempel mit Gewicht.
    '.vbm .vbl-haken span{width:32px;height:32px;border:1.6px dashed currentColor;border-radius:50%;opacity:.55;transition:opacity .2s,transform .3s cubic-bezier(.16,1,.3,1)}' +
    '.vbm .vbl-haken:hover span{opacity:.9}.vbm .vbl-haken svg{width:18px;height:18px}' +
    '.vbm li.da .vbl-haken span{opacity:1;border:2.4px solid var(--vbl-stempel);color:var(--vbl-stempel);transform:rotate(-9deg);' +
    'background:radial-gradient(circle at 30% 30%,transparent 0 40%,color-mix(in srgb,var(--vbl-stempel) 16%,transparent) 41% 100%);box-shadow:inset 0 0 0 3px transparent,inset 0 0 0 4.5px color-mix(in srgb,var(--vbl-stempel) 60%,transparent)}' +
    '.vbm li.da .vbl-haken svg path{stroke-width:2.8}' +
    '.vbm .vbl-stempel{font-weight:600;letter-spacing:.01em;mix-blend-mode:multiply;box-shadow:inset 0 0 0 2px transparent,inset 0 0 0 3.5px currentColor}' +
    '.vbl-nebel.vbm .vbl-stempel{mix-blend-mode:normal}' +
    '@media (prefers-reduced-motion:no-preference){.vbm li.da .vbl-haken span{animation:vbmDruck .42s cubic-bezier(.2,1,.3,1) both}' +
    '@keyframes vbmDruck{0%{transform:scale(1.7) rotate(-16deg);opacity:0}55%{transform:scale(.9) rotate(-8deg);opacity:1}100%{transform:rotate(-9deg)}}}' +
    // Die Leiste im Rückkehr-Modus ist ein Papierstreifen der Welt, keine Glas-Pille
    'html.vb-ruhig .vb-welten{border-radius:3px!important;background:#efe5d0 url(/vision-board/material/papier-huette.webp) 0 0/420px!important;color:#1f1812!important;' +
    '-webkit-backdrop-filter:none!important;backdrop-filter:none!important;border:0!important;box-shadow:0 1px 1px rgba(20,12,4,.35),0 14px 26px -12px rgba(0,0,0,.65)!important;rotate:-.5deg}' +
    'html.vb-ruhig .vb-welten>*{color:#1f1812!important}html.vb-ruhig .vb-welten .vb-abhaken{color:#fbf3e4!important;background:#7a2e14!important;border-radius:2px!important}' +
    'html.vb-ruhig .vb-welten>*+*{border-left:1px solid rgba(31,24,18,.18)!important}';
  document.head.appendChild(css);

  function blatt(id, titel, unter) {
    var d = el('dialog', 'vbl vbm vbl-' + welt); d.id = id; d.setAttribute('aria-labelledby', id + '-t');
    var b = el('div', 'vbl-blatt'), h = el('h2', '', titel); h.id = id + '-t';
    var kopf = el('div', 'vb-blatt-kopf'); kopf.appendChild(VB.zurueckKnopf(T.zu, function () { d.close(); })); b.appendChild(kopf); b.appendChild(h);
    if (unter) b.appendChild(el('p', 'vbl-unter', unter));
    var inhalt = el('div'); b.appendChild(inhalt);
    d.appendChild(b); d.addEventListener('close', function () { VB.blattZu(d); }); d.addEventListener('click', function (e) { if (e.target === d) d.close(); });
    document.body.appendChild(d);
    return { d: d, inhalt: inhalt };
  }
  function haken(an, label, klick) {
    var h = el('button', 'vbl-haken'); h.type = 'button'; h.setAttribute('aria-pressed', an ? 'true' : 'false'); h.setAttribute('aria-label', label); h.innerHTML = HAKEN;
    h.addEventListener('click', klick); return h;
  }

  var ab = blatt('vb-abhaken', T.titel, T.unter);
  function abhakenZeichnen() {
    var x = ab.inhalt; x.innerHTML = '';
    var b = VB.bereiche(), n = b.filter(function (e) { return e.geschafft; }).length;
    x.appendChild(el('h3', '', T.bereiche + ' · ' + n + T.von + b.length + T.erledigt));
    var ol = el('ol');
    b.forEach(function (e) {
      var li = el('li', e.geschafft ? 'da' : '');
      li.appendChild(haken(e.geschafft, (e.geschafft ? T.offen : T.abhaken) + ': ' + e.name, function () { VB.geschafft(e.id, !e.geschafft); }));
      var t = el('span'); t.appendChild(el('span', 'vbm-name', e.name)); if (e.wunsch) t.appendChild(el('span', 'vbm-wunsch', e.wunsch)); li.appendChild(t);
      if (e.geschafft) li.appendChild(el('span', 'vbl-stempel', T.geschafft + ' · ' + tag(e.geschafft)));
      ol.appendChild(li);
    });
    x.appendChild(ol);
    var l = VB.liste();
    x.appendChild(el('h3', '', T.liste + ' · ' + l.filter(function (e) { return e.am; }).length + T.von + l.length + T.erledigt));
    var ul = el('ol');
    if (!l.length) ul.appendChild(el('li', 'vbl-leer', T.leer));
    l.forEach(function (e, i) {
      var li = el('li', e.am ? 'da' : '');
      li.appendChild(haken(e.am, (e.am ? T.offen : T.abhaken) + ': ' + e.t, function () { VB.listeErlebt(i, !e.am); }));
      li.appendChild(el('span', 'vbm-name', e.t));
      if (e.am) li.appendChild(el('span', 'vbl-stempel', T.geschafft + ' · ' + tag(e.am)));
      ul.appendChild(li);
    });
    x.appendChild(ul);
  }
  VB.hoere(function () { if (ab.d.open) { var f = document.activeElement && document.activeElement.getAttribute('aria-label'); abhakenZeichnen(); wiederFokus(ab.d, f); } });
  function wiederFokus(d, label) {
    if (!label) return; var neu = [].filter.call(d.querySelectorAll('.vbl-haken'), function (h) { return h.getAttribute('aria-label').split(': ').slice(1).join(': ') === label.split(': ').slice(1).join(': '); })[0];
    if (neu) neu.focus();
  }

  var mehr = blatt('vb-mehr', T.mehrTitel, '');
  function mehrZeichnen() {
    var x = mehr.inhalt; x.innerHTML = '';
    x.appendChild(el('h3', '', T.wechseln));
    var w = el('ul', 'vbm-menue');
    VB.welten.forEach(function (v) { var li = el('li'), a = el('a', '', v.name); a.href = v.datei; if (v.id === welt) { a.setAttribute('aria-current', 'page'); a.appendChild(el('span', 'vbm-hier', T.hier)); } li.appendChild(a); w.appendChild(li); });
    x.appendChild(w);
    var m = el('ul', 'vbm-menue');
    function punkt(text, f) { var li = el('li'), b = el('button', '', text); b.type = 'button'; b.addEventListener('click', f); li.appendChild(b); m.appendChild(li); return b; }
    punkt(T.listeBearbeiten, function () { mehr.d.close(); var k = document.querySelector('.vb-welten .vb-liste'); if (k) k.click(); });
    var sp = punkt(T.sperr, function () { sp.disabled = true; VB.sperrbildSpeichern(welt).then(function (t) { sp.textContent = t; setTimeout(function () { sp.textContent = T.sperr; sp.disabled = false; }, 2400); }); });
    var halt = document.getElementById('halt'); if (halt) { var hb = punkt(halt.textContent, function () { halt.click(); hb.textContent = halt.textContent; }); }
    var weg = el('li'), wa = el('a', '', T.wegNochmal); wa.href = 'weg.html'; weg.appendChild(wa); m.appendChild(weg);
    var leeren = document.getElementById('leeren');
    // Zweimal tippen wie bisher (VB.sicher); danach beginnt der Weg von vorn
    if (leeren) { var nb = punkt(T.neu, function () { leeren.click(); if (!VB.weg().fertig) { location.href = 'weg.html'; return; } nb.textContent = leeren.textContent; setTimeout(function () { nb.textContent = T.neu; }, 5000); }); }
    var recht = el('li', 'klein'); recht.innerHTML = '<a href="./#fragen"></a><a href="' + (EN ? '/en/' : '/') + '"></a><a href="/impressum.html"></a><a href="/datenschutz.html#vision-board"></a>';
    recht.children[0].textContent = T.fragen; recht.children[1].textContent = T.seite; recht.children[2].textContent = T.recht; recht.children[3].textContent = T.daten; m.appendChild(recht);
    x.appendChild(m);
  }

  function knoepfe() {
    var nav = document.getElementById('vb-welten'); if (!nav) return false;
    if (nav.querySelector('.vb-abhaken')) return true;
    var a = el('button', 'vb-sperr vb-abhaken', T.abhaken); a.type = 'button'; a.setAttribute('aria-haspopup', 'dialog');
    a.addEventListener('click', function () { abhakenZeichnen(); ab.d.showModal(); VB.blattAuf(function () { ab.d.close(); }, ab.d); var h = ab.d.querySelector('h2'); h.tabIndex = -1; h.focus(); });
    ab.d.addEventListener('close', function () { a.focus(); });
    nav.insertBefore(a, nav.firstChild);
    var m = el('button', 'vb-sperr vb-mehr', T.mehr); m.type = 'button'; m.setAttribute('aria-haspopup', 'dialog');
    m.addEventListener('click', function () { mehrZeichnen(); mehr.d.showModal(); VB.blattAuf(function () { mehr.d.close(); }, mehr.d); var f = mehr.d.querySelector('h2'); f.tabIndex = -1; f.focus(); });
    mehr.d.addEventListener('close', function () { if (!document.querySelector('dialog[open]')) m.focus(); });
    nav.appendChild(m);
    return true;
  }
  // Teilen und Liste hängen sich selbst in die Leiste; Mehr muss am Ende stehen, deshalb kurz nachfassen
  function start() { var n = 0, t = setInterval(function () { if (knoepfe() && document.querySelector('.vb-welten .vb-teilen') || ++n > 40) { clearInterval(t); var nav = document.getElementById('vb-welten'), m = nav && nav.querySelector('.vb-mehr'); if (m) nav.appendChild(m); } }, 50); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

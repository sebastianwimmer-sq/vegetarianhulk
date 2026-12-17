/* Vision Board 2027: eigener Link (Plan Schritt 6).
   Das Board wird im Browser mit AES-GCM (256 bit) verschlüsselt. Der Schlüssel steht nur hinter „#“ im Link
   und wird nie gesendet; der Server (vh-board) sieht nur Geheimtext. Wer den Link hat, kann das Board ansehen,
   nicht ändern. Nach jeder Änderung wird das Board unter demselben Link erneuert. */
(function () {
  'use strict';
  var VB = window.VB; if (!VB || !window.crypto || !crypto.subtle) return;
  var SERVER = 'https://board.vegetarianhulk.de/board';
  var LINK_SCHLUESSEL = 'vb2027-link';
  // Turnstile (Bot-Schutz) nur beim Anlegen eines neuen Links; das Skript lädt erst nach dem Klick auf „Link teilen“
  var TS_SITEKEY = '0x4AAAAAAGpJdwIvvxFbbgx-', TS_SKRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  var EN = (document.documentElement.lang || '').indexOf('en') === 0;
  var T = EN ? {
    teilen: 'Share link', kurz: 'Share', link: 'Your own link', erklaer: 'Anyone with this link can view your board, but cannot change it. It is encrypted in your browser; the key is only in the link.',
    kopieren: 'Copy link', kopiert: 'Copied', weg: 'Delete link', wegFrage: 'Delete for good? The link stops working right away.', ja: 'Delete', nein: 'Keep',
    zu: 'Back to the board', baut: 'Creating link …', fehler: 'That did not work. Try again in a moment.', probe: 'The bot check did not load. If you use a content blocker, allow challenges.cloudflare.com and try again.', aktuell: 'Updates itself when you change something.',
    ansicht: 'You are viewing someone else\'s board, view only.', eigenes: 'Start your own', nichtDa: 'This link no longer works. Maybe it was deleted.'
  } : {
    teilen: 'Link teilen', kurz: 'Teilen', link: 'Dein eigener Link', erklaer: 'Wer diesen Link hat, kann dein Board ansehen, aber nichts ändern. Es wird in deinem Browser verschlüsselt, der Schlüssel steht nur im Link.',
    kopieren: 'Link kopieren', kopiert: 'Kopiert', weg: 'Link löschen', wegFrage: 'Wirklich löschen? Der Link geht dann sofort nicht mehr.', ja: 'Löschen', nein: 'Behalten',
    zu: 'Zurück zum Board', baut: 'Link wird angelegt …', fehler: 'Das hat nicht geklappt. Versuch es gleich noch einmal.', probe: 'Der Schutz vor Bots hat nicht geladen. Wenn du einen Inhaltsblocker nutzt, erlaube challenges.cloudflare.com und versuch es noch einmal.', aktuell: 'Er erneuert sich, wenn du etwas änderst.',
    ansicht: 'Du siehst ein fremdes Board, nur zum Ansehen.', eigenes: 'Eigenes beginnen', nichtDa: 'Dieser Link geht nicht mehr. Vielleicht wurde er gelöscht.'
  };

  var b64u = {
    an: function (buf) { var s = '', a = new Uint8Array(buf); for (var i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
    ab: function (t) { t = t.replace(/-/g, '+').replace(/_/g, '/'); while (t.length % 4) t += '='; var s = atob(t), a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
  };
  function schluesselNeu() { return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']); }
  function schluesselAus(roh) { return crypto.subtle.importKey('raw', b64u.ab(roh), 'AES-GCM', false, ['encrypt', 'decrypt']); }
  function verschluesseln(key, daten) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, new TextEncoder().encode(JSON.stringify(daten)))
      .then(function (ct) { return { v: 1, iv: b64u.an(iv), ct: b64u.an(ct) }; });
  }
  function entschluesseln(key, n) {
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64u.ab(n.iv) }, key, b64u.ab(n.ct))
      .then(function (klar) { return JSON.parse(new TextDecoder().decode(klar)); });
  }
  function anfrage(methode, pfad, koerper, loesch, probe) {
    var h = { 'Content-Type': 'application/json' }; if (loesch) h['X-Loesch'] = loesch; if (probe) h['X-Turnstile'] = probe;
    return fetch(SERVER + pfad, { method: methode, headers: h, body: koerper ? JSON.stringify(koerper) : undefined, credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then(function (r) { if (!r.ok) { var e = new Error('http ' + r.status); e.status = r.status; throw e; } return r.json(); });
  }
  function gemerkt() { try { var l = JSON.parse(localStorage.getItem(LINK_SCHLUESSEL) || 'null'); return l && l.id && l.loesch && l.k ? l : null; } catch (e) { return null; } }
  function merken(l) { try { if (l) localStorage.setItem(LINK_SCHLUESSEL, JSON.stringify(l)); else localStorage.removeItem(LINK_SCHLUESSEL); } catch (e) {} }
  function linkVon(l) { return location.origin + location.pathname + '#b=' + l.id + '.' + l.k; }

  /* ---------- eigenes Board teilen ---------- */
  var tsGeladen = null;
  function tsLaden() {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    if (tsGeladen) return tsGeladen;
    tsGeladen = new Promise(function (ok, nein) {
      var s = document.createElement('script'); s.src = TS_SKRIPT; s.async = true;
      var uhr = setTimeout(function () { nein(new Error('probe')); }, 15000);
      s.onload = function () { clearTimeout(uhr); window.turnstile ? ok(window.turnstile) : nein(new Error('probe')); };
      s.onerror = function () { clearTimeout(uhr); nein(new Error('probe')); };
      document.head.appendChild(s);
    });
    tsGeladen.catch(function () { tsGeladen = null; });   // beim nächsten Klick neu versuchen
    return tsGeladen;
  }
  /** Eine gelöste Probe holen. Meist ohne Zutun; nur wenn Cloudflare zweifelt, erscheint das Kästchen im Fenster. */
  function probeHolen(platz) {
    return tsLaden().then(function (ts) {
      return new Promise(function (ok, nein) {
        var id = ts.render(platz, {
          sitekey: TS_SITEKEY, action: 'vb-teilen', appearance: 'interaction-only', language: EN ? 'en' : 'de',
          callback: function (tok) { ok(tok); setTimeout(function () { try { ts.remove(id); } catch (e) {} }, 0); },
          'error-callback': function () { nein(new Error('probe')); try { ts.remove(id); } catch (e) {} }
        });
      });
    });
  }
  function anlegen(platz) {
    return schluesselNeu().then(function (key) {
      return crypto.subtle.exportKey('raw', key).then(function (roh) {
        return VB.fuerLink().then(function (d) { return verschluesseln(key, d); })
          .then(function (n) { return probeHolen(platz).then(function (tok) { return anfrage('POST', '', n, null, tok); }); })
          .then(function (r) { var l = { id: r.id, loesch: r.loesch, k: b64u.an(roh) }; merken(l); return l; });
      });
    });
  }
  var wartet = null;
  function erneuern() {                      // nach Änderungen: derselbe Link, neuer Inhalt (gebündelt)
    var l = gemerkt(); if (!l || VB.nurLesen()) return;
    clearTimeout(wartet);
    wartet = setTimeout(function () {
      schluesselAus(l.k).then(function (key) { return VB.fuerLink().then(function (d) { return verschluesseln(key, d); }); })
        .then(function (n) { return anfrage('PUT', '/' + l.id, n, l.loesch); })
        .catch(function (e) { if (e && e.status === 404) merken(null); });
    }, 4000);
  }

  var CSS = '.vb-dlg{position:fixed;inset:0;z-index:60;display:grid;place-items:center;padding:20px;background:rgba(6,8,10,.62);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}' +
    // 17.12.: das Fenster war eine weiße Standardkarte mit Schreibmaschinenschrift; jetzt dasselbe Blatt wie Liste und Abhaken, im Material der Welt
    '.vb-dlg[hidden]{display:none}.vb-dlg .fl{width:min(500px,100%);font:400 16px/1.5 Inter,system-ui,sans-serif}' +
    '.vb-dlg h2{font:500 clamp(30px,5vw,38px)/1.05 "Playfair Display",Georgia,serif;margin:0 0 10px}.vb-dlg p{margin:0 0 14px;opacity:.82}' +
    '.vb-dlg .adr{display:block;width:100%;font:500 15px/1.45 Inter,system-ui,sans-serif;padding:12px 14px;border-radius:6px;border:1px solid var(--vbl-linie,rgba(34,25,15,.25));background:var(--vbl-feld,#fffaf0);color:inherit;overflow-wrap:anywhere;user-select:all}' +
    '.vb-dlg .reihe{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}.vb-dlg .kop{font:600 15px/1 Inter,system-ui,sans-serif;min-height:48px;padding:0 20px;border-radius:6px;border:0;background:#e9c98a;color:#17120a;box-shadow:0 10px 22px -12px rgba(0,0,0,.7);cursor:pointer}' +
    '.vb-dlg .ts:not(:empty){margin:0 0 12px}.vb-dlg .fl:focus{outline:none}.vb-dlg button.leise{font:500 14px/1 Inter,system-ui,sans-serif;min-height:44px;padding:0 4px;border:0;background:none;color:inherit;opacity:.75;text-decoration:underline;text-underline-offset:4px;cursor:pointer}.vb-dlg button:focus-visible{outline:2px solid #e9c98a;outline-offset:2px}.vb-dlg .klein{font-size:13px;opacity:.7;margin:10px 0 0}' +
    'html.vb-ansicht #leeren,html.vb-ansicht #beispiel,html.vb-ansicht .werkzeug{display:none!important}' +
    '.vb-band{position:absolute;left:50%;top:max(12px,env(safe-area-inset-top));transform:translateX(-50%);z-index:45;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px 14px;width:max-content;max-width:calc(100vw - 24px);padding:10px 12px 10px 18px;border-radius:10px;background:rgba(14,12,10,.78);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);color:#f2eee4;font:500 14px/1.35 Inter,system-ui,sans-serif;box-shadow:0 12px 30px -12px rgba(0,0,0,.7)}' +
    '.vb-band a{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:6px;background:#e9c98a;color:#1b140c;text-decoration:none;font-weight:600}.vb-band a:focus-visible{outline:2px solid #fff;outline-offset:2px}' +
    '.vb-welten .vb-teilen{border-radius:0}@media (max-width:620px){html.vb-ansicht body{padding-top:70px}.vb-band{border-radius:14px;left:10px;right:10px;transform:none;width:auto;flex-wrap:nowrap;gap:10px;padding:6px 6px 6px 14px;font-size:13px}.vb-band a{padding:0 12px;white-space:nowrap}}';

  function dialog() {
    var WS = document.querySelector('script[data-welt]');
    var d = document.createElement('div'); d.className = 'vb-dlg vbl-' + (WS ? WS.dataset.welt : 'nebel'); d.hidden = true; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'vb-dlg-t');
    d.innerHTML = '<div class="fl vbl-blatt"><div class="vb-blatt-kopf"></div><h2 id="vb-dlg-t"></h2><p class="erk"></p><div class="ts"></div><output class="adr" aria-live="polite"></output><div class="reihe"><button type="button" class="kop"></button></div><p class="klein"></p><div class="reihe"><button type="button" class="leise weg"></button></div></div>';
    d.querySelector('h2').textContent = T.link; d.querySelector('.erk').textContent = T.erklaer;
    var zu = VB.zurueckKnopf(T.zu); zu.classList.add('zu'); d.querySelector('.vb-blatt-kopf').appendChild(zu);
    d.querySelector('.kop').textContent = T.kopieren; d.querySelector('.weg').textContent = T.weg; d.querySelector('.klein').textContent = T.aktuell;
    document.body.appendChild(d); return d;
  }
  function knopf(nav) {
    var k = document.createElement('button'); k.type = 'button'; k.className = 'vb-sperr vb-teilen'; k.innerHTML = '<span class="l"></span><span class="k"></span>';
    k.querySelector('.l').textContent = T.teilen; k.querySelector('.k').textContent = T.kurz;
    var sperr = nav.querySelector('.vb-sperr'); nav.insertBefore(k, sperr || null);
    var d = dialog(), adr = d.querySelector('.adr'), kop = d.querySelector('.kop'), weg = d.querySelector('.weg'), zuvor = null, fragt = false;
    var fl = d.querySelector('.fl'); fl.tabIndex = -1; var laeuft = false;
    function zeigen() { zuvor = document.activeElement; if (d.hidden) VB.blattAuf(schliessen, d); d.hidden = false; fl.focus(); }
    function schliessen() { if (d.hidden) return; d.hidden = true; fragt = false; weg.textContent = T.weg; VB.blattZu(d); if (zuvor) zuvor.focus(); }
    d.querySelector('.zu').addEventListener('click', schliessen);
    d.addEventListener('click', function (e) { if (e.target === d) schliessen(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !d.hidden) schliessen(); });   // auch wenn der Fokus beim Anlegen herausfällt
    kop.addEventListener('click', function () {
      var t = adr.textContent; if (!t || !navigator.clipboard) return;
      navigator.clipboard.writeText(t).then(function () { kop.textContent = T.kopiert; setTimeout(function () { kop.textContent = T.kopieren; }, 1800); }, function () {});
    });
    weg.addEventListener('click', function () {
      var l = gemerkt(); if (!l) return schliessen();
      if (!fragt) { fragt = true; weg.textContent = T.wegFrage + ' ' + T.ja; return; }
      anfrage('DELETE', '/' + l.id, null, l.loesch).then(function () { merken(null); schliessen(); }, function (e) { if (e && e.status === 404) { merken(null); schliessen(); } else adr.textContent = T.fehler; });
    });
    k.addEventListener('click', function () {
      var l = gemerkt();
      if (l) { adr.textContent = linkVon(l); zeigen(); erneuern(); return; }
      if (laeuft) { zeigen(); return; }      // Doppelklick: kein zweites Board
      adr.textContent = T.baut; zeigen(); kop.disabled = true; laeuft = true;
      anlegen(d.querySelector('.ts')).then(function (n) { adr.textContent = linkVon(n); }, function (e) { adr.textContent = e && e.message === 'probe' ? T.probe : T.fehler; }).then(function () { kop.disabled = false; laeuft = false; });
    });
  }

  /* ---------- fremdes Board ansehen ---------- */
  function ansehen(teil) {
    var m = /^#b=([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/.exec(teil); if (!m) return false;
    var start = document.querySelector('link[rel=vb-start]'), ziel = start ? start.getAttribute('href') : './';
    var band = document.createElement('div'); band.className = 'vb-band'; band.setAttribute('role', 'status');
    var satz = document.createElement('span'); satz.textContent = T.ansicht; band.appendChild(satz);
    var a = document.createElement('a'); a.href = ziel; a.textContent = T.eigenes; band.appendChild(a);
    document.body.appendChild(band);
    if (VB.nurLesen()) return true;          // schon entschlüsselt (dieser Tab), die Welt zeigt es bereits
    document.documentElement.classList.add('vb-ansicht');
    Promise.all([schluesselAus(m[2]), fetch(SERVER + '/' + m[1], { credentials: 'omit', referrerPolicy: 'no-referrer' }).then(function (r) { if (!r.ok) throw new Error('weg'); return r.json(); })])
      .then(function (x) { return entschluesseln(x[0], x[1]); })
      .then(function (d) {
        // Die Welten zeichnen beim Laden: einmal ablegen (nur dieser Tab) und neu laden, dann startet der Kern im Nur-Ansehen.
        sessionStorage.setItem('vb2027-ansicht:' + m[1], JSON.stringify(d)); location.reload();
      })
      .catch(function () { satz.textContent = T.nichtDa; });
    return true;
  }

  function start() {
    var css = document.createElement('style'); css.textContent = CSS; document.head.appendChild(css);
    if (ansehen(location.hash)) return;
    var nav = document.getElementById('vb-welten'); if (nav) knopf(nav);
    VB.hoere(erneuern);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

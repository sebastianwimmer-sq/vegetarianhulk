#!/usr/bin/env node
/**
 * formular-rueckfall-test.mjs — Rückfall der Formulare auf die alte Worker-Adresse (05.12.2026).
 *
 * WARUM: Seit dem DNS-Umzug senden die Formulare an forms.vegetarianhulk.de. Resolver mit der alten
 * Delegation im Cache kennen den Namen noch nicht (NXDOMAIN) — dann muss die Anfrage an
 * vh-forms.peaking.workers.dev gehen. Antwortet die neue Adresse (auch mit Fehlerstatus), darf
 * nichts ein zweites Mal geschickt werden.
 *
 * Prüft die Funktion zwischen den Markern „rueckfall:anfang/ende“ in allen drei Formular-Skripten,
 * und dass die drei Kopien gleich sind. Exit 1 bei Abweichung.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
// js/anfrage.js ist mit der Anfrageseite weg (31.12.2026, privat ab 2027).
const DATEIEN = ['newsletter-form.js', 'weihnachtsmarkt/radar.js'];
const NEU = 'https://forms.vegetarianhulk.de';
const ALT = 'https://vh-forms.peaking.workers.dev';
const MUSTER = /\/\* rueckfall:anfang \*\/([\s\S]*?)\/\* rueckfall:ende \*\//;

let rot = 0;
const melde = (ok, text) => { console.log((ok ? '🟢 ' : '🔴 ') + text); if (!ok) rot++; };

function holeFunktion(datei) {
  const t = readFileSync(join(WURZEL, datei), 'utf8');
  const m = t.match(MUSTER);
  if (!m) return null;
  return { quelle: m[1].split('\n').map((z) => z.trim()).join('\n').trim(), fn: new Function(m[1] + '\nreturn vhSenden;')() };
}

/** Fake-fetch: verhalten[host] = 'netzfehler' | Statuszahl */
function faelscher(verhalten) {
  const aufrufe = [];
  const f = (url, init) => {
    aufrufe.push(url);
    const host = Object.keys(verhalten).find((h) => url.startsWith(h));
    if (verhalten[host] === 'netzfehler') return Promise.reject(new TypeError('Failed to fetch'));
    return Promise.resolve({ ok: verhalten[host] < 300, status: verhalten[host], url, init });
  };
  return { f, aufrufe };
}

const funde = DATEIEN.map((d) => [d, holeFunktion(d)]);
for (const [d, g] of funde) melde(!!g, `${d}: Rückfall-Funktion vorhanden`);
const da = funde.filter(([, g]) => g);
if (da.length) melde(da.every(([, g]) => g.quelle === da[0][1].quelle), 'alle Kopien gleich');

for (const [d, g] of da) {
  const init = { method: 'POST', body: '{}' };
  let s = faelscher({ [NEU]: 'netzfehler', [ALT]: 200 });
  let r = await g.fn('/brand-inquiry', init, s.f);
  melde(r.status === 200 && s.aufrufe.length === 2 && s.aufrufe[1] === ALT + '/brand-inquiry',
    `${d}: Netzfehler → alte Adresse (${s.aufrufe.join(' → ')})`);

  s = faelscher({ [NEU]: 200, [ALT]: 200 });
  r = await g.fn('/newsletter/subscribe', init, s.f);
  melde(r.status === 200 && s.aufrufe.length === 1, `${d}: Erfolg auf neuer Adresse → nichts doppelt`);

  s = faelscher({ [NEU]: 403, [ALT]: 200 });
  r = await g.fn('/newsletter/subscribe', init, s.f);
  melde(r.status === 403 && s.aufrufe.length === 1, `${d}: Fehlerstatus der neuen Adresse → kein zweiter Versand`);

  s = faelscher({ [NEU]: 'netzfehler', [ALT]: 'netzfehler' });
  const fehler = await g.fn('/x', init, s.f).then(() => null, (e) => e);
  melde(fehler instanceof TypeError && s.aufrufe.length === 2, `${d}: beide weg → Fehler kommt beim Formular an`);
}
process.exit(rot ? 1 : 0);

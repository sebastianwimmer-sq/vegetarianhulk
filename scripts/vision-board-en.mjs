#!/usr/bin/env node
/**
 * vision-board-en.mjs — baut die EN-Schwester /en/vision-board/ aus der DE-Seite (04.12.2026).
 * Gleiche Fläche 1:1, Text je Sprache eigen: Sichttexte aus vision-board/texte.js (en), Kopf, Fuß und Navigation hier.
 *
 *   node scripts/vision-board-en.mjs            schreibt en/vision-board/index.html
 *   node scripts/vision-board-en.mjs --pruefen  Exit 1, wenn die Datei nicht dem Bau entspricht oder Deutsch übrig ist
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { texte } from '../vision-board/texte.js';
import { stempelZeile } from './sprachen.mjs';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
const DE = join(WURZEL, 'vision-board/index.html');
const ZIEL = join(WURZEL, 'en/vision-board/index.html');
const en = texte('en');

const KOPF = {
  titel: 'Vision Board 2027 for your lock screen | VegetarianHulk',
  beschreibung: 'Build your 2027 vision board in five minutes: one word, up to four goals with what stands in the way and a first step, plus your own pictures. As a lock screen, to print, or as a story. No sign-up, everything stays on your phone.',
  og: 'One word, up to four goals, the first step. As a lock screen, to print, or as a story. Everything stays on your phone.',
};

const FUSS = `<footer>
  <div class="inner">
    <a class="wordmark" href="/en/">VEGETARIAN<b>HULK</b></a>
    <p class="claim">Builder &amp; creator. Discipline over hype.</p>
    <nav class="legal" aria-label="Legal">
      <a href="/impressum.html" hreflang="de">Legal notice (German)</a>
      <a href="/datenschutz.html" hreflang="de">Privacy (German)</a>
      <span>© 2026 Sebastian Wimmer</span>
    </nav>
  </div>
</footer>

<nav class="nav" aria-label="Main navigation">
  <a href="/en/">Home</a>
  <a href="/en/partner-picks/">P&amp;P</a>
  <a class="center" href="/en/hikes/">
    <span class="mtn"><svg viewBox="0 0 72 56" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 50 26 16l10 16 8-12 22 30"/><path d="M22 23.5 26 20l4 5" opacity="0.85"/><path d="M40.5 25.5 44 21.5l3.5 5" opacity="0.85"/><circle cx="58" cy="11" r="4.5" opacity="0.9"/><path d="M12 50c8-4 16-3.4 22 0" opacity="0.45"/></svg></span>
    Hulk&nbsp;Hikes
  </a>
  <a href="/en/newsletter/">News</a>
  <a href="/en/brands/">Brands</a>
</nav>
`;

const esc = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

function ersetzen(t, alt, neu) {
  if (!t.includes(alt)) throw new Error(`nicht gefunden: ${alt.slice(0, 70)}`);
  return t.split(alt).join(neu);
}

export function bauen(de) {
  let t = de;
  t = ersetzen(t, '<html lang="de">', '<html lang="en">');
  t = t.replace(/<title>[^<]*<\/title>/, `<title>${esc(KOPF.titel)}</title>`);
  t = t.replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(KOPF.beschreibung)}">`);
  t = t.replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(KOPF.titel)}">`);
  t = t.replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(KOPF.og)}">`);
  t = ersetzen(t, 'href="https://vegetarianhulk.de/vision-board/"', 'href="https://vegetarianhulk.de/en/vision-board/"');
  t = ersetzen(t, 'content="https://vegetarianhulk.de/vision-board/"', 'content="https://vegetarianhulk.de/en/vision-board/"');
  t = ersetzen(t, '/vision-board/img/teilen.jpg', '/vision-board/img/teilen-en.jpg');
  t = ersetzen(t, 'content="de_DE"', 'content="en_US"');
  // Sichttexte: jedes data-t-Element bekommt den EN-Text (board.js setzt dieselben Texte zur Laufzeit)
  t = t.replace(/(data-t="(\w+)"[^>]*>)([^<]*)(<)/g, (ganz, auf, k, _alt, zu) => {
    if (!(k in en)) throw new Error(`texte.js (en) kennt ${k} nicht`);
    return auf + esc(en[k]) + zu;
  });
  t = t.replace(/(data-stand="(\d)"[^>]*>)[^<]*(<)/g, (_g, auf, n, zu) => auf + esc(en.schritt_von.replace('{n}', n)) + zu);
  const recht = en.haken_recht.replace(/privacy policy\.$/, '');
  if (recht === en.haken_recht) throw new Error('haken_recht (en) endet nicht auf „privacy policy.“');
  t = t.replace(/(<p class="vb-hilfe vb-recht">)[\s\S]*?(<\/p>)/,
    `$1${esc(recht)}<a href="/datenschutz.html#vision-board" hreflang="de">privacy policy (German)</a>.$2`);
  t = ersetzen(t, 'Dieses Feld bitte leer lassen', 'Please leave this field empty');
  t = ersetzen(t, 'aria-label="Vorschau"', 'aria-label="Preview"');
  t = ersetzen(t, '<a class="wordmark" href="/">', '<a class="wordmark" href="/en/">');   // Kopfleiste; der Fuß kommt unten ganz
  const von = t.indexOf('<footer>');
  const bis = t.indexOf('</nav>', t.indexOf('<nav class="nav"')) + '</nav>\n'.length;
  if (von < 0 || bis < von) throw new Error('Fuß/Navigation nicht gefunden');
  t = t.slice(0, von) + FUSS + t.slice(bis);
  // Stempel „gegen diesen DE-Stand gebaut“ aus derselben Funktion wie das Sprach-Tor (scripts/sprachen.mjs)
  return ersetzen(t, '<!-- SPRACHE:KOPF -->', stempelZeile('/vision-board/', de) + '\n<!-- SPRACHE:KOPF -->');
}

function deutschUebrig(t) {
  const sicht = t.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  return [...new Set(sicht.match(/[^<>"]*[äöüßÄÖÜ][^<>"]*/g) || [])].map((s) => s.trim()).filter(Boolean);
}

const gebaut = bauen(readFileSync(DE, 'utf8'));
const rest = deutschUebrig(gebaut);
if (rest.length) { console.log('🔴 Deutsch auf der EN-Seite:', rest.slice(0, 5)); process.exit(1); }
if (process.argv.includes('--pruefen')) {
  // SPRACHE-Blöcke setzt sprachen-bauen.mjs danach, sie zählen hier nicht
  const ohne = (s) => s.replace(/<!-- SPRACHE:(KOPF|WECHSEL) -->[\s\S]*?<!-- \/SPRACHE:\1 -->/g, '');
  let da = '';
  try { da = readFileSync(ZIEL, 'utf8'); } catch { /* fehlt */ }
  if (ohne(da) !== ohne(gebaut)) { console.log('🔴 en/vision-board/index.html ≠ Bau aus der DE-Seite: node scripts/vision-board-en.mjs'); process.exit(1); }
  console.log('🟢 EN-Vision-Board = Bau aus der DE-Seite, kein Deutsch übrig');
} else {
  mkdirSync(dirname(ZIEL), { recursive: true });
  writeFileSync(ZIEL, gebaut);
  console.log('geschrieben', ZIEL);
}

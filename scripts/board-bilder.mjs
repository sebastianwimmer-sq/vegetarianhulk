#!/usr/bin/env node
/**
 * board-bilder.mjs — Bildwelt des Vision Boards in kleine WebP-Fassungen rechnen (05.12.2026).
 *
 *   node scripts/board-bilder.mjs <quellordner>
 *
 * WARUM: Der Entwurf lud jeden Wand-Abzug in voller Größe (1179 × 2096 px, zusammen 2 MB), gezeigt wird er
 * rund 185 px breit; Orte und Gefühl blieben am Handy lange schwarz. Je Bild zwei Breiten (500/900) und eine
 * 24-px-Vorschau als data-URL, die sofort statt Schwarz steht. Platte ist knapp: nur WebP, keine Großfassung.
 * Schreibt board/bild/*.webp und board/js/bilder.js (die eine Quelle für Namen, Breiten, Vorschau).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
const QUELLE = process.argv[2];
const ZIEL = join(WURZEL, 'board', 'bild');
const BILDER = ['grat', 'gipfel', 'training', 'tisch', 'kueche', 'menschen', 'kapelle', 'bibel', 'huette', 'see', 'weg'];
const FREI = ['grat-person'];
const BREITEN = [500, 900];

if (!QUELLE || !existsSync(QUELLE)) { console.error('Quellordner fehlt: node scripts/board-bilder.mjs <ordner>'); process.exit(1); }
mkdirSync(ZIEL, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'board-bilder-'));

function quelle(name) {
  for (const e of ['jpg', 'png']) { const p = join(QUELLE, `${name}.${e}`); if (existsSync(p)) return p; }
  throw new Error(`Bild fehlt in der Quelle: ${name}`);
}
function webp(ein, aus, breite, q, alpha = false) {
  execFileSync('cwebp', ['-quiet', '-q', String(q), ...(alpha ? ['-alpha_q', '80'] : []), '-resize', String(breite), '0', ein, '-o', aus]);
  return statSync(aus).size;
}

const eintraege = {};
let summe = 0;
try {
  for (const name of [...BILDER, ...FREI]) {
    const ein = quelle(name);
    const frei = FREI.includes(name);
    for (const b of BREITEN) summe += webp(ein, join(ZIEL, `${name}-${b}.webp`), b, frei ? 80 : 72, frei);
    const lq = join(tmp, `${name}-lq.webp`);
    webp(ein, lq, 24, 40, frei);
    eintraege[name] = 'data:image/webp;base64,' + readFileSync(lq).toString('base64');
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

const js = `// Erzeugt von scripts/board-bilder.mjs, nicht von Hand ändern.
export const BREITEN = ${JSON.stringify(BREITEN)};
export const WELT = ${JSON.stringify(BILDER)};
export const VORSCHAU = ${JSON.stringify(eintraege, null, 0).replace(/","/g, '",\n  "')};
const BASIS = new URL('../bild/', import.meta.url).pathname;
export function quelle(name, breite = 500) { return BASIS + name + '-' + breite + '.webp'; }
export function srcset(name) { return BREITEN.map((b) => quelle(name, b) + ' ' + b + 'w').join(', '); }
`;
writeFileSync(join(WURZEL, 'board', 'js', 'bilder.js'), js);
console.log(`🟢 ${(BILDER.length + FREI.length) * BREITEN.length} WebP, zusammen ${Math.round(summe / 1024)} KB → board/bild/, Vorschau in board/js/bilder.js`);

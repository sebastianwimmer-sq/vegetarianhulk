#!/usr/bin/env node
/**
 * peaking-check.mjs — PEAKING kommt in keiner VH-Ausgabe vor (Regel PEAKING ⟂ vegetarianhulk, 05.12.2026).
 * Anlass: mail-templates/03-day3.html schloss mit „always peaking“, und die Formulare sendeten an *.peaking.workers.dev.
 * Geprüft wird alles, was eine Besucherin oder Leserin sieht oder lädt: Seiten, Skripte, Styles, Mail-Vorlagen.
 * Nicht geprüft: scripts/, workers/, docs/ und *.md (interne Werkzeuge und Notizen, gehen nicht an Besucherinnen).
 * Wortgrenze, damit „German-speaking“ nicht rot wird.
 *
 *   node scripts/peaking-check.mjs              Exit 1 bei Fund
 *   node scripts/peaking-check.mjs --selbsttest  Rot- und Grün-Fall
 */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KANAL } from './kanal.mjs';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
const MUSTER = /\bpeaking\b/i;
/* Einzige Ausnahme: die alte Worker-Adresse als Rückfall der Formulare nach dem DNS-Umzug (05.12.2026),
   für Besucher unsichtbar; entfällt mit dem Rückfall (scripts/formular-rueckfall-test.mjs). */
const RUECKFALL_HOST = /vh-forms\.peaking\.workers\.dev/g;
const ENDUNGEN = /\.(html?|js|mjs|css|xml|txt|json|webmanifest|svg)$/i;
const INTERN = /^(scripts|workers|docs|node_modules|\.github|\.superpowers)\//;

export function funde(name, text) {
  return text.split('\n').flatMap((zeile, i) => (MUSTER.test(zeile.replace(RUECKFALL_HOST, '')) ? [`${name}:${i + 1}: ${zeile.trim().slice(0, 120)}`] : []));
}

function selbsttest() {
  const faelle = [
    ['„always peaking“ in einer Mail rot', funde('a.html', `@${KANAL.handle} · always peaking · always growing`).length === 1],
    ['PEAKING-Worker-Adresse rot', funde('b.js', "fetch('https://x.peaking.workers.dev/')").length === 1],
    ['„German-speaking“ grün', funde('c.html', 'Young, German-speaking — and they buy too.').length === 0],
    ['Rückfall-Adresse vh-forms grün', funde('e.js', "holen('https://vh-forms.peaking.workers.dev' + pfad)").length === 0],
    ['Rückfall-Adresse + always peaking rot', funde('f.html', 'vh-forms.peaking.workers.dev · always peaking').length === 1],
    ['VH-Schluss grün', funde('d.html', `@${KANAL.handle} · seit 10 Jahren vegetarisch`).length === 0],
  ];
  for (const [titel, ok] of faelle) console.log(ok ? '🟢' : '🔴', titel);
  return faelle.every(([, ok]) => ok) ? 0 : 1;
}

if (process.argv.includes('--selbsttest')) process.exit(selbsttest());
const dateien = execFileSync('git', ['-C', WURZEL, 'ls-files'], { encoding: 'utf8' }).split('\n')
  .filter((d) => d && ENDUNGEN.test(d) && !INTERN.test(d));
if (!dateien.length) { console.log('🔴 nicht gemessen: keine Ausgabe-Dateien gefunden'); process.exit(1); }
const alle = dateien.flatMap((d) => funde(d, readFileSync(join(WURZEL, d), 'utf8')));
for (const f of alle) console.log('🔴', f);
console.log(alle.length ? `🔴 PEAKING in ${alle.length} Zeile(n) einer VH-Ausgabe` : `🟢 kein PEAKING in ${dateien.length} VH-Ausgabe-Dateien`);
process.exit(alle.length ? 1 : 0);

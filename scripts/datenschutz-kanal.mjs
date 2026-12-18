#!/usr/bin/env node
/**
 * Datenschutz-Entwurf zur Kanaltrennung, Variante „Assistent zieht auf @workinghulk um“ (Sebi 18.12.2026 abends,
 * über cc). Ersetzt den früheren Entwurf „Assistent aus, zieht später um“.
 *
 * WARUM als Skript: datenschutz.html ist vom Kanal-Schalter ausgenommen (Rechtstext, Sebi entscheidet).
 * Eingesetzt wird erst, wenn der Assistent wirklich auf @workinghulk hängt (Meta-Anmeldung mit WH, vh-assistent).
 * Davor stimmt der alte Text. Jede feste Ersetzung muss genau einmal treffen, sonst bricht es ab (kein halber Rechtstext).
 *
 *   node scripts/datenschutz-kanal.mjs            zeigt, was sich ändern würde (schreibt nichts)
 *   node scripts/datenschutz-kanal.mjs --einsetzen schreibt datenschutz.html (danach bump + premium-check)
 *   node scripts/datenschutz-kanal.mjs --selbsttest
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { KANAL, GRUEN_KONTO } from './kanal.mjs';

const DATEI = 'datenschutz.html';
const NEU = KANAL.handle; // Geschäftskanal, auf dem der Assistent künftig antwortet
const ALT = GRUEN_KONTO;   // privates Konto, auf dem er bisher lief

const STAND_DE = `\n      <p>\n        <strong>Umzug:</strong> Bis zum Umzug lief der Assistent auf @${ALT}, heute Sebastians privates Konto. Dort ist er ausgeschaltet; Gespräche von dort löschen wir 30 Tage nach dem Umzug.\n      </p>`;
const STAND_EN = `\n        <p>\n          <strong>Move:</strong> Until the move, the assistant ran on @${ALT}, today Sebastian's private account. It is switched off there; conversations from there are deleted 30 days after the move.\n        </p>`;

export const ERSETZUNGEN = [
  [`<h2 id="instagram">10. Kommentare und Nachrichten an @${ALT} auf Instagram</h2>`, `<h2 id="instagram">10. Kommentare und Nachrichten an @${NEU} auf Instagram</h2>${STAND_DE}`],
  [`<h2>Instagram comments and messages to @${ALT} (English)</h2>`, `<h2>Instagram comments and messages to @${NEU} (English)</h2>${STAND_EN}`],
  [`Diese Website verlinkt zu externen Diensten — insbesondere <strong>Instagram (@${ALT})</strong>`,
    `Diese Website verlinkt zu externen Diensten — insbesondere <strong>Instagram (@${ALT} und @${NEU})</strong>`],
];
const BEREICH = ['<h2 id="instagram">', '</section>'];

export function einsetzen(html) {
  let t = html;
  for (const [alt, neu] of ERSETZUNGEN) {
    const n = t.split(alt).length - 1;
    if (n !== 1) throw new Error(`trifft ${n}× statt 1×: „${alt.slice(0, 70)}…“`);
    t = t.replace(alt, neu);
  }
  // Abschnitt 10 und 11 (DE + EN): jede weitere Nennung des alten Kontos zeigt auf den neuen Kanal, die Mailadresse und
  // der eingefügte Umzugs-Satz bleiben.
  const a = t.indexOf(BEREICH[0]); const b = t.indexOf(BEREICH[1], a);
  if (a < 0 || b < 0) throw new Error('Abschnitt 10 nicht gefunden');
  const teil = t.slice(a, b).split(/(<strong>(?:Umzug|Move):<\/strong>[^<]*)/)
    .map((s, i) => (i % 2 ? s : s.replace(new RegExp(`@${ALT}(?![.\\w])`, 'g'), `@${NEU}`))).join('');
  return t.slice(0, a) + teil + t.slice(b);
}

function selbsttest() {
  const html = readFileSync(DATEI, 'utf8');
  let ok = true;
  try { const neu = einsetzen(html); const rest = neu.slice(neu.indexOf('<h2 id="instagram">'), neu.indexOf('</section>', neu.indexOf('<h2 id="instagram">'))).replace(/<strong>(?:Umzug|Move):<\/strong>[^<]*/g, ''); ok = neu !== html && !new RegExp(`@${ALT}(?![.\\w])`).test(rest) && neu.includes(`@${NEU} auf Instagram`); console.log(`${ok ? '🟢' : '🔴'} Entwurf passt auf den heutigen Text`); }
  catch (e) { ok = false; console.log(`🔴 ${e.message}`); }
  let rot = false;
  try { einsetzen(html.replace('Diese Website verlinkt', 'Die Website verlinkt')); } catch { rot = true; }
  console.log(`${rot ? '🟢' : '🔴'} geänderter Text bricht ab statt halb zu ersetzen`);
  return ok && rot;
}

const arg = process.argv[2];
if (arg === '--selbsttest') process.exit(selbsttest() ? 0 : 1);
const html = readFileSync(DATEI, 'utf8');
const neu = einsetzen(html);
if (arg === '--einsetzen') { writeFileSync(DATEI, neu); console.log(`✓ ${DATEI}: Entwurf eingesetzt (@${NEU})`); }
else console.log(`Entwurf passt (${ERSETZUNGEN.length} Stellen). Einsetzen mit --einsetzen, erst wenn der Assistent auf @${NEU} hängt.`);

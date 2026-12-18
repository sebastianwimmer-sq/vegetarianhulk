#!/usr/bin/env node
/**
 * Datenschutz-Entwurf zur Kanaltrennung (18.12.2026): Variante „Assistent aus auf dem Privatkonto, zieht später um“.
 *
 * WARUM als Skript: datenschutz.html ist vom Kanal-Schalter ausgenommen (Rechtstext, Sebi entscheidet).
 * Dieser Entwurf ist fertig formuliert und wird erst eingesetzt, wenn Sebi den Assistenten auf
 * @vegetarianhulk wirklich ausgeschaltet hat (vh-assistent: werkzeug/schalter.sh). Davor stimmt der alte Text.
 * Jede Ersetzung muss genau einmal treffen, sonst bricht es ab (kein halber Rechtstext).
 *
 *   node scripts/datenschutz-kanal.mjs            zeigt, was sich ändern würde (schreibt nichts)
 *   node scripts/datenschutz-kanal.mjs --einsetzen schreibt datenschutz.html (danach bump + premium-check)
 *   node scripts/datenschutz-kanal.mjs --selbsttest
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { KANAL } from './kanal.mjs';

const DATEI = 'datenschutz.html';
const NEU = KANAL.handle; // Geschäftskanal, auf den die Website zeigt

export const ERSETZUNGEN = [
  ['<h2 id="instagram">10. Kommentare und Nachrichten an @vegetarianhulk auf Instagram</h2>\n      <p>\n        Sobald die Funktion eingeschaltet ist, antwortet auf Direktnachrichten an unser Instagram-Konto @vegetarianhulk zunächst ein KI-Assistent.',
    `<h2 id="instagram">10. KI-Assistent auf Instagram</h2>\n      <p>\n        <strong>Stand jetzt:</strong> @vegetarianhulk ist Sebastians privates Konto, der KI-Assistent ist dort ausgeschaltet. Gespräche, die er bis dahin geführt hat, löschen wir 30 Tage nach dem Ausschalten. Auf unserem Geschäftskonto @${NEU} ist er noch nicht eingeschaltet; bevor er dort antwortet, ergänzen wir diesen Abschnitt. Bis dahin beschreibt der Rest dieses Abschnitts, wie er gearbeitet hat.\n      </p>\n      <p>\n        Als die Funktion eingeschaltet war, antwortete auf Direktnachrichten an @vegetarianhulk zunächst ein KI-Assistent.`],
  ['Diese Website verlinkt zu externen Diensten — insbesondere <strong>Instagram (@vegetarianhulk)</strong>',
    `Diese Website verlinkt zu externen Diensten — insbesondere <strong>Instagram (@${NEU})</strong>`],
  ['tragen wir dich in den Newsletter von @vegetarianhulk ein', 'tragen wir dich in den Newsletter von vegetarianhulk.de (Sebastian Wimmer) ein'],
  ['<h2>Instagram comments and messages to @vegetarianhulk (English)</h2>\n        <p>\n          Once the feature is switched on, an AI assistant answers direct messages to our Instagram account @vegetarianhulk first.',
    `<h2>AI assistant on Instagram (English)</h2>\n        <p>\n          <strong>Current status:</strong> @vegetarianhulk is Sebastian's private account and the AI assistant is switched off there. Conversations it had until then are deleted 30 days after switching it off. It is not yet switched on for our business account @${NEU}; before it answers there, we will update this section. Until then, the rest of this section describes how it worked.\n        </p>\n        <p>\n          While the feature was switched on, an AI assistant answered direct messages to @vegetarianhulk first.`],
];

export function einsetzen(html) {
  let t = html;
  for (const [alt, neu] of ERSETZUNGEN) {
    const n = t.split(alt).length - 1;
    if (n !== 1) throw new Error(`trifft ${n}× statt 1×: „${alt.slice(0, 70)}…“`);
    t = t.replace(alt, neu);
  }
  return t;
}

function selbsttest() {
  const html = readFileSync(DATEI, 'utf8');
  let ok = true;
  try { const neu = einsetzen(html); ok = neu !== html && !/Sobald die Funktion eingeschaltet ist/.test(neu); console.log(`${ok ? '🟢' : '🔴'} Entwurf passt auf den heutigen Text`); }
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
else console.log(`Entwurf passt (${ERSETZUNGEN.length} Stellen). Einsetzen mit --einsetzen, erst wenn der Assistent auf @vegetarianhulk aus ist.`);

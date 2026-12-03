import { test } from 'node:test';
import assert from 'node:assert/strict';
import { texte } from '../texte.js';

test('DE und EN haben dieselben Schlüssel', () =>
  assert.deepEqual(Object.keys(texte('de')).sort(), Object.keys(texte('en')).sort()));
test('kein Text ist leer', () => {
  for (const s of ['de', 'en']) for (const [k, v] of Object.entries(texte(s))) assert.ok(v.trim().length > 0, `${s}.${k} leer`);
});
test('kein Text enthält manifestier/peaking/social2scale', () => {
  for (const s of ['de', 'en']) for (const v of Object.values(texte(s))) assert.doesNotMatch(v, /manifest|peaking|social2scale/i);
});
test('kein Gedankenstrich und kein „nicht …, sondern“ in DE (Kundensprache)', () => {
  for (const v of Object.values(texte('de'))) { assert.doesNotMatch(v, /—/); assert.doesNotMatch(v, /nicht [^.]*, sondern/i); }
});
test('unbekannte Sprache fällt auf DE zurück', () => assert.deepEqual(texte('fr'), texte('de')));
test('die fünf Bereiche gibt es in beiden Sprachen', () => {
  for (const s of ['de', 'en']) for (const b of ['disziplin', 'glaube', 'koerper', 'bauen', 'eigenes']) assert.ok(texte(s)[`bereich_${b}`]);
});
test('Vers im Wortlaut der Startseite (DE) und KJV (EN)', () => {
  assert.equal(texte('de').vers_text, '„Denn siebenmal fällt der Gerechte und steht wieder auf.“');
  assert.equal(texte('en').vers_text, '“For a just man falleth seven times, and riseth up again.”');
});
test('Rückkehr aus der Bestätigungsmail hat je Zustand einen Text', () => {
  for (const s of ['de', 'en']) for (const k of ['reset-unterwegs', 'reset-fehler', 'letter-fehler', 'anmeldung-abgelaufen']) assert.ok(texte(s)[`rueck_${k.replaceAll('-', '_')}`], `${s} ${k}`);
});
test('Motiv-Wahl, Vorschau und Schritt-Namen sind da', () => {
  for (const s of ['de', 'en']) for (const k of ['motiv_titel', 'motiv_schliessen', 'vorschau', 'sterne_halt', 'sterne_weiter', 'noscript', 'ziel_leer', 'wort_fehlt']) assert.ok(texte(s)[k], `${s} ${k}`);
});

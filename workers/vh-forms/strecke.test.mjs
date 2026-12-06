/* node --test workers/vh-forms/strecke.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { starterVomWorker, vornameVon, kontaktDaten, anrede } from './strecke.js';
import { doiNutzlast, doiLesen } from './radar.js';

test('ohne Schalter oder auf worker schickt der Worker den Starter (keine Anmeldung geht leer aus)', () => {
  for (const env of [{}, undefined, { STARTER_VERSAND: 'worker' }, { STARTER_VERSAND: '' }, { STARTER_VERSAND: 'Brevo' }]) assert.equal(starterVomWorker(env), true);
});
test('auf brevo schickt nur noch die Automatisierung', () => {
  assert.equal(starterVomWorker({ STARTER_VERSAND: 'brevo' }), false);
  assert.equal(starterVomWorker({ STARTER_VERSAND: ' brevo ' }), false);
});

test('Vorname: bereinigt, gekappt, nie mit dem Trenner des Links', () => {
  assert.equal(vornameVon('  Sebi '), 'Sebi');
  assert.equal(vornameVon('Anna-Lena'), 'Anna-Lena');
  assert.equal(vornameVon("D'Angelo"), "D'Angelo");
  assert.equal(vornameVon('Zoë'), 'Zoë');
  assert.ok(!vornameVon('Max|x@y.de|9').includes('|'));
  assert.equal(vornameVon('<b>Eva</b>'), 'bEvab');
  assert.equal(vornameVon('x'.repeat(60)).length, 40);
  for (const w of [undefined, null, 3, {}, '', '   ', '123', '|||']) assert.equal(vornameVon(w), '');
});
test('Vorname reist im Bestätigungs-Link mit, alte Links bleiben gleich', () => {
  assert.equal(doiNutzlast('a@b.de', 123), 'a@b.de|123');
  assert.equal(doiNutzlast('a@b.de', 123, 'de', '', 'Sebi'), 'a@b.de|123|de||Sebi');
  assert.deepEqual(doiLesen(doiNutzlast('a@b.de', 123, 'en', '', 'Sebi')), { email: 'a@b.de', ablauf: 123, sprache: 'en', thema: '', vorname: 'Sebi' });
  assert.deepEqual(doiLesen(doiNutzlast('a@b.de', 123, 'de', 'radar', 'Eva')), { email: 'a@b.de', ablauf: 123, sprache: 'de', thema: 'radar', vorname: 'Eva' });
  assert.equal(doiLesen('a@b.de|123|en').vorname, '');
  // ein eingeschleuster Trenner verschiebt nichts
  assert.equal(doiLesen(doiNutzlast('a@b.de', 123, 'de', '', 'X|radar')).thema, '');
});
test('Kontakt für Brevo: VORNAME nur, wenn einer da ist', () => {
  assert.deepEqual(kontaktDaten('a@b.de', 5, 'Sebi'), { email: 'a@b.de', listIds: [5], updateEnabled: true, attributes: { VORNAME: 'Sebi' } });
  assert.deepEqual(kontaktDaten('a@b.de', 8), { email: 'a@b.de', listIds: [5].map(() => 8), updateEnabled: true });
  assert.equal('attributes' in kontaktDaten('a@b.de', 5, '  '), false);
});
test('Anrede: Vorname HTML-sicher, sonst der Standard der Vorlage', () => {
  assert.equal(anrede('Sebi', 'du'), 'Sebi');
  assert.equal(anrede("D'Angelo", 'du'), 'D&#39;Angelo');
  assert.equal(anrede('<script>', 'there'), 'script');
  for (const w of ['', undefined, '  ', '<>']) assert.equal(anrede(w, 'du'), 'du');
});

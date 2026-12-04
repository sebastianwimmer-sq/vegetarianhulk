/* Abschlussprüfung I4: Bilder liegen vor dem Tippen bereit, damit navigator.share ohne await in der Nutzeraktion läuft */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vorrat } from '../vorrat.js';

const zaehlendes = () => { const n = { aufrufe: 0 }; return { n, zeichnen: async (format, stand) => { n.aufrufe++; return `${format}@${stand}`; } }; };

test('I4: nach dem Vorbereiten liegt jedes Format sofort (synchron) bereit', async () => {
  const { zeichnen } = zaehlendes();
  const v = vorrat(zeichnen);
  await v.vorbereiten(['handy', 'a4', 'story'], 'stand1');
  assert.equal(v.sofort('handy', 'stand1'), 'handy@stand1');
  assert.equal(v.sofort('story', 'stand1'), 'story@stand1');
});
test('I4: geänderter Stand → kein altes Bild', async () => {
  const { zeichnen } = zaehlendes();
  const v = vorrat(zeichnen);
  await v.vorbereiten(['handy'], 'stand1');
  assert.equal(v.sofort('handy', 'stand2'), null);
});
test('I4: gleicher Stand wird nicht doppelt gezeichnet', async () => {
  const { n, zeichnen } = zaehlendes();
  const v = vorrat(zeichnen);
  await v.vorbereiten(['handy', 'a4'], 's');
  await v.vorbereiten(['handy', 'a4'], 's');
  assert.equal(n.aufrufe, 2);
});
test('I4: Zeichnen scheitert → nichts im Vorrat, kein Absturz', async () => {
  const v = vorrat(async () => { throw new Error('canvas'); });
  await v.vorbereiten(['handy'], 's');
  assert.equal(v.sofort('handy', 's'), null);
});
test('I4: ein neuer Stand während des Vorbereitens verdrängt den alten', async () => {
  const { zeichnen } = zaehlendes();
  const v = vorrat(zeichnen);
  const a = v.vorbereiten(['handy'], 'alt');
  await v.vorbereiten(['handy'], 'neu');
  await a;
  assert.equal(v.sofort('handy', 'alt'), null);
  assert.equal(v.sofort('handy', 'neu'), 'handy@neu');
});

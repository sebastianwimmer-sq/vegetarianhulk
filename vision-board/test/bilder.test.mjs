/* Abschlussprüfung I1: ein Foto, das nur für die Sitzung galt, darf nach dem Neuladen kein leeres Feld hinterlassen */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verloreneFotosLoesen } from '../bilder.js';

const ziele = [
  { id: 'a', bild: { art: 'foto', ref: 'foto-a-1' } },
  { id: 'b', bild: { art: 'motiv', ref: 'motive/x.webp' } },
  { id: 'c', bild: { art: 'foto', ref: 'foto-c-1' } },
  { id: 'd', bild: { art: null, ref: null } },
];
test('I1: Foto-Ref ohne gespeichertes Foto wird geleert und gemeldet', async () => {
  const gibtEs = async (ref) => ref === 'foto-a-1';
  const { ziele: neu, verloren } = await verloreneFotosLoesen(ziele, gibtEs);
  assert.deepEqual(verloren, ['c']);
  assert.deepEqual(neu.find((z) => z.id === 'c').bild, { art: null, ref: null });
  assert.deepEqual(neu.find((z) => z.id === 'a').bild, ziele[0].bild);
  assert.deepEqual(neu.find((z) => z.id === 'b').bild, ziele[1].bild);
});
test('I1: Speicher wirft beim Lesen → wie verloren behandelt, kein Absturz', async () => {
  const { verloren } = await verloreneFotosLoesen(ziele, async () => { throw new Error('idb weg'); });
  assert.deepEqual(verloren, ['a', 'c']);
});
test('I1: Eingabe wird nicht verändert', async () => {
  const kopie = JSON.parse(JSON.stringify(ziele));
  await verloreneFotosLoesen(ziele, async () => false);
  assert.deepEqual(ziele, kopie);
});

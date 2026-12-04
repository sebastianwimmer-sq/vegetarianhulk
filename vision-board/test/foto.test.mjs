import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fotoPruefen, MAX_BYTES, zielMasse } from '../foto.js';

test('PDF wird als falsches Format abgelehnt', () => assert.deepEqual(fotoPruefen({ type: 'application/pdf', size: 1e5, name: 'a.pdf' }), { ok: false, grund: 'format' }));
test('41 MB werden abgelehnt', () => assert.deepEqual(fotoPruefen({ type: 'image/jpeg', size: 41e6, name: 'a.jpg' }), { ok: false, grund: 'gross' }));
test('genau 40 MB sind ok', () => assert.deepEqual(fotoPruefen({ type: 'image/jpeg', size: MAX_BYTES, name: 'a.jpg' }), { ok: true }));
test('25 MB JPEG ist ok (wird verkleinert)', () => assert.deepEqual(fotoPruefen({ type: 'image/jpeg', size: 25e6, name: 'a.jpg' }), { ok: true }));
test('PNG und WebP sind ok', () => { for (const t of ['image/png', 'image/webp']) assert.deepEqual(fotoPruefen({ type: t, size: 1e6, name: 'x' }), { ok: true }); });
test('leere Datei ist kaputt', () => assert.deepEqual(fotoPruefen({ type: 'image/jpeg', size: 0, name: 'a.jpg' }), { ok: false, grund: 'kaputt' }));
test('HEIC ohne Typ, nur Endung, wird erkannt wenn der Browser es nicht kann', () => assert.equal(fotoPruefen({ type: '', size: 3e6, name: 'IMG_1.HEIC' }, { heicGeht: false }).grund, 'heic'));
test('HEIC mit Typ, Browser kann es (Safari): ok', () => assert.deepEqual(fotoPruefen({ type: 'image/heic', size: 3e6, name: 'IMG_1.heic' }, { heicGeht: true }), { ok: true }));
test('JPG ohne Typ, nur Endung, ist ok', () => assert.deepEqual(fotoPruefen({ type: '', size: 3e6, name: 'foto.jpeg' }), { ok: true }));
test('SVG wird abgelehnt (könnte Skript tragen)', () => assert.equal(fotoPruefen({ type: 'image/svg+xml', size: 1e3, name: 'a.svg' }).grund, 'format'));
test('Querformat 4000x3000 wird auf lange Kante 1600 verkleinert', () => assert.deepEqual(zielMasse(4000, 3000, 1600), { w: 1600, h: 1200 }));
test('kleines Bild bleibt gleich groß', () => assert.deepEqual(zielMasse(800, 600, 1600), { w: 800, h: 600 }));
test('Hochformat 3000x4000', () => assert.deepEqual(zielMasse(3000, 4000, 1600), { w: 1200, h: 1600 }));
import { grundNachFehler } from '../foto.js';
test('Öffnen scheitert bei HEIC: Grund heic', () => assert.equal(grundNachFehler({ type: '', name: 'IMG_2.heic' }), 'heic'));
test('Öffnen scheitert bei JPG: Grund kaputt', () => assert.equal(grundNachFehler({ type: 'image/jpeg', name: 'a.jpg' }), 'kaputt'));

/* Abschlussprüfung I3: ältere WebKit kennen imageOrientation 'from-image' nicht und werfen TypeError */
import { bitmapOeffnen } from '../foto.js';
test('I3: TypeError wegen Option → zweiter Versuch ohne Option', async () => {
  const aufrufe = [];
  const erstellen = async (d, opt) => { aufrufe.push(opt); if (opt) throw new TypeError('bad enum'); return 'bitmap'; };
  assert.equal(await bitmapOeffnen('datei', erstellen), 'bitmap');
  assert.equal(aufrufe.length, 2);
});
test('I3: kaputtes Bild (kein TypeError) wirft weiter, kein zweiter Versuch', async () => {
  let n = 0;
  const erstellen = async () => { n++; throw new DOMException('kaputt', 'InvalidStateError'); };
  await assert.rejects(bitmapOeffnen('datei', erstellen));
  assert.equal(n, 1);
});

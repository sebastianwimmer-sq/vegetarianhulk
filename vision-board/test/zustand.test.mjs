import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leer, pruefen, merken, holen, vergessen, neuesZiel, SCHLUESSEL } from '../zustand.js';

const fakeSpeicher = (start) => {
  const m = new Map(start === undefined ? [] : [[SCHLUESSEL, start]]);
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
};
const wirftQuota = () => ({ getItem: () => null, setItem: () => { const e = new Error('voll'); e.name = 'QuotaExceededError'; throw e; }, removeItem() {} });
const ziel = (x = {}) => ({ ...neuesZiel('a'), wunsch: 'Laufen', ...x });

test('leer hat Version 1 und Schritt start', () => assert.deepEqual(leer(), { v: 1, schritt: 'start', wort: '', ziele: [], ausgabe: 'handy' }));
test('kaputtes JSON gibt leeren Zustand', () => assert.deepEqual(holen(fakeSpeicher('{kaputt')), leer()));
test('nichts gespeichert gibt leeren Zustand', () => assert.deepEqual(holen(fakeSpeicher()), leer()));
test('mehr als 4 Ziele werden auf 4 gekappt', () => assert.equal(pruefen({ ...leer(), ziele: Array.from({ length: 6 }, (_, i) => ziel({ id: 'z' + i })) }).ziele.length, 4));
test('Texte über 140 Zeichen werden gekappt', () => assert.equal(pruefen({ ...leer(), wort: 'x'.repeat(300) }).wort.length, 140));
test('unbekannter Schritt fällt auf start', () => assert.equal(pruefen({ ...leer(), schritt: 'hack' }).schritt, 'start'));
test('unbekannter Bereich fällt auf eigenes', () => assert.equal(pruefen({ ...leer(), ziele: [ziel({ bereich: '<script>' })] }).ziele[0].bereich, 'eigenes'));
test('Bild-Art unbekannt wird null', () => assert.deepEqual(pruefen({ ...leer(), ziele: [ziel({ bild: { art: 'url', ref: 'http://x' } })] }).ziele[0].bild, { art: null, ref: null }));
test('Version 2 aus der Zukunft wird verworfen', () => assert.deepEqual(pruefen({ v: 2, wort: 'x' }), leer()));
test('kein Objekt gibt leeren Zustand', () => assert.deepEqual(pruefen(null), leer()));
test('merken und holen geben denselben Zustand zurück', () => {
  const s = fakeSpeicher(); const z = { ...leer(), schritt: 'ziele', wort: 'Ruhe', ziele: [ziel()] };
  assert.deepEqual(merken(z, s), { ok: true }); assert.deepEqual(holen(s), z);
});
test('Speicher voll meldet grund voll statt zu werfen', () => assert.deepEqual(merken(leer(), wirftQuota()), { ok: false, grund: 'voll' }));
test('kein localStorage (Privatmodus) meldet grund aus', () => assert.deepEqual(merken(leer(), null), { ok: false, grund: 'aus' }));
test('getItem wirft (Safari gesperrt): holen gibt leer', () => assert.deepEqual(holen({ getItem() { throw new Error('SecurityError'); } }), leer()));
test('vergessen leert den Speicher', async () => {
  const s = fakeSpeicher(JSON.stringify({ ...leer(), wort: 'x' })); await vergessen(s, null); assert.equal(s.getItem(SCHLUESSEL), null);
});
test('neuesZiel hat leere Felder und Bereich eigenes', () => assert.deepEqual(neuesZiel('q'), { id: 'q', bereich: 'eigenes', wunsch: '', hindernis: '', schritt: '', bild: { art: null, ref: null } }));

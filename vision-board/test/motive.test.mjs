import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { BEREICHE } from '../zustand.js';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
const register = () => JSON.parse(readFileSync(join(WURZEL, 'motive/register.json'), 'utf8'));

test('Register ist eine Liste mit Pflichtfeldern', () => {
  for (const m of register()) for (const k of ['datei', 'bereich', 'alt_de', 'alt_en', 'prompt', 'modell', 'datum']) assert.ok(typeof m[k] === 'string' && m[k].trim(), `${m.datei}: ${k}`);
});
test('je Bereich mindestens 8 Motive', () => {
  for (const b of BEREICHE) assert.ok(register().filter((m) => m.bereich === b).length >= 8, b);
});
test('jede Datei existiert, ist WebP und unter 120 KB', () => {
  for (const m of register()) {
    assert.match(m.datei, /^motive\/[a-z0-9-]+\.webp$/);
    const pfad = join(WURZEL, m.datei);
    const kopf = readFileSync(pfad).subarray(0, 12);
    assert.equal(kopf.subarray(0, 4).toString('latin1') + kopf.subarray(8, 12).toString('latin1'), 'RIFFWEBP', m.datei);
    assert.ok(statSync(pfad).size < 120_000, `${m.datei} ${statSync(pfad).size} B`);
  }
});
test('Dateinamen sind eindeutig', () => {
  const namen = register().map((m) => m.datei);
  assert.equal(new Set(namen).size, namen.length);
});

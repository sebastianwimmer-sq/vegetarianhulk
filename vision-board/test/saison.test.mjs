import { test } from 'node:test';
import assert from 'node:assert/strict';
import { istSaison, SAISON_ENDE } from '../saison.js';

test('Saison läuft am 31.01.2027 23:59 lokal', () => assert.equal(istSaison(new Date(2027, 0, 31, 23, 59)), true));
test('Saison endet am 01.02.2027 00:00 lokal', () => assert.equal(istSaison(new Date(2027, 1, 1, 0, 0)), false));
test('Saison läuft heute (Dezember 2026)', () => assert.equal(istSaison(new Date(2026, 11, 3, 12, 0)), true));
test('SAISON_ENDE ist der 01.02.2027', () => assert.equal(SAISON_ENDE, '2027-02-01'));
test('kaputtes Datum zählt als nicht Saison', () => assert.equal(istSaison(new Date('kaputt')), false));

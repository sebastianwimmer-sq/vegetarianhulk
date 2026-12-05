/* node --test workers/vh-forms/strecke.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { starterVomWorker } from './strecke.js';

test('ohne Schalter oder auf worker schickt der Worker den Starter (keine Anmeldung geht leer aus)', () => {
  for (const env of [{}, undefined, { STARTER_VERSAND: 'worker' }, { STARTER_VERSAND: '' }, { STARTER_VERSAND: 'Brevo' }]) assert.equal(starterVomWorker(env), true);
});
test('auf brevo schickt nur noch die Automatisierung', () => {
  assert.equal(starterVomWorker({ STARTER_VERSAND: 'brevo' }), false);
  assert.equal(starterVomWorker({ STARTER_VERSAND: ' brevo ' }), false);
});

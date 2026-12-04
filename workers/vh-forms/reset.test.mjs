/* Tests fuer das Vision-Board-Thema „reset“:  node --test workers/vh-forms/reset.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import { bestaetigt, resetBestaetigen, RESET_SEITE } from './reset.js';
import { themaVon, doiNutzlast, doiLesen } from './radar.js';

const zaehler = (fehlt = '') => {
  const n = { reset: 0, liste: 0, starter: 0 };
  return { n, deps: {
    sendReset: async () => { if (fehlt === 'reset') throw new Error('brevo'); n.reset++; },
    addToList: async () => { if (fehlt === 'liste') throw new Error('brevo'); n.liste++; },
    sendStarter: async () => { n.starter++; },
  } };
};

test('themaVon lässt reset und reset-letter durch, sonst wie bisher', () => {
  assert.equal(themaVon('reset'), 'reset');
  assert.equal(themaVon('reset-letter'), 'reset-letter');
  assert.equal(themaVon('radar'), 'radar');
  for (const w of ['Reset', 'reset ', 'reset-radar', '', null]) assert.equal(themaVon(w), '');
});
test('Thema reist signiert im Link mit', () => assert.deepEqual(doiLesen(doiNutzlast('a@b.de', 1, 'en', 'reset-letter')), { email: 'a@b.de', ablauf: 1, sprache: 'en', thema: 'reset-letter' }));
test('bestaetigt: was nach dem Klick passiert', () => {
  assert.deepEqual(bestaetigt('reset'), { reset: true, letter: false });
  assert.deepEqual(bestaetigt('reset-letter'), { reset: true, letter: true });
  assert.deepEqual(bestaetigt(''), { reset: false, letter: true });
  assert.deepEqual(bestaetigt('radar'), { reset: false, letter: false });
});
test('reset: bestätigter Link schickt Reset-Mail und trägt in KEINE Liste ein', async () => {
  const { n, deps } = zaehler();
  const ziel = await resetBestaetigen({ email: 'a@b.de', sprache: 'de', thema: 'reset' }, deps);
  assert.deepEqual(n, { reset: 1, liste: 0, starter: 0 });
  assert.equal(ziel, RESET_SEITE.de + '#reset-unterwegs');
});
test('reset-letter: Reset-Mail, Liste und Berg-Starter', async () => {
  const { n, deps } = zaehler();
  const ziel = await resetBestaetigen({ email: 'a@b.de', sprache: 'de', thema: 'reset-letter' }, deps);
  assert.deepEqual(n, { reset: 1, liste: 1, starter: 1 });
  assert.equal(ziel, RESET_SEITE.de + '#reset-unterwegs');
});
test('reset en kommt auf die englische Seite zurück', async () => {
  const { deps } = zaehler();
  assert.equal(await resetBestaetigen({ email: 'a@b.de', sprache: 'en', thema: 'reset' }, deps), RESET_SEITE.en + '#reset-unterwegs');
});
test('Reset-Mail scheitert: Fehler-Ziel, nichts wird als ok gemeldet', async () => {
  const { n, deps } = zaehler('reset');
  assert.equal(await resetBestaetigen({ email: 'a@b.de', sprache: 'de', thema: 'reset-letter' }, deps), RESET_SEITE.de + '#reset-fehler');
  assert.equal(n.liste, 0);
});
test('Liste scheitert nach versendetem Reset: eigenes Ziel, Reset bleibt verschickt', async () => {
  const { n, deps } = zaehler('liste');
  assert.equal(await resetBestaetigen({ email: 'a@b.de', sprache: 'de', thema: 'reset-letter' }, deps), RESET_SEITE.de + '#letter-fehler');
  assert.equal(n.reset, 1);
});
import { WAS } from './reset.js';
test('WAS nennt für beide Sprachen genau, was angehakt wurde', () => {
  for (const s of ['de', 'en']) { assert.match(WAS[s].reset, /reset/i); assert.doesNotMatch(WAS[s].reset, /newsletter/i); assert.match(WAS[s]['reset-letter'], /newsletter/i); }
});

/* Abschlussprüfung I2: derselbe Bestätigungslink darf nur einmal Mails auslösen (Brevo-Kontingent, Link-Scanner) */
test('I2: zweiter Klick auf denselben Link schickt keine zweite Mail, landet trotzdem auf „unterwegs“', async () => {
  const { n, deps } = zaehler();
  const gesehen = new Set();
  const einmal = { schonGesendet: async (k) => gesehen.has(k), merken: async (k) => { gesehen.add(k); } };
  const a = await resetBestaetigen({ email: 'a@b.de', sprache: 'de', thema: 'reset-letter', schluessel: 'tok1' }, { ...deps, ...einmal });
  const b = await resetBestaetigen({ email: 'a@b.de', sprache: 'de', thema: 'reset-letter', schluessel: 'tok1' }, { ...deps, ...einmal });
  assert.equal(a, RESET_SEITE.de + '#reset-unterwegs');
  assert.equal(b, RESET_SEITE.de + '#reset-unterwegs');
  assert.deepEqual(n, { reset: 1, liste: 1, starter: 1 });
});
test('I2: scheitert die Reset-Mail, wird nichts gemerkt (neuer Klick darf es nochmal versuchen)', async () => {
  const { deps } = zaehler('reset');
  const gesehen = new Set();
  await resetBestaetigen({ email: 'a@b.de', sprache: 'de', thema: 'reset', schluessel: 'tok2' },
    { ...deps, schonGesendet: async (k) => gesehen.has(k), merken: async (k) => { gesehen.add(k); } });
  assert.equal(gesehen.size, 0);
});

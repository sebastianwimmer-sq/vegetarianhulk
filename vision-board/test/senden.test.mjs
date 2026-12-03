import { test } from 'node:test';
import assert from 'node:assert/strict';
import { themaFuer } from '../senden.js';

test('nur Reset: Thema reset', () => assert.equal(themaFuer(true, false), 'reset'));
test('beides: Thema reset-letter (eine Bestätigungsmail)', () => assert.equal(themaFuer(true, true), 'reset-letter'));
test('nur Newsletter: bestehender Weg ohne Thema', () => assert.equal(themaFuer(false, true), ''));

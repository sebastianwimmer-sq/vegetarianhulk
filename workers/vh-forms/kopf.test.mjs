/* Sicherheits-Kopfzeilen am vh-forms-Worker:  node --test workers/vh-forms/kopf.test.mjs
   Der Worker bindet Mail-Vorlagen als Text ein (wrangler „Text“-Regel); hier lädt ein kleiner Hook sie genauso. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';

registerHooks({
  load(url, ctx, next) {
    if (url.endsWith('.html')) return { format: 'module', shortCircuit: true, source: 'export default ' + JSON.stringify(readFileSync(new URL(url), 'utf8')) };
    return next(url, ctx);
  },
});
const { default: worker } = await import('./worker.js');

const pruefe = (r, was) => {
  assert.match(r.headers.get('Strict-Transport-Security') || '', /max-age=[1-9]\d*/, was + ': HSTS fehlt');
  assert.equal(r.headers.get('X-Content-Type-Options'), 'nosniff', was + ': nosniff fehlt');
};
const rq = (method, pfad, body) => new Request('https://forms.example' + pfad, {
  method, body, headers: { Origin: 'https://vegetarianhulk.de', 'CF-Connecting-IP': '203.0.113.7', 'Content-Type': 'application/json' } });

test('Sicherheits-Kopfzeilen auf jeder Antwort, auch 404, OPTIONS und Fehlerwege', async () => {
  const n = await worker.fetch(rq('GET', '/'), {});
  assert.equal(n.status, 404); pruefe(n, '404 GET /');
  pruefe(await worker.fetch(rq('OPTIONS', '/brand-inquiry'), {}), 'OPTIONS');
  const kaputt = await worker.fetch(rq('POST', '/brand-inquiry', '{kein json'), {});
  assert.equal(kaputt.status, 400); pruefe(kaputt, '400 invalid json');
  const ohneSchluessel = await worker.fetch(rq('GET', '/newsletter/kampagne'), {});
  assert.ok(ohneSchluessel.status >= 400); pruefe(ohneSchluessel, 'Kampagne ohne Schlüssel');
});

test('vorhandene Kopfzeilen bleiben (CORS, Content-Type)', async () => {
  const r = await worker.fetch(rq('GET', '/'), {});
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), 'https://vegetarianhulk.de');
  assert.match(r.headers.get('Content-Type') || '', /application\/json/);
});

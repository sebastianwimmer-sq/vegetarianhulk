/* Tests für vh-board:  node --test workers/vh-board/worker.test.mjs */
import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { pruefeNutzlast, GRENZEN } from './worker.js';

function kv() {
  const m = new Map();
  return { m, async get(k, art) { const v = m.get(k); return v === undefined ? null : art === 'json' ? JSON.parse(v) : v; },
    async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); } };
}
const env = () => ({ BOARDS: kv(), OFFEN: '1', TURNSTILE_SECRET: 'test-geheim' });
// Siteverify nachgestellt: „gut“ besteht; „fremde-aktion“/„fremde-seite“ bestehen, passen aber nicht; „netz“ wirft; alles andere fällt durch
const siteverify = []; let netzWeg = false;
globalThis.fetch = async (url, o) => {
  assert.equal(url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  const f = new URLSearchParams(o.body); siteverify.push(Object.fromEntries(f));
  if (netzWeg || f.get('response') === 'netz') throw new Error('netz');
  const r = f.get('response'), ok = f.get('secret') === 'test-geheim' && ['gut', 'fremde-aktion', 'fremde-seite'].includes(r);
  return new Response(JSON.stringify({ success: ok, action: r === 'fremde-aktion' ? 'login' : 'vb-teilen', hostname: r === 'fremde-seite' ? 'boese.example' : 'vegetarianhulk.de' }));
};
const HIER = 'https://vegetarianhulk.de';
const nutz = { v: 1, iv: 'AAAAAAAAAAAAAAAA', ct: 'Q'.repeat(64) };
const req = (method, pfad, { body, origin = HIER, loesch, ip = '203.0.113.9', probe = 'gut' } = {}) => new Request('https://board.example' + pfad, {
  method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}), ...(loesch ? { 'X-Loesch': loesch } : {}), ...(probe ? { 'X-Turnstile': probe } : {}), 'CF-Connecting-IP': ip } });
const rufe = async (e, ...a) => { const r = await worker.fetch(req(...a), e); return { s: r.status, j: await r.json().catch(() => null), h: r.headers }; };

test('anlegen, lesen, aktualisieren, löschen: der Link bleibt gleich', async () => {
  const e = env();
  const a = await rufe(e, 'POST', '/board', { body: nutz });
  assert.equal(a.s, 201); assert.match(a.j.id, /^[A-Za-z0-9_-]{22}$/); assert.ok(a.j.loesch.length >= 40);
  assert.deepEqual((await rufe(e, 'GET', '/board/' + a.j.id)).j, nutz);
  const neu = { ...nutz, ct: 'R'.repeat(80) };
  assert.equal((await rufe(e, 'PUT', '/board/' + a.j.id, { body: neu, loesch: a.j.loesch })).s, 200);
  assert.equal((await rufe(e, 'GET', '/board/' + a.j.id)).j.ct, neu.ct);
  assert.equal((await rufe(e, 'DELETE', '/board/' + a.j.id, { loesch: a.j.loesch })).s, 200);
  assert.equal((await rufe(e, 'GET', '/board/' + a.j.id)).s, 404);
});

test('nur Geheimtext und ein Hash liegen in der Datenbank, nie der Löschschlüssel', async () => {
  const e = env(); const a = await rufe(e, 'POST', '/board', { body: nutz });
  const roh = e.BOARDS.m.get('b:' + a.j.id);
  assert.ok(!roh.includes(a.j.loesch)); assert.deepEqual(Object.keys(JSON.parse(roh)).sort(), ['ct', 'iv', 'l', 't', 'v']);
});

test('falscher Löschschlüssel: weder ändern noch löschen', async () => {
  const e = env(); const a = await rufe(e, 'POST', '/board', { body: nutz });
  assert.equal((await rufe(e, 'PUT', '/board/' + a.j.id, { body: nutz, loesch: 'x'.repeat(43) })).s, 403);
  assert.equal((await rufe(e, 'DELETE', '/board/' + a.j.id)).s, 403);
  assert.equal((await rufe(e, 'GET', '/board/' + a.j.id)).s, 200);
});

test('fremde Herkunft darf nicht schreiben, Lesen geht ohne CORS-Freigabe', async () => {
  const e = env();
  assert.equal((await rufe(e, 'POST', '/board', { body: nutz, origin: 'https://boese.example' })).s, 403);
  assert.equal((await rufe(e, 'POST', '/board', { body: nutz, origin: '' })).s, 403);
  const a = await rufe(e, 'POST', '/board', { body: nutz });
  const g = await rufe(e, 'GET', '/board/' + a.j.id, { origin: 'https://boese.example' });
  assert.equal(g.h.get('Access-Control-Allow-Origin'), null);
});

test('Nutzlast: nur v/iv/ct, base64, Größe begrenzt', () => {
  assert.ok(pruefeNutzlast(JSON.stringify(nutz)).wert);
  assert.equal(pruefeNutzlast(JSON.stringify({ ...nutz, klartext: 'Hallo' })).fehler, 'form');
  assert.equal(pruefeNutzlast(JSON.stringify({ ...nutz, v: 2 })).fehler, 'version');
  assert.equal(pruefeNutzlast(JSON.stringify({ ...nutz, ct: '<script>alert(1)</script>xxxxxxxxx' })).fehler, 'ct');
  assert.equal(pruefeNutzlast('x'.repeat(GRENZEN.MAX_BYTES + 1)).fehler, 'zu_gross');
  assert.equal(pruefeNutzlast('[1]').fehler, 'form');
});

test('Bremse: nach 30 Schreibversuchen je Stunde 429', async () => {
  const e = env(); let letzte;
  for (let i = 0; i <= GRENZEN.SCHREIBEN_JE_STUNDE; i++) letzte = await rufe(e, 'POST', '/board', { body: nutz });
  assert.equal(letzte.s, 429);
  assert.equal((await rufe(e, 'POST', '/board', { body: nutz, ip: '198.51.100.4' })).s, 201);
});

test('ungültige ID und fremde Pfade', async () => {
  const e = env();
  assert.equal((await rufe(e, 'GET', '/board/../../x')).s, 404);
  assert.equal((await rufe(e, 'GET', '/board/kurz')).s, 400);
  assert.equal((await rufe(e, 'GET', '/admin')).s, 404);
});

test('geschlossen (OFFEN fehlt oder 0): alles 503, KV bleibt unberührt', async () => {
  for (const zu of [{}, { OFFEN: '0' }]) {
    let schreib = 0; const e = { BOARDS: { get: async () => null, put: async () => { schreib++; }, delete: async () => {} }, ...zu };
    const r = await worker.fetch(new Request('https://board.vegetarianhulk.de/board', { method: 'POST', headers: { Origin: 'https://vegetarianhulk.de' }, body: '{}' }), e);
    assert.equal(r.status, 503); assert.equal(schreib, 0);
  }
});

test('Lesen schreibt nie in KV (Freitarif: 1.000 Schreibvorgänge am Tag)', async () => {
  const e = env(); let schreib = 0; const put = e.BOARDS.put; e.BOARDS.put = async (...a) => { schreib++; return put(...a); };
  const r = await worker.fetch(new Request('https://board.vegetarianhulk.de/board', { method: 'POST', headers: { Origin: 'https://vegetarianhulk.de', 'X-Turnstile': 'gut' }, body: JSON.stringify({ v: 1, iv: 'AAAAAAAAAAAAAAAA', ct: 'A'.repeat(40) }) }), e);
  const { id } = await r.json(); const vor = schreib;
  for (let i = 0; i < 50; i++) assert.equal((await worker.fetch(new Request('https://board.vegetarianhulk.de/board/' + id), e)).status, 200);
  assert.equal(schreib, vor);
});

test('Turnstile: neu anlegen nur mit bestandener Probe für vb-teilen auf vegetarianhulk.de, sonst kein KV-Schreibvorgang', async () => {
  for (const probe of [null, 'falsch', 'fremde-aktion', 'fremde-seite', 'netz', 'x'.repeat(3000)]) {
    const e = env(); const r = await rufe(e, 'POST', '/board', { body: nutz, probe });
    assert.equal(r.s, 403, String(probe).slice(0, 20)); assert.equal(r.j.fehler, 'probe'); assert.equal(e.BOARDS.m.size, 0, 'kein Zähler, kein Board');
  }
  const ohne = { ...env(), TURNSTILE_SECRET: undefined };
  assert.equal((await rufe(ohne, 'POST', '/board', { body: nutz })).s, 403, 'ohne Secret legt der Worker nichts an');
  siteverify.length = 0;
  assert.equal((await rufe(env(), 'POST', '/board', { body: nutz, ip: '198.51.100.7' })).s, 201);
  assert.equal(siteverify[0].remoteip, '198.51.100.7'); assert.equal(siteverify[0].secret, 'test-geheim');
});

test('Turnstile: Erneuern und Löschen brauchen keine Probe, nur den Löschschlüssel', async () => {
  const e = env(); const a = await rufe(e, 'POST', '/board', { body: nutz });
  siteverify.length = 0;
  assert.equal((await rufe(e, 'PUT', '/board/' + a.j.id, { body: nutz, loesch: a.j.loesch, probe: null })).s, 200);
  assert.equal((await rufe(e, 'DELETE', '/board/' + a.j.id, { loesch: a.j.loesch, probe: null })).s, 200);
  assert.equal(siteverify.length, 0);
});

test('CORS erlaubt den Kopf X-Turnstile', async () => {
  const r = await worker.fetch(new Request('https://board.example/board', { method: 'OPTIONS', headers: { Origin: HIER } }), env());
  assert.match(r.headers.get('Access-Control-Allow-Headers'), /X-Turnstile/);
});

test('Gefälschte Anfragen kosten kein Schreibkontingent: falscher Schlüssel, fehlende Probe, über der Grenze', async () => {
  const e = env(); const a = await rufe(e, 'POST', '/board', { body: nutz });
  let schreib = 0; const put = e.BOARDS.put; e.BOARDS.put = async (...x) => { schreib++; return put(...x); };
  for (let i = 0; i < 50; i++) await rufe(e, 'PUT', '/board/' + a.j.id, { body: nutz, loesch: 'x'.repeat(43), ip: '192.0.2.1' });
  for (let i = 0; i < 50; i++) await rufe(e, 'POST', '/board', { body: nutz, probe: null, ip: '192.0.2.1' });
  assert.equal(schreib, 0, 'ohne Schlüssel und ohne Probe: kein KV-Schreibvorgang');
  for (let i = 0; i < 40; i++) await rufe(e, 'POST', '/board', { body: nutz, ip: '192.0.2.2' });
  assert.equal(schreib, 60, '30 Boards + 30 Zählerstände, danach nichts mehr');
});

test('Größe: höchstens 2 MB, ein volles Board im schlimmsten Fall (gemessen 1,8 MB) passt', () => {
  assert.equal(GRENZEN.MAX_BYTES, 2 * 1024 * 1024);
  const voll = JSON.stringify({ v: 1, iv: 'AAAAAAAAAAAAAAAA', ct: 'Q'.repeat(1.85 * 1024 * 1024) });
  assert.ok(pruefeNutzlast(voll).wert);
  assert.equal(pruefeNutzlast(JSON.stringify({ v: 1, iv: 'AAAAAAAAAAAAAAAA', ct: 'Q'.repeat(GRENZEN.MAX_BYTES) })).fehler, 'zu_gross');
});

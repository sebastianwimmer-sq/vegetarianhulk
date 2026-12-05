// Tor 2: Worker vh-board. Läuft mit `node --test workers/vh-board/` (kein wrangler, D1 über node:sqlite).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { d1Lokal } from './d1-sqlite.mjs';
import worker, { TAG, LAUFZEIT_MS, MAX_CT } from './worker.js';

const HERKUNFT = 'https://vegetarianhulk.de';
const SCHREIB = 'A'.repeat(43);
const ANDERS = 'B'.repeat(43);
const CT = 'x'.repeat(200);
const IV = 'i'.repeat(16);

function umgebung(jetzt = { t: Date.UTC(2027, 0, 10) }) {
  return { DB: d1Lokal(), ERLAUBT: HERKUNFT, SALZ: 'test', jetzt: () => jetzt.t, _uhr: jetzt };
}
function anfrage(env, methode, pfad, { body, schreib, herkunft = HERKUNFT, ip = '1.2.3.4' } = {}) {
  const h = { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip };
  if (herkunft) h.Origin = herkunft;
  if (schreib) h['X-Schreib'] = schreib;
  return worker.fetch(new Request('https://board.vegetarianhulk.de' + pfad, { method: methode, headers: h, body: body ? JSON.stringify(body) : undefined }), env);
}
async function anlegen(env, opt = {}) {
  const r = await anfrage(env, 'POST', '/b', { body: { ct: CT, iv: IV }, schreib: SCHREIB, ...opt });
  return { r, j: r.status === 201 ? await r.json() : null };
}

test('Anlegen gibt ID und rev 1, Lesen liefert genau den Chiffretext', async () => {
  const env = umgebung();
  const { r, j } = await anlegen(env);
  assert.equal(r.status, 201);
  assert.match(j.id, /^[A-Za-z0-9_-]{22}$/);
  assert.equal(j.rev, 1);
  const g = await anfrage(env, 'GET', '/b/' + j.id);
  assert.equal(g.status, 200);
  const d = await g.json();
  assert.deepEqual([d.ct, d.iv, d.rev], [CT, IV, 1]);
  assert.equal(g.headers.get('Cache-Control'), 'no-store');
});

test('Server speichert den Schreibschlüssel nie im Klartext', async () => {
  const env = umgebung();
  const { j } = await anlegen(env);
  const zeile = env.DB.roh.prepare('SELECT * FROM boards WHERE id = ?').get(j.id);
  assert.ok(!JSON.stringify(zeile).includes(SCHREIB));
  assert.match(zeile.schreib_hash, /^[0-9a-f]{64}$/);
});

test('Ändern: richtiger Schlüssel 200, falscher 403, ohne 403, veraltete rev 409', async () => {
  const env = umgebung();
  const { j } = await anlegen(env);
  const neu = { ct: 'y'.repeat(200), iv: IV, rev: 1 };
  assert.equal((await anfrage(env, 'PUT', '/b/' + j.id, { body: neu, schreib: ANDERS })).status, 403);
  assert.equal((await anfrage(env, 'PUT', '/b/' + j.id, { body: neu })).status, 403);
  const ok = await anfrage(env, 'PUT', '/b/' + j.id, { body: neu, schreib: SCHREIB });
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).rev, 2);
  const alt = await anfrage(env, 'PUT', '/b/' + j.id, { body: neu, schreib: SCHREIB });
  assert.equal(alt.status, 409);
  assert.equal((await alt.json()).rev, 2);
});

test('Zu großer Inhalt 413, kaputte Felder 400, unbekannte ID 404', async () => {
  const env = umgebung();
  const gross = await anfrage(env, 'POST', '/b', { body: { ct: 'x'.repeat(MAX_CT + 1), iv: IV }, schreib: SCHREIB });
  assert.equal(gross.status, 413);
  assert.equal((await anfrage(env, 'POST', '/b', { body: { ct: '<script>', iv: IV }, schreib: SCHREIB })).status, 400);
  assert.equal((await anfrage(env, 'POST', '/b', { body: { ct: CT, iv: IV }, schreib: 'kurz' })).status, 400);
  assert.equal((await anfrage(env, 'GET', '/b/' + 'z'.repeat(22))).status, 404);
  assert.equal((await anfrage(env, 'GET', '/b/../etc')).status, 404);
});

test('Fremde Herkunft darf nichts anlegen, ändern oder löschen', async () => {
  const env = umgebung();
  const { r } = await anlegen(env, { herkunft: 'https://boese.example' });
  assert.equal(r.status, 403);
  const { j } = await anlegen(env);
  const del = await anfrage(env, 'DELETE', '/b/' + j.id, { schreib: SCHREIB, herkunft: 'https://boese.example' });
  assert.equal(del.status, 403);
});

test('Löschen: nur mit Schlüssel, danach 404', async () => {
  const env = umgebung();
  const { j } = await anlegen(env);
  assert.equal((await anfrage(env, 'DELETE', '/b/' + j.id, { schreib: ANDERS })).status, 403);
  assert.equal((await anfrage(env, 'DELETE', '/b/' + j.id, { schreib: SCHREIB })).status, 204);
  assert.equal((await anfrage(env, 'GET', '/b/' + j.id)).status, 404);
});

test('Selbstlöschung zählt ab dem letzten Besuch, nicht ab der Anlage', async () => {
  const uhr = { t: Date.UTC(2027, 0, 10) };
  const env = umgebung(uhr);
  const { j } = await anlegen(env);
  uhr.t += 12 * 30 * TAG;                       // fast ein Jahr später: Besuch
  assert.equal((await anfrage(env, 'GET', '/b/' + j.id)).status, 200);
  uhr.t += 6 * 30 * TAG;                        // 18 Monate nach Anlage, 6 nach Besuch
  await worker.scheduled({}, env);
  assert.equal((await anfrage(env, 'GET', '/b/' + j.id)).status, 200, 'Board im Gebrauch darf nicht weg sein');
  uhr.t += LAUFZEIT_MS + TAG;                   // 13 Monate ohne Besuch
  await worker.scheduled({}, env);
  assert.equal((await anfrage(env, 'GET', '/b/' + j.id)).status, 404);
});

test('Lesen schiebt das Ablaufdatum höchstens einmal am Tag (spart Schreibvorgänge)', async () => {
  const uhr = { t: Date.UTC(2027, 0, 10) };
  const env = umgebung(uhr);
  const { j } = await anlegen(env);
  let schreib = 0;
  const vorher = env.DB.prepare;
  env.DB.prepare = (sql) => { if (/^UPDATE/.test(sql)) schreib++; return vorher(sql); };
  uhr.t += 60_000; await anfrage(env, 'GET', '/b/' + j.id);
  uhr.t += 60_000; await anfrage(env, 'GET', '/b/' + j.id);
  assert.equal(schreib, 0);
  uhr.t += TAG; await anfrage(env, 'GET', '/b/' + j.id);
  assert.equal(schreib, 1);
});

test('Anlage-Bremse: nach 20 Boards je IP und Stunde 429, andere IP frei', async () => {
  const env = umgebung();
  for (let i = 0; i < 20; i++) assert.equal((await anlegen(env)).r.status, 201);
  assert.equal((await anlegen(env)).r.status, 429);
  assert.equal((await anlegen(env, { ip: '5.6.7.8' })).r.status, 201);
  const ips = env.DB.roh.prepare('SELECT ip_hash FROM anlagen').all();
  assert.ok(ips.every((z) => !z.ip_hash.includes('1.2.3.4')));
});

test('CORS: Vorabanfrage der eigenen Seite erlaubt, fremde nicht', async () => {
  const env = umgebung();
  const ok = await anfrage(env, 'OPTIONS', '/b');
  assert.equal(ok.status, 204);
  assert.equal(ok.headers.get('Access-Control-Allow-Origin'), HERKUNFT);
  const fremd = await anfrage(env, 'OPTIONS', '/b', { herkunft: 'https://boese.example' });
  assert.equal(fremd.headers.get('Access-Control-Allow-Origin'), null);
});

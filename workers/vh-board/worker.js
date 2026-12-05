/**
 * vh-board — Speicher für das Vision Board auf vegetarianhulk.de/board/ (Bauplan 05.12.2026, Sitzung 83).
 *
 * Der Server sieht nie, was im Board steht: der Browser verschlüsselt mit AES-GCM, der Schlüssel steht nur
 * nach dem # im Link (Browser schicken ihn nie mit). Ändern und Löschen gehen nur mit dem Schreibschlüssel,
 * den der Browser aus demselben Schlüssel ableitet; hier liegt nur dessen SHA-256.
 *
 *   POST   /b        {ct, iv}       + X-Schreib  → 201 {id, rev}
 *   GET    /b/:id                               → 200 {ct, iv, rev, laeuft_ab}
 *   PUT    /b/:id    {ct, iv, rev}  + X-Schreib  → 200 {rev} · 403 · 409 {rev}
 *   DELETE /b/:id                   + X-Schreib  → 204
 *   Cron täglich: löscht Boards 13 Monate nach dem letzten Besuch, Anlage-Spuren nach einem Tag.
 */
export const TAG = 864e5;
export const LAUFZEIT_MS = 395 * TAG;      // 13 Monate ab dem letzten Besuch (cc 05.12.: nie mitten im Gebrauch weg)
export const MAX_CT = 64 * 1024;           // ein Board ist Text, wenige KB; eigene Fotos bleiben auf dem Gerät
const ANLAGEN_JE_STUNDE = 20;
const ID = /^[A-Za-z0-9_-]{22}$/;
const B64 = /^[A-Za-z0-9_-]+$/;
const SCHREIB = /^[A-Za-z0-9_-]{43}$/;     // 32 Byte base64url

const jetzt = (env) => (env.jetzt ? env.jetzt() : Date.now());
const erlaubt = (env) => String(env.ERLAUBT || 'https://vegetarianhulk.de').split(',').map((s) => s.trim());

function kopf(env, herkunft) {
  const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
  if (herkunft && erlaubt(env).includes(herkunft)) {
    Object.assign(h, { 'Access-Control-Allow-Origin': herkunft, 'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE', 'Access-Control-Allow-Headers': 'Content-Type, X-Schreib', 'Access-Control-Max-Age': '86400', Vary: 'Origin' });
  }
  return h;
}
const antwort = (env, herkunft, status, daten) => new Response(daten === undefined ? null : JSON.stringify(daten), { status, headers: kopf(env, herkunft) });

async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function gleich(a, b) {
  if (a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
function neueId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Body lesen und prüfen; gibt {fehler: status} oder die Felder zurück. */
async function inhalt(req, mitRev) {
  const roh = await req.text();
  if (roh.length > MAX_CT + 1024) return { fehler: 413 };
  let j;
  try { j = JSON.parse(roh); } catch { return { fehler: 400 }; }
  if (!j || typeof j.ct !== 'string' || typeof j.iv !== 'string') return { fehler: 400 };
  if (j.ct.length > MAX_CT) return { fehler: 413 };
  if (!B64.test(j.ct) || !B64.test(j.iv) || j.iv.length > 24) return { fehler: 400 };
  if (mitRev && !Number.isInteger(j.rev)) return { fehler: 400 };
  return j;
}

async function darfSchreiben(env, id, req) {
  const s = req.headers.get('X-Schreib') || '';
  const zeile = await env.DB.prepare('SELECT schreib_hash, rev FROM boards WHERE id = ?').bind(id).first();
  if (!zeile) return { status: 404 };
  if (!SCHREIB.test(s) || !gleich(await sha256(s), zeile.schreib_hash)) return { status: 403 };
  return { zeile };
}

async function anlegen(env, req, herkunft) {
  const s = req.headers.get('X-Schreib') || '';
  const j = await inhalt(req, false);
  if (j.fehler) return antwort(env, herkunft, j.fehler, { fehler: j.fehler });
  if (!SCHREIB.test(s)) return antwort(env, herkunft, 400, { fehler: 'schreib' });
  const t = jetzt(env);
  const tag = Math.floor(t / TAG);
  const ip = await sha256(`${env.SALZ || ''}|${tag}|${req.headers.get('CF-Connecting-IP') || '-'}`);
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM anlagen WHERE ip_hash = ? AND zeit > ?').bind(ip, t - TAG / 24).first();
  if (n && n.n >= ANLAGEN_JE_STUNDE) return antwort(env, herkunft, 429, { fehler: 'zu_viele' });
  const id = neueId();
  await env.DB.prepare('INSERT INTO boards (id, ct, iv, rev, schreib_hash, erstellt, geaendert, besucht, laeuft_ab) VALUES (?, ?, ?, 1, ?, ?, ?, ?, ?)')
    .bind(id, j.ct, j.iv, await sha256(s), t, t, t, t + LAUFZEIT_MS).run();
  await env.DB.prepare('INSERT INTO anlagen (ip_hash, zeit) VALUES (?, ?)').bind(ip, t).run();
  return antwort(env, herkunft, 201, { id, rev: 1, laeuft_ab: t + LAUFZEIT_MS });
}

async function lesen(env, id, herkunft) {
  const z = await env.DB.prepare('SELECT ct, iv, rev, besucht, laeuft_ab FROM boards WHERE id = ?').bind(id).first();
  if (!z) return antwort(env, herkunft, 404, { fehler: 'weg' });
  const t = jetzt(env);
  let laeuft = z.laeuft_ab;
  if (t - z.besucht >= TAG) {               // Besuch schiebt den Ablauf, aber nur einmal am Tag schreiben
    laeuft = t + LAUFZEIT_MS;
    await env.DB.prepare('UPDATE boards SET besucht = ?, laeuft_ab = ? WHERE id = ?').bind(t, laeuft, id).run();
  }
  return antwort(env, herkunft, 200, { ct: z.ct, iv: z.iv, rev: z.rev, laeuft_ab: laeuft });
}

async function aendern(env, id, req, herkunft) {
  const recht = await darfSchreiben(env, id, req);
  if (recht.status) return antwort(env, herkunft, recht.status, { fehler: recht.status });
  const j = await inhalt(req, true);
  if (j.fehler) return antwort(env, herkunft, j.fehler, { fehler: j.fehler });
  const t = jetzt(env);
  const r = await env.DB.prepare('UPDATE boards SET ct = ?, iv = ?, rev = rev + 1, geaendert = ?, besucht = ?, laeuft_ab = ? WHERE id = ? AND rev = ?')
    .bind(j.ct, j.iv, t, t, t + LAUFZEIT_MS, id, j.rev).run();
  if (!r.meta.changes) return antwort(env, herkunft, 409, { rev: recht.zeile.rev });
  return antwort(env, herkunft, 200, { rev: j.rev + 1, laeuft_ab: t + LAUFZEIT_MS });
}

async function loeschen(env, id, req, herkunft) {
  const recht = await darfSchreiben(env, id, req);
  if (recht.status) return antwort(env, herkunft, recht.status, { fehler: recht.status });
  await env.DB.prepare('DELETE FROM boards WHERE id = ?').bind(id).run();
  return antwort(env, herkunft, 204);
}

export default {
  async fetch(req, env) {
    const herkunft = req.headers.get('Origin');
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: kopf(env, herkunft) });
    // Ein Origin-Header ist keine Anmeldung, aber er hält fremde Seiten vom Schreiben ab (CSRF).
    if (req.method !== 'GET' && !erlaubt(env).includes(herkunft)) return antwort(env, null, 403, { fehler: 'herkunft' });
    try {
      if (url.pathname === '/b' && req.method === 'POST') return await anlegen(env, req, herkunft);
      const m = url.pathname.match(/^\/b\/([^/]+)$/);
      if (!m || !ID.test(m[1])) return antwort(env, herkunft, 404, { fehler: 'weg' });
      if (req.method === 'GET') return await lesen(env, m[1], herkunft);
      if (req.method === 'PUT') return await aendern(env, m[1], req, herkunft);
      if (req.method === 'DELETE') return await loeschen(env, m[1], req, herkunft);
      return antwort(env, herkunft, 405, { fehler: 'methode' });
    } catch (e) {
      console.error('vh-board', req.method, url.pathname, String(e && e.message));
      return antwort(env, herkunft, 500, { fehler: 'intern' });
    }
  },
  async scheduled(_ereignis, env) {
    const t = jetzt(env);
    await env.DB.prepare('DELETE FROM boards WHERE laeuft_ab < ?').bind(t).run();
    await env.DB.prepare('DELETE FROM anlagen WHERE zeit < ?').bind(t - TAG).run();
  },
};

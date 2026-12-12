/* vh-board: eigener Link fürs Vision Board 2027 (vegetarianhulk.de/vision-board).

   Der Browser verschlüsselt das Board (AES-GCM, 256 bit), bevor es hier ankommt. Der Schlüssel steht nur im
   Teil des Links hinter „#“ und erreicht diesen Worker nie. Hier liegt also nur Geheimtext: wer die Datenbank
   liest, sieht weder Text noch Fotos.

   POST   /board          {v, iv, ct}            → {id, loesch}   neues Board
   PUT    /board/<id>     {v, iv, ct} + X-Loesch → {ok}           Board aktualisieren, der Link bleibt gleich
   GET    /board/<id>                            → {v, iv, ct}
   DELETE /board/<id>     X-Loesch               → {ok}           Link sofort ungültig

   Neu anlegen nur mit gelöster Turnstile-Probe (Kopf X-Turnstile, Aktion vb-teilen, Seite vegetarianhulk.de):
   jedes neue Board kostet einen Bot also eine eigene Probe. Ohne TURNSTILE_SECRET legt der Worker nichts an.
   Erneuern und Löschen brauchen keine Probe, dafür den Löschschlüssel, den nur der Besitzer hat.

   Nur der Besitzer kennt „loesch“ (32 Zufallsbytes); gespeichert wird davon nur der SHA-256.
   Ein Board läuft 400 Tage nach der letzten Änderung ab (über das Jahr 2027 hinaus, dann ist es weg). */

export const GRENZEN = Object.freeze({
  MAX_BYTES: 2 * 1024 * 1024,     // 6 Fotos à höchstens 220 KB (vb.js LINK_FOTO_MAX) + Text, verschlüsselt und base64: gemessen 1,8 MB im schlimmsten Fall
  TTL_S: 400 * 24 * 3600,
  SCHREIBEN_JE_STUNDE: 30         // je IP. Lesen zählt nicht: jeder Zähler ist ein KV-Schreibvorgang (Freitarif 1.000/Tag), IDs sind 128 bit
});
const TS_AKTION = 'vb-teilen';
const ID = /^[A-Za-z0-9_-]{22}$/;
const B64 = /^[A-Za-z0-9+/=_-]+$/;

const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const zufall = (n) => b64url(crypto.getRandomValues(new Uint8Array(n)));
async function hash(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return b64url(new Uint8Array(d));
}
function gleich(a, b) {               // zeitkonstanter Vergleich gleich langer Zeichenketten
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0;
}

function kopf(origin, env) {
  const erlaubt = (env.ERLAUBTE_HERKUNFT || 'https://vegetarianhulk.de,https://www.vegetarianhulk.de').split(',');
  const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
  if (origin && erlaubt.includes(origin)) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'Content-Type, X-Loesch, X-Turnstile';
    h['Access-Control-Max-Age'] = '600';
  }
  return { h, erlaubt: !!(origin && erlaubt.includes(origin)) };
}
const antwort = (body, status, h) => new Response(JSON.stringify(body), { status, headers: h });

/** Nutzlast prüfen: nur v, iv, ct; alles base64; Größe begrenzt. Gibt {fehler} oder {wert}. */
export function pruefeNutzlast(text) {
  if (typeof text !== 'string' || !text) return { fehler: 'leer' };
  if (text.length > GRENZEN.MAX_BYTES) return { fehler: 'zu_gross' };
  let o; try { o = JSON.parse(text); } catch (e) { return { fehler: 'kein_json' }; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return { fehler: 'form' };
  const schluessel = Object.keys(o).sort().join(',');
  if (schluessel !== 'ct,iv,v') return { fehler: 'form' };
  if (o.v !== 1) return { fehler: 'version' };
  if (typeof o.iv !== 'string' || o.iv.length < 16 || o.iv.length > 24 || !B64.test(o.iv)) return { fehler: 'iv' };
  if (typeof o.ct !== 'string' || o.ct.length < 24 || !B64.test(o.ct)) return { fehler: 'ct' };
  return { wert: { v: 1, iv: o.iv, ct: o.ct } };
}

/** Turnstile-Probe beim Siteverify prüfen. Fail closed: fehlt das Secret oder antwortet Cloudflare nicht, gilt sie als nicht bestanden. */
export async function probeBestanden(token, ip, env) {
  if (!env.TURNSTILE_SECRET || typeof token !== 'string' || !token || token.length > 2048) return false;
  const erlaubt = (env.ERLAUBTE_HERKUNFT || 'https://vegetarianhulk.de,https://www.vegetarianhulk.de').split(',').map((o) => { try { return new URL(o).hostname; } catch (e) { return ''; } }).filter(Boolean);
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip })
    });
    const e = await r.json();
    return e.success === true && e.action === TS_AKTION && erlaubt.includes(e.hostname);
  } catch (err) { return false; }
}

/** Bremse je IP und Stunde. Gezählt wird erst nach bestandener Probe bzw. richtigem Löschschlüssel, und über der
    Grenze wird nicht mehr geschrieben: gefälschte Anfragen kosten nur Lesevorgänge, nie das Schreibkontingent (1.000/Tag). */
async function gebremst(env, art, ip) {
  const stunde = Math.floor(Date.now() / 3600000), k = `rl:${art}:${ip}:${stunde}`;
  const n = parseInt(await env.BOARDS.get(k) || '0', 10);
  if (n >= GRENZEN.SCHREIBEN_JE_STUNDE) return true;
  await env.BOARDS.put(k, String(n + 1), { expirationTtl: 3700 });
  return false;
}

export default {
  async fetch(request, env) {
    // Schalter (10.12.: bis Sebis Ja zu): geschlossen antwortet alles 503, ohne KV zu berühren
    if (env.OFFEN !== '1') return new Response(JSON.stringify({ fehler: 'zu' }), { status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    const url = new URL(request.url), origin = request.headers.get('Origin') || '';
    const { h, erlaubt } = kopf(origin, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: erlaubt ? 204 : 403, headers: h });
    const ip = request.headers.get('CF-Connecting-IP') || 'unbekannt';
    const m = url.pathname.match(/^\/board(?:\/([^/]+))?$/);
    if (!m) return antwort({ fehler: 'unbekannt' }, 404, h);
    const id = m[1];
    if (id !== undefined && !ID.test(id)) return antwort({ fehler: 'id' }, 400, h);
    try {
      if (request.method === 'GET' && id) {
        const z = await env.BOARDS.get('b:' + id, 'json');
        return z ? antwort({ v: z.v, iv: z.iv, ct: z.ct }, 200, h) : antwort({ fehler: 'weg' }, 404, h);
      }
      // Schreiben nur von unserer Seite: ein Origin ist keine Anmeldung, hält aber fremde Seiten aus dem Browser fern
      if (!erlaubt) return antwort({ fehler: 'herkunft' }, 403, h);
      // Probe vor dem Zähler: wer sie nicht besteht, verursacht keinen KV-Schreibvorgang
      if (request.method === 'POST' && !id && !(await probeBestanden(request.headers.get('X-Turnstile'), ip, env))) return antwort({ fehler: 'probe' }, 403, h);
      if (request.method === 'POST' && !id) {
        const p = pruefeNutzlast(await request.text()); if (p.fehler) return antwort({ fehler: p.fehler }, 400, h);
        if (await gebremst(env, 'w', ip)) return antwort({ fehler: 'zu_oft' }, 429, h);
        const neu = zufall(16), loesch = zufall(32);
        await env.BOARDS.put('b:' + neu, JSON.stringify({ ...p.wert, l: await hash(loesch), t: Date.now() }), { expirationTtl: GRENZEN.TTL_S });
        return antwort({ id: neu, loesch }, 201, h);
      }
      if ((request.method === 'PUT' || request.method === 'DELETE') && id) {
        const z = await env.BOARDS.get('b:' + id, 'json'); if (!z) return antwort({ fehler: 'weg' }, 404, h);
        if (!gleich(await hash(request.headers.get('X-Loesch') || ''), z.l)) return antwort({ fehler: 'schluessel' }, 403, h);
        if (await gebremst(env, 'w', ip)) return antwort({ fehler: 'zu_oft' }, 429, h);
        if (request.method === 'DELETE') { await env.BOARDS.delete('b:' + id); return antwort({ ok: true }, 200, h); }
        const p = pruefeNutzlast(await request.text()); if (p.fehler) return antwort({ fehler: p.fehler }, 400, h);
        await env.BOARDS.put('b:' + id, JSON.stringify({ ...p.wert, l: z.l, t: Date.now() }), { expirationTtl: GRENZEN.TTL_S });
        return antwort({ ok: true }, 200, h);
      }
      return antwort({ fehler: 'methode' }, 405, h);
    } catch (e) {
      return antwort({ fehler: 'intern' }, 500, h);   // keine Einzelheiten nach außen
    }
  }
};

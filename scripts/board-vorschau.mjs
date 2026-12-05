#!/usr/bin/env node
/**
 * board-vorschau.mjs — lokale Vorschau des Vision Boards samt Worker (05.12.2026).
 *
 *   node scripts/board-vorschau.mjs [port]     → http://127.0.0.1:<port>/board/
 *
 * Liefert den Repo-Baum aus und hängt den echten Worker (workers/vh-board/worker.js) mit einer D1 aus
 * node:sqlite unter /api ein. Nur 127.0.0.1, Pfade bleiben im Baum. Export für die Tore: starte().
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import worker from '../workers/vh-board/worker.js';
import { d1Lokal } from '../workers/vh-board/d1-sqlite.mjs';

const WURZEL = resolve(join(dirname(fileURLToPath(import.meta.url)), '..'));
const TYP = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.ico': 'image/x-icon' };

export async function starte(port = 0, wurzel = WURZEL) {
  const env = { DB: d1Lokal(), ERLAUBT: '', SALZ: 'vorschau', protokoll: [] };
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname.startsWith('/api/')) {
        const chunks = []; for await (const c of req) chunks.push(c);
        const body = chunks.length ? Buffer.concat(chunks).toString('utf8') : undefined;
        env.protokoll.push({ methode: req.method, pfad: url.pathname, kopf: { ...req.headers }, body: body || '' });
        const antwort = await worker.fetch(new Request('https://board.local' + url.pathname.slice(4), { method: req.method, headers: req.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : body }), env);
        res.writeHead(antwort.status, Object.fromEntries(antwort.headers));
        return res.end(Buffer.from(await antwort.arrayBuffer()));
      }
      let pfad = resolve(join(wurzel, decodeURIComponent(url.pathname)));
      if (!pfad.startsWith(wurzel + '/') && pfad !== wurzel) { res.writeHead(403); return res.end(); }
      if (url.pathname.endsWith('/')) pfad = join(pfad, 'index.html');
      const inhalt = await readFile(pfad);
      res.writeHead(200, { 'Content-Type': TYP[extname(pfad)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(inhalt);
    } catch {
      res.writeHead(404); res.end('nicht da');
    }
  });
  await new Promise((ok) => server.listen(port, '127.0.0.1', ok));
  const adresse = `http://127.0.0.1:${server.address().port}`;
  env.ERLAUBT = adresse;
  return { server, adresse, env, stopp: () => new Promise((ok) => server.close(ok)) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { adresse } = await starte(Number(process.argv[2]) || 47391);
  console.log(`Vorschau: ${adresse}/board/  (Strg+C beendet)`);
}

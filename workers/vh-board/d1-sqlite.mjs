// Test-Ersatz für Cloudflare D1 auf node:sqlite (gleiche Aufrufform: prepare().bind().first/run/all).
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function d1Lokal(schemaPfad = new URL('./schema.sql', import.meta.url)) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(schemaPfad, 'utf8'));
  const anweisung = (sql, werte = []) => ({
    bind: (...w) => anweisung(sql, w),
    first: async () => db.prepare(sql).get(...werte) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...werte) }),
    run: async () => { const r = db.prepare(sql).run(...werte); return { meta: { changes: Number(r.changes) } }; },
  });
  return { prepare: (sql) => anweisung(sql), roh: db };
}

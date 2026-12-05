-- vh-board: verschlüsselte Vision Boards. Der Server sieht nur Chiffretext (Schlüssel bleibt nach dem # im Link).
CREATE TABLE IF NOT EXISTS boards (
  id TEXT PRIMARY KEY,            -- 16 Zufallsbytes, base64url
  ct TEXT NOT NULL,               -- AES-GCM-Chiffretext, base64url
  iv TEXT NOT NULL,               -- 12 Byte IV, base64url
  rev INTEGER NOT NULL DEFAULT 1, -- Version für Konflikte (409)
  schreib_hash TEXT NOT NULL,     -- SHA-256 des Schreibschlüssels (aus dem Schlüssel abgeleitet, HKDF)
  erstellt INTEGER NOT NULL,      -- ms seit 1970
  geaendert INTEGER NOT NULL,
  besucht INTEGER NOT NULL,
  laeuft_ab INTEGER NOT NULL      -- besucht + 13 Monate; der Cron löscht danach
);
CREATE INDEX IF NOT EXISTS boards_laeuft_ab ON boards(laeuft_ab);
-- Anlage-Bremse: nur der Hash der IP mit Tagessalz, nach einem Tag gelöscht.
CREATE TABLE IF NOT EXISTS anlagen (ip_hash TEXT NOT NULL, zeit INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS anlagen_ip ON anlagen(ip_hash, zeit);

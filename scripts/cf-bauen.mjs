// Was wirklich ausgeliefert wird, als eigener Ordner für Cloudflare Pages (27.12.2026).
// Erlaubnisliste: nur Wurzelordner und Dateitypen, die Besucher brauchen.
// Alles andere (docs, scripts, workers, Mail-Vorlagen, Notizen) bleibt draußen, ein neuer Ordner fällt im Selbsttest auf.
//   node scripts/cf-bauen.mjs <ausgabe-cf-aus> [--selbsttest]
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
// Als Modul geladen (sicherheits-loop.mjs liest darf()), läuft weder Selbsttest noch Bau (83, 29.12.2026)
const alsSkript = Boolean(process.argv[1]) && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname);

const ORDNER = new Set(["3-tage-reset", "assets", "berg-starter", "codes", "en", "fonts", "go", "js", "lieblingsprodukte",
  "links", "newsletter", "partner-picks", "touren", "vendor", "weihnachtsmarkt"]);
// Gesendete Mails laden ihre Bilder von hier (siehe _config.yml); der Rest von email-templates ist intern.
const UNTERORDNER = ["email-templates/assets/"];
// Bewusst privat: interne Ordner. Ein neuer Wurzelordner muss in ORDNER oder hier stehen, sonst ist der Selbsttest rot
// (eine Seite außerhalb der Sitemap fiele sonst still aus dem Bau).
const INTERN = new Set([".github", "docs", "scripts", "workers", "mail-templates", "email-templates", "release"]);
const TYP = /\.(?:html|css|js|json|svg|png|jpe?g|webp|avif|ico|woff2?|mp4|webm|mp3|txt|xml|webmanifest|vtt|pdf)$/i;
const NIE_WURZEL = new Set(["package.json", "CNAME", "_config.yml", ".gitignore", "SICHERHEIT.md"]);
const NIE = [/(?:^|\/)(?:HERKUNFT|README|CLAUDE|HUB-WORKFLOW)[^/]*$/i];
const CACHE = "  Cache-Control: public, max-age=0, must-revalidate, no-transform";
const PAGES_DEV = "https://:projekt.pages.dev/*\n  X-Robots-Tag: noindex\nhttps://:version.:projekt.pages.dev/*\n  X-Robots-Tag: noindex\n";

// no-transform: Cloudflare verändert nichts an den Seiten (sonst verschleiert Cloudflare z. B. Mail-Adressen im Impressum).
// Cache-Control in den vorhandenen „/*“-Block, ein zweiter „/*“-Block verdrängt bei Pages den ersten (gemessen 19.12.2026).
export function kopfzeilenDatei(h) {
  const zeilen = h.replace(/\s*$/, "").split("\n").filter((z, i, a) => a.length > 1 || z);
  const i = zeilen.findIndex((z) => z.trim() === "/*" && !/^\s/.test(z));
  if (i < 0) return (zeilen.length ? zeilen.join("\n") + "\n\n" : "") + "/*\n" + CACHE + "\n\n" + PAGES_DEV;
  zeilen.splice(i + 1, 0, CACHE);
  return zeilen.join("\n") + "\n\n" + PAGES_DEV;
}
export function darf(p) {
  if (NIE.some((r) => r.test(p))) return false;
  const [w, ...rest] = p.split("/");
  if (!rest.length) return w === "_headers" || w === "_redirects" || (!NIE_WURZEL.has(w) && TYP.test(w));
  return (ORDNER.has(w) || UNTERORDNER.some((u) => p.startsWith(u))) && TYP.test(p);
}

if (alsSkript && process.argv.includes("--selbsttest")) {
  process.chdir(resolve(import.meta.dirname, "..")); // auch aus einem fremden Ordner messbar (cloudflare-check startet Tore ohne cwd)
  const f = [], ok = (n, b) => b || f.push(n);
  for (const p of ["index.html", "en/index.html", "404.html", "touren/hochalm-heutal/index.html", "email-templates/assets/kopf.jpg", "links/index.html",
    "llms.txt", "robots.txt", "sitemap.xml", "9eac2b799928c827f254749620cd5c66.txt", "google44187d5a4a7fe3f1.html", "_headers", "v3.css", "go/nature-heart/index.html", "codes/partners.js"]) ok(p + " muss rein", darf(p));
  for (const p of ["docs/dns/zone-vegetarianhulk.json", "scripts/x.mjs", "workers/vh-forms/src/index.js", "mail-templates/a.html", "email-templates/willkommen.html",
    "email-templates/daten.json", "release/v3.tar.gz.enc", ".github/workflows/x.yml", "CNAME", "_config.yml", "SICHERHEIT.md", "touren/HUB-WORKFLOW.md",
    "assets/og/README.md", "neuerordner/x.html", "_pausiert/x.html"]) ok(p + " darf nicht rein", !darf(p));
  // Jede Seite der Sitemap muss ausgeliefert werden (ein fehlender Ordner wäre live 404)
  const karte = existsSync("sitemap.xml") ? readFileSync("sitemap.xml", "utf8") : "";
  if (!karte) f.push("sitemap.xml fehlt, nicht gemessen");
  let n = 0;
  for (const [, pfad] of karte.matchAll(/<loc>https:\/\/vegetarianhulk\.de\/([^<]*)<\/loc>/g)) {
    n++; ok("Sitemap-Seite /" + pfad + " muss rein", darf(pfad) || darf((pfad.endsWith("/") || !pfad ? pfad : pfad + "/") + "index.html") || darf(pfad + ".html"));
  }
  if (karte && !n) f.push("Sitemap ohne vegetarianhulk.de-Adressen, nicht gemessen");
  // Jede ausgelieferte Datei, die eine andere lokal einbindet, findet sie im Bündel (nichts verweist auf Ausgeschlossenes)
  const alle = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean), rein = new Set(alle.filter(darf));
  const draussen = alle.filter((p) => !rein.has(p));
  for (const w of new Set(alle.filter((p) => p.includes("/")).map((p) => p.split("/")[0])))
    ok(`Ordner ${w}/ ist weder ausgeliefert noch als intern eingetragen`, ORDNER.has(w) || INTERN.has(w));
  for (const p of rein) if (/\.(html|css|js)$/.test(p)) {
    const t = readFileSync(p, "utf8");
    for (const d of draussen) if (TYP.test(d) && !d.startsWith("scripts/") && !d.startsWith("workers/") && t.includes("/" + d)) ok(`${p} lädt ${d}, das nicht ausgeliefert wird`, false);
  }
  const { length: zweiMal } = kopfzeilenDatei("").split("\n").filter((z) => z.trim() === "/*");
  ok("_headers: genau ein /*-Block", zweiMal === 1);
  ok("_headers: pages.dev noindex", kopfzeilenDatei("").includes("X-Robots-Tag: noindex"));
  console.log("cf-bauen Selbsttest:", f.length ? "ROT: " + f.join(", ") : `grün (${rein.size} rein, ${draussen.length} privat, ${n} Sitemap-Seiten)`);
  process.exit(f.length ? 1 : 0);
}

const ziel = process.argv[2];
if (alsSkript && !ziel) { console.error("Ausgabeordner fehlt"); process.exit(2); }
if (alsSkript) bauen();
function bauen() {
const aus = resolve(ziel);
if (aus === resolve(".") || !/cf-aus/.test(aus)) { console.error("Ausgabe nur in einen Ordner, der cf-aus heißt"); process.exit(2); }
rmSync(aus, { recursive: true, force: true });
const alle = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean), rein = alle.filter(darf);
for (const p of rein) { mkdirSync(dirname(join(aus, p)), { recursive: true }); cpSync(p, join(aus, p)); }
writeFileSync(join(aus, "_headers"), kopfzeilenDatei(existsSync("_headers") ? readFileSync("_headers", "utf8") : ""));
console.log("cf-bauen: " + rein.length + " Dateien, " + (alle.length - rein.length) + " bleiben privat");
}

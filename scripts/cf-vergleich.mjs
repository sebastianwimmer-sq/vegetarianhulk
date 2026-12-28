// Steht live, was gebaut ist? Vergleicht ein cf-bauen-Bündel Datei für Datei am Byte mit der Website (19.12.2026).
//   node scripts/cf-vergleich.mjs <bündel-ordner> [--basis https://vegetarianhulk.de]
//   node scripts/cf-vergleich.mjs --selbsttest
// In beide Richtungen: gebaut gegen live (gleich · anders · neu) UND live gegen gebaut (liegt live, fehlt im Bau: aus der
// Sitemap und allen Verweisen der Live-Seiten). _headers wird an den Antwort-Kopfzeilen gemessen, nicht als Datei.
// Exit 0 byte-gleich · 3 Abweichungen, alles gemessen · 1 etwas nicht gemessen (nie grün) · 2 Aufruf falsch.
import { createServer } from "node:http";
import { readFileSync, readdirSync, statSync, mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join, relative, resolve, sep, dirname } from "node:path";
import { tmpdir } from "node:os";

export const UA = "vh-cf-vergleich/1.0 (+https://vegetarianhulk.de)"; // ohne eigenen UA antwortet Cloudflare 403 (ua-tor)
const KONFIG = new Set(["_headers", "_redirects"]);

function dateien(ordner) {
  const aus = [];
  const gehe = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); statSync(p).isDirectory() ? gehe(p) : aus.push(relative(ordner, p).split(sep).join("/")); } };
  gehe(ordner);
  return aus.sort();
}
export const urlPfad = (datei) => datei === "index.html" ? "/" : datei.endsWith("/index.html") ? "/" + datei.slice(0, -"index.html".length) : "/" + datei;
// Live-Verweis → Datei im Bündel (oder null, wenn er nicht auf uns zeigt)
export function dateiZu(pfad) {
  const p = decodeURIComponent(pfad.split(/[?#]/)[0]).replace(/^\/+/, "");
  if (p === "") return "index.html";
  if (p.endsWith("/")) return p + "index.html";
  return /\.[a-z0-9]+$/i.test(p) ? p : p + "/index.html";
}

async function holen(url, versuche = 2) {
  let letzter = "";
  for (let i = 0; i < versuche; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(20000) });
      return { status: r.status, kopf: r.headers, body: Buffer.from(await r.arrayBuffer()) };
    } catch (e) { letzter = String(e.cause?.code || e.message || e); }
  }
  return { fehler: letzter };
}

function kopfRegeln(text) { // nur die Blöcke, die wir messen können: exakte Pfade und "/*"
  const regeln = []; let akt = null;
  for (const z of text.split("\n")) {
    if (!z.trim() || z.trim().startsWith("#")) continue;
    if (!/^\s/.test(z)) { akt = { muster: z.trim(), kopf: [] }; regeln.push(akt); continue; }
    const i = z.indexOf(":"); if (akt && i > 0) akt.kopf.push([z.slice(0, i).trim().toLowerCase(), z.slice(i + 1).trim()]);
  }
  return regeln;
}

function verweise(html) {
  const out = new Set();
  for (const m of html.matchAll(/\b(?:href|src|poster)\s*=\s*["']([^"']+)["']/gi)) out.add(m[1]);
  for (const m of html.matchAll(/\bsrcset\s*=\s*["']([^"']+)["']/gi)) for (const t of m[1].split(",")) out.add(t.trim().split(/\s+/)[0]);
  for (const m of html.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) out.add(m[1]);
  return [...out];
}

export async function vergleiche(ordner, basis) {
  const b = new URL(basis); const e = { gleich: [], anders: [], neu: [], fehltImBau: [], kopf: [], nichtGemessen: [], giltNicht: [] };
  const alle = dateien(ordner); const gebaut = new Set(alle.filter((d) => !KONFIG.has(d)));
  const liveHtml = [];
  const pruef = async (d) => {
    const r = await holen(new URL(urlPfad(d), b).href);
    if (r.fehler) return e.nichtGemessen.push(`${d}: ${r.fehler}`);
    if (r.status === 404) return e.neu.push(d);
    if (r.status !== 200) return e.nichtGemessen.push(`${d}: HTTP ${r.status}`);
    const lokal = readFileSync(join(ordner, d));
    (Buffer.compare(lokal, r.body) === 0 ? e.gleich : e.anders).push(d);
    if (d.endsWith(".html")) liveHtml.push(r.body.toString("utf8"));
  };
  const liste = [...gebaut]; for (let i = 0; i < liste.length; i += 8) await Promise.all(liste.slice(i, i + 8).map(pruef));
  // Gegenrichtung: was live erreichbar ist (Sitemap + Verweise), aber im Bau fehlt
  const kandidaten = new Set();
  const karte = await holen(new URL("/sitemap.xml", b).href);
  if (karte.fehler || karte.status !== 200) e.nichtGemessen.push(`sitemap.xml live: ${karte.fehler || "HTTP " + karte.status}`);
  else for (const [, u] of karte.body.toString("utf8").matchAll(/<loc>([^<]+)<\/loc>/g)) kandidaten.add(new URL(u).pathname);
  for (const h of liveHtml) for (const v of verweise(h)) {
    let u; try { u = new URL(v, b); } catch { continue; }
    if (u.host === b.host && /^https?:$/.test(u.protocol)) kandidaten.add(u.pathname);
  }
  for (const p of kandidaten) {
    // Cloudflare Pages liefert /x aus x.html (und leitet /x.html auf /x um): /x ist dann gebaut, keine Löschung
    const d = dateiZu(p); const roh = p.replace(/^\//, "");
    if (gebaut.has(d) || gebaut.has(roh) || (/^[^.]+$/.test(roh.split("/").pop()) && gebaut.has(roh + ".html"))) continue;
    const r = await holen(new URL(p, b).href);
    if (r.fehler) e.nichtGemessen.push(`${p} (live verwiesen): ${r.fehler}`);
    else if (r.status === 200) e.fehltImBau.push(p);
  }
  // _headers an den echten Antworten
  if (alle.includes("_headers")) for (const r of kopfRegeln(readFileSync(join(ordner, "_headers"), "utf8"))) {
    // Regel mit Host (https://:projekt.pages.dev/*): gilt nur, wo der Host passt; sonst „gilt hier nicht“, kein Befund
    const voll = /^https?:\/\/([^/]+)(\/.*)$/.exec(r.muster);
    if (voll && !new RegExp("^" + voll[1].replace(/\./g, "\\.").replace(/:[a-z]+/gi, "[^.]+") + "$", "i").test(b.host)) { e.giltNicht.push(r.muster); continue; }
    const muster = voll ? voll[2] : r.muster;
    const pfad = muster === "/*" ? "/" : muster.includes("*") ? null : muster;
    if (!pfad) { e.nichtGemessen.push(`_headers ${r.muster}: Muster mit * mitten im Pfad`); continue; }
    const a = await holen(new URL(pfad, b).href);
    if (a.fehler) { e.nichtGemessen.push(`_headers ${r.muster}: ${a.fehler}`); continue; }
    for (const [k, v] of r.kopf) if ((a.kopf.get(k) || "") !== v) e.kopf.push(`${r.muster} ${k}: live „${a.kopf.get(k) ?? "fehlt"}“, gebaut „${v}“`);
  }
  return e;
}

export function urteil(e) { return e.nichtGemessen.length ? 1 : (e.anders.length || e.neu.length || e.fehltImBau.length || e.kopf.length) ? 3 : 0; }

function bericht(e, basis) {
  const z = (t, l) => l.length && console.log(`${t} (${l.length}):\n` + l.slice(0, 40).map((x) => "   " + x).join("\n") + (l.length > 40 ? `\n   … und ${l.length - 40} weitere` : ""));
  console.log(`cf-vergleich gegen ${basis}: ${e.gleich.length} gleich · ${e.anders.length} anders · ${e.neu.length} neu · ${e.fehltImBau.length} liegt live, fehlt im Bau · ${e.kopf.length} Kopfzeilen · ${e.nichtGemessen.length} nicht gemessen`);
  z("🔴 nicht gemessen", e.nichtGemessen); z("_headers-Regel gilt für diesen Host nicht", e.giltNicht); z("anders", e.anders); z("neu (live 404)", e.neu); z("liegt live, fehlt im Bau (Löschung)", e.fehltImBau); z("Kopfzeile weicht ab", e.kopf);
  const u = urteil(e);
  console.log(u === 0 ? "✓ byte-gleich: ein Deploy änderte nur den Stempel" : u === 3 ? "◆ Abweichungen, alles gemessen" : "✗ nicht vollständig gemessen (nie grün)");
  return u;
}

async function selbsttest() {
  const t = mkdtempSync(join(tmpdir(), "cf-vergleich-")); const live = join(t, "live"), bau = join(t, "cf-aus");
  const leg = (wurzel, d, inhalt) => { mkdirSync(dirname(join(wurzel, d)), { recursive: true }); writeFileSync(join(wurzel, d), inhalt); };
  const kopf = "/*\n  X-Frame-Options: DENY\nhttps://:projekt.pages.dev/*\n  X-Robots-Tag: noindex\n";
  for (const w of [live, bau]) { leg(w, "index.html", '<a href="/alt/">alt</a><img src="/a.png">'); leg(w, "a.png", "PNG"); leg(w, "sitemap.xml", "<loc>http://H/</loc>"); }
  leg(bau, "_headers", kopf);
  let fehlerModus = false, xfo = "DENY";
  const srv = createServer((q, s) => {
    if (fehlerModus && q.url === "/a.png") return s.destroy();
    if (q.headers["user-agent"] !== UA) { s.writeHead(403); return s.end("ohne UA"); }
    let p = resolve(live, "." + decodeURIComponent(q.url.split("?")[0])); if (q.url.endsWith("/")) p = join(p, "index.html"); else if (!/\.[a-z0-9]+$/i.test(p)) p += ".html"; // wie Cloudflare Pages: /x aus x.html
    if (!p.startsWith(live + sep)) { s.writeHead(403); return s.end(); }
    try { const b = readFileSync(p); s.writeHead(200, { "X-Frame-Options": xfo }); s.end(b.toString().replace("http://H", basis)); }
    catch { s.writeHead(404); s.end("weg"); }
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const basis = `http://127.0.0.1:${srv.address().port}`;
  leg(live, "sitemap.xml", `<loc>${basis}/</loc>`); leg(bau, "sitemap.xml", `<loc>${basis}/</loc>`);
  const f = []; const fall = async (titel, soll, pruef = () => true) => { const e = await vergleiche(bau, basis); const u = urteil(e); (u === soll && pruef(e)) ? console.log("🟢 " + titel) : (f.push(titel), console.log(`🔴 ${titel} (Urteil ${u}, soll ${soll}) ${JSON.stringify(e)}`)); };
  await fall("gleich → byte-gleich (0), Host-Regel für pages.dev gilt hier nicht", 0, (e) => e.gleich.length === 3 && e.giltNicht.length === 1);
  leg(bau, "a.png", "PNG2"); await fall("geänderte Datei → anders (3)", 3, (e) => e.anders.includes("a.png")); leg(bau, "a.png", "PNG");
  leg(bau, "neu.txt", "x"); await fall("neue Datei → neu (3)", 3, (e) => e.neu.includes("neu.txt")); rmSync(join(bau, "neu.txt"));
  leg(live, "alt/index.html", "alt"); await fall("live verwiesen, im Bau gelöscht → fehlt im Bau (3)", 3, (e) => e.fehltImBau.includes("/alt/")); rmSync(join(live, "alt"), { recursive: true });
  leg(live, "seite.html", "S"); leg(bau, "seite.html", "S"); for (const w of [live, bau]) leg(w, "sitemap.xml", `<loc>${basis}/</loc><loc>${basis}/seite</loc>`);
  await fall("Sitemap nennt /seite, Bau hat seite.html → keine Löschung (0)", 0, (e) => !e.fehltImBau.length);
  leg(live, "weg.html", "W"); leg(live, "sitemap.xml", `<loc>${basis}/</loc><loc>${basis}/seite</loc><loc>${basis}/weg.html</loc>`);
  await fall("Sitemap nennt weg.html, Bau hat sie nicht → fehlt im Bau (3)", 3, (e) => e.fehltImBau.includes("/weg.html"));
  for (const x of ["seite.html", "weg.html"]) rmSync(join(live, x)); rmSync(join(bau, "seite.html")); for (const w of [live, bau]) leg(w, "sitemap.xml", `<loc>${basis}/</loc>`);
  xfo = "SAMEORIGIN"; await fall("Kopfzeile aus _headers weicht live ab (3)", 3, (e) => e.kopf.length === 1); xfo = "DENY";
  fehlerModus = true; await fall("Abbruch beim Abruf → nicht gemessen (1, nie grün)", 1, (e) => e.nichtGemessen.some((x) => x.startsWith("a.png"))); fehlerModus = false;
  srv.close(); rmSync(t, { recursive: true, force: true });
  console.log(f.length ? `❌ cf-vergleich: ${f.length} Fall/Fälle falsch` : "✅ cf-vergleich: Selbsttest grün (8 Fälle)");
  return f.length ? 1 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const a = process.argv.slice(2);
  if (a.includes("--selbsttest")) process.exit(await selbsttest());
  const ordner = a.find((x) => !x.startsWith("--") && a[a.indexOf(x) - 1] !== "--basis");
  const i = a.indexOf("--basis"); const basis = i >= 0 ? a[i + 1] : "https://vegetarianhulk.de";
  if (!ordner) { console.error("Aufruf: node scripts/cf-vergleich.mjs <bündel-ordner> [--basis <url>]"); process.exit(2); }
  process.exit(bericht(await vergleiche(resolve(ordner), basis), basis));
}

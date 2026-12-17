#!/usr/bin/env node
/**
 * Vision Board 2027: der ganze Weg Ende zu Ende, wie ein Mensch ihn geht (Sebi 10.12.2026: „alles perfekt autonom …
 * voll alle optionen getestet“). Läuft in premium-check.sh bei jeder Auslieferung.
 *
 *   node scripts/vision-board-e2e.mjs [--aus=<ordner>] [--nur=chromium]     Exit 1 bei Rot
 *   [--welt=huette|nebel|buch] [--teil=weg|board]   ein Ausschnitt je Lauf (Gesamt = alle Ausschnitte grün auf demselben Commit)
 *
 * Profile: Chromium 1440 (DE + EN + Randfälle + Tastatur + reduced-motion + Sperrbild-Ecken),
 *          WebKit iPhone SE (DE), WebKit iPhone 15 Pro (EN), Firefox 1280 (DE).
 * Weg je Profil: Start → Welt → Beispiel → leeren (mit Rückfrage) → 6 Bereiche mit WOOP über die echte Oberfläche
 *   (Hütte 2, Nebel 2, Buch 2) → eigenes Foto je Bereich, tauschen, herausnehmen, wieder rein → Welt wechseln
 *   (nichts verloren) → neu laden (steht noch) → Sperrbild je Welt (1179×2556) → Link teilen → in frischem Profil
 *   öffnen (nur ansehen, alles da) → falscher Schlüssel → löschen → danach weg.
 * Der echte Worker (workers/vh-board/worker.js) läuft im Test hinter einer Route, sein Speicher ist eine Map.
 * Jede Seite wird gefilmt (Video je Profil), jeder rote Schritt bekommt ein Bild. Testserver nur auf 127.0.0.1.
 * Geführter Weg je Profil und Welt: Start (Türen über dem Falz) → Tür → 6 Bereiche (Zurück, Neuladen, Foto) → Bucket List →
 *   Angekommen (Sperrbild 1179×2556) → Tür sagt „dein Board“ → Board mit allem → Abhaken übersteht Neuladen; dazu Weg-Randfälle.
 * Nicht geprüft (steht am Ende): Rückblick im Dezember (Plan Schritt 7, noch nicht gebaut), echtes iPhone.
 */
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';

const PW = '/opt/homebrew/lib/node_modules/playwright/index.mjs';
const { chromium, webkit, firefox, devices } = await import(PW);
const WURZEL = resolve(import.meta.dirname, '..');
const arg = (n, d) => (process.argv.find((a) => a.startsWith(`--${n}=`)) || '').split('=')[1] || d;
const AUS = resolve(arg('aus', join(tmpdir(), 'vision-board-e2e'))); mkdirSync(AUS, { recursive: true });
const NUR = arg('nur', '');
const WELT = arg('welt', ''), TEIL = arg('teil', '');   // je Welt bzw. Teil ein eigener Lauf, damit die schwere Reihe zwischendurch frei wird
const worker = (await import(pathToFileURL(join(WURZEL, 'workers/vh-board/worker.js')).href)).default;

/* ---------- Server (nur lokal, nur im Baum) ---------- */
const TYPEN = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.webp': 'image/webp',
  '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.json': 'application/json' };
const server = await new Promise((fertig) => {
  const s = createServer(async (anf, ant) => {
    let pfad = resolve(WURZEL, '.' + decodeURIComponent(anf.url.split(/[?#]/)[0]));
    if (pfad !== WURZEL && !pfad.startsWith(WURZEL + sep)) { ant.writeHead(403); return ant.end(); }
    if (anf.url.split('?')[0].endsWith('/')) pfad = join(pfad, 'index.html');
    try { const t = await readFile(pfad); ant.writeHead(200, { 'Content-Type': TYPEN[extname(pfad)] || 'application/octet-stream' }); ant.end(t); }
    catch { ant.writeHead(404); ant.end('weg'); }
  });
  s.listen(0, '127.0.0.1'); s.on('listening', () => fertig(s));
});
const BASIS = `http://127.0.0.1:${server.address().port}`;

/* ---------- Worker mit Map-Speicher ---------- */
const speicher = new Map(); let posts = 0, netzWeg = false, tsWeg = false, letzteProbe = null, letzteGroesse = 0;
const env = { OFFEN: '1', ERLAUBTE_HERKUNFT: BASIS, TURNSTILE_SECRET: 'e2e-geheim', BOARDS: {
  async get(k, art) { const v = speicher.get(k); return v === undefined ? null : art === 'json' ? JSON.parse(v) : v; },
  async put(k, v) { speicher.set(k, v); }, async delete(k) { speicher.delete(k); } } };
// Turnstile ohne Netz: Siteverify im Node-Prozess nachgestellt (nur die Probe „e2e-gut“ für vb-teilen auf 127.0.0.1 besteht),
// im Browser ein Ersatz für api.js, der unter derselben Adresse lädt (so greift die echte CSP der Seite)
const echtesFetch = globalThis.fetch;
globalThis.fetch = async (url, o) => {
  if (String(url) !== 'https://challenges.cloudflare.com/turnstile/v0/siteverify') return echtesFetch(url, o);
  const f = new URLSearchParams(o.body), ok = f.get('secret') === 'e2e-geheim' && f.get('response') === 'e2e-gut';
  return new Response(JSON.stringify({ success: ok, action: 'vb-teilen', hostname: '127.0.0.1' }));
};
const TS_ERSATZ = "window.turnstile={render:function(el,o){if(o.sitekey!=='0x4AAAAAAGpJdwIvvxFbbgx-'||o.action!=='vb-teilen')throw new Error('falsch');setTimeout(function(){o.callback('e2e-gut')},60);return 'w1'},remove:function(){}};";
// Filme nur bei Rot (cc 16.12.: Platte knapp) plus je Welt ein Beweisfilm (Profil BEWEIS): grüne Kontexte verlieren ihren Film beim Schließen
const FILM = { width: 360, height: 640 }, BEWEIS = 'webkit-iphone-se-de', filmeAufraeumen = [];
let behaltenWeil = '';
function filmRegel(ctx) { const rotVorher = rot.length, pages = [], weil = behaltenWeil; ctx.on('page', (q) => pages.push(q));
  ctx.on('close', () => { if (rot.length > rotVorher || (weil && profil === BEWEIS)) return;
    for (const q of pages) { const v = q.video(); if (v) filmeAufraeumen.push(v); } }); }
async function verdrahten(ctx) {
  filmRegel(ctx);
  await ctx.route('https://challenges.cloudflare.com/turnstile/v0/api.js*', (route) => tsWeg ? route.abort('blockedbyclient') : route.fulfill({ status: 200, contentType: 'text/javascript', body: TS_ERSATZ }));
  await ctx.route('https://board.vegetarianhulk.de/**', async (route) => {
    if (netzWeg) return route.abort('internetdisconnected');
    const r = route.request(); if (r.method() === 'POST') { posts++; letzteProbe = (await r.allHeaders())['x-turnstile'] || null; letzteGroesse = (r.postData() || '').length; }
    if (r.url().includes('#')) throw new Error('Schlüssel ging an den Server');
    const res = await worker.fetch(new Request(r.url(), { method: r.method(), headers: { ...(await r.allHeaders()), 'CF-Connecting-IP': '127.0.0.' + (posts % 200) },
      body: ['GET', 'HEAD', 'OPTIONS'].includes(r.method()) ? undefined : r.postData() }), env);
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() });
  });
}
const boards = () => [...speicher.keys()].filter((k) => k.startsWith('b:'));

/* ---------- Buchführung ---------- */
let schritte = 0; const rot = []; let profil = '';
async function pruefe(seite, name, ok, detail = '') {
  schritte++;
  console.log(`${ok ? '🟢' : '🔴'} [${profil}] ${name}${ok ? '' : ' · ' + String(detail).slice(0, 220)}`);
  if (!ok) { rot.push(`[${profil}] ${name}`); if (seite) await seite.screenshot({ path: join(AUS, `rot-${schritte}.png`) }).catch(() => {}); }
}
async function schritt(seite, name, fn) {      // ein Schritt, der werfen darf: Wurf = rot mit Bild, der Weg geht weiter
  try { const ok = await fn(); await pruefe(seite, name, ok !== false, ok === false ? 'Bedingung falsch' : ''); return ok; }
  catch (e) { const z = e.message.split('\n'); await pruefe(seite, name, false, [z[0], ...z.filter((l) => /intercept|stable|visible|enabled|detached/.test(l)).slice(-2)].join(' ⟶ ')); return false; }
}

/* ---------- Bilder als Dateien (im Browser gemalt, damit kein Paket nötig ist) ---------- */
const maler = await chromium.launch();
async function malen(w, h, farbe, typ = 'image/png') {
  const p = await maler.newPage();
  const url = await p.evaluate(({ w, h, farbe, typ }) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
    if (farbe) { x.fillStyle = farbe; x.fillRect(0, 0, w, h); } else { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#2b5876'); g.addColorStop(1, '#e8c97a'); x.fillStyle = g; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) { x.fillStyle = `hsl(${i * 9},60%,50%)`; x.fillRect((i * 97) % w, (i * 53) % h, w / 9, h / 9); } }
    return c.toDataURL(typ, .9); }, { w, h, farbe, typ });
  await p.close(); return Buffer.from(url.split(',')[1], 'base64');
}
const BILD = {
  quer: { name: 'quer.jpg', mimeType: 'image/jpeg', buffer: await malen(3000, 2000, null, 'image/jpeg') },
  hoch: { name: 'hoch.jpg', mimeType: 'image/jpeg', buffer: await malen(2000, 3000, null, 'image/jpeg') },
  riesig: { name: 'riesig.png', mimeType: 'image/png', buffer: await malen(6000, 4000) },
  magenta: { name: 'magenta.png', mimeType: 'image/png', buffer: await malen(900, 900, '#ff00ff') },
  kaputt: { name: 'kaputt.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('kein bild') }
};
await maler.close();

/* ---------- Bausteine der Oberfläche ---------- */
const IDS = ['berg', 'arbeit', 'menschen', 'glaube', 'orte', 'gefuehl'];
const WOOP = (id, en) => en
  ? { wunsch: `Wish ${id}: walk a ridge I have never walked`, hindernis: `Obstacle ${id}: I put it off`, plan: `If ${id} comes up, then I book it the same day` }
  : { wunsch: `Wunsch ${id}: einen Grat gehen, den ich nicht kenne`, hindernis: `Hindernis ${id}: ich schiebe es auf`, plan: `Wenn ${id} ansteht, dann buche ich am selben Tag` };
const wartenVB = (p) => p.waitForFunction(() => window.VB && document.readyState === 'complete', null, { timeout: 15000 });
// Das Bild, das die Seite für einen Bereich wirklich zeigt (img src oder Hintergrund); die Welten markieren es mit data-vb-bild
const groesse = (p, id) => p.evaluate((id) => new Promise((ja) => {
  const e = [...document.querySelectorAll('[data-vb-bild]')].find((x) => new RegExp('/bild/' + id + '\\.webp$').test(x.dataset.vbBild));
  const u = !e ? '' : e.tagName === 'IMG' ? e.getAttribute('src') : e.style.backgroundImage.slice(5, -2);
  if (!/^(blob|data):/.test(u)) return ja('kein eigenes Foto: ' + u.slice(0, 60));
  const i = new Image(); i.onload = () => ja(i.naturalWidth + 'x' + i.naturalHeight); i.onerror = () => ja('lädt nicht'); i.src = u; }), id);
// Warten wie ein Mensch: Fotos kommen nach dem Seitenwechsel asynchron aus IndexedDB (WebKit langsamer)
const bis = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 8000 }).then(() => true, () => false);
// Jedes Bedienelement muss sich so scrollen lassen, dass es oben liegt: in die Mitte holen, dann nachsehen, was dort obenauf ist
// (10.12.: auf dem iPhone SE lag „Weiterblättern“ unter der festen Welten-Leiste und ließ sich nicht antippen)
const verdeckt = (p) => p.evaluate(async () => {
  const weg = [];
  for (const e of document.querySelectorAll('main button, main a, main textarea, main input:not([type=file]), main label, body > button')) {
    if (e.closest('#vb-welten') || e.closest('[inert]') || e.closest('[hidden]') || e.closest('[aria-hidden="true"]')) continue;
    let r = e.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') continue;
    e.scrollIntoView({ block: 'center', inline: 'center' }); await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    r = e.getBoundingClientRect(); const oben = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (oben && !e.contains(oben) && !oben.contains(e) && oben.closest('#vb-welten, .vb-dlg, .vb-band')) weg.push((e.id || e.className || e.tagName) + ' „' + (e.textContent || e.placeholder || '').trim().slice(0, 18) + '“ unter ' + (oben.closest('#vb-welten') ? 'Leiste' : 'Hinweis'));
  }
  window.scrollTo(0, 0); return weg; });
const fotoDa = (p, id) => p.waitForFunction((id) => VB.bereich(id).eigenesFoto, id, { timeout: 15000 });

async function weltWechseln(p, ziel) {
  await p.locator(`#vb-welten a[href^="${ziel}.html"]`).click();
  await p.waitForURL(new RegExp(`/${ziel}\\.html`)); await wartenVB(p);
}
async function felderFuellen(p, vorsilbe, werte) {
  for (const f of ['wunsch', 'hindernis', 'plan']) await p.locator(`#${vorsilbe}-${f}`).fill(werte[f]);
}
async function foto(p, wurzel, datei) { await p.locator(`${wurzel} input[type=file]`).setInputFiles(datei); }

async function huetteBereich(p, id, en, bilder) {
  await p.locator(`.abzug[data-id="${id}"]`).click();
  await p.waitForFunction(() => document.getElementById('karte').classList.contains('an'));
  await felderFuellen(p, 'f', WOOP(id, en));
  for (const d of bilder) { await foto(p, '#k-foto', d); await fotoDa(p, id); }
  await p.locator('#k-zu').click(); await p.waitForFunction(() => !document.getElementById('karte').classList.contains('an'));
}
async function nebelBereich(p, id, en, bilder) {
  await p.locator(`.kachel[data-id="${id}"]`).click();
  await p.waitForFunction(() => document.getElementById('ansicht').classList.contains('an'));
  await felderFuellen(p, 'b', WOOP(id, en));
  for (const d of bilder) { await foto(p, '#a-foto-feld', d); await fotoDa(p, id); }
  await p.locator('#a-zu').click(); await p.waitForFunction(() => !document.getElementById('ansicht').classList.contains('an'));
}
async function buchBereich(p, id, en, bilder) {
  const n = IDS.indexOf(id) + 1;
  if (!(await p.evaluate(() => document.getElementById('buch').classList.contains('offen')))) { await p.locator('#auf').click(); await p.waitForFunction(() => document.getElementById('buch').classList.contains('offen')); await p.waitForTimeout(1400); }
  for (let i = 0; i < 8 && !(await p.locator(`#rechts form.eintrag[data-id="${id}"]`).count()); i++) {
    const hier = await p.evaluate(() => { const f = document.querySelector('#rechts form.eintrag'); return f ? f.dataset.id : null; });
    const pos = hier ? IDS.indexOf(hier) + 1 : 0;
    // Breit blättert eine Seite (.blatt), schmal blendet sie über: gewartet wird, bis die neue Seite wirklich steht
    await p.locator(pos < n ? '#weiter' : '#zurueck').click();
    await p.waitForFunction((vor) => { const f = document.querySelector('#rechts form.eintrag'); return !document.querySelector('#buch .blatt') && (f ? f.dataset.id : null) !== vor && !document.getAnimations().some((a) => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.id === 'buch'); }, hier);
  }
  await felderFuellen(p, 'c', WOOP(id, en));
  for (const d of bilder) { await foto(p, '#rechts', d); await fotoDa(p, id); }
}

async function sperrbildLaden(p, welt) {
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.locator('.vb-sperr:not(.vb-teilen):not(.vb-liste)').click()]);
  const b = readFileSync(await dl.path());
  return { name: dl.suggestedFilename(), png: b.subarray(1, 4).toString() === 'PNG', w: b.readUInt32BE(16), h: b.readUInt32BE(20), welt };
}

/* ---------- der ganze Weg in einem Profil ---------- */
async function ganzerWeg(engine, opts, en) {
  const pfad = en ? '/en/vision-board/' : '/vision-board/';
  const b = await engine.launch(); const fehler = [];
  const ctx = await b.newContext({ ...opts, acceptDownloads: true, recordVideo: { size: FILM, dir: join(AUS, 'film-' + profil) } }); await verdrahten(ctx);
  const p = await ctx.newPage(); p.on('pageerror', (e) => fehler.push(e.message));

  await schritt(p, 'Start: Überschrift und drei Türen in den Weg', async () => { await p.goto(BASIS + pfad); await p.waitForLoadState('load');
    return (await p.locator('h1').isVisible()) && (await p.locator('.zimmer').count()) === 3; });
  await schritt(p, 'Board „Hütte“ direkt öffnen', async () => { await p.goto(BASIS + pfad + 'huette.html'); await wartenVB(p); return true; });
  await schritt(p, 'Beispiel laden, in der Sprache der Seite', async () => { await p.locator('#beispiel').click();
    return p.evaluate((en) => VB.istBeispiel() && (en ? /^Walk/ : /^Im August/).test(VB.bereich('berg').wunsch), en); });
  await schritt(p, 'Eigenes Board beginnen: leer', async () => { await p.locator('#leeren').click();
    return p.evaluate(() => VB.fortschritt() === 0 && VB.bereiche().every((x) => !x.wunsch) && VB.liste().length === 0); });

  await schritt(p, 'Hütte: Berg mit WOOP + Foto quer, tauschen gegen hoch', () => huetteBereich(p, 'berg', en, [BILD.quer, BILD.hoch]));
  await schritt(p, 'Foto hochkant bleibt hochkant (1067×1600)', async () => { const g = await groesse(p, 'berg'); if (g !== '1067x1600') throw new Error(g); });
  await schritt(p, 'Foto herausnehmen: Bildwelt zurück, dann wieder rein', async () => {
    await p.locator('.abzug[data-id="berg"]').click(); await p.waitForFunction(() => document.getElementById('karte').classList.contains('an'));
    await p.locator('#k-foto .vb-foto-weg').click(); await p.waitForFunction(() => !VB.bereich('berg').eigenesFoto);
    const welt = await p.evaluate(() => /\/bild\/berg\.webp$/.test(VB.bereich('berg').bild));
    await foto(p, '#k-foto', BILD.quer); await fotoDa(p, 'berg');
    await p.locator('#k-zu').click(); await p.waitForFunction(() => !document.getElementById('karte').classList.contains('an')); return welt; });
  await schritt(p, 'Hütte: Arbeit mit WOOP + Foto', () => huetteBereich(p, 'arbeit', en, [BILD.quer]));
  await schritt(p, 'Welt wechseln: Nebel, nichts verloren', async () => { await weltWechseln(p, 'nebel');
    return bis(p, () => VB.voll(VB.bereich('berg')) && VB.voll(VB.bereich('arbeit')) && VB.bereich('berg').eigenesFoto && VB.bereich('arbeit').eigenesFoto); });
  for (const id of ['menschen', 'glaube']) await schritt(p, `Nebel: ${id} mit WOOP + Foto`, () => nebelBereich(p, id, en, [BILD.quer]));
  await schritt(p, 'Welt wechseln: Buch', () => weltWechseln(p, 'buch'));
  for (const id of ['orte', 'gefuehl']) await schritt(p, `Buch: ${id} mit WOOP + Foto`, () => buchBereich(p, id, en, [BILD.hoch]));
  await p.waitForTimeout(700);

  // Bucket List über die echte Oberfläche: öffnen, zwei Einträge, einen abhaken (Stempel mit heutigem Tag), schließen
  const LISTE = en ? ['Sunrise on the Watzmann', 'Hut night in winter'] : ['Sonnenaufgang am Watzmann', 'Hüttennacht im Winter'];
  await schritt(p, 'Bucket List: öffnen, zwei Einträge, einen abhaken, Stempel mit Tag', async () => {
    await p.locator('.vb-liste').click(); await p.waitForSelector('#vb-liste[open]');
    for (const x of LISTE) { await p.locator('.vbl-neu input').fill(x); await p.locator('.vbl-dazu').click(); }
    await p.locator('#vb-liste li:nth-child(1) .vbl-haken').click();
    return bis(p, (l) => { const s = document.querySelector('#vb-liste li:nth-child(1) .vbl-stempel'); const v = VB.liste();
      return v.map((e) => e.t).join('|') === l && /^\d{4}-\d{2}-\d{2}$/.test(v[0].am) && !v[1].am && s && /2\d{3}/.test(s.textContent); }, LISTE.join('|')); });
  await schritt(p, 'Bucket List: Escape schließt, Fokus zurück auf den Knopf', async () => { await p.keyboard.press('Escape');
    return bis(p, () => !document.getElementById('vb-liste').open && document.activeElement.matches('.vb-liste')); });

  await schritt(p, 'Neu laden: Bucket List steht noch (Text und Haken)', async () => { await p.reload(); await wartenVB(p);
    return bis(p, (l) => VB.liste().map((e) => e.t).join('|') === l && !!VB.liste()[0].am, LISTE.join('|')); });
  await schritt(p, 'Neu laden: alle 6 Pläne und 6 eigene Fotos stehen noch', async () => { await p.reload(); await wartenVB(p);
    return bis(p, () => VB.fortschritt() === 6 && VB.bereiche().every((x) => x.eigenesFoto)); });
  for (const w of ['huette', 'nebel', 'buch']) {
    await schritt(p, `Welt ${w}: Inhalt und Fotos gleich`, async () => { if (!p.url().includes(w + '.html')) await weltWechseln(p, w);
      return bis(p, (soll) => VB.bereiche().map((x) => x.wunsch).join('|') === soll && VB.bereiche().every((x) => x.eigenesFoto), IDS.map((id) => WOOP(id, en).wunsch).join('|')); });
    await schritt(p, `Welt ${w}: am Seitenende liegt nichts unter der Leiste`, async () => {
      if (w === 'buch' && !(await p.evaluate(() => document.getElementById('buch').classList.contains('offen')))) { await p.locator('#auf').click(); await p.waitForTimeout(1500); }
      const v = await verdeckt(p); if (v.length) throw new Error(v.join(' | ')); });
    await schritt(p, `Sperrbild ${w}: PNG 1179×2556`, async () => { const s = await sperrbildLaden(p, w); return s.png && s.w === 1179 && s.h === 2556; });
    await schritt(p, `Welt ${w}: Bucket List da, gleicher Inhalt, in der Welt gestaltet`, async () => {
      await p.locator('.vb-liste').click(); await p.waitForSelector('#vb-liste[open]');
      const ok = await p.evaluate((w) => document.getElementById('vb-liste').classList.contains('vbl-' + w) && document.querySelectorAll('#vb-liste li .vbl-haken').length === 2, w);
      await p.keyboard.press('Escape'); return ok; });
  }

  // Link teilen → frisches Profil → falscher Schlüssel → löschen → weg
  const vorher = posts; let link = '';
  await schritt(p, 'Bot-Schutz lädt erst beim Teilen (vorher keine Anfrage an Cloudflare)', () => p.evaluate(() => !document.querySelector('script[src*="challenges.cloudflare.com"]') && !window.turnstile));
  await schritt(p, 'Link teilen: Link mit ID und Schlüssel hinter #', async () => { await p.locator('.vb-teilen').click();
    await p.waitForFunction(() => /#b=/.test(document.querySelector('.vb-dlg .adr').textContent), null, { timeout: 15000 });
    link = await p.evaluate(() => document.querySelector('.vb-dlg .adr').textContent);
    return /#b=[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/.test(link) && posts === vorher + 1; });
  await schritt(p, 'Neuer Link ging mit gelöster Bot-Probe raus', () => letzteProbe === 'e2e-gut');
  await schritt(p, 'Server sieht nur Geheimtext', () => { const roh = boards().map((k) => speicher.get(k)).join(''); return roh.length > 100 && !roh.includes('Hindernis') && !roh.includes('Obstacle'); });
  await schritt(p, 'Escape schließt den Dialog', async () => { await p.keyboard.press('Escape'); return p.evaluate(() => document.querySelector('.vb-dlg').hidden); });
  const gast = await b.newContext({ ...opts, recordVideo: { size: FILM, dir: join(AUS, 'film-' + profil + '-gast') } }); await verdrahten(gast);
  const g = await gast.newPage(); g.on('pageerror', (e) => fehler.push(e.message));
  await schritt(g, 'Frisches Profil öffnet den Link: nur ansehen, alles da', async () => { await g.goto(link); await g.waitForFunction(() => window.VB && VB.nurLesen(), null, { timeout: 15000 });
    return bis(g, (w) => VB.bereiche().map((x) => x.wunsch).join('|') === w && VB.bereiche().every((x) => x.eigenesFoto), IDS.map((id) => WOOP(id, en).wunsch).join('|')); });
  await schritt(g, 'Gast sieht die Bucket List, kann nichts abhaken oder dazuschreiben', async () => {
    await g.locator('.vb-liste').click(); await g.waitForSelector('#vb-liste[open]');
    return g.evaluate((l) => { VB.listeNeu('X'); VB.listeErlebt(1, true); const v = VB.liste();
      return v.map((e) => e.t).join('|') === l && !v[1].am && getComputedStyle(document.querySelector('.vbl-neu')).display === 'none'
        && [...document.querySelectorAll('.vbl-haken')].every((b) => b.disabled); }, LISTE.join('|')); });
  await g.keyboard.press('Escape');
  await schritt(g, 'Gast kann nichts ändern, Felder sind gesperrt', () => g.evaluate(() => { VB.setze('berg', 'wunsch', 'X'); return VB.bereich('berg').wunsch !== 'X'; }));
  const g2 = await (await b.newContext(opts)).newPage(); await verdrahten(g2.context());
  await schritt(g2, 'Falscher Schlüssel: Hinweis statt Inhalt', async () => { await g2.goto(link.replace(/\.[A-Za-z0-9_-]{43}$/, '.' + 'A'.repeat(43))); await g2.waitForTimeout(1500);
    return g2.evaluate(() => !!document.querySelector('.vb-band') && !VB.nurLesen() && VB.bereiche().every((x) => !/^(Wunsch|Wish) /.test(x.wunsch))); });
  await schritt(p, 'Link löschen (zweimal tippen)', async () => { await p.locator('.vb-teilen').click(); await p.locator('.vb-dlg .weg').click(); await p.locator('.vb-dlg .weg').click();
    await p.waitForFunction(() => document.querySelector('.vb-dlg').hidden); return boards().length === 0; });
  await schritt(g2, 'Gelöschter Link: Hinweis', async () => { await g2.goto('about:blank'); await g2.goto(link); await g2.waitForTimeout(1500); return g2.evaluate(() => !!document.querySelector('.vb-band') && !VB.nurLesen()); });

  await pruefe(p, 'keine Skriptfehler im ganzen Weg', fehler.length === 0, fehler.join(' | '));
  await ctx.close(); await gast.close(); await b.close();
}

/* ---------- Randfälle (Chromium) ---------- */
async function randfaelle() {
  const b = await chromium.launch(); const fehler = [];
  const neu = async (o = {}) => { const c = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, ...o }); await verdrahten(c); const p = await c.newPage(); p.on('pageerror', (e) => fehler.push(e.message)); return p; };
  let p = await neu();
  await p.goto(BASIS + '/vision-board/huette.html'); await wartenVB(p); await p.locator('#leeren').click();
  await schritt(p, 'Sehr langer Text: höchstens 280 Zeichen, nichts läuft über', async () => {
    await p.locator('.abzug[data-id="berg"]').click(); await p.waitForFunction(() => document.getElementById('karte').classList.contains('an'));
    await p.locator('#f-wunsch').fill('Gipfel '.repeat(400));
    const r = await p.evaluate(() => { const k = document.getElementById('karte').getBoundingClientRect(); return { n: VB.bereich('berg').wunsch.length, k: k.bottom <= innerHeight + 1 || getComputedStyle(document.getElementById('karte')).overflowY !== 'visible' }; });
    await p.locator('#k-zu').click(); return r.n <= 280 && r.n > 200; });
  await schritt(p, 'Emoji bleibt nach Neuladen gleich', async () => { await p.evaluate(() => VB.setze('arbeit', 'wunsch', '🏔️ Gipfel 🙏🏽 2027 ✨')); await p.reload(); await wartenVB(p);
    return p.evaluate(() => VB.bereich('arbeit').wunsch === '🏔️ Gipfel 🙏🏽 2027 ✨'); });
  await schritt(p, 'Sperrbild mit Emoji und langem Text: kein Absturz', async () => (await sperrbildLaden(p, 'huette')).w === 1179);
  await schritt(p, 'Riesiges Foto (6000×4000) wird 1600×1067', async () => {
    await p.locator('.abzug[data-id="menschen"]').click(); await p.waitForFunction(() => document.getElementById('karte').classList.contains('an'));
    await foto(p, '#k-foto', BILD.riesig); await fotoDa(p, 'menschen');
    const g = await groesse(p, 'menschen'); if (g !== '1600x1067') throw new Error(g); });
  await schritt(p, 'Kaputte Bilddatei: Hinweis, kein Absturz', async () => { await foto(p, '#k-foto', BILD.kaputt); await p.waitForTimeout(800);
    return p.evaluate(() => /lesen|read/.test(document.querySelector('#k-foto .vb-foto-meldung').textContent)); });
  await p.keyboard.press('Escape');
  await schritt(p, '„Eigenes Board beginnen“ fragt nach, bevor es eigenes ersetzt', async () => {
    await p.locator('#leeren').click(); const steht = await p.evaluate(() => VB.bereich('arbeit').wunsch.length > 0);
    await p.locator('#leeren').click(); const fotos = await p.evaluate(() => VB.bereiche().filter((b) => b.eigenesFoto).length);
    await p.reload(); await wartenVB(p); const nachLaden = await p.evaluate(() => VB.bereiche().filter((b) => b.eigenesFoto).length);
    if (fotos || nachLaden) throw new Error('Fotos nach Neubeginn: ' + fotos + '/' + nachLaden);
    return steht && (await p.evaluate(() => !VB.bereich('arbeit').wunsch)); });
  await schritt(p, '„Beispiel zeigen“ fragt ebenso nach', async () => { await p.evaluate(() => VB.setze('berg', 'wunsch', 'meins'));
    await p.locator('#beispiel').click(); const steht = await p.evaluate(() => VB.bereich('berg').wunsch === 'meins'); await p.locator('#beispiel').click();
    return steht && (await p.evaluate(() => VB.istBeispiel())); });

  // Netz weg beim Teilen, dann wieder da; Doppelklick legt nur ein Board an
  p = await neu(); await p.goto(BASIS + '/vision-board/nebel.html'); await wartenVB(p); await p.evaluate(() => VB.setze('berg', 'wunsch', 'Netz'));
  await schritt(p, 'Netz weg beim Teilen: freundlicher Hinweis', async () => { netzWeg = true; await p.locator('.vb-teilen').click(); await p.waitForTimeout(1500); netzWeg = false;
    return p.evaluate(() => /geklappt|work/.test(document.querySelector('.vb-dlg .adr').textContent)); });
  await schritt(p, 'Netz wieder da: Teilen klappt', async () => { await p.keyboard.press('Escape'); await p.locator('.vb-teilen').click();
    await p.waitForFunction(() => /#b=/.test(document.querySelector('.vb-dlg .adr').textContent), null, { timeout: 15000 }); return true; });
  // Inhaltsblocker hält den Bot-Schutz auf: verständlicher Hinweis, kein Board; danach klappt es
  p = await neu(); await p.goto(BASIS + '/vision-board/buch.html'); await wartenVB(p); await p.evaluate(() => VB.setze('berg', 'wunsch', 'Blocker'));
  await schritt(p, 'Bot-Schutz blockiert: Hinweis auf Inhaltsblocker, kein Board', async () => { const v = posts; tsWeg = true; await p.locator('.vb-teilen').click();
    const da = await bis(p, () => /challenges\.cloudflare\.com/.test(document.querySelector('.vb-dlg .adr').textContent)); tsWeg = false; return da && posts === v; });
  await schritt(p, 'Bot-Schutz wieder da: Teilen klappt', async () => { await p.keyboard.press('Escape'); await p.locator('.vb-teilen').click();
    return bis(p, () => /#b=/.test(document.querySelector('.vb-dlg .adr').textContent)); });
  p = await neu(); await p.goto(BASIS + '/vision-board/huette.html'); await wartenVB(p); await p.evaluate(() => VB.setze('berg', 'wunsch', 'doppelt'));
  await schritt(p, 'Doppelklick auf Teilen: genau ein Board', async () => { const v = posts; await p.locator('.vb-teilen').dblclick();
    await p.waitForFunction(() => /#b=/.test(document.querySelector('.vb-dlg .adr').textContent), null, { timeout: 15000 }); await p.waitForTimeout(600); return posts === v + 1; });

  // Schlimmster Fall fürs Teilen: 6 Fotos aus reinem Rauschen (JPEG kann das kaum verkleinern) plus volle Textfelder
  p = await neu(); await p.goto(BASIS + '/vision-board/huette.html'); await wartenVB(p);
  await schritt(p, '6 Rausch-Fotos + volle Texte: jedes Foto im Link ≤ 220 KB', async () => {
    const r = await p.evaluate(async () => {
      const ids = [...document.querySelectorAll('.abzug')].map((e) => e.dataset.id);
      for (const id of ids) {
        const c = document.createElement('canvas'); c.width = 1600; c.height = 1600; const x = c.getContext('2d'), d = x.createImageData(1600, 1600);
        for (let i = 0; i < d.data.length; i += 65536) crypto.getRandomValues(d.data.subarray(i, Math.min(i + 65536, d.data.length)));
        for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255; x.putImageData(d, 0, 0);
        const blob = await new Promise((ok) => c.toBlob(ok, 'image/png')); await VB.fotoSetzen(id, new File([blob], id + '.png', { type: 'image/png' }));
        for (const f of ['wunsch', 'hindernis', 'plan']) VB.setze(id, f, 'ä'.repeat(400));
      }
      const l = await VB.fuerLink(); return { n: Object.keys(l.fotos).length, groesst: Math.max(...Object.values(l.fotos).map((u) => u.length)), ids: ids.length };
    });
    if (r.n !== r.ids || r.groesst > 220 * 1024) throw new Error(JSON.stringify(r)); });
  await schritt(p, '6 Rausch-Fotos: Teilen klappt, Nutzlast unter 2 MB (Grenze des Servers)', async () => { await p.locator('.vb-teilen').click();
    const ok = await bis(p, () => /#b=/.test(document.querySelector('.vb-dlg .adr').textContent)); if (!ok || letzteGroesse > 2 * 1024 * 1024 || letzteGroesse < 900000) throw new Error('ok=' + ok + ' groesse=' + letzteGroesse); });

  // Angriff über den Inhalt eines geteilten Boards: Text mit Skript, fremde Bildadresse
  p = await neu(); await p.goto(BASIS + '/vision-board/huette.html'); await wartenVB(p);
  const BOESE = '<img src=x onerror="window.__xss=1">"><script>window.__xss=2</script>';
  await p.evaluate((t) => { VB.setze('berg', 'wunsch', t); VB.setze('berg', 'plan', t); }, BOESE);
  await p.locator('.vb-teilen').click(); await p.waitForFunction(() => /#b=/.test(document.querySelector('.vb-dlg .adr').textContent), null, { timeout: 15000 });
  const boeseLink = await p.evaluate(() => document.querySelector('.vb-dlg .adr').textContent);
  for (const w of ['huette', 'nebel', 'buch']) {
    const g = await neu(); await g.goto(boeseLink.replace('huette.html', w + '.html')); await g.waitForFunction(() => window.VB && VB.nurLesen(), null, { timeout: 15000 });
    if (w === 'huette') { await g.locator('.abzug[data-id="berg"]').click(); await g.waitForTimeout(1200); }
    if (w === 'nebel') { await g.locator('.kachel[data-id="berg"]').click(); await g.waitForTimeout(900); }
    if (w === 'buch') { await g.locator('#auf').click(); await g.waitForTimeout(1500); await g.locator('#weiter').click(); await g.waitForTimeout(1400); }
    await schritt(g, `XSS über geteilten Text in ${w}: nichts läuft, Text steht als Text da`, () => g.evaluate((t) => window.__xss === undefined && !document.querySelector('img[src="x"]') && VB.bereich('berg').wunsch === t, BOESE));
  }
  const fremd = await neu(); await fremd.goto(BASIS + '/vision-board/nebel.html'); await wartenVB(fremd);
  await schritt(fremd, 'Fremde Bild- und Skriptadressen im Link werden nie geladen (nur eigene Bilder oder data:image/jpeg)', () => fremd.evaluate(() => {
    const b = VB.bereiche().map((x) => ({ id: x.id, wunsch: 'a', hindernis: '', plan: '', bild: 'https://boese.example/x.jpg' }));
    VB.ansicht({ version: 2, bereiche: b, fotos: { berg: 'javascript:alert(1)', arbeit: 'https://boese.example/y.jpg', menschen: 'data:image/svg+xml;base64,PHN2Zz4=' } });
    return VB.bereiche().every((x) => !/boese|javascript|svg/.test(x.bild)); }));

  // Bucket List: Grenzen, Angriff über den Text, alter Speicherstand, Sperrbild-Freiflächen
  p = await neu(); await p.goto(BASIS + '/vision-board/nebel.html'); await wartenVB(p); await p.evaluate(() => VB.leeren && VB.leeren());
  await schritt(p, 'Bucket List: höchstens 24 Einträge, je 120 Zeichen, Hinweis beim 25.', async () => {
    await p.evaluate(() => { for (let i = 0; i < 24; i++) VB.listeNeu('Eintrag ' + i + ' ' + 'x'.repeat(200)); });
    await p.locator('.vb-liste').click(); await p.waitForSelector('#vb-liste[open]');
    await p.locator('.vbl-neu input').fill('zu viel'); await p.locator('.vbl-dazu').click();
    const r = await p.evaluate(() => ({ n: VB.liste().length, lang: Math.max(...VB.liste().map((e) => e.t.length)), m: document.querySelector('.vbl-meldung').textContent }));
    await p.keyboard.press('Escape'); if (r.n !== 24 || r.lang > 120 || !/24/.test(r.m)) throw new Error(JSON.stringify(r)); });
  await schritt(p, 'Bucket List: Skript im Eintrag läuft nicht, steht als Text da', async () => {
    await p.evaluate((t) => { while (VB.liste().length) VB.listeWeg(0); VB.listeNeu(t); }, BOESE);
    await p.locator('.vb-liste').click(); await p.waitForSelector('#vb-liste[open]'); await p.waitForTimeout(300);
    const ok = await p.evaluate((t) => window.__xss === undefined && !document.querySelector('#vb-liste img') && document.querySelector('.vbl-text').value === t.slice(0, 120), BOESE);
    await p.keyboard.press('Escape'); return ok; });
  await schritt(p, 'Bucket List: Speicherstand ohne Liste (vor dem Update) lädt, Liste leer, nichts verloren', async () => {
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('vb2027')); delete s.liste; s.beispiel = false; s.bereiche[0].wunsch = 'alt-stand'; localStorage.setItem('vb2027', JSON.stringify(s)); });
    await p.reload(); await wartenVB(p); return p.evaluate(() => VB.bereich('berg').wunsch === 'alt-stand' && Array.isArray(VB.liste()) && VB.liste().length === 0); });
  await schritt(p, 'Bucket List aufs Sperrbild: Uhr und untere Ecken bleiben gleich, die Liste ist sichtbar', async () => {
    const z = await p.evaluate(async () => {
      const lesen = async () => { const bm = await createImageBitmap(await VB.sperrbild('nebel')); const c = new OffscreenCanvas(bm.width, bm.height); const x = c.getContext('2d'); x.drawImage(bm, 0, 0); return x.getImageData(0, 0, bm.width, bm.height).data; };
      const ohne = await lesen(); ['Gipfel', 'Hütte', 'See', 'Vater'].forEach((t) => VB.listeNeu(t)); const mit = await lesen(); const W = 1179; const n = { uhr: 0, ecken: 0, sonst: 0 };
      for (let y = 0; y < 2556; y += 3) for (let xx = 0; xx < W; xx += 3) { const i = (y * W + xx) * 4; if (Math.abs(ohne[i] - mit[i]) + Math.abs(ohne[i + 1] - mit[i + 1]) + Math.abs(ohne[i + 2] - mit[i + 2]) < 6) continue;
        if (y < 880) n.uhr++; else if (y > 2190 && (xx < 340 || xx > W - 340)) n.ecken++; else n.sonst++; }
      return n; });
    return z.uhr === 0 && z.ecken === 0 && z.sonst > 2000 ? true : Promise.reject(new Error(JSON.stringify(z))); });

  // Kein Speicher (privates Fenster, gesperrter Speicher)
  p = await neu();
  await p.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('aus', 'SecurityError'); } }); Object.defineProperty(window, 'indexedDB', { get() { return undefined; } }); });
  await schritt(p, 'Kein Speicher: Seite läuft, Text bleibt in der Sitzung, Foto mit Hinweis', async () => {
    await p.goto(BASIS + '/vision-board/huette.html'); await wartenVB(p); await p.locator('#leeren').click().catch(() => {});
    await p.locator('.abzug[data-id="berg"]').click(); await p.waitForFunction(() => document.getElementById('karte').classList.contains('an'));
    await p.locator('#f-wunsch').fill('ohne Speicher'); await foto(p, '#k-foto', BILD.quer); await fotoDa(p, 'berg'); await p.waitForTimeout(500);
    return p.evaluate(() => VB.bereich('berg').wunsch === 'ohne Speicher' && /schließt|close/.test(document.querySelector('#k-foto .vb-foto-meldung').textContent)); });

  // Alte Fassung legte Fotos als Blob ab, die neue als Bytes: alte Einträge müssen weiter erscheinen
  p = await neu(); await p.goto(BASIS + '/vision-board/huette.html'); await wartenVB(p);
  await schritt(p, 'Alter Foto-Eintrag (Blob) erscheint nach dem Update weiter', async () => {
    await p.evaluate(() => new Promise((ok, nein) => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; c.getContext('2d').fillRect(0, 0, 800, 600);
      c.toBlob((b) => { const r = indexedDB.open('vb2027-fotos', 1); r.onupgradeneeded = () => r.result.createObjectStore('fotos');
        r.onsuccess = () => { const tx = r.result.transaction('fotos', 'readwrite'); tx.objectStore('fotos').put(b, 'orte'); tx.oncomplete = ok; tx.onerror = () => nein(tx.error); }; }, 'image/jpeg'); }));
    await p.reload(); await wartenVB(p); return bis(p, () => VB.bereich('orte').eigenesFoto); });

  // Zurück-Taste: verlässt die Welt, Daten bleiben
  p = await neu(); await p.goto(BASIS + '/vision-board/'); await p.locator('.zimmer[data-welt="nebel"]').click(); await p.waitForURL(/weg\.html/); await wartenVB(p);
  await p.evaluate(() => VB.setze('glaube', 'wunsch', 'zurueck-test'));
  await schritt(p, 'Zurück-Taste: Start, vorwärts: alles noch da', async () => { await p.goBack(); await p.waitForURL(/\/vision-board\/$/);
    await p.goForward(); await wartenVB(p); return p.evaluate(() => VB.bereich('glaube').wunsch === 'zurueck-test'); });

  // Sperrbild: Uhr oben und die Ecken für Taschenlampe und Kamera bleiben frei (gemessen am Bild, magenta Fotos)
  p = await neu(); await p.goto(BASIS + '/vision-board/huette.html'); await wartenVB(p);
  for (const id of IDS) await schritt(p, `Sperrbild-Probe: magenta Foto in ${id}`, async () => { await p.locator(`.abzug[data-id="${id}"]`).click(); await p.waitForFunction(() => document.getElementById('karte').classList.contains('an'));
    await foto(p, '#k-foto', BILD.magenta); await fotoDa(p, id); await p.locator('#k-zu').click(); await p.waitForFunction(() => !document.getElementById('karte').classList.contains('an')); });
  for (const w of ['huette', 'nebel', 'buch']) {
    await schritt(p, `Sperrbild ${w}: Uhr (y<880) und untere Ecken frei, Fotos im Feld`, async () => {
      const z = await p.evaluate(async (w) => { const blob = await VB.sperrbild(w); const bm = await createImageBitmap(blob); const c = new OffscreenCanvas(bm.width, bm.height);
        const x = c.getContext('2d'); x.drawImage(bm, 0, 0); const d = x.getImageData(0, 0, bm.width, bm.height).data; const n = { uhr: 0, ecken: 0, feld: 0 };
        for (let y = 0; y < bm.height; y += 3) for (let xx = 0; xx < bm.width; xx += 3) { const i = (y * bm.width + xx) * 4; if (!(d[i] > 200 && d[i + 1] < 60 && d[i + 2] > 200)) continue;
          if (y < 880) n.uhr++; else if (y > 2190 && (xx < 340 || xx > bm.width - 340)) n.ecken++; else n.feld++; }
        return n; }, w);
      return z.uhr === 0 && z.ecken === 0 && z.feld > 1000 ? true : Promise.reject(new Error(JSON.stringify(z))); });
  }

  // Tastatur allein
  p = await neu();
  await schritt(p, 'Tastatur im Board: Abzug öffnen, schreiben, Escape, Fokus zurück', async () => {
    await p.goto(BASIS + '/vision-board/huette.html'); await wartenVB(p); await p.locator('#leeren').focus(); await p.keyboard.press('Enter');
    for (let i = 0; i < 25 && !(await p.evaluate(() => document.activeElement && document.activeElement.matches('.abzug'))); i++) await p.keyboard.press('Tab');
    const id = await p.evaluate(() => document.activeElement.dataset.id); await p.keyboard.press('Enter');
    await p.waitForFunction(() => document.activeElement && document.activeElement.tagName === 'TEXTAREA', null, { timeout: 5000 });
    await p.keyboard.type('per Tastatur'); await p.keyboard.press('Escape');
    return bis(p, (id) => VB.bereich(id).wunsch === 'per Tastatur' && document.activeElement.matches(`.abzug[data-id="${id}"]`), id); });

  p = await neu();
  await schritt(p, 'Tastatur im Buch: aufschlagen, danach kommt der Deckel-Knopf nie mehr in den Fokus', async () => {
    await p.goto(BASIS + '/vision-board/buch.html'); await wartenVB(p); await p.locator('#auf').focus(); await p.keyboard.press('Enter');
    await p.waitForFunction(() => document.getElementById('buch').classList.contains('offen')); await p.waitForTimeout(1500);
    for (let i = 0; i < 30; i++) { await p.keyboard.press('Tab'); if (await p.evaluate(() => document.activeElement && document.activeElement.closest('#deckel'))) return false; }
    return true; });

  // Impressum und Datenschutz: in jeder Welt erreichbar, breit oben rechts über nichts, schmal am Ende der Leiste
  const rechtFrei = (q) => q.evaluate(() => { const o = [...document.querySelectorAll('.vb-recht')].find((x) => getComputedStyle(x).display !== 'none' && getComputedStyle(x.parentElement).display !== 'none');
    if (!o) return ['keine sichtbaren Rechts-Links']; const links = [...o.querySelectorAll('a')].map((a) => a.getAttribute('href')); if (!links.includes('/impressum.html') || !links.some((h) => h.startsWith('/datenschutz.html'))) return ['Links fehlen: ' + links];
    if (o.closest('#vb-welten')) { o.scrollIntoView({ inline: 'end', block: 'nearest' }); const r = o.getBoundingClientRect(); return r.right <= innerWidth + 1 && r.left >= 0 ? [] : ['in der Leiste nicht erreichbar']; }
    const r = o.getBoundingClientRect(), t = [];
    for (const e of document.querySelectorAll('body *')) { if (o.contains(e) || e.contains(o) || e.closest('#vb-welten') || e.closest('[aria-hidden="true"]')) continue; const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) continue;
      if (!([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || e.matches('button, a, input, textarea, img'))) continue; const q2 = e.getBoundingClientRect(); if (!q2.width || !q2.height) continue;
      const oben = document.elementFromPoint(Math.min(Math.max(q2.left + q2.width / 2, 0), innerWidth - 1), Math.min(Math.max(q2.top + q2.height / 2, 0), innerHeight - 1));
      // Liegt das Element unter der Abdunklung, zählt es nur, wenn die Links selbst nicht mit abgedunkelt sind (sonst Links über Gedämpftem)
      const linkOben = document.elementFromPoint(r.left + 4, r.top + r.height / 2);
      if (oben && oben !== e && !e.contains(oben) && oben.closest('.dunkel') && !(linkOben && o.contains(linkOben))) continue;
      if (q2.right > r.left && q2.left < r.right && q2.bottom > r.top && q2.top < r.bottom) t.push((e.id || e.className || e.tagName) + ': ' + (e.textContent || '').trim().slice(0, 16)); }
    return t; });
  for (const groesse of [{ width: 1440, height: 900 }, { width: 1024, height: 768 }]) {
    const q = await neu({ viewport: groesse });
    for (const w of ['huette', 'nebel', 'buch']) await schritt(q, `Impressum/Datenschutz in ${w} bei ${groesse.width}: da und über nichts`, async () => {
      await q.goto(BASIS + `/vision-board/${w}.html`); await wartenVB(q); let f = await rechtFrei(q);
      if (w === 'buch') { await q.locator('#auf').click(); await q.waitForTimeout(1500); f = f.concat(await rechtFrei(q)); }
      // wie ein Mensch: erst die Wand herunterscrollen, dann ein Foto öffnen (die Knöpfe oben wandern dabei unter die Links)
      if (w === 'huette') { await q.evaluate(() => window.scrollTo(0, 150)); await q.locator('.abzug[data-id="arbeit"]').click(); await q.waitForTimeout(1200); f = f.concat(await rechtFrei(q)); }
      if (f.length) throw new Error(f.join(' | ')); });
  }
  const handy = await (await b.newContext({ ...devices['iPhone SE'], hasTouch: true, isMobile: true })).newPage(); await verdrahten(handy.context());
  await schritt(handy, 'Impressum/Datenschutz am Handy: am Ende der Leiste erreichbar', async () => { await handy.goto(BASIS + '/vision-board/huette.html'); await wartenVB(handy); const f = await rechtFrei(handy); if (f.length) throw new Error(f.join(' | ')); });

  // reduced-motion
  p = await neu({ reducedMotion: 'reduce' });
  await schritt(p, 'reduced-motion: Staub steht, Karte öffnet ohne Animation', async () => {
    await p.goto(BASIS + '/vision-board/huette.html'); await wartenVB(p);
    const halt = await p.locator('#halt').getAttribute('aria-pressed');
    await p.locator('.abzug').first().click(); await p.waitForTimeout(80);
    const laeuft = await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getComputedTiming().iterations !== Infinity).length);
    return halt === 'true' && laeuft === 0; });

  await pruefe(null, 'keine Skriptfehler in den Randfällen', fehler.length === 0, fehler.join(' | '));
  await b.close();
}


/* ---------- Der geführte Weg (seit Runde 1–4): Start → Tür → 6 Bereiche → Bucket List → Angekommen → zurück ins Board ---------- */
const WELTEN = ['huette', 'nebel', 'buch'];
const WEG_WELTEN = WELT ? WELTEN.filter((w) => w === WELT) : WELTEN;
if (WELT && !WEG_WELTEN.length) { console.log('unbekannte Welt: ' + WELT); process.exit(2); }
const pngMasse = (buf) => buf.subarray(0, 4).toString('hex') === '89504e47' ? buf.readUInt32BE(16) + 'x' + buf.readUInt32BE(20) : 'kein PNG';
const ueberlauf = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const vorFrei = (p) => p.evaluate(() => { const v = document.getElementById('vor'); if (!v || v.hidden) return 'kein Weiter'; v.scrollIntoView({ block: 'nearest' });
  const r = v.getBoundingClientRect(); const o = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return r.bottom <= innerHeight + 1 && o && v.contains(o) ? '' : 'Weiter verdeckt von ' + (o ? o.id || o.className || o.tagName : 'nichts'); });
const stufe = (p) => p.evaluate(() => document.getElementById('stufe').textContent);
const schirm = '#buehne .schirm:last-child';
async function wegSchritt(p, i, en, text) {
  await p.waitForFunction((n) => document.getElementById('stufe') && document.querySelectorAll('#buehne .schirm').length === 1 && document.body.dataset.schritt === 'bereich' && (VB.weg().schritt || 1) === n, i, { timeout: 8000 });   // frischer Weg steht auf 1, gespeichert wird erst beim ersten Weiter
  for (const f of ['wunsch', 'hindernis', 'plan']) await p.fill(`${schirm} #f-${f}`, text(i, f));
}
async function wegDurch(engine, opts, en) {
  const pfad = en ? '/en/vision-board/' : '/vision-board/'; const b = await engine.launch(); const fehler = [];
  const text = (i, f) => (en ? 'My ' : 'Mein ') + f + ' ' + i;
  for (const welt of WEG_WELTEN) {
    behaltenWeil = 'beweis-' + welt;
    const ctx = await b.newContext({ ...opts, acceptDownloads: true, recordVideo: { size: FILM, dir: join(AUS, 'film-weg-' + profil) } }); await verdrahten(ctx);
    behaltenWeil = '';
    const p = await ctx.newPage(); p.on('pageerror', (e) => fehler.push(welt + ': ' + e.message));
    let weiter = true, offen = 0;   // früh abbrechen: nach dem ersten Rot dieser Welt keine Folgeschritte mit Timeouts, der Rest zählt als nicht gemessen
    const ws = async (name, fn) => { if (!weiter) { offen++; return false; } const ok = await schritt(p, name, fn); if (ok === false) weiter = false; return ok; };
    await ws(`Weg ${welt}: Start zeigt drei Türen über dem Falz, nichts läuft über`, async () => { await p.goto(BASIS + pfad); await p.waitForLoadState('load');
      const r = await p.evaluate(() => [...document.querySelectorAll('.zimmer')].map((z) => Math.round(z.getBoundingClientRect().top)));
      const h = await p.evaluate(() => innerHeight); if (r.length !== 3 || r.some((y) => y > h - 56) || (await ueberlauf(p)) > 0) throw new Error(JSON.stringify({ r, h })); });
    await ws(`Weg ${welt}: Tür führt in den Weg dieser Welt und Sprache`, async () => { await p.locator(`.zimmer[data-welt="${welt}"]`).click(); await p.waitForURL(/weg\.html/); await wartenVB(p);
      return p.evaluate(([w, en]) => document.documentElement.dataset.welt === w && document.documentElement.lang === (en ? 'en' : 'de') && location.pathname.startsWith(en ? '/en/' : '/vision-board/'), [welt, en]); });
    for (let i = 1; i <= 6; i++) {
      await ws(`Weg ${welt}: Bereich ${i} ausfüllen, Weiter frei, kein Überlauf`, async () => { await wegSchritt(p, i, en, text);
        if (i === 2) await foto(p, schirm, BILD.quer);
        const v = await vorFrei(p), u = await ueberlauf(p); if (v || u > 0) throw new Error(v + ' überlauf ' + u); await p.locator('#vor').click(); });
      if (i === 2) await ws(`Weg ${welt}: Zurück zu Bereich 2, alles noch da`, async () => { await p.locator('#rueck').click();
        await p.waitForFunction(() => VB.weg().schritt === 2); await p.waitForTimeout(300);
        const ok = await p.evaluate((s) => document.querySelector(s + ' #f-wunsch').value, schirm) === text(2, 'wunsch'); await p.locator('#vor').click(); return ok; });
      if (i === 3) await ws(`Weg ${welt}: Neu laden mitten im Weg, steht auf Bereich 4`, async () => { await p.reload(); await wartenVB(p);
        return bis(p, (soll) => VB.weg().schritt === 4 && VB.bereiche()[2].wunsch === soll, text(3, 'wunsch')); });
    }
    const LISTE = en ? ['Swim in a lake in October', 'Hut night in winter'] : ['Im Oktober im Bergsee baden', 'Hüttennacht im Winter'];
    await ws(`Weg ${welt}: Bucket List in der Form der Welt, zwei Einträge`, async () => { await p.waitForSelector('input.eintrag');
      for (let k = 0; k < 2; k++) await p.fill(`input.eintrag >> nth=${k}`, LISTE[k]);
      const form = await p.evaluate(() => getComputedStyle(document.querySelector('.buchseite')).borderTopWidth + '/' + getComputedStyle(document.querySelector('.buchseite'), '::before').content);
      // Sebi 17.12. („zurück button“): Getipptes geht bei Zurück nicht verloren
      await p.locator('#rueck').click(); await p.waitForFunction(() => VB.weg().schritt === 6);
      return bis(p, (l) => VB.liste().map((e) => e.t).slice(0, 2).join('|') === l, LISTE.join('|')); });
    await ws(`Weg ${welt}: Browser-Zurück geht einen Schritt, Liste steht noch da`, async () => { await p.goBack(); await p.waitForFunction(() => VB.weg().schritt === 7);
      const da = await p.evaluate(() => [...document.querySelectorAll('.eintraege .schon')].map((e) => e.textContent).join('|'));
      if (da !== LISTE.join('|') || !/weg\.html/.test(p.url())) throw new Error(da + ' ' + p.url());
      await p.locator('#vor').click(); await p.waitForFunction(() => VB.weg().schritt === 9); });
    await ws(`Weg ${welt}: Angekommen, Sperrbild speichern über dem Falz, PNG 1179×2556`, async () => {
      await p.waitForSelector('#speichern'); await p.waitForFunction(() => !document.querySelector('.handy.malt'), null, { timeout: 30000 });
      // Endkarte (Sebi 17.12.): die eine Haupthandlung liegt auf jedem Gerät ganz über dem Falz, ohne zu scrollen
      await p.evaluate(() => { scrollTo(0, 0); document.getAnimations().forEach((x) => { try { x.finish(); } catch { x.pause(); } }); });
      const falz = await p.evaluate(() => { const r = document.getElementById('speichern').getBoundingClientRect(); return { unten: Math.round(r.bottom), h: innerHeight }; });
      if (falz.unten > falz.h) throw new Error('Sperrbild speichern unter dem Falz: ' + JSON.stringify(falz));
      const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('#speichern').click()]);
      const m = pngMasse(readFileSync(await dl.path())); if (m !== '1179x2556') throw new Error(m);
      return p.evaluate(() => VB.weg().fertig === true || VB.weg().schritt === 9); });
    await ws(`Weg ${welt}: wieder am Start, die Tür sagt „dein Board“`, async () => { await p.goto(BASIS + pfad); await p.waitForLoadState('load');
      return p.evaluate((w) => !!document.querySelector(`.zimmer[data-welt="${w}"] .zweiter`), welt); });
    await ws(`Weg ${welt}: Tür führt ins Board, alle 6 Wünsche, Foto und Liste da`, async () => { await p.locator(`.zimmer[data-welt="${welt}"]`).click(); await wartenVB(p);
      const soll = [1, 2, 3, 4, 5, 6].map((i) => text(i, 'wunsch')).join('|');
      if (await bis(p, (s) => VB.bereiche().map((x) => x.wunsch).join('|') === s && VB.bereiche()[1].eigenesFoto && VB.liste().length >= 2, soll)) return true;
      throw new Error(JSON.stringify(await p.evaluate(() => ({ w: VB.bereiche().map((x) => x.wunsch), foto: VB.bereiche().map((x) => !!x.eigenesFoto), liste: VB.liste().map((e) => e.t) })))); });
    await ws(`Weg ${welt}: Abhaken übersteht Neuladen`, async () => { await p.locator('.vb-abhaken').click(); await p.waitForSelector('#vb-abhaken[open]');
      await p.locator('#vb-abhaken li >> nth=0 >> .vbl-haken').click(); await p.keyboard.press('Escape'); await p.reload(); await wartenVB(p);
      return bis(p, () => VB.bereiche().filter((x) => x.geschafft).length === 1); });
    await ws(`Weg ${welt}: Browser-Zurück schließt ein offenes Blatt und bleibt auf dem Board`, async () => { const vorher = p.url();
      await p.locator('.vb-abhaken').click(); await p.waitForSelector('#vb-abhaken[open]'); await p.goBack();
      await p.waitForFunction(() => !document.querySelector('#vb-abhaken[open]')); await p.waitForTimeout(300); return p.url() === vorher; });
    await ws(`Weg ${welt}: Zurück steht oben in jedem Blatt und schließt es`, async () => {
      await p.locator('.vb-mehr').click(); await p.waitForSelector('#vb-mehr[open]');
      const oben = await p.evaluate(() => { const z = document.querySelector('#vb-mehr .vb-zurueck'), h = document.querySelector('#vb-mehr h2'); return !!z && z.getBoundingClientRect().bottom <= h.getBoundingClientRect().top + 2; });
      await p.locator('#vb-mehr .vb-zurueck').click(); await p.waitForFunction(() => !document.querySelector('#vb-mehr[open]')); return oben; });
    if (offen) await pruefe(null, `Weg ${welt}: ${offen} Folgeschritte nicht gemessen (erster Rot oben)`, false, 'nicht gemessen');
    await ctx.close();
  }
  await pruefe(null, `Weg ${profil}: keine Skriptfehler`, fehler.length === 0, fehler.join(' | ')); await b.close();
}

async function wegRandfaelle() {
  const b = await chromium.launch(); const fehler = [];
  const neu = async (o = {}) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true, recordVideo: { size: FILM, dir: join(AUS, 'film-weg-randfaelle') }, ...o }); await verdrahten(c);
    const q = await c.newPage(); q.on('pageerror', (e) => fehler.push(e.message)); return q; };
  const bisFertig = async (p) => { for (let i = 0; i < 7; i++) { await p.locator('#vor').click(); await p.waitForTimeout(120); } await p.waitForSelector('#speichern', { timeout: 15000 });
    await p.waitForFunction(() => !document.querySelector('.handy.malt'), null, { timeout: 30000 });
    const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('#speichern').click()]); return pngMasse(readFileSync(await dl.path())); };
  let p = await neu();
  await schritt(p, 'Weg: unbekannte Welt im Link fällt auf eine echte Welt zurück', async () => { await p.goto(BASIS + '/vision-board/weg.html?welt=quatsch'); await wartenVB(p);
    return p.evaluate((ids) => ids.includes(document.documentElement.dataset.welt), WELTEN); });
  p = await neu();
  await schritt(p, 'Weg: alles überspringen kommt an, Sperrbild trotzdem PNG', async () => { await p.goto(BASIS + '/vision-board/weg.html?welt=nebel'); await wartenVB(p);
    const m = await bisFertig(p); if (m !== '1179x2556') throw new Error(m); });
  p = await neu();
  await schritt(p, 'Weg: sehr langer Text und Emoji, kein Überlauf, Sperrbild PNG', async () => { await p.goto(BASIS + '/vision-board/weg.html?welt=huette'); await wartenVB(p);
    await p.fill(`${schirm} #f-wunsch`, '🏔️🔥 ' + 'Gipfelkreuz'.repeat(60)); const u = await ueberlauf(p); const v = await vorFrei(p); if (u > 0 || v) throw new Error(u + ' ' + v);
    const m = await bisFertig(p); if (m !== '1179x2556') throw new Error(m); });
  p = await neu();
  await schritt(p, 'Weg: alter Stand auf Schritt 8 (vor der Wahl am Start) öffnet bei Angekommen', async () => { await p.goto(BASIS + '/vision-board/weg.html?welt=buch'); await wartenVB(p);
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('vb2027')); s.weg = { schritt: 8, fertig: false }; localStorage.setItem('vb2027', JSON.stringify(s)); });
    await p.reload(); await wartenVB(p); return bis(p, () => document.body.dataset.schritt === 'fertig' && !!document.getElementById('speichern')); });
  p = await neu();
  await schritt(p, 'Weg: Board von vor dem Update (ohne Weg-Stand) bleibt ganz, Weg startet bei 1 mit den alten Wünschen', async () => {
    await p.goto(BASIS + '/vision-board/huette.html'); await wartenVB(p); await p.locator('#leeren').click().catch(() => {});
    await p.evaluate(() => { VB.setze('berg', 'wunsch', 'alter-wunsch'); const s = JSON.parse(localStorage.getItem('vb2027')); delete s.weg; s.version = 1; localStorage.setItem('vb2027', JSON.stringify(s)); });
    await p.goto(BASIS + '/vision-board/weg.html?welt=huette'); await wartenVB(p);
    return bis(p, () => VB.weg().schritt <= 1 && document.querySelector('#buehne .schirm:last-child #f-wunsch').value === 'alter-wunsch' && VB.bereich('berg').wunsch === 'alter-wunsch'); });
  p = await neu();
  await p.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('aus', 'SecurityError'); } }); Object.defineProperty(window, 'indexedDB', { get() { return undefined; } }); });
  await schritt(p, 'Weg ohne Speicher (privates Fenster): läuft bis Angekommen', async () => { await p.goto(BASIS + '/vision-board/weg.html?welt=buch'); await wartenVB(p);
    await p.fill(`${schirm} #f-wunsch`, 'ohne Speicher'); const m = await bisFertig(p); if (m !== '1179x2556') throw new Error(m); });
  p = await neu();
  await schritt(p, 'Weg: Zurück-Taste des Browsers zum Start, vorwärts steht derselbe Schritt', async () => { await p.goto(BASIS + '/vision-board/'); await p.locator('.zimmer[data-welt="nebel"]').click();
    await wartenVB(p); await p.fill(`${schirm} #f-wunsch`, 'eins'); await p.locator('#vor').click(); await p.waitForFunction(() => VB.weg().schritt === 2);
    // seit 17.12.: Browser-Zurück geht erst einen Schritt zurück (wie der Knopf), dann zum Start; vorwärts steht der Schritt mit allem
    await p.goBack(); await p.waitForFunction(() => VB.weg().schritt === 1); const eins = await p.inputValue(`${schirm} #f-wunsch`);
    await p.goBack(); await p.waitForURL(/\/vision-board\/$/); await p.goForward(); await wartenVB(p);
    if (eins !== 'eins') throw new Error('Schritt 1 nach Zurück: ' + eins);
    return bis(p, () => VB.weg().schritt === 1 && VB.bereiche()[0].wunsch === 'eins'); });
  p = await neu({ viewport: { width: 1440, height: 900 } });
  await schritt(p, 'Weg nur mit Tastatur: Tür, schreiben, Weiter', async () => { await p.goto(BASIS + '/vision-board/');
    for (let i = 0; i < 25 && !(await p.evaluate(() => document.activeElement && document.activeElement.matches('.zimmer[data-welt="buch"]'))); i++) await p.keyboard.press('Tab');
    await p.keyboard.press('Enter'); await p.waitForURL(/weg\.html/); await wartenVB(p);
    for (let i = 0; i < 25 && !(await p.evaluate(() => document.activeElement && document.activeElement.id === 'f-wunsch')); i++) await p.keyboard.press('Tab');
    await p.keyboard.type('per Tastatur');
    for (let i = 0; i < 25 && !(await p.evaluate(() => document.activeElement && document.activeElement.id === 'vor')); i++) await p.keyboard.press('Tab');
    await p.keyboard.press('Enter'); return bis(p, () => VB.weg().schritt === 2 && VB.bereiche()[0].wunsch === 'per Tastatur'); });
  p = await neu({ reducedMotion: 'reduce' });
  await schritt(p, 'Weg mit reduzierter Bewegung: beim Schrittwechsel höchstens Überblenden, keine Bewegung', async () => { await p.goto(BASIS + '/vision-board/weg.html?welt=huette'); await wartenVB(p);
    await p.locator('#vor').click(); await p.waitForTimeout(80);
    const r = await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getComputedTiming().iterations !== Infinity)
      .filter((a) => a.effect.getKeyframes().some((k) => Object.keys(k).some((x) => !['offset', 'easing', 'composite', 'computedOffset', 'opacity', 'color', 'backgroundColor', 'borderColor', 'boxShadow', 'filter'].includes(x)))).map((a) => a.animationName || a.id));
    if (r.length) throw new Error('bewegt sich: ' + r.join(', ')); });
  for (const w of WELTEN) { p = await neu();
    await schritt(p, `Weg ${w}: Impressum und Datenschutz erreichbar`, async () => { await p.goto(BASIS + `/vision-board/weg.html?welt=${w}`); await wartenVB(p);
      const l = await p.evaluate(() => [...document.querySelectorAll('a')].filter((a) => /impressum|datenschutz/.test(a.getAttribute('href') || '')).map((a) => { a.scrollIntoView(); const r = a.getBoundingClientRect(); return r.width > 0 && r.bottom <= innerHeight + 1 ? a.getAttribute('href') : ''; }).filter(Boolean));
      if (!l.some((h) => h.includes('impressum')) || !l.some((h) => h.includes('datenschutz'))) throw new Error(JSON.stringify(l)); }); }
  await pruefe(null, 'Weg-Randfälle: keine Skriptfehler', fehler.length === 0, fehler.join(' | ')); await b.close();
}

/* Erstbesuch ohne Vorwissen (Sebi 17.12.: „ich seh nirgends dass ich bilder hochladen kann … wie macht er jz progress“):
   nur was man sieht und liest wird angetippt, kein Selektor auf Innereien. Ziel: Board mit eigenem Foto und gespeichertem Sperrbild,
   in höchstens 10 Tipps (Tür 1 · Foto 1 · Weiter 7 · Speichern 1). */
async function erstbesuch() {
  const fehler = [];
  const LAEUFE = [['webkit-iphone-se', webkit, devices['iPhone SE'], 'huette'], ['webkit-iphone-se', webkit, devices['iPhone SE'], 'nebel'], ['webkit-iphone-se', webkit, devices['iPhone SE'], 'buch'], ['chromium-1440', chromium, { viewport: { width: 1440, height: 900 } }, 'huette']];
  for (const [g, engine, opts, welt] of LAEUFE) {
    if (WELT && WELT !== welt) continue;
    const b = await engine.launch(); const ctx = await b.newContext({ ...opts, acceptDownloads: true, recordVideo: { size: FILM, dir: join(AUS, 'film-erstbesuch') } }); await verdrahten(ctx);
    const p = await ctx.newPage(); p.on('pageerror', (e) => fehler.push(`${g} ${welt}: ${e.message}`));
    let tipps = 0, weiter = true;
    // erst tippen, wenn sich nichts mehr bewegt (endlose Animationen ausgenommen): ein Mensch tippt nach dem Hereinkommen, nicht währenddessen
    const ruhig = () => p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect.getComputedTiming().iterations === Infinity), null, { timeout: 15000 });
    const tippe = async (loc, ohneScrollen) => { tipps++; if (!ohneScrollen) await loc.scrollIntoViewIfNeeded(); await ruhig(); const r = await loc.boundingBox(); if (!r) throw new Error('nicht sichtbar');
      if (opts.hasTouch) await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); else await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2); };
    const imBild = async (loc) => { await ruhig(); return loc.evaluate((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight; }); };
    const es = async (name, fn) => { if (!weiter) return; if (await schritt(p, `Erstbesuch ${g} ${welt}: ${name}`, fn) === false) weiter = false; };
    await es('Start sagt, dass eigene Fotos hineinkommen und was am Ende bleibt', async () => { await p.goto(BASIS + '/vision-board/'); await p.waitForLoadState('load');
      const t = await p.locator('main .unter').first().textContent(); if (!/eigenen Fotos/.test(t) || !/Handy/.test(t)) throw new Error(t); });
    await es('Tür antippen führt in Bereich 1, „Bereich 1 von 6“ steht sichtbar oben', async () => { await tippe(p.locator(`.zimmer[data-welt="${welt}"]`)); await p.waitForURL(/weg\.html/); await wartenVB(p);
      const z = p.getByText('Bereich 1 von 6', { exact: true }); await z.waitFor(); if (!(await imBild(z))) throw new Error('Fortschritt nicht im Bild'); });
    await es('Bereich 1 zeigt, wie ein fertiger Bereich aussieht (Foto + Satz)', async () => { const s = p.getByText(/So sieht ein fertiger Bereich aus/); await s.waitFor();
      if (!(await p.locator('.beispiel .mini-abzug img').isVisible())) throw new Error('kein Beispielfoto'); });
    await es('der Bildplatz sagt „Dein Foto kommt hier hin“, ist im Bild, und Antippen öffnet die Fotoauswahl', async () => {
      const zettel = p.getByText('Dein Foto kommt hier hin', { exact: true }); await zettel.waitFor(); if (!(await imBild(zettel))) throw new Error('Zettel nicht im Bild');
      // ein Tipp auf den Zettel muss die Fotoauswahl treffen (gemessen am Punkt, nicht am Selektor)
      const trifft = () => zettel.evaluate((e) => { const r = e.getBoundingClientRect(); const o = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!o && o.matches('input[type=file]'); });
      if (!(await bis(p, () => !!document.querySelector('.abzug input[type=file]'))) || !(await trifft())) throw new Error('Tipp auf den Zettel trifft nicht die Fotoauswahl');
      // Der Zettel ist oben schon „im Bild“ gemessen; im Nebel schwebt das Foto dauernd (6 px), Playwrights Scrollen wartet auf Stillstand, der nie kommt → Tipp auf den Punkt
      const [wahl] = await Promise.all([p.waitForEvent('filechooser', { timeout: 8000 }), tippe(zettel, true)]);
      await wahl.setFiles(BILD.hoch); await fotoDa(p, 'berg'); });
    await es('nach dem Foto ist der Zettel weg und „Anderes Foto wählen“ steht da', async () => {
      await p.getByText('Anderes Foto wählen', { exact: true }).waitFor({ timeout: 8000 });
      if (await p.getByText('Dein Foto kommt hier hin', { exact: true }).isVisible()) throw new Error('Zettel noch sichtbar'); });
    await es('nur mit Weiter/Überspringen bis Angekommen, Bucket List sagt „Danach wartet dein Sperrbild“', async () => {
      for (let i = 0; i < 7; i++) { if (i === 6) await p.getByText('Danach wartet dein Sperrbild', { exact: true }).waitFor();
        await tippe(p.getByRole('button', { name: i === 6 ? /Überspringen|Weiter/ : 'Weiter', exact: i !== 6 })); await p.waitForTimeout(350); }
      await p.waitForSelector('#speichern'); await p.waitForFunction(() => !document.querySelector('.handy.malt'), null, { timeout: 30000 }); });
    await es('Angekommen sagt, wo das Board liegt und was später geht (drei Zeilen)', async () => {
      await p.getByText(/wartet hier in diesem Browser auf dich/).waitFor(); await p.getByText(/jedes Mal, wenn du draufschaust/).waitFor(); const n = await p.locator('.fertig .spaeter li').count();
      const t = await p.locator('.fertig .spaeter').textContent(); if (n !== 3 || !/hakst/.test(t) || !/Foto/.test(t) || !/Welt wechseln/.test(t)) throw new Error(n + ' ' + t); });
    await es('Sperrbild speichern liefert ein PNG 1179×2556 mit dem eigenen Foto', async () => { await p.evaluate(() => scrollTo(0, 0));
      const knopf = p.getByRole('button', { name: 'Sperrbild speichern' }); if (!(await imBild(knopf))) throw new Error('Sperrbild speichern unter dem Falz');
      const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), tippe(knopf, true)]);
      const m = pngMasse(readFileSync(await dl.path())); if (m !== '1179x2556') throw new Error(m);
      const g = p.getByText(/Gespeichert, es liegt in deinen Fotos/); await g.waitFor({ timeout: 8000 }); if (!(await g.isVisible())) throw new Error('keine Bestätigung'); });
    await es('höchstens 10 Tipps bis zum Sperrbild', async () => { if (tipps > 10) throw new Error(tipps + ' Tipps'); console.log('    Tipps bis zum Sperrbild: ' + tipps); });
    await es('„Dein Board ansehen“ zeigt das eigene Foto, leere Bereiche sagen, dass man sie antippt', async () => {
      await tippe(p.getByRole('link', { name: 'Dein Board ansehen' })); await p.waitForURL(new RegExp(welt + '\\.html')); await wartenVB(p);
      if (welt === 'buch') { await p.getByRole('button', { name: /Berg & Sport/ }).first().waitFor(); await tippe(p.getByRole('button', { name: /Berg & Sport/ }).first()); }   // das Buch öffnet im Inhalt, das Foto steht auf der Seite des Bereichs
      const ok = await bis(p, () => VB.bereich('berg').eigenesFoto && [...document.querySelectorAll('img,[style*="blob:"]')].some((e) => (e.currentSrc || e.src || e.getAttribute('style') || '').includes('blob:')));
      if (!ok) throw new Error('kein eigenes Foto auf dem Board');
      if (welt !== 'buch' && !(await p.getByText('Antippen und ausfüllen').first().count())) throw new Error('leere Bereiche ohne Hinweis'); });
    await ctx.close(); await b.close();
  }
  await pruefe(null, 'Erstbesuch: keine Skriptfehler', fehler.length === 0, fehler.join(' | '));
}

/* ---------- Eigenes Foto übersteht einen abgebrochenen Speicher-Zugriff (Firefox 17.12.: Foto fehlte einmal auf dem Board) ---------- */
async function fotoAbbruch() {
  for (const [name, engine] of [['firefox', firefox], ['chromium', chromium]]) {
    const b = await engine.launch(); const c = await b.newContext({ viewport: { width: 1280, height: 800 } }); await verdrahten(c); const p = await c.newPage();
    await schritt(p, `Foto ${name}: erster Speicher-Zugriff bricht ab, das eigene Foto steht trotzdem auf dem Board`, async () => {
      await p.goto(BASIS + '/vision-board/huette.html'); await wartenVB(p);
      const gesichert = await p.evaluate(async () => { const cv = document.createElement('canvas'); cv.width = 400; cv.height = 600; cv.getContext('2d').fillRect(0, 0, 400, 600);
        const blob = await new Promise((ja) => cv.toBlob(ja, 'image/jpeg')); return VB.fotoSetzen('arbeit', new File([blob], 'probe.jpg', { type: 'image/jpeg' })); });
      if (!gesichert) throw new Error('Foto gar nicht gespeichert');
      // nächste Seite: der erste Zugriff auf den Foto-Speicher wird abgebrochen, wie es ein Browser unter Last tun kann
      await p.addInitScript(() => { const orig = IDBDatabase.prototype.transaction; let erster = true;
        IDBDatabase.prototype.transaction = function (...a) { const t = orig.apply(this, a); if (erster) { erster = false; queueMicrotask(() => { try { t.abort(); } catch (e) {} }); } return t; }; });
      await p.reload(); await wartenVB(p);
      if (await bis(p, () => VB.bereich('arbeit').eigenesFoto)) return true;
      throw new Error('kein eigenes Foto nach abgebrochenem Zugriff'); });
    await c.close(); await b.close();
  }
}

/* ---------- Ablauf ---------- */
const PROFILE = [
  ['chromium-1440-de', chromium, { viewport: { width: 1440, height: 900 } }, false],
  ['chromium-1440-en', chromium, { viewport: { width: 1440, height: 900 } }, true],
  ['webkit-iphone-se-de', webkit, devices['iPhone SE'], false],
  ['webkit-iphone-15-pro-en', webkit, devices['iPhone 15 Pro'], true],
  ['firefox-1280-de', firefox, { viewport: { width: 1280, height: 800 } }, false],
].filter(([n]) => !NUR || n.startsWith(NUR));
for (const [name, engine, opts, en] of PROFILE) { profil = name; if (TEIL !== 'board') await wegDurch(engine, opts, en); if (TEIL !== 'weg' && !WELT) await ganzerWeg(engine, opts, en); }
if (!NUR || NUR === 'chromium' || NUR === 'randfaelle') { profil = 'randfaelle'; await randfaelle(); }
if (!NUR || NUR === 'chromium' || NUR === 'randfaelle' || NUR === 'weg') { profil = 'weg-randfaelle'; await wegRandfaelle(); }
if (!NUR || NUR === 'erstbesuch') { profil = 'erstbesuch'; await erstbesuch(); }
if (!NUR || NUR === 'randfaelle' || NUR === 'foto') { profil = 'foto-abbruch'; await fotoAbbruch(); }
server.close();
let weg = 0; for (const v of filmeAufraeumen) { try { unlinkSync(await v.path()); weg++; } catch (e) { console.log('Film nicht entfernt: ' + e.message.slice(0, 80)); } }
writeFileSync(join(AUS, 'ergebnis.json'), JSON.stringify({ schritte, profile: PROFILE.length, rot, zeit: new Date().toISOString() }, null, 1));
console.log(`\n${rot.length ? '🔴' : '🟢'} Vision Board E2E: ${schritte} Schritte in ${PROFILE.length} Profilen + Randfällen, ${rot.length} rot. Filme und Bilder: ${AUS}`);
console.log('Nicht geprüft: Rückblick im Dezember (Plan Schritt 7, noch nicht gebaut), echtes iPhone und Android-Gerät.');
process.exit(rot.length ? 1 : 0);

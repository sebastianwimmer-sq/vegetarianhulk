#!/usr/bin/env node
/**
 * vision-board-test.mjs — das Vision Board durchtesten wie beim Wichteln (03.12.2026).
 *
 *   node scripts/vision-board-test.mjs                 # alle Fälle, 3 Geräte
 *   node scripts/vision-board-test.mjs --wurzel <dir>  # gegen eine Kopie (Gegenprobe)
 *
 * Geräte: Chromium Desktop 1440, WebKit iPhone SE, WebKit iPhone 15 Pro.
 * Fälle: Kundenweg bis Download und Häkchen, jeder Hängepunkt (Zurück, Neuladen in jedem
 * Schritt, falsches/zu großes/kaputtes Foto, kein Netz, Abbruch und Wiederkommen, Löschen,
 * Speicher gesperrt), Tastatur, Barrierefreiheit, reduced-motion, Privatheit (Netzwerk),
 * Saisonende. Der Worker wird abgefangen, es geht nie eine echte Anmeldung raus.
 *
 * Exit 1 bei jedem roten Fall. Was NICHT geprüft wird, steht am Ende.
 */
import { pruefserver } from './pruefserver.mjs';
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PW = '/opt/homebrew/lib/node_modules/playwright/index.mjs';
const { chromium, webkit, devices } = await import(PW);
const HIER = dirname(fileURLToPath(import.meta.url));
const argWurzel = process.argv.indexOf('--wurzel');
const WURZEL = argWurzel > 0 ? resolve(process.argv[argWurzel + 1]) : resolve(HIER, '..');
const FIX = join(HIER, 'fixtures/vb');
const SCHLUESSEL = 'vh-vision-2027';
const WORKER = 'https://vh-forms.peaking.workers.dev/newsletter/subscribe';

const GERAETE = [
  { name: 'Desktop Chromium', engine: chromium, opts: { viewport: { width: 1440, height: 900 } } },
  { name: 'iPhone SE WebKit', engine: webkit, opts: devices['iPhone SE'] },
  { name: 'iPhone 15 Pro WebKit', engine: webkit, opts: devices['iPhone 15 Pro'] },
];

const befunde = [];
let gezaehlt = 0;
async function fall(geraet, name, fn) {
  gezaehlt++;
  try { await fn(); console.log(`  🟢 ${name}`); }
  catch (e) { befunde.push(`${geraet}: ${name}: ${e.message.split('\n')[0]}`); console.log(`  🔴 ${name}\n      ${e.message.split('\n')[0]}`); }
}
const soll = (bedingung, text) => { if (!bedingung) throw new Error(text); };

/* Turnstile-Attrappe: rendert sofort und liefert ein Token, ohne Cloudflare anzufragen. */
const TURNSTILE_ATTRAPPE = `window.turnstile={render:(el,o)=>{setTimeout(()=>o.callback('attrappe'),10);return 1},reset(){}};(window.__vbTurnstile||function(){})();`;

async function seite(ctx, basis, { worker = 'ok' } = {}) {
  const p = await ctx.newPage();
  const fehler = [];
  const extern = [];
  const anmeldungen = [];
  p.on('pageerror', (e) => fehler.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/register\.json|404/.test(m.text())) fehler.push(m.text()); });
  p.on('request', (r) => { const u = r.url(); if (!u.startsWith(basis) && !u.startsWith('data:') && !u.startsWith('blob:')) extern.push(u); });
  await p.route('https://challenges.cloudflare.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: TURNSTILE_ATTRAPPE }));
  await p.route(WORKER, async (r) => {
    anmeldungen.push(JSON.parse(r.request().postData() || '{}'));
    if (worker === 'netz') return r.abort('internetdisconnected');
    await new Promise((ok) => setTimeout(ok, 150));
    return r.fulfill({ status: worker === 'ok' ? 200 : 502, contentType: 'application/json', body: JSON.stringify({ ok: worker === 'ok' }) });
  });
  return { p, fehler, extern, anmeldungen };
}

const laden = async (p, basis) => { await p.goto(`${basis}/vision-board/`); await p.waitForFunction(() => document.querySelector('.vb-schritt:not([hidden]), #vb-saison:not([hidden])')); };
const schritt = (p) => p.evaluate(() => document.querySelector('.vb-schritt:not([hidden])')?.dataset.schritt);
const gespeichert = (p) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), SCHLUESSEL);
const klickWeiter = (p) => p.click('#vb-weiter');

async function bisZiele(p) {
  await p.click('#vb-start');
  await p.fill('#vb-wort', 'Dranbleiben');
  await klickWeiter(p);
  await p.waitForSelector('#vb-ziel-1-wunsch');
}
async function zweiZiele(p) {
  await p.fill('#vb-ziel-1-wunsch', 'Halbmarathon im Mai');
  await p.fill('#vb-ziel-1-hindernis', 'Winter');
  await p.fill('#vb-ziel-1-schritt', 'Di und Do um 6 laufen');
  await p.click('#vb-ziel-dazu');
  await p.fill('#vb-ziel-2-wunsch', 'Jeden Morgen lesen');
  await p.fill('#vb-ziel-2-schritt', 'Handy bleibt in der Küche');
  await p.locator('label:has(#vb-ziel-2-bereich-glaube)').click();
}
const foto = (p, n, datei) => p.setInputFiles(`#vb-bild-${n}-foto`, datei);
const pngMasse = (buf) => ({ kopf: buf.subarray(1, 4).toString('latin1'), w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });
const MASSE = { handy: [1170, 2532], a4: [1240, 1754], story: [1080, 1920] };

async function downloadPruefen(p, format, handy) {
  if (!handy) {
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click(`#vb-laden-${format}`)]);
    const pfad = await dl.path();
    const m = pngMasse(readFileSync(pfad));
    soll(m.kopf === 'PNG' && m.w === MASSE[format][0] && m.h === MASSE[format][1], `${format}: ${JSON.stringify(m)}`);
    soll(dl.suggestedFilename() === `vision-board-2027-${format}.png`, dl.suggestedFilename());
    return;
  }
  const vorher = await p.evaluate(() => (window.__geteilt || []).length);
  await p.click(`#vb-laden-${format}`);
  if (await p.evaluate(() => Boolean(window.__teilenAttrappe))) {
    // Teilen-Blatt (iPhone): die geteilte Datei selbst messen
    await p.waitForFunction((n) => window.__geteilt.length > n, vorher);
    const m = await p.evaluate(async () => { const f = window.__geteilt.at(-1); const b = await createImageBitmap(f); return { name: f.name, typ: f.type, w: b.width, h: b.height }; });
    soll(m.typ === 'image/png' && m.name === `vision-board-2027-${format}.png` && m.w === MASSE[format][0] && m.h === MASSE[format][1], `${format}: ${JSON.stringify(m)}`);
    soll(!(await p.evaluate(() => document.querySelector('#vb-halten').open)), 'nach dem Teilen trotzdem der Bild-Dialog');
    return;
  }
  await p.waitForFunction(() => document.querySelector('#vb-halten').open && document.querySelector('#vb-halten-bild').complete && document.querySelector('#vb-halten-bild').naturalWidth > 0);
  const m = await p.evaluate(() => ({ w: document.querySelector('#vb-halten-bild').naturalWidth, h: document.querySelector('#vb-halten-bild').naturalHeight }));
  soll(m.w === MASSE[format][0] && m.h === MASSE[format][1], `${format}: ${JSON.stringify(m)}`);
  await p.click('#vb-halten-zu');
}

/* Teilen-Blatt abfangen: 'ok' merkt die Datei, 'nein' lehnt ab wie ein Browser ohne Erlaubnis (Instagram-Browser). */
const teilen = (ctx, art) => ctx.addInitScript((a) => {
  window.__teilenAttrappe = a; window.__geteilt = [];
  navigator.share = async ({ files }) => { if (a === 'nein') throw new DOMException('nein', 'NotAllowedError'); window.__geteilt.push(files[0]); };
}, art);

async function geraetLauf(g, basis) {
  console.log(`\n${g.name}`);
  const browser = await g.engine.launch();
  const handy = Boolean(g.opts.hasTouch);
  const neu = () => browser.newContext({ ...g.opts, acceptDownloads: true });
  try {
    /* Zum Zeigen: VB_BILDER=<ordner> fotografiert den Kundenweg je Gerät (Ansicht, wie die Person sie sieht) */
    const bild = async (p, name) => { if (!process.env.VB_BILDER) return;
      await p.evaluate(() => document.activeElement?.blur?.());
      await p.waitForTimeout(400);
      await p.screenshot({ path: join(process.env.VB_BILDER, `${g.name.replace(/\W+/g, '-')}-${name}.png`), animations: 'disabled' }); };
    /* ---- Kundenweg von Anfang bis Download und Häkchen ---- */
    await fall(g.name, 'Kundenweg: Start bis Download (3 Formate) und Häkchen', async () => {
      const ctx = await neu(); if (handy) await teilen(ctx, 'ok'); const { p, fehler, extern, anmeldungen } = await seite(ctx, basis);
      await laden(p, basis); await bild(p, '1-start');
      await bisZiele(p); await zweiZiele(p); await bild(p, '2-ziele'); await klickWeiter(p);
      await p.waitForSelector('#vb-bild-1-foto', { state: 'attached' });
      await foto(p, 1, join(FIX, 'quer.jpg'));
      await p.waitForFunction(() => document.querySelector('#vb-bild-1 .vb-daumen')?.naturalWidth > 0);
      if (await p.$('#vb-bild-2-motiv')) {
        await p.click('#vb-bild-2-motiv');
        await p.click('#vb-motiv-raster .vb-motiv >> nth=0');
        await p.waitForFunction(() => document.querySelector('#vb-bild-2 .vb-daumen')?.naturalWidth > 0);
      }
      await bild(p, '3-bilder'); await klickWeiter(p);
      soll((await schritt(p)) === 'fertig', 'nicht bei fertig'); await bild(p, '4-fertig');
      for (const f of ['handy', 'a4', 'story']) await downloadPruefen(p, f, handy);
      soll(extern.length === 0, `ohne Häkchen fremde Anfragen: ${extern.join(', ')}`);
      await p.check('#vb-haken-reset'); await p.check('#vb-haken-letter');
      await p.fill('#vb-mail', 'test@example.org');
      await p.click('#vb-senden');
      await p.waitForFunction(() => !document.querySelector('#vb-meldung').hidden);
      const meldung = await p.textContent('#vb-meldung');
      soll(/Fast geschafft|Almost done/.test(meldung), `Meldung: ${meldung}`);
      soll(anmeldungen.length === 1, `${anmeldungen.length} Anmeldungen`);
      const a = anmeldungen[0];
      soll(a.thema === 'reset-letter' && a.email === 'test@example.org' && a.turnstileToken === 'attrappe', JSON.stringify(a));
      const erlaubt = ['email', 'brand', 'sprache', 'thema', 'turnstileToken', '_honey'];
      soll(Object.keys(a).every((k) => erlaubt.includes(k)), `Board-Daten in der Anmeldung: ${Object.keys(a)}`);
      soll(!JSON.stringify(a).includes('Halbmarathon') && !JSON.stringify(a).includes('Dranbleiben'), 'Ziele in der Anmeldung');
      soll(fehler.length === 0, `Fehler: ${fehler.join(' | ')}`);
      await ctx.close();
    });

    await fall(g.name, 'Teilen geht nicht (In-App-Browser): Bild groß zeigen zum Sichern', async () => {
      if (!handy) return;
      const ctx = await neu(); await teilen(ctx, 'nein'); const { p } = await seite(ctx, basis);
      await laden(p, basis); await bisZiele(p); await zweiZiele(p); await klickWeiter(p); await klickWeiter(p);
      await p.evaluate(() => { window.__teilenAttrappe = null; });
      await downloadPruefen(p, 'handy', true);
      await ctx.close();
    });

    await fall(g.name, 'Danke erst nach Server-OK, Fehler sagt was zu tun ist', async () => {
      const ctx = await neu(); const { p } = await seite(ctx, basis, { worker: 'fehler' });
      await laden(p, basis); await bisZiele(p); await zweiZiele(p); await klickWeiter(p); await klickWeiter(p);
      await p.check('#vb-haken-reset'); await p.fill('#vb-mail', 'test@example.org'); await p.click('#vb-senden');
      await p.waitForFunction(() => !document.querySelector('#vb-meldung').hidden);
      soll((await p.getAttribute('#vb-meldung', 'data-art')) === 'fehler', 'kein Fehlerzustand');
      soll(!(await p.isDisabled('#vb-haken-reset')), 'Häkchen gesperrt trotz Fehler');
      await ctx.close();
    });

    await fall(g.name, 'Kein Netz beim Abschicken: Board bleibt, Meldung sagt es', async () => {
      const ctx = await neu(); const { p } = await seite(ctx, basis, { worker: 'netz' });
      await laden(p, basis); await bisZiele(p); await zweiZiele(p); await klickWeiter(p); await klickWeiter(p);
      await p.check('#vb-haken-letter'); await p.fill('#vb-mail', 'test@example.org'); await p.click('#vb-senden');
      await p.waitForFunction(() => !document.querySelector('#vb-meldung').hidden);
      const text = await p.textContent('#vb-meldung');
      soll(/kein Netz|No connection/.test(text), text);
      soll((await gespeichert(p)).ziele.length === 2, 'Board weg');
      await ctx.close();
    });

    await fall(g.name, 'Falsche Mail-Adresse: Hinweis, keine Anfrage', async () => {
      const ctx = await neu(); const { p, anmeldungen } = await seite(ctx, basis);
      await laden(p, basis); await bisZiele(p); await zweiZiele(p); await klickWeiter(p); await klickWeiter(p);
      await p.check('#vb-haken-reset'); await p.fill('#vb-mail', 'kein-at-zeichen'); await p.click('#vb-senden');
      soll((await p.getAttribute('#vb-mail', 'aria-invalid')) === 'true' && anmeldungen.length === 0, 'Adresse nicht abgefangen');
      await ctx.close();
    });

    /* ---- Hängepunkte ---- */
    await fall(g.name, 'Zurück-Taste mitten im Ziel: Wort bleibt, Ziel bleibt', async () => {
      const ctx = await neu(); const { p } = await seite(ctx, basis);
      await laden(p, basis); await bisZiele(p); await p.fill('#vb-ziel-1-wunsch', 'Halbmarathon');
      await p.goBack(); await p.waitForFunction(() => document.querySelector('[data-schritt="wort"]:not([hidden])'));
      soll((await p.inputValue('#vb-wort')) === 'Dranbleiben', 'Wort weg');
      await p.goForward(); await p.waitForSelector('#vb-ziel-1-wunsch');
      soll((await p.inputValue('#vb-ziel-1-wunsch')) === 'Halbmarathon', 'Ziel weg');
      await ctx.close();
    });

    await fall(g.name, 'Neu laden in jedem Schritt: Schritt und Eingaben bleiben, Foto auch', async () => {
      const ctx = await neu(); const { p } = await seite(ctx, basis);
      await laden(p, basis); await p.click('#vb-start'); await p.fill('#vb-wort', 'Ruhe');
      await p.reload(); await p.waitForSelector('[data-schritt="wort"]:not([hidden])');
      soll((await p.inputValue('#vb-wort')) === 'Ruhe', 'Wort nach Neuladen weg');
      await klickWeiter(p); await zweiZiele(p);
      await p.reload(); await p.waitForSelector('#vb-ziel-2-wunsch');
      soll((await p.inputValue('#vb-ziel-2-schritt')) === 'Handy bleibt in der Küche', 'Ziel 2 nach Neuladen weg');
      soll(await p.isChecked('#vb-ziel-2-bereich-glaube'), 'Bereich nach Neuladen weg');
      await klickWeiter(p); await foto(p, 1, join(FIX, 'hoch.png'));
      await p.waitForFunction(() => document.querySelector('#vb-bild-1 .vb-daumen')?.naturalWidth > 0);
      await p.reload(); await p.waitForSelector('[data-schritt="bilder"]:not([hidden])');
      await p.waitForFunction(() => document.querySelector('#vb-bild-1 .vb-daumen')?.naturalWidth > 0, null, { timeout: 5000 });
      await klickWeiter(p); await p.reload(); await p.waitForSelector('[data-schritt="fertig"]:not([hidden])');
      await p.goBack(); await p.waitForSelector('[data-schritt="bilder"]:not([hidden])');
      await ctx.close();
    });

    await fall(g.name, 'Foto: zu groß, PDF, HEIC, kaputt: klare Meldung, nichts leer', async () => {
      const ctx = await neu(); const { p } = await seite(ctx, basis);
      await laden(p, basis); await bisZiele(p); await zweiZiele(p); await klickWeiter(p);
      const faelle = [
        [{ name: 'riesig.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(41e6, 1) }, /40 MB/],
        [{ name: 'brief.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 x') }, /JPG, PNG oder WebP|JPG, PNG or WebP/],
        [{ name: 'IMG_0001.HEIC', mimeType: 'image/heic', buffer: Buffer.from('nicht wirklich heic') }, /HEIC/],
        [{ name: 'kaputt.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('kein jpeg') }, /nicht öffnen|could not be opened/],
      ];
      for (const [datei, muster] of faelle) {
        await foto(p, 1, datei);
        const kam = await p.waitForFunction((q) => new RegExp(q).test(document.querySelector('#vb-bild-1 .vb-bildfehler')?.textContent || ''), muster.source, { timeout: 5000 }).then(() => true, () => false);
        soll(kam, `${datei.name}: ${await p.textContent('#vb-bild-1 .vb-bildfehler').catch(() => 'keine Meldung')}`);
        soll((await gespeichert(p)).ziele[0].bild.art === null, `${datei.name}: Bild gesetzt`);
      }
      await foto(p, 1, join(FIX, 'quer.jpg'));
      await p.waitForFunction(() => !document.querySelector('#vb-bild-1 .vb-bildfehler') && document.querySelector('#vb-bild-1 .vb-daumen')?.naturalWidth > 0);
      await ctx.close();
    });

    await fall(g.name, 'Abbruch und wiederkommen: Weiterbauen, wo sie war', async () => {
      const ctx = await neu(); const { p } = await seite(ctx, basis);
      await laden(p, basis); await bisZiele(p); await zweiZiele(p); await p.close();
      const { p: p2 } = await seite(ctx, basis);
      await laden(p2, basis);
      soll((await schritt(p2)) === 'ziele', `steht bei ${await schritt(p2)}`);
      soll((await p2.inputValue('#vb-ziel-1-wunsch')) === 'Halbmarathon im Mai', 'Ziel weg');
      await ctx.close();
    });

    await fall(g.name, 'Alles löschen leert Speicher und Fotos', async () => {
      const ctx = await neu(); const { p } = await seite(ctx, basis);
      await laden(p, basis); await bisZiele(p); await zweiZiele(p); await klickWeiter(p); await foto(p, 1, join(FIX, 'quer.jpg'));
      await p.waitForFunction(() => document.querySelector('#vb-bild-1 .vb-daumen')?.naturalWidth > 0);
      await p.click('#vb-vergessen');
      await p.waitForFunction(() => document.querySelector('[data-schritt="start"]:not([hidden])'));
      const rest = await p.evaluate(async (k) => {
        const db = await new Promise((ok) => { const r = indexedDB.open('vh-vision', 1); r.onsuccess = () => ok(r.result); });
        const n = await new Promise((ok) => { const r = db.transaction('fotos').objectStore('fotos').count(); r.onsuccess = () => ok(r.result); });
        db.close();
        return { ls: localStorage.getItem(k), fotos: n };
      }, SCHLUESSEL);
      soll(rest.fotos === 0, `${rest.fotos} Fotos übrig`);
      soll(rest.ls === null || JSON.parse(rest.ls).ziele.length === 0, `Speicher: ${rest.ls}`);
      await ctx.close();
    });

    await fall(g.name, 'Speicher voll (Quota): Bauen geht weiter, Hinweis da', async () => {
      const ctx = await neu();
      await ctx.addInitScript(() => { Storage.prototype.setItem = function () { const e = new Error('voll'); e.name = 'QuotaExceededError'; throw e; }; });
      const { p, fehler } = await seite(ctx, basis);
      await laden(p, basis); await bisZiele(p); await zweiZiele(p); await klickWeiter(p); await klickWeiter(p);
      soll((await schritt(p)) === 'fertig', 'kam nicht bis fertig');
      const hinweis = await p.textContent('#vb-hinweis');
      soll(/voll|full/.test(hinweis), `Hinweis: ${hinweis}`);
      soll(fehler.length === 0, fehler.join(' | '));
      await ctx.close();
    });

    await fall(g.name, 'Speicher gesperrt (privates Fenster): Bauen geht, Hinweis da', async () => {
      const ctx = await neu();
      await ctx.addInitScript(() => { Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('gesperrt', 'SecurityError'); } }); });
      const { p, fehler } = await seite(ctx, basis);
      await laden(p, basis); await bisZiele(p); await zweiZiele(p); await klickWeiter(p); await klickWeiter(p);
      soll((await schritt(p)) === 'fertig', 'kam nicht bis fertig');
      soll(/privat|private/.test(await p.textContent('#vb-hinweis')), 'kein Hinweis');
      soll(fehler.length === 0, fehler.join(' | '));
      await ctx.close();
    });

    await fall(g.name, 'Ohne Ziel kein Weiter: Hinweis und Fokus aufs Feld', async () => {
      const ctx = await neu(); const { p } = await seite(ctx, basis);
      await laden(p, basis); await bisZiele(p); await klickWeiter(p);
      soll((await schritt(p)) === 'ziele', 'ging ohne Ziel weiter');
      soll((await p.evaluate(() => document.activeElement.id)) === 'vb-ziel-1-wunsch', 'Fokus nicht im Feld');
      await ctx.close();
    });

    await fall(g.name, 'Rückkehr aus der Bestätigungsmail (#reset-unterwegs)', async () => {
      const ctx = await neu(); const { p } = await seite(ctx, basis);
      await p.goto(`${basis}/vision-board/#reset-unterwegs`); await p.waitForSelector('#vb-hinweis:not([hidden])');
      soll(/unterwegs|on its way/.test(await p.textContent('#vb-hinweis')), 'kein Hinweis');
      soll(!(await p.evaluate(() => location.hash)), 'Anker bleibt in der Adresse');
      await ctx.close();
    });

    await fall(g.name, 'Saisonende 01.02.2027: kein Bauen, Hinweis auf Dezember', async () => {
      const ctx = await neu(); const { p } = await seite(ctx, basis);
      await p.clock.setFixedTime(new Date(2027, 1, 1, 8, 0));
      await laden(p, basis);
      soll(await p.isVisible('#vb-saison'), 'Saison-Hinweis fehlt');
      soll(!(await p.isVisible('#vb-start')), 'Start-Knopf noch da');
      await ctx.close();
    });

    /* ---- Tastatur, Barrierefreiheit, Bewegung ---- */
    await fall(g.name, 'Tastatur: ganzer Weg ohne Maus, Fokus sichtbar, Kopf bekommt Fokus', async () => {
      if (handy) return;
      const ctx = await neu(); const { p } = await seite(ctx, basis);
      await laden(p, basis);
      await p.focus('#vb-start'); await p.keyboard.press('Enter');
      await p.waitForFunction(() => document.activeElement?.id === 'vb-wort-titel');
      await p.keyboard.press('Tab'); soll((await p.evaluate(() => document.activeElement.id)) === 'vb-wort', 'Tab führt nicht ins Wort');
      await p.keyboard.type('Mut'); await p.keyboard.press('Enter');
      await p.waitForFunction(() => document.activeElement?.id === 'vb-ziele-titel');
      const reihe = [];
      for (let i = 0; i < 14; i++) { await p.keyboard.press('Tab'); reihe.push(await p.evaluate(() => document.activeElement.id || document.activeElement.className)); }
      soll(reihe.includes('vb-ziel-1-wunsch') && reihe.includes('vb-ziel-1-schritt'), `Tab-Reihe: ${reihe.join(',')}`);
      await p.focus('#vb-ziel-1-wunsch'); await p.keyboard.type('Laufen');
      await p.focus('#vb-weiter'); await p.keyboard.press('Enter');
      await p.waitForFunction(() => document.activeElement?.id === 'vb-bilder-titel');
      await p.keyboard.press('Tab'); await p.keyboard.press('Tab');
      const umriss = await p.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
      soll(umriss !== 'none', `Fokus unsichtbar (${await p.evaluate(() => document.activeElement.outerHTML.slice(0, 80))})`);
      await ctx.close();
    });

    await fall(g.name, 'Namen und Rollen: jedes Feld beschriftet, Live-Bereiche da', async () => {
      const ctx = await neu(); const { p } = await seite(ctx, basis);
      await laden(p, basis); await bisZiele(p); await zweiZiele(p);
      const ohneName = await p.evaluate(() => [...document.querySelectorAll('input:not([type=hidden]):not(.vb-datei):not([tabindex="-1"]), button, select, textarea')]
        .filter((e) => e.offsetParent !== null)
        .filter((e) => !(e.labels?.length || e.getAttribute('aria-label') || e.textContent.trim()))
        .map((e) => e.id || e.outerHTML.slice(0, 60)));
      soll(ohneName.length === 0, `ohne Namen: ${ohneName.join(', ')}`);
      const snap = await p.locator('#vb-werkbank').ariaSnapshot();
      soll(/textbox "Was willst du\?"/.test(snap) && /radio "Glaube"/.test(snap), 'Snapshot ohne erwartete Rollen');
      soll((await p.getAttribute('#vb-hinweis', 'aria-live')) === 'polite', 'Hinweis nicht live');
      await ctx.close();
    });

    await fall(g.name, 'Trefferflächen mindestens 44 px', async () => {
      const ctx = await neu(); const { p } = await seite(ctx, basis);
      await laden(p, basis); await bisZiele(p); await zweiZiele(p);
      const klein = await p.evaluate(() => [...document.querySelectorAll('#vb-werkbank button, #vb-werkbank .vb-bereich, #vb-werkbank input[type=text], .vb-szene .vb-knopf, #vb-halt')]
        .filter((e) => e.offsetParent !== null).map((e) => [e.id || e.className, Math.round(e.getBoundingClientRect().height)]).filter(([, h]) => h < 44));
      soll(klein.length === 0, JSON.stringify(klein));
      await ctx.close();
    });

    await fall(g.name, 'reduced-motion: Sterne stehen, kein Halte-Knopf nötig', async () => {
      const ctx = await neu(); const { p } = await seite(ctx, basis);
      await p.emulateMedia({ reducedMotion: 'reduce' });
      await laden(p, basis);
      const a = await p.evaluate(() => document.querySelector('.vb-sterne').toDataURL());
      await p.waitForTimeout(700);
      const b = await p.evaluate(() => document.querySelector('.vb-sterne').toDataURL());
      soll(a === b, 'Sterne bewegen sich');
      soll(!(await p.isVisible('#vb-halt')), 'Halte-Knopf sichtbar');
      await ctx.close();
    });

    await fall(g.name, 'Halte-Knopf hält die Sterne an', async () => {
      const ctx = await neu(); const { p } = await seite(ctx, basis);
      await laden(p, basis); await p.click('#vb-halt');
      const a = await p.evaluate(() => document.querySelector('.vb-sterne').toDataURL());
      await p.waitForTimeout(700);
      const b = await p.evaluate(() => document.querySelector('.vb-sterne').toDataURL());
      soll(a === b && (await p.getAttribute('#vb-halt', 'aria-pressed')) === 'true', 'läuft weiter');
      await ctx.close();
    });

    await fall(g.name, 'Erste Handlung über dem Falz und frei von der Navi', async () => {
      const ctx = await neu(); const { p } = await seite(ctx, basis);
      await laden(p, basis);
      const m = await p.evaluate(() => { const b = document.querySelector('#vb-start').getBoundingClientRect(); const n = document.querySelector('nav.nav').getBoundingClientRect(); return { unten: b.bottom, nav: n.top < 100 ? innerHeight : n.top, h: innerHeight }; });
      soll(m.unten <= Math.min(m.h, m.nav), JSON.stringify(m));
      await ctx.close();
    });
  } finally {
    await browser.close();
  }
}

const { basis, schliessen } = await pruefserver(WURZEL);
try {
  for (const g of GERAETE) await geraetLauf(g, basis);
} finally {
  await schliessen();
}
console.log(`\n${gezaehlt} Fälle, ${befunde.length} rot.`);
console.log('Nicht geprüft: echtes VoiceOver (einmal von Hand), echte Mail-Zustellung (Live-Durchlauf), Instagram-In-App-Browser (nur über den Bild-Zeigen-Weg nachgestellt), echtes Teilen-Blatt.');
if (gezaehlt === 0) { console.log('🔴 0 Fälle gelaufen'); process.exit(1); }
if (befunde.length) { console.log(befunde.map((b) => `🔴 ${b}`).join('\n')); process.exit(1); }

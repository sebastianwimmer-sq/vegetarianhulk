#!/usr/bin/env node
/**
 * board-check.mjs — Browser-Tore des Vision Boards (Bauplan Abschnitt 10, 05.12.2026).
 *
 *   node scripts/board-check.mjs [--fotos <ordner>] [--alt <entwurfsordner>]
 *
 * Tor 1 Klartext: kein Ziel und kein Schlüssel verlässt den Browser.
 * Tor 3 Zustand: neu laden, frischer Browser mit dem Link, gewählte Ansicht, Löschen.
 * Tor 4 Ein Inhalt: alle drei Ansichten zeigen dieselben Ziele und Haken.
 * Tor 5 Bilder: gemessen an gedrosseltem Netz, kalter Cache; kein Bild breiter als nötig.
 * Dazu: Tastatur (Tab, Enter, Esc), keine Konsolenfehler, EN-Seite.
 * Jedes Tor prüft sich vorher selbst an einem kaputten Fall (muss rot) und einem sauberen (muss grün).
 * Mit --fotos schreibt es Bildschirmfotos (iPhone 15 Pro, iPhone SE in WebKit; Desktop 1440 in Chromium).
 * Exit 1, sobald ein Tor rot ist.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { starte } from './board-vorschau.mjs';

const { chromium, webkit, devices } = await import('/opt/homebrew/lib/node_modules/playwright/index.mjs');
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const FOTOS = arg('--fotos');
const ALT = arg('--alt');
const NETZ = { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 };
const GRENZE_MS = 5000;           // alle sechs Wand-Abzüge sichtbar an langsamem Mobilnetz
const MARKE = 'Watzmann-Pruefwort-7Q';

let rot = 0;
const melde = (ok, text) => { console.log((ok ? '🟢 ' : '🔴 ') + text); if (!ok) rot++; };

// ---------- Prüffunktionen (rein, mit Selbsttest) ----------
export function klartextFunde(protokoll, geheim) {
  return protokoll.filter((p) => geheim.some((g) => g && (p.body.includes(g) || p.pfad.includes(g) || JSON.stringify(p.kopf).includes(g))));
}
export const gleicheListe = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
export const schnellGenug = (ms) => Number.isFinite(ms) && ms <= GRENZE_MS;
export const nichtZuBreit = (bilder) => bilder.filter((b) => b.natur > b.anzeige * b.dpr * 2.2 + 1);

function selbsttest() {
  const fake = [{ body: '{"ct":"abc"}', pfad: '/b', kopf: {} }, { body: `{"ziel":"${MARKE}"}`, pfad: '/b', kopf: {} }];
  melde(klartextFunde(fake, [MARKE]).length === 1 && klartextFunde(fake.slice(0, 1), [MARKE]).length === 0, 'Selbsttest Tor 1: Klartext im Protokoll wird erkannt, Chiffretext nicht');
  melde(!gleicheListe(['a', 'b'], ['a', 'c']) && gleicheListe(['a'], ['a']), 'Selbsttest Tor 4: Abweichung wird erkannt');
  melde(!schnellGenug(9000) && !schnellGenug(NaN) && schnellGenug(1200), 'Selbsttest Tor 5: zu langsam und nicht gemessen sind rot');
  melde(nichtZuBreit([{ natur: 1179, anzeige: 185, dpr: 2 }]).length === 1 && nichtZuBreit([{ natur: 500, anzeige: 185, dpr: 2 }]).length === 0, 'Selbsttest Tor 5: zu breites Bild wird erkannt');
}

async function seite(browser, adresse, pfad = '/board/', opt = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opt });
  const p = await ctx.newPage();
  const fehler = [];
  p.on('pageerror', (e) => fehler.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') fehler.push(m.text()); });
  await p.goto(adresse + pfad);
  await p.waitForSelector('#f-wand, #f-pano, #f-tiefe, #titel.meldung');
  return { ctx, p, fehler };
}
const status = (p) => p.locator('#status').getAttribute('data-s');
const warteStatus = (p, s) => p.waitForFunction((x) => document.getElementById('status')?.dataset.s === x, s, { timeout: 15000 });

async function zieleJeAnsicht(p) {
  return p.evaluate(() => {
    const t = (sel) => [...document.querySelectorAll(sel)].map((e) => e.textContent.trim());
    if (document.getElementById('f-wand')) return { ziele: t('.abzug .ziel'), haken: document.querySelectorAll('.abzug .haken').length };
    if (document.getElementById('f-pano')) return { ziele: t('.streifen .ziel'), haken: document.querySelectorAll('.streifen .marke-h').length };
    return { ziele: t('.tafel .wort'), haken: [...document.querySelectorAll('.tafel .fuss .name')].filter((e) => e.textContent.trim().endsWith('✓')).length };
  });
}

async function torKlartextUndZustand(browser, v) {
  const { ctx, p, fehler } = await seite(browser, v.adresse);
  await p.click('[data-r=panorama]');
  await p.waitForTimeout(2600);
  await p.click('[data-r=wand]');
  await p.waitForTimeout(2600);
  melde((await status(p)) === 'neu' && v.env.protokoll.length === 0, `Neues Board: Ansicht wechseln legt noch nichts beim Server an (${v.env.protokoll.length} Anfragen)`);
  await p.click('.s-berg');
  await p.fill('#f-ziel', MARKE);
  await p.fill('[data-f=wenn]', 'der Wecker klingelt');
  await p.fill('[data-f=dann]', 'stehe ich auf');
  await p.click('[data-geschafft]');
  await p.waitForSelector('#dlg-link[open]', { timeout: 15000 });
  const link = await p.inputValue('.link-feld');
  const schluessel = link.split('#')[1].split('.')[1];
  melde(/#[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}$/.test(link), '„Link sichern“ öffnet sich nach dem ersten Speichern mit vollständigem Link');
  await p.click('#dlg-link [data-dlg-zu]');
  await p.keyboard.press('Escape');
  await warteStatus(p, 'ok');
  const funde = klartextFunde(v.env.protokoll, [MARKE, 'der Wecker klingelt', schluessel]);
  melde(v.env.protokoll.length > 0 && funde.length === 0, `Tor 1 Klartext: ${v.env.protokoll.length} Anfragen, kein Ziel und kein Schlüssel darin${funde.length ? ' — FUND: ' + funde[0].methode + ' ' + funde[0].pfad : ''}`);
  const zeilen = v.env.DB.roh.prepare('SELECT ct FROM boards').all();
  melde(zeilen.length === 1 && !zeilen[0].ct.includes(MARKE), 'Tor 1: in der D1 liegt nur Chiffretext');

  await p.click('[data-r=panorama]');
  await warteStatus(p, 'ok');
  await p.reload();
  await p.waitForSelector('#f-pano');
  melde((await p.locator('.streifen .ziel').first().textContent()) === MARKE, 'Tor 3: nach Neuladen steht das Ziel noch da, Ansicht Panorama bleibt');

  const frisch = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const f = await frisch.newPage();
  await f.goto(link);
  await f.waitForSelector('#f-pano', { timeout: 15000 }).catch(() => {});
  const ok = await f.locator('#f-pano .streifen .ziel').first().textContent().catch(() => '');
  melde(ok === MARKE, 'Tor 3: frischer Browser mit dem Link zeigt dasselbe Board in derselben Ansicht');
  const ohne = await browser.newContext();
  const o = await ohne.newPage();
  await o.goto(v.adresse + '/board/');
  await o.waitForSelector('#f-wand');
  melde(!(await o.content()).includes(MARKE), 'Gegenprobe Tor 3: frischer Browser ohne Link sieht das Board nicht');
  await ohne.close();

  const kaputt = await browser.newContext();
  const k = await kaputt.newPage();
  await k.goto(link.slice(0, -5));
  await k.waitForSelector('#titel.meldung');
  melde(true, 'Unvollständiger Link zeigt eine Meldung statt eines leeren Boards');
  await kaputt.close();

  melde(fehler.length === 0, `Keine Konsolenfehler beim Bearbeiten${fehler.length ? ': ' + fehler[0] : ''}`);
  const id = link.split('#')[1].split('.')[0];
  await f.click('[data-loeschen]');
  await f.click('#dlg-loeschen [data-ja]');
  await f.waitForSelector('#titel.meldung');
  const nach = await fetch(`${v.adresse}/api/b/${id}`);
  melde(nach.status === 404, 'Löschen: nach Ja ist das Board beim Server weg (404)');
  await p.reload();
  await p.waitForSelector('#titel.meldung');
  melde((await p.textContent('#titel.meldung')).length > 10, 'Das andere Gerät sieht danach „gibt es nicht mehr“');
  await frisch.close();
  await ctx.close();
}

async function torEinInhalt(browser, v) {
  const { ctx, p } = await seite(browser, v.adresse);
  const ziele = ['Watzmann', 'Jeden Freitag eine Tour', '', 'Jeden Morgen ein Kapitel', 'Drei Nächte Winterhütte', 'Ruhiger werden'];
  for (let i = 0; i < 6; i++) {
    if (!ziele[i]) continue;
    await p.click(`[data-auf="${i}"]`);
    await p.fill('#f-ziel', ziele[i]);
    if (i === 4) await p.click('[data-geschafft]');
    await p.keyboard.press('Escape');
    if (await p.locator('#dlg-link[open]').count()) await p.click('#dlg-link [data-dlg-zu]');
  }
  const je = {};
  for (const a of ['wand', 'panorama', 'tiefe']) { await p.click(`[data-r=${a}]`); je[a] = await zieleJeAnsicht(p); }
  const leerText = (await p.evaluate(() => document.querySelector('.ziel.leer, .wort.leer')?.textContent.trim())) || '';
  const soll = ziele.map((z) => z || leerText);
  for (const a of Object.keys(je)) melde(gleicheListe(je[a].ziele, soll) && je[a].haken === 1, `Tor 4: ${a} zeigt dieselben 6 Ziele und 1 Haken`);
  await p.evaluate(() => { document.querySelector('.tafel .wort').textContent = 'verfälscht'; });
  melde(!gleicheListe((await zieleJeAnsicht(p)).ziele, soll), 'Gegenprobe Tor 4: eine verfälschte Ansicht wird rot');
  await ctx.close();
}

async function ladezeit(browser, adresse, pfad, sel) {
  const { defaultBrowserType, ...handy } = devices['iPhone 15 Pro'];
  const ctx = await browser.newContext(handy);
  const p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', NETZ);
  const t0 = Date.now();
  await p.goto(adresse + pfad, { waitUntil: 'commit' });
  const ms = await p.waitForFunction((s) => {
    const bilder = [...document.querySelectorAll(s)];
    return bilder.length >= 6 && bilder.every((i) => i.complete && i.naturalWidth > 0);
  }, sel, { timeout: 60000, polling: 50 }).then(() => Date.now() - t0).catch(() => NaN);
  const bytes = await p.evaluate(() => performance.getEntriesByType('resource').filter((e) => e.initiatorType === 'img').reduce((s, e) => s + (e.encodedBodySize || e.transferSize || 0), 0));
  const masse = await p.evaluate((s) => [...document.querySelectorAll(s)].map((i) => ({ natur: i.naturalWidth, anzeige: i.getBoundingClientRect().width, dpr: devicePixelRatio, src: i.currentSrc })), sel);
  await ctx.close();
  return { ms, kb: Math.round(bytes / 1024), masse };
}

async function torBilder(browser, v) {
  const neu = await ladezeit(browser, v.adresse, '/board/', '#f-wand img.bb');
  melde(schnellGenug(neu.ms), `Tor 5: alle 6 Wand-Abzüge geladen nach ${neu.ms} ms (Grenze ${GRENZE_MS} ms; 1,6 Mbit/s, 150 ms, kalter Cache, iPhone 15 Pro), ${neu.kb} KB Bilder`);
  const breit = nichtZuBreit(neu.masse);
  melde(breit.length === 0, `Tor 5: kein Abzug mehr als doppelt so breit wie nötig${breit.length ? ' — ' + breit[0].src : ''}`);
  if (ALT) {
    const a = await starte(0, ALT);
    const alt = await ladezeit(browser, a.adresse, '/', '#f-wand img');
    console.log(`ℹ  Vergleich alter Entwurf, gleiches Netz: ${alt.ms} ms, ${alt.kb} KB Bilder`);
    await a.stopp();
  }
}

async function torTastaturUndEn(browser, v) {
  const { ctx, p } = await seite(browser, v.adresse);
  await p.focus('.s-berg');
  await p.keyboard.press('Enter');
  await p.waitForSelector('body.offen-blatt');
  const fokus = await p.waitForFunction(() => document.activeElement?.id === 'f-ziel', null, { timeout: 3000 }).then(() => 'f-ziel', () => p.evaluate(() => document.activeElement?.id || document.activeElement?.tagName));
  if (fokus !== 'f-ziel') console.log('   Fokus im Blatt: ' + fokus);
  // 05.12.2026: die Umbenennung .kopf→.topbar traf auch .kopfbild, das Kopfbild nahm die ganze Höhe und schob alle Felder aus dem Blick.
  const blatt = await p.evaluate(() => { const b = document.querySelector('.blatt'); const k = b.firstElementChild.getBoundingClientRect(); const f = document.getElementById('f-ziel').getBoundingClientRect(); return { bild: Math.round(k.height), feld: Math.round(f.top - b.getBoundingClientRect().top), hoehe: Math.round(b.getBoundingClientRect().height) }; });
  melde(blatt.bild >= 120 && blatt.bild <= 320 && blatt.feld < blatt.hoehe, `Blatt: Kopfbild ${blatt.bild} px (120–320), Zielfeld ${blatt.feld} px von oben, sichtbar in ${blatt.hoehe} px`);
  await p.keyboard.press('Escape');
  const zu = await p.evaluate(() => !document.body.classList.contains('offen-blatt') && document.activeElement?.classList.contains('s-berg'));
  if (!zu) console.log('   Fokus nach Esc: ' + await p.evaluate(() => document.activeElement?.className || document.activeElement?.tagName));
  melde(fokus === 'f-ziel' && zu, 'Tastatur: Enter öffnet das Blatt mit Fokus im Ziel, Esc schließt und gibt den Fokus zurück');
  await ctx.close();
  const en = await seite(browser, v.adresse, '/en/board/');
  const txt = await en.p.evaluate(() => document.getElementById('titel').textContent + document.querySelector('main').textContent);
  melde(/My year/.test(txt) && /Mountains & sport/.test(txt) && !/Mein Jahr|Gefühl/.test(txt), 'EN-Seite: eigene englische Texte, kein Deutsch in der Fläche');
  melde(en.fehler.length === 0, `EN-Seite ohne Konsolenfehler${en.fehler.length ? ': ' + en.fehler[0] : ''}`);
  await en.ctx.close();
}

async function fotos(v) {
  mkdirSync(FOTOS, { recursive: true });
  const geraete = [['iphone15', webkit, devices['iPhone 15 Pro']], ['se', webkit, devices['iPhone SE']], ['desktop', chromium, { viewport: { width: 1440, height: 900 } }]];
  for (const [name, typ, opt] of geraete) {
    const b = await typ.launch();
    for (const [sprache, pfad] of [['de', '/board/'], ['en', '/en/board/']]) {
      const ctx = await b.newContext(opt);
      const p = await ctx.newPage();
      await p.goto(v.adresse + pfad);
      await p.waitForSelector('#f-wand');
      for (const a of ['wand', 'panorama', 'tiefe']) {
        await p.click(`[data-r=${a}]`);
        await p.waitForTimeout(900);
        await p.evaluate(() => Promise.all([...document.querySelectorAll('img.bb')].filter((i) => i.loading !== 'lazy').map((i) => i.decode().catch(() => {}))));
        await p.screenshot({ path: join(FOTOS, `${name}-${sprache}-${a}.png`) });
        if (sprache === 'de' && a === 'wand') await p.screenshot({ path: join(FOTOS, `${name}-${sprache}-${a}-ganz.png`), fullPage: true });
      }
      if (sprache === 'de') {
        await p.click('[data-r=wand]');
        await p.click('[data-auf="1"]');
        await p.waitForTimeout(800);
        await p.screenshot({ path: join(FOTOS, `${name}-de-blatt.png`) });
        await p.fill('#f-ziel', 'Jeden Freitag eine Tour online');
        await p.waitForSelector('#dlg-link[open]', { timeout: 15000 });
        await p.waitForTimeout(300);
        await p.screenshot({ path: join(FOTOS, `${name}-de-link.png`) });
      }
      await ctx.close();
    }
    await b.close();
  }
  console.log(`ℹ  Bildschirmfotos in ${FOTOS}`);
}

selbsttest();
const v = await starte();
const browser = await chromium.launch();
try {
  await torKlartextUndZustand(browser, v);
  v.env.protokoll.length = 0;
  await torEinInhalt(browser, v);
  await torTastaturUndEn(browser, v);
  await torBilder(browser, v);
  if (FOTOS) await fotos(v);
} catch (e) {
  melde(false, 'Lauf abgebrochen (nicht gemessen): ' + (e && e.message ? e.message.split('\n')[0] : e));
} finally {
  await browser.close();
  await v.stopp();
}
console.log(rot ? `\n🔴 ${rot} rot` : '\n🟢 alle Browser-Tore grün');
process.exit(rot ? 1 : 0);

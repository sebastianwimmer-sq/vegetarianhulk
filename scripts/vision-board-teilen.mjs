#!/usr/bin/env node
/**
 * vision-board-teilen.mjs — Vorschaubild für geteilte Links (og:image, 1200×630) des Vision Boards, DE und EN (04.12.2026).
 * Gezeichnet mit dem echten Board-Renderer (vision-board/zeichnen.js) und den Hausschriften im Browser: links Titel,
 * rechts ein Telefon mit einem Beispiel-Board (Beispieltexte aus texte.js, Motive aus dem eigenen Motivsatz).
 *
 *   node scripts/vision-board-teilen.mjs   schreibt vision-board/img/teilen.jpg und teilen-en.jpg
 */
import { pruefserver } from './pruefserver.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = await import('/opt/homebrew/lib/node_modules/playwright/index.mjs');
const WURZEL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { basis, schliessen } = await pruefserver(WURZEL);
const browser = await chromium.launch();
try {
  const p = await browser.newPage();
  await p.goto(`${basis}/vision-board/`);
  mkdirSync(join(WURZEL, 'vision-board/img'), { recursive: true });
  for (const sprache of ['de', 'en']) {
    const daten = await p.evaluate(async (sp) => {
      const { zeichnen, schriftenLaden } = await import('/vision-board/zeichnen.js');
      const { texte } = await import('/vision-board/texte.js');
      const { leer, neuesZiel } = await import('/vision-board/zustand.js');
      await schriftenLaden();
      const t = texte(sp);
      const bild = async (datei) => createImageBitmap(await (await fetch(`/vision-board/motive/${datei}.webp`)).blob());
      const z = { ...leer(), wort: sp === 'en' ? 'Keep going' : 'Dranbleiben', ziele: [
        { ...neuesZiel('a'), bereich: 'koerper', wunsch: t.wunsch_beispiel, hindernis: t.hindernis_beispiel, schritt: t.schritt_beispiel, bild: { art: 'motiv', ref: 'x' } },
        { ...neuesZiel('b'), bereich: 'glaube', wunsch: sp === 'en' ? 'Read ten minutes every morning' : 'Jeden Morgen zehn Minuten lesen', schritt: sp === 'en' ? 'Phone stays in the kitchen' : 'Handy bleibt in der Küche', bild: { art: 'motiv', ref: 'y' } },
      ] };
      const bilder = new Map([['a', await bild('disziplin-schuhe')], ['b', await bild('glaube-bibel')]]);
      // Board im Handy-Format, dann auf 1200×630 setzen
      const board = new OffscreenCanvas(1170, 2532);
      zeichnen(board.getContext('2d'), z, 'handy', bilder, t);
      const c = document.createElement('canvas'); c.width = 1200; c.height = 630;
      const x = c.getContext('2d');
      // Hintergrund: derselbe Himmel, unscharf und dunkel aus dem Board selbst
      x.filter = 'blur(28px) brightness(0.7)'; x.drawImage(board, 0, 0, 1170, 616, -40, -40, 1280, 710); x.filter = 'none';
      // Telefon rechts, leicht gekippt, mit Schatten und Rahmen
      const h = 560, w = h * 1170 / 2532, px = 790, py = 35;
      x.save(); x.translate(px + w / 2, py + h / 2); x.rotate(-0.035); x.translate(-w / 2, -h / 2);
      x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 50; x.shadowOffsetY = 24;
      const rund = (r, pad) => { x.beginPath(); x.roundRect(-pad, -pad, w + 2 * pad, h + 2 * pad, r); };
      rund(40, 9); x.fillStyle = '#0b120e'; x.fill(); x.shadowColor = 'transparent';
      x.save(); rund(32, 0); x.clip(); x.drawImage(board, 0, 0, w, h); x.restore();
      rund(40, 9); x.strokeStyle = 'rgba(244,234,212,.22)'; x.lineWidth = 1.5; x.stroke(); x.restore();
      // Titel links
      x.fillStyle = '#ecd9a6'; x.font = '500 22px Inter, sans-serif'; x.fillText(t.kicker, 72, 200);
      x.fillStyle = '#f4ead4'; x.font = '600 76px "Playfair Display", serif';
      x.fillText('Vision Board', 70, 300); x.fillText('2027', 70, 385);
      x.fillStyle = 'rgba(244,234,212,.82)'; x.font = '400 26px Inter, sans-serif';
      const unter = sp === 'en' ? ['One word, up to four goals,', 'right on your lock screen.'] : ['Ein Wort, bis zu vier Ziele,', 'direkt auf dem Sperrbildschirm.'];
      unter.forEach((zeile, i) => x.fillText(zeile, 72, 450 + i * 38));
      x.fillStyle = 'rgba(244,234,212,.6)'; x.font = '600 18px Inter, sans-serif'; x.fillText('VEGETARIANHULK.DE', 72, 570);
      return c.toDataURL('image/jpeg', 0.86).split(',')[1];
    }, sprache);
    const datei = join(WURZEL, `vision-board/img/${sprache === 'en' ? 'teilen-en' : 'teilen'}.jpg`);
    writeFileSync(datei, Buffer.from(daten, 'base64'));
    console.log('geschrieben', datei);
  }
} finally {
  await browser.close();
  await schliessen();
}

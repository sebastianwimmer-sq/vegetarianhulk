#!/usr/bin/env node
/* sichtbar-check.mjs — bleibt am Seitenende etwas unsichtbar haengen?
 *
 * WARUM
 * Jede Fläche, die Inhalt zum Einblenden versteckt, kann ihn auch versteckt
 * LASSEN. Das ist ein stiller Ausfall: keine Fehlermeldung, keine Konsole,
 * kein Statuscode — nur ein Besucher, der einen Abschnitt nie zu sehen
 * bekommt. Am 22.09.2026 blieben beim schnellen Durchscrollen Abschnitte
 * ohne `.in` zurueck, einer davon 4.130 px oberhalb der Fensterkante.
 *
 * Genau deshalb wurde beim Umbau auf scroll-gebundene Einblendungen die
 * pauschale Umstellung wieder zurueckgenommen: mit `animation-timeline` blieben
 * auf drei Seiten ganze Abschnitte bei Deckkraft 0, weil der `entry`-Bereich
 * fuer das unterste Element nicht zu Ende zu scrollen ist. Dieses Tor haelt
 * diese Erkenntnis fest, damit sie nicht in einer spaeteren Runde zurueckkommt.
 *
 * DETERMINISTISCH WARTEN, NICHT ZEITFENSTER RATEN. Ein erster Messlauf mit
 * 1,6 s meldete zwei Abschnitte der Live-Startseite als unsichtbar — sie waren
 * nur mitten im Uebergang. Falsch rot ist genauso kaputt wie falsch gruen.
 * Deshalb wird gewartet, bis sich nichts mehr bewegt (getAnimations + zwei
 * ruhige Messungen in Folge), und erst dann gemessen.
 *
 * Aufruf:  node scripts/sichtbar-check.mjs [--live] [--selbsttest]
 */

import { readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pruefserver } from './pruefserver.mjs';

const WURZEL = resolve(import.meta.dirname, '..');
const LIVE = process.argv.includes('--live');
const SELBSTTEST = process.argv.includes('--selbsttest');
const PW = '/opt/homebrew/lib/node_modules/playwright/index.mjs';
const LATTE = 0.95;   // darunter gilt ein Element als nicht lesbar

/* Laeuft noch etwas, auf das sich Warten lohnt? Nur endliche Animationen, die an der Uhr haengen.
   Eine scroll-gebundene (animation-timeline: view()/scroll()) steht im Zustand „running“, solange ihr
   Bereich nicht zu Ende gescrollt ist, also moeglicherweise fuer immer: wer auf sie wartet, laeuft in den Timeout
   (28.12.2026, Schwester-Tor bei social2scale: WebKit blieb bei Fortschritt 0.9999999 stehen). */
const LAEUFT = `document.getAnimations().some((a) => a.playState === 'running'
  && (!a.timeline || a.timeline === document.timeline)
  && a.effect && a.effect.getComputedTiming().iterations !== Infinity)`;

if (SELBSTTEST) {
  /* Fixture im Speicher: eine Seite, auf der ein Block haengen bleibt, muss
     rot werden — eine saubere gruen. Ohne beide Faelle weiss niemand, ob das
     Tor ueberhaupt anschlaegt. */
  let chromium;
  try { ({ chromium } = await import(PW)); }
  catch { console.error(`Playwright nicht gefunden unter ${PW}`); process.exit(2); }
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 900, height: 700 } });

  const bauen = (haengt) => `<style>
    body{margin:0} section{height:800px;background:#123}
    .rv{opacity:0;transition:opacity 120ms}
    ${haengt ? '' : '.rv.in{opacity:1}'}
  </style>
  <section></section><section class="rv in">Text</section>`;

  const messen = async (html) => {
    await p.setContent(html);
    await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await p.waitForTimeout(400);
    return p.evaluate((l) => [...document.querySelectorAll('.rv')]
      .filter((e) => e.offsetParent !== null && +getComputedStyle(e).opacity < l).length, LATTE);
  };

  const kaputt = await messen(bauen(true));
  const sauber = await messen(bauen(false));

  /* Ruhe-Regel: scroll-gebunden zaehlt nicht, an der Uhr zaehlt, endlos zaehlt nicht. */
  const ruhe = async (regel) => {
    await p.setContent(`<style>@keyframes k{from{opacity:.2}to{opacity:1}}
      body{margin:0;height:3000px} div{height:300px;margin-top:300px;${regel}}</style><div>Text</div>`);
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    return { laeuft: await p.evaluate(LAEUFT), alle: await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length) };
  };
  const scroll = await ruhe('animation:k linear both;animation-timeline:scroll()');
  const uhr = await ruhe('animation:k 30s linear');
  const endlos = await ruhe('animation:k 1s linear infinite');
  await b.close();

  for (const [name, m] of [['scroll-gebunden', scroll], ['an der Uhr', uhr], ['endlos', endlos]])
    if (m.alle !== 1) { console.error(`✗ SELBSTTEST: Probe „${name}“ laeuft gar nicht (${m.alle}), nicht gemessen.`); process.exit(1); }
  if (scroll.laeuft) { console.error('✗ SELBSTTEST: scroll-gebundene Animation haelt die Ruhe auf.'); process.exit(1); }
  if (!uhr.laeuft) { console.error('✗ SELBSTTEST: laufende Einblendung an der Uhr uebersehen.'); process.exit(1); }
  if (endlos.laeuft) { console.error('✗ SELBSTTEST: Endlos-Animation haelt die Ruhe auf.'); process.exit(1); }

  if (kaputt !== 1) { console.error(`✗ SELBSTTEST: haengender Block nicht erkannt (${kaputt}).`); process.exit(1); }
  if (sauber !== 0) { console.error(`✗ SELBSTTEST: sauberer Block faelschlich gemeldet (${sauber}).`); process.exit(1); }
  console.log('✓ Selbsttest: haengender Block wird rot, sauberer bleibt gruen, Ruhe zaehlt nur Animationen an der Uhr.');
  process.exit(0);
}

let chromium;
try { ({ chromium } = await import(PW)); }
catch { console.error(`Playwright nicht gefunden unter ${PW}`); process.exit(2); }

/* Eigener Server auf freiem Port — siehe pruefserver.mjs (28.09.2026). */
let server = null;
let BASIS = 'https://vegetarianhulk.de';
if (!LIVE) { server = await pruefserver(WURZEL); BASIS = server.basis; }

const seiten = [];
for (const d of readdirSync(WURZEL)) if (d.endsWith('.html')) seiten.push('/' + d);
for (const d of readdirSync(WURZEL, { withFileTypes: true })) {
  if (d.isDirectory() && existsSync(join(WURZEL, d.name, 'index.html')) && !d.name.startsWith('.'))
    seiten.push(`/${d.name}/`);
}
for (const d of readdirSync(join(WURZEL, 'touren'), { withFileTypes: true })) {
  if (d.isDirectory() && existsSync(join(WURZEL, 'touren', d.name, 'index.html')))
    seiten.push(`/touren/${d.name}/`);
}

const browser = await chromium.launch();
const befunde = [];
const unruhig = [];
let geprueft = 0;

for (const pfad of seiten) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  try {
    /* Ein Ladefehler ist nicht die Eigenschaft, die hier geprueft wird — ein
       zweiter Versuch, erst dann Befund. */
    await page.goto(BASIS + pfad, { waitUntil: 'domcontentloaded', timeout: 20000 })
      .catch(() => page.goto(BASIS + pfad, { waitUntil: 'domcontentloaded', timeout: 30000 }));
    await page.evaluate(async () => {
      for (let y = 0; y <= document.body.scrollHeight; y += 400) {
        window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 30));
      }
      window.scrollTo(0, document.body.scrollHeight);
    });
    await page.evaluate(`window.__laeuft = () => ${LAEUFT}`);
    /* Warten, bis Ruhe ist: zwei gleiche Messungen in Folge und keine
       laufende Animation mehr. Kein geratenes Zeitfenster. */
    await page.waitForFunction(() => {
      const zahl = [...document.querySelectorAll('.rv,.st,.zug')]
        .filter((e) => e.offsetParent !== null && +getComputedStyle(e).opacity < 0.95).length;
      /* Endlos-Animationen (Scroll-Hinweis, Puls, Lava) laufen per Definition
         immer — mit ihnen kam die Ruhe nie, jede Seite lief in den Timeout und
         wurde dann mitten in einer Einblendung gemessen. */
      const laeuft = window.__laeuft();
      window.__letzte = window.__letzte === undefined ? -1 : window.__vor;
      window.__vor = zahl;
      /* Die Seite scrollt weich (html { scroll-behavior: smooth }): der letzte Sprung nach unten
         ist dann noch unterwegs. Auf einer Seite, deren einzige Einblendung ganz unten sitzt und
         auf der sonst nichts laeuft, kam die „Ruhe“ nach zwei Bildern – gemessen wurde, bevor die
         Seite unten war (Weihnachtsmarkt-Radar 16.11.2026: Block meldete 0.00, erschien aber).
         Ruhe heisst deshalb auch: unten angekommen. */
      const unten = Math.abs(scrollY + innerHeight - document.documentElement.scrollHeight) < 4;
      return !laeuft && unten && window.__letzte === zahl;
    }, null, { timeout: 15000 }).catch(() => { unruhig.push(pfad); /* wird unten trotzdem gemessen, aber genannt */ });

    const offen = await page.evaluate((l) => [...document.querySelectorAll('.rv,.st,.zug')]
      .filter((e) => e.offsetParent !== null && +getComputedStyle(e).opacity < l)
      .map((e) => `${e.tagName.toLowerCase()}.${[...e.classList].slice(0, 2).join('.')} `
        + `(${(+getComputedStyle(e).opacity).toFixed(2)})`), LATTE);

    geprueft++;
    if (offen.length) befunde.push(`${pfad}: ${offen.length} unsichtbar — ${offen.slice(0, 4).join(', ')}`);
  } catch (e) {
    befunde.push(`${pfad}: nicht ladbar (${e.message.split('\n')[0]})`);
  }
  await page.close();
}

await browser.close();
if (server) await server.schliessen();

if (unruhig.length) console.log(`🟡 ${unruhig.length} Seite(n) kamen in 15 s nicht zur Ruhe, dort im Lauf gemessen: ${unruhig.slice(0, 6).join(', ')}`);

if (befunde.length) {
  console.error(`✗ sichtbar-check: ${befunde.length} Seite(n) mit haengendem Inhalt:`);
  befunde.forEach((b) => console.error(`    ${b}`));
  console.error('\n  Inhalt, der nie sichtbar wird, ist schlimmer als eine ruhige Seite.');
  console.error('  Scroll-gebundene Einblendungen NIE pauschal auf `.rv` — der `entry`-Bereich');
  console.error('  ist fuer das unterste Element einer Seite nicht zu Ende zu scrollen.');
  process.exit(1);
}
console.log(`✓ sichtbar-check: ${geprueft} Seiten durchgescrollt, nichts bleibt unsichtbar.`);

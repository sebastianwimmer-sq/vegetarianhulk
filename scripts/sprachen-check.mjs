#!/usr/bin/env node
/**
 * Tor: jede deutsche Besucherseite hat eine AKTUELLE englische Schwester
 * (vegetarianhulk.de 20.10.2026, Sebi: „als fixen Haken für die Zukunft“).
 *
 * Rot, wenn fuer ein Paar aus scripts/sprachen.mjs
 *  - die EN-Seite fehlt,
 *  - ihr Stempel (<meta name="vh-quelle">) nicht zum heutigen DE-Text passt
 *    → DE wurde geaendert, EN nicht nachgezogen,
 *  - lang-Attribut, hreflang-Kopf oder Umschalter nicht stimmen,
 *  - auf der EN-Seite noch deutscher Text steht,
 *  - eine der beiden Adressen in sitemap.xml fehlt.
 *
 * Nachziehen: EN-Seite anpassen, dann `node scripts/sprachen-stempel.mjs <en-pfad>`
 * und `node scripts/sprachen-bauen.mjs`.
 *
 * Aufruf: node scripts/sprachen-check.mjs [--wurzel=<dir>] | --selbsttest
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  DOMAIN, PAARE, STEMPEL_MUSTER, datei, enZiel, kopfZeilen, sichtbarerText, stempelZeile, textHash,
} from './sprachen.mjs';

// Ab so vielen deutschen Funktionswoertern im sichtbaren Text gilt eine EN-Seite
// als nicht fertig uebersetzt. Umlaute zaehlen bewusst NICHT: die Seiten handeln
// von Bayern — Königssee, Hörndlwand, Adlgaß heissen auf Englisch genauso.
const MAX_DEUTSCH = 2;
const DEUTSCH = /\b(und|der|die|das|nicht|mit|für|dein|deine|wir|du|ist|zum|zur|bei|eine?|auf|von|den|dem|noch|auch|sich|ich|mein|meine)\b/g;

const lies = (wurzel, pfad) => readFileSync(join(wurzel, datei(pfad)), 'utf8');

/** Linkziele einer Seite, relativ aufgeloest; Umschalter und erzeugte Sprach-Bloecke zaehlen nicht. */
function linkZiele(html, pfad) {
  const ohne = html.replace(/<!-- SPRACHE:(\w+) -->[\s\S]*?<!-- \/SPRACHE:\1 -->/g, '');
  return [...ohne.matchAll(/<a\b(?![^>]*class="[^"]*\bsprache\b)[^>]*\bhref="([^"]+)"/g)].map((m) => {
    const h = m[1];
    if (!h.startsWith('/') && !h.startsWith('.') && !/^[a-z0-9-]+\//i.test(h)) return h;
    const u = new URL(h, `https://vegetarianhulk.de${pfad}`);
    return u.pathname + u.search + u.hash;
  });
}

/**
 * 1:1: jeder Link der DE-Seite steht auf der EN-Seite als Link auf seine EN-Schwester, gleich oft —
 * und die EN-Seite hat keinen Weg, den die DE-Seite nicht hat (vorher: alle EN-Seiten fuehrten
 * zum deutschen Newsletter, 25.10.2026).
 */
function wegeBefunde(de, en, deHtml, enHtml) {
  const rest = linkZiele(enHtml, en);
  const fehlt = [];
  for (const h of linkZiele(deHtml, de)) {
    const soll = enZiel(h);
    const i = soll === null ? -1 : rest.indexOf(soll);
    if (i >= 0) rest.splice(i, 1);
    else fehlt.push(soll === null ? `${h} (ohne englische Schwester)` : soll);
  }
  const b = [];
  if (fehlt.length) b.push(`${en}: anderer Weg hinter dem Knopf — fehlt ${[...new Set(fehlt)].slice(0, 5).join(', ')}`);
  if (rest.length) b.push(`${en}: Weg, den ${de} nicht hat — ${[...new Set(rest)].slice(0, 5).join(', ')}`);
  return b;
}

function pruefePaar(wurzel, { de, en }, sitemap) {
  const befunde = [];
  if (!existsSync(join(wurzel, datei(de)))) return [`${de}: deutsche Seite fehlt (scripts/sprachen.mjs zeigt ins Leere)`];
  if (!existsSync(join(wurzel, datei(en)))) return [`${de}: englische Schwester ${en} fehlt`];

  const deHtml = lies(wurzel, de);
  const enHtml = lies(wurzel, en);

  const stempel = enHtml.match(STEMPEL_MUSTER);
  if (!stempel) befunde.push(`${en}: kein Stempel <meta name="vh-quelle"> — nie gegen ${de} abgeglichen`);
  else if (stempel[1] !== de) befunde.push(`${en}: Stempel zeigt auf ${stempel[1]} statt ${de}`);
  else if (stempel[2] !== textHash(deHtml)) {
    befunde.push(`${en}: veraltet — ${de} wurde nach der Übersetzung geändert (Stempel ${stempel[2]}, heute ${textHash(deHtml)})`);
  }

  if (!/<html lang="de"/.test(deHtml)) befunde.push(`${de}: <html lang="de"> fehlt`);
  if (!/<html lang="en"/.test(enHtml)) befunde.push(`${en}: <html lang="en"> fehlt`);
  if (/<meta property="og:locale" content="de_DE">/.test(enHtml)) befunde.push(`${en}: og:locale steht noch auf de_DE`);

  for (const [pfad, html] of [[de, deHtml], [en, enHtml]]) {
    const soll = kopfZeilen(pfad, wurzel);
    if (!html.includes(`<!-- SPRACHE:KOPF -->\n${soll}\n<!-- /SPRACHE:KOPF -->`)) {
      befunde.push(`${pfad}: hreflang-Kopf fehlt oder veraltet (node scripts/sprachen-bauen.mjs)`);
    }
  }

  const ziel = (von, nach) => new RegExp(`<a class="[^"]*\\bsprache\\b[^"]*" href="${nach}" hreflang=`);
  if (!ziel(de, en).test(deHtml)) befunde.push(`${de}: Umschalter zu ${en} fehlt`);
  if (!ziel(en, de).test(enHtml)) befunde.push(`${en}: Umschalter zu ${de} fehlt`);

  befunde.push(...wegeBefunde(de, en, deHtml, enHtml));

  const reste = sichtbarerText(enHtml).match(DEUTSCH) ?? [];
  if (reste.length > MAX_DEUTSCH) {
    befunde.push(`${en}: ${reste.length} deutsche Wörter im sichtbaren Text (${[...new Set(reste)].slice(0, 8).join(', ')})`);
  }

  // Ein Paar, das beide Seiten auf noindex stellt (Partner pausiert, scripts/kanal.mjs), gehört nicht in die Sitemap.
  const ohneIndex = (h) => /<meta[^>]+name=["']robots["'][^>]*content=["'][^"']*noindex/i.test(h);
  const beideNoindex = ohneIndex(deHtml) && ohneIndex(enHtml);
  for (const pfad of [de, en]) {
    if (sitemap === null) continue;
    const drin = sitemap.includes(`<loc>${DOMAIN}${pfad}</loc>`);
    if (!beideNoindex && !drin) befunde.push(`${pfad}: fehlt in sitemap.xml`);
    if (beideNoindex && drin) befunde.push(`${pfad}: noindex, steht aber in sitemap.xml`);
  }
  return befunde;
}

export function pruefe(wurzel, paare = PAARE) {
  const sitemapDatei = join(wurzel, 'sitemap.xml');
  const sitemap = existsSync(sitemapDatei) ? readFileSync(sitemapDatei, 'utf8') : null;
  const befunde = paare.flatMap((p) => pruefePaar(wurzel, p, sitemap));
  if (sitemap === null) befunde.push('sitemap.xml fehlt');
  return befunde;
}

// ── Selbsttest: kaputte Faelle muessen rot werden, und zwar aus dem richtigen Grund ──

function baue(wurzel, dateien) {
  for (const [pfad, inhalt] of Object.entries(dateien)) {
    mkdirSync(dirname(join(wurzel, pfad)), { recursive: true });
    writeFileSync(join(wurzel, pfad), inhalt);
  }
}

function sauber(wurzel, paar) {
  const de = `<html lang="de"><head></head><body><p>Wir bauen deinen Auftritt und das bleibt so.</p><a href="/touren/">Touren</a>`
    + `<a class="sprache" href="${paar.en}" hreflang="en">English</a></body></html>`;
  baue(wurzel, { [datei(paar.de)]: de, [datei(paar.en)]: '<html lang="en"><head></head><body></body></html>' });
  const en = `<html lang="en"><head>${stempelZeile(paar.de, de)}</head><body><p>We build your presence.</p><a href="/en/hikes/">Hikes</a>`
    + `<a class="sprache" href="${paar.de}" hreflang="de">Deutsch</a></body></html>`;
  const mitKopf = (html, pfad) => html.replace('</head>', `<!-- SPRACHE:KOPF -->\n${kopfZeilen(pfad, wurzel)}\n<!-- /SPRACHE:KOPF -->\n</head>`);
  baue(wurzel, {
    [datei(paar.de)]: mitKopf(de, paar.de),
    [datei(paar.en)]: mitKopf(en, paar.en),
    'sitemap.xml': `<urlset><url><loc>${DOMAIN}${paar.de}</loc></url><url><loc>${DOMAIN}${paar.en}</loc></url></urlset>`,
  });
}

function selbsttest() {
  const paar = PAARE.find((p) => p.de === '/touren/fellhorn/');
  const faelle = [
    { name: 'sauber', kaputt: () => {}, erwartet: null },
    { name: 'EN fehlt', kaputt: (w) => rmSync(join(w, datei(paar.en))), erwartet: /englische Schwester .* fehlt/ },
    {
      name: 'DE geändert, EN nicht',
      kaputt: (w) => {
        const f = join(w, datei(paar.de));
        writeFileSync(f, readFileSync(f, 'utf8').replace('das bleibt so', 'das ist neu'));
      },
      erwartet: /veraltet/,
    },
    {
      name: 'hreflang fehlt',
      kaputt: (w) => {
        const f = join(w, datei(paar.en));
        writeFileSync(f, readFileSync(f, 'utf8').replace(/<link rel="alternate" hreflang="de"[^>]*>\n/, ''));
      },
      erwartet: /hreflang-Kopf/,
    },
    {
      name: 'Deutsch übrig',
      kaputt: (w) => {
        const f = join(w, datei(paar.en));
        writeFileSync(f, readFileSync(f, 'utf8').replace('We build your presence.', 'Wir bauen für dich und mit dir die Seite.'));
      },
      erwartet: /deutsche Wörter/,
    },
    {
      name: 'EN als deutsch markiert',
      kaputt: (w) => {
        const f = join(w, datei(paar.en));
        writeFileSync(f, readFileSync(f, 'utf8').replace('<head>', '<head><meta property="og:locale" content="de_DE">'));
      },
      erwartet: /og:locale steht noch auf de_DE/,
    },
    {
      name: 'Umschalter fehlt',
      kaputt: (w) => {
        const f = join(w, datei(paar.de));
        writeFileSync(f, readFileSync(f, 'utf8').replace(/<a class="sprache"[^>]*>English<\/a>/, ''));
      },
      erwartet: /Umschalter zu/,
    },
    {
      name: 'EN-Knopf führt auf die deutsche Seite',
      kaputt: (w) => {
        const f = join(w, datei(paar.en));
        writeFileSync(f, readFileSync(f, 'utf8').replace('<a href="/en/hikes/">', '<a href="/touren/">'));
      },
      erwartet: /anderer Weg hinter dem Knopf — fehlt \/en\/hikes\//,
    },
  ];
  let rot = 0;
  for (const fall of faelle) {
    const w = mkdtempSync(join(tmpdir(), 'sprachen-check-'));
    try {
      sauber(w, paar);
      fall.kaputt(w);
      const befunde = pruefe(w, [paar]);
      const ok = fall.erwartet === null ? befunde.length === 0 : befunde.some((b) => fall.erwartet.test(b));
      const bild = befunde.length ? befunde.join(' | ') : 'keine Befunde';
      console.log(`${ok ? '✓' : '✗'} ${fall.name}: ${bild}`);
      if (!ok) rot++;
    } finally {
      rmSync(w, { recursive: true, force: true });
    }
  }
  return rot;
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--selbsttest')) {
    const rot = selbsttest();
    console.log(rot ? `✗ Selbsttest sprachen-check: ${rot} Fall/Fälle falsch` : '✓ Selbsttest sprachen-check');
    process.exit(rot ? 1 : 0);
  }
  const arg = process.argv.find((a) => a.startsWith('--wurzel='));
  const wurzel = arg ? arg.slice('--wurzel='.length) : process.cwd();
  const befunde = pruefe(wurzel);
  if (befunde.length) {
    console.log(`✗ sprachen-check: ${befunde.length} Befund(e)`);
    for (const b of befunde) console.log(`  - ${b}`);
    process.exit(1);
  }
  console.log(`✓ sprachen-check: ${PAARE.length} Seitenpaare zweisprachig und aktuell`);
}

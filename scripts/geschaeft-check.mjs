#!/usr/bin/env node
/**
 * geschaeft-check.mjs — vegetarianhulk.de ist ab 2027 rein privat: keine Partnerkennung, kein Code, kein Partnername,
 * kein Werbehinweis und kein Weg zu den beendeten Geschäftsseiten (Sebi 31.12.2026: „alles was mit business halt zu
 * tun hat“, VH-Beitrag: „ab 2027 … ohne codes und ohne werbung“).
 *
 * Geprüft wird alles, was ausgeliefert wird oder als Mail rausgeht: Seiten, Skripte, Styles, Texte und
 * email-templates/ + mail-templates/. HTML-Kommentare zählen mit (sie werden mit ausgeliefert).
 * Ausgenommen, bewusst und einzeln:
 *   - impressum.html, datenschutz.html: Rechtstexte ändert nur die Kanzlei (Fragen in der Kanzlei-Liste).
 *   - die Weiterleitungen an den alten Adressen (ALTE_ADRESSEN): sie sind der Rückweg alter Beiträge und Links.
 *   - scripts/, workers/, docs/, *.md, vendor/: intern bzw. fremder Code.
 *
 *   node scripts/geschaeft-check.mjs              Exit 1 bei Fund
 *   node scripts/geschaeft-check.mjs --selbsttest  Rot- und Grün-Fälle
 */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENDUNGEN = /\.(html?|js|mjs|css|xml|txt|json|webmanifest)$/i;
const INTERN = /^(scripts|workers|docs|node_modules|vendor|\.github|\.superpowers|_pausiert)\/|\.md$/;
const RECHTSTEXTE = new Set(['impressum.html', 'datenschutz.html']);
/** Alte Adressen der beendeten Seiten: dort steht nur noch eine Weiterleitung auf eine private Seite. */
export const ALTE_ADRESSEN = Object.freeze({
  'partner-picks/index.html': '/touren/',
  'lieblingsprodukte.html': '/touren/',
  'lieblingsprodukte/index.html': '/touren/',
  'codes/index.html': '/touren/',
  'go/nature-heart/index.html': '/touren/',
  'go/alpin-loacker/index.html': '/touren/',
  'go/amazon/index.html': '/touren/',
  'kooperationen.html': '/',
  'anfrage.html': '/',
  'en/partner-picks/index.html': '/en/hikes/',
  'en/brands/index.html': '/en/',
  'en/brand-inquiry/index.html': '/en/',
});

const SEITEN = '(?:en\\/)?(?:partner-picks|kooperationen|brands|anfrage|brand-inquiry|lieblingsprodukte|codes)';
export const MUSTER = Object.freeze([
  ['Partnerkennung', /amazon\.(?:de|com|co\.uk|at)\/(?:dp|gp\/product)\/|[?&]tag=[a-z0-9-]+-2[01]\b|\bamzn\.(?:to|eu)\b|linkCode=/i],
  ['Weg über /go/', /["'(]\/go\/[a-z0-9-]+/i],
  ['Weg zu beendeter Seite', new RegExp(`["'(](?:https?:\\/\\/(?:www\\.)?vegetarianhulk\\.de)?\\/${SEITEN}(?:[\\/."'?#)]|$)`, 'i')],
  ['Partnername oder Code', /nature[ -]?heart|alpin[ -]?loacker|rabatt-?codes?|discount codes?|code vegetarianhulk/i],
  ['Werbehinweis', /affiliate|amazon-partner|amazon associate|#ad\b|\bwerbung\b|\banzeige\b/i],
]);

export function funde(name, text) {
  return text.split('\n').flatMap((zeile, i) => MUSTER.filter(([, re]) => re.test(zeile))
    .map(([was]) => `${name}:${i + 1}: ${was}: ${zeile.trim().slice(0, 110)}`));
}

/** Die Weiterleitung an einer alten Adresse: nur Ziel, noindex, kein Partner, kein Grund. */
export function weiterleitungFunde(name, text, ziel) {
  const f = [];
  if (!text.includes(`content="0; url=${ziel}"`)) f.push(`${name}: leitet nicht auf ${ziel}`);
  if (!/name="robots" content="noindex/.test(text)) f.push(`${name}: Weiterleitung ohne noindex`);
  if (/pause|bald wieder|beendet|eingestellt|nicht mehr/i.test(text)) f.push(`${name}: Weiterleitung nennt einen Grund`);
  return f.concat(funde(name, text.replace(new RegExp(ziel.replace(/\//g, '\\/'), 'g'), '')));
}

function selbsttest() {
  const faelle = [
    ['Amazon-Link mit Kennung rot', funde('a.html', '<a href="https://www.amazon.de/dp/B0DDL8WGH5?tag=vegetarianhul-21">').length >= 1],
    ['Kurzlink amzn.to rot', funde('b.js', "var u = 'https://amzn.to/3xyz';").length === 1],
    ['/go/-Brücke rot', funde('c.html', '<a href="/go/amazon/?to=x">').length >= 1],
    ['Menüpunkt Brands rot', funde('d.html', '<a href="/kooperationen.html">Brands</a>').length === 1],
    ['EN-Picks rot', funde('e.html', '<a href="/en/partner-picks/">P&amp;P</a>').length === 1],
    ['auskommentierter Link rot', funde('f.html', '<!-- <a href="/partner-picks/">P&amp;P</a> -->').length === 1],
    ['Partnername rot', funde('g.html', 'Stöcke von Alpin Loacker').length === 1],
    ['Code rot', funde('h.js', 'text: "Code VEGETARIANHULK im Warenkorb"').length === 1],
    ['Werbehinweis rot', funde('i.html', '<span>Werbung</span> Affiliate-Links').length === 1],
    ['Tourenlink grün', funde('j.html', '<a href="/touren/">Hulk Hikes</a> <a href="/newsletter">News</a>').length === 0],
    ['Produkt ohne Link grün', funde('k.html', '<b>Stöcke</b> — bergab Gold wert').length === 0],
    ['„Brandung“ und „codes“-Wort ohne Pfad grün', funde('l.html', 'Brandung am See, encodeURIComponent(x)').length === 0],
    ['Weiterleitung sauber grün', weiterleitungFunde('m.html', '<meta http-equiv="refresh" content="0; url=/touren/"><meta name="robots" content="noindex,follow"><a href="/touren/">Hulk Hikes</a>', '/touren/').length === 0],
    ['Weiterleitung mit Grund rot', weiterleitungFunde('n.html', '<meta http-equiv="refresh" content="0; url=/touren/"><meta name="robots" content="noindex,follow">Partner machen Pause', '/touren/').length === 1],
    ['Weiterleitung mit Partnerlink rot', weiterleitungFunde('o.html', '<meta http-equiv="refresh" content="0; url=/touren/"><meta name="robots" content="noindex,follow"><a href="/partner-picks/">x</a>', '/touren/').length === 1],
  ];
  for (const [titel, ok] of faelle) console.log(ok ? '🟢' : '🔴', titel);
  return faelle.every(([, ok]) => ok) ? 0 : 1;
}

if (process.argv.includes('--selbsttest')) process.exit(selbsttest());
const dateien = execFileSync('git', ['-C', WURZEL, 'ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
  .split('\n').filter((d) => d && ENDUNGEN.test(d) && !INTERN.test(d) && !RECHTSTEXTE.has(d));
if (!dateien.length) { console.log('🔴 nicht gemessen: keine Ausgabe-Dateien gefunden'); process.exit(1); }
const alle = [];
let weiter = 0;
for (const d of dateien) {
  let text;
  try { text = readFileSync(join(WURZEL, d), 'utf8'); } catch { continue; } // gelöscht, aber noch im Index
  if (ALTE_ADRESSEN[d]) { alle.push(...weiterleitungFunde(d, text, ALTE_ADRESSEN[d])); weiter++; } else alle.push(...funde(d, text));
}
for (const [d] of Object.entries(ALTE_ADRESSEN)) if (!dateien.includes(d)) alle.push(`${d}: alte Adresse ohne Weiterleitung (endet im Leeren)`);
for (const f of alle) console.log('🔴', f);
console.log(alle.length ? `🔴 Geschäft auf der privaten Website: ${alle.length} Fund(e)`
  : `🟢 kein Geschäft in ${dateien.length} Dateien, ${weiter} alte Adressen leiten weiter (Rechtstexte ausgenommen: ${[...RECHTSTEXTE].join(', ')})`);
process.exit(alle.length ? 1 : 0);

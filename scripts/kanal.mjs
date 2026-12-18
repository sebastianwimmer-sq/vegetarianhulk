#!/usr/bin/env node
/**
 * Kanal und Partner an EINER Stelle (Sebi 18.12.2026: @vegetarianhulk wird privat,
 * der Geschäftskanal heißt @vegetarianhulkbusiness; Partnerschaften pausieren).
 *
 * KANAL.handle   Instagram-Konto, auf das die Website, die Mails und die strukturierten
 *                Daten zeigen. Jede Nennung eines bekannten VH-Kontos wird darauf gestempelt.
 * KANAL.partnerAn  false = Partner-/Brand-Seiten pausiert: die Originale liegen unter
 *                _pausiert/<pfad> (von Jekyll ausgeschlossen, nichts gelöscht), an ihrer Stelle
 *                steht eine neutrale Seite (noindex), Links darauf sind auskommentiert
 *                (<!--kanal:partner … -->), nav.js/v3.js lesen PARTNER_AN.
 *                true = alles zurück wie vorher.
 *
 *   node scripts/kanal.mjs              anwenden (idempotent)
 *   node scripts/kanal.mjs --pruefen    Tor: Stand entspricht KANAL (Exit 1 sonst)
 *   node scripts/kanal.mjs --liste      zeigt, was der Schalter wegnimmt (Zahlen)
 *   node scripts/kanal.mjs --selbsttest
 *   node scripts/kanal.mjs --setzen handle=workinghulk partner=an   schreibt die Konstante und wendet an
 *
 * Danach: node scripts/en-flaechen.mjs && node scripts/sprachen-bauen.mjs &&
 *         python3 scripts/sitemap-bauen.py && ./scripts/premium-check.sh
 * Datenschutz bleibt bewusst ausgenommen: Rechtstext geht nur mit Sebis Blick
 * (Entwurf: docs/kanaltrennung/datenschutz-entwurf.md).
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const KANAL = Object.freeze({ handle: 'workinghulk', partnerAn: true });

/** Alle Konten, die je für VH genannt wurden; jedes wird auf KANAL.handle gestempelt. */
export const BEKANNT = Object.freeze(['vegetarianhulk', 'vegetarianhulkbusiness', 'workinghulk']);

/** Alte und verworfene Namen, die nirgends stehen dürfen: sidequest (umbenannt), artificialhulk (Sebi 18.12. abends: Geschäftskanal heißt @workinghulk). */
export const ROT_KONTEN = Object.freeze(['sebastiansidequest', 'artificialhulk']);
const RE_ROT = new RegExp(`(?:instagram\\.com/|@)(?:${ROT_KONTEN.join('|')})(?![A-Za-z0-9_])`, 'gi');

/** Nennungen eines alten Kontos (für das Tor). */
export function rotNennungen(text) {
  return [...text.matchAll(RE_ROT)].map((m) => m[0]);
}

/** Seiten und Daten, die der Partner-Schalter beiseitelegt. */
export const PAUSIERT_SEITEN = Object.freeze([
  'partner-picks/index.html', 'en/partner-picks/index.html', 'codes/index.html',
  'lieblingsprodukte.html', 'lieblingsprodukte/index.html',
  'go/nature-heart/index.html', 'go/alpin-loacker/index.html', 'go/amazon/index.html',
  'kooperationen.html', 'en/brands/index.html', 'anfrage.html', 'en/brand-inquiry/index.html',
  'codes-links/index.html', 'en/codes-links/index.html',
]);
export const PAUSIERT_DATEN = Object.freeze(['codes/partners.js', 'lieblingsprodukte/products.js', 'js/partner-picks.js']);
export const PAUSE_ORDNER = '_pausiert'; // Unterstrich: Jekyll liefert ihn nie aus, Abnahme-Tor zählt ihn nicht als Seite
const EN_SEITEN = new Set(['en/partner-picks/index.html', 'en/brands/index.html', 'en/brand-inquiry/index.html']);

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
/** Nie gestempelt: Rechtstext (Entwurf separat), Werkzeuge, Doku, Fremdcode, Beiseitegelegtes. */
const AUSGENOMMEN = /^(\.git|docs|vendor|node_modules|scripts|workers|release|_pausiert)(\/|$)|^datenschutz\.html$/;
const ENDUNGEN = /\.(html|js|json|txt|xml)$/;

const KONTO = BEKANNT.map((h) => h.replace(/\./g, '\\.')).sort((a, b) => b.length - a.length).join('|');
const RE_URL = new RegExp(`https?://(?:www\\.)?instagram\\.com/(?:${KONTO})(?![A-Za-z0-9_.])/?`, 'g');
const RE_AT = new RegExp(`(?<![A-Za-z0-9_.])@(?:${KONTO})(?![A-Za-z0-9_]|\\.[A-Za-z])`, 'g');

/** Stempelt jede VH-Konto-Nennung auf das eine Konto. */
export function stempeln(text, handle = KANAL.handle) {
  return text.replace(RE_URL, `https://www.instagram.com/${handle}/`).replace(RE_AT, `@${handle}`);
}

/** Konto-Nennungen, die nicht dem Soll entsprechen (für das Tor). */
export function fremdeNennungen(text, handle = KANAL.handle) {
  const aus = [];
  for (const m of text.matchAll(RE_URL)) if (!m[0].replace(/\/$/, '').endsWith('/' + handle)) aus.push(m[0]);
  for (const m of text.matchAll(RE_AT)) if (m[0] !== '@' + handle) aus.push(m[0]);
  return aus;
}

// Ziele, die mit dem Schalter verschwinden (absolut oder vom Wurzelpfad aus).
const ZIEL = '(?:https://vegetarianhulk\\.de)?/(?:go/[a-z-]+/?|codes/?|partner-picks/?|en/partner-picks/?|lieblingsprodukte(?:\\.html|/)?|kooperationen\\.html|en/brands/?|anfrage\\.html|en/brand-inquiry/?)(?:[#?][^"]*)?';
const A = `<a\\b[^>]*\\bhref="${ZIEL}"[^>]*>[\\s\\S]*?</a>`;
const RE_LI = new RegExp(`<li\\b[^>]*>\\s*${A}\\s*</li>`, 'g');
const RE_A = new RegExp(`(?:&nbsp;·&nbsp;\\s*)?${A}(?:<i>·</i>)?`, 'g');
const RE_HUELLE = /<!--kanal:partner ([\s\S]*?) -->/g;
const RE_OFFEN = new RegExp(`<a\\b[^>]*\\bhref="${ZIEL}"`, 'g');

/** Schaltet Links auf Partner-Ziele in einem HTML-Text ein (auspacken) oder aus (einpacken). */
export function linksSchalten(html, an = KANAL.partnerAn) {
  const offen = html.replace(RE_HUELLE, '$1');
  if (an) return offen;
  const huelle = (s) => `<!--kanal:partner ${s} -->`;
  const teile = offen.replace(RE_LI, huelle).split(RE_HUELLE);
  // split mit Fanggruppe: ungerade Stellen sind schon eingepackt.
  return teile.map((t, i) => (i % 2 ? huelle(t) : t.replace(RE_A, huelle))).join('');
}

/* Zahlen der Brands-Seiten (Follower, Reichweite, Publikum) gehören zu @vegetarianhulk (ig-zahlen.mjs).
   Steht der Kanal auf einem anderen Konto, stünden sie unter falschem Namen: dann ruhen die Blöcke mit
   `data-kanal-zahlen` als Kommentar, bis das neue Konto eigene Werte hat (cc 18.12.2026). */
export const ZAHLEN_KONTO = 'vegetarianhulk';
const RE_ZAHLEN = /<!--kanal:zahlen ([\s\S]*?) -->/g;

/** Ende des Elements, das bei `start` mit <tag …> beginnt (gleichnamige Kinder mitgezählt). */
function elementEnde(html, start) {
  const tag = /^<([a-z0-9]+)/i.exec(html.slice(start))[1];
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'gi');
  re.lastIndex = start;
  let tiefe = 0;
  for (let m; (m = re.exec(html));) {
    tiefe += m[1] ? -1 : 1;
    if (tiefe === 0) return m.index + m[0].length;
  }
  throw new Error(`data-kanal-zahlen: <${tag}> ohne Ende`);
}

export function zahlenSchalten(html, zeigen = KANAL.handle === ZAHLEN_KONTO) {
  let offen = html.replace(RE_ZAHLEN, '$1');
  if (zeigen) return offen;
  let aus = '', i = 0;
  const re = /<[a-z0-9]+\b[^>]*\bdata-kanal-zahlen\b[^>]*>/gi;
  for (let m; (m = re.exec(offen));) {
    const ende = elementEnde(offen, m.index);
    aus += `${offen.slice(i, m.index)}<!--kanal:zahlen ${offen.slice(m.index, ende)} -->`;
    i = ende; re.lastIndex = ende;
  }
  return aus + offen.slice(i);
}

/** Sichtbare Instagram-Zahlen (außerhalb der Hüllen). */
export const offeneZahlen = (html) => (html.replace(RE_ZAHLEN, '').match(/data-ig="[a-z_]+"/g) || []);

/** Text so, wie er mit beiden Schaltern auf Ausgang aussähe: Sprach-Stempel bleiben beim Umschalten gültig. */
export function schalterNeutral(html) {
  return stempeln(html.replace(RE_HUELLE, '$1').replace(RE_ZAHLEN, '$1'), BEKANNT[0]);
}

/** Offene (nicht eingepackte) Links auf Partner-Ziele. */
export function offeneLinks(html) {
  return [...html.replace(RE_HUELLE, '').matchAll(RE_OFFEN)].map((m) => m[0]);
}

/** Setzt `var PARTNER_AN = …;` in einem Skript. */
export function schalterSetzen(js, an = KANAL.partnerAn) {
  return js.replace(/var PARTNER_AN = (?:true|false);/, `var PARTNER_AN = ${an};`);
}

/** Pfad einer (evtl. beiseitegelegten) Partner-Datei, für Tore wie produkte-sync und ig-zahlen. */
export function pfad(rel, wurzel = WURZEL) {
  const weg = join(wurzel, PAUSE_ORDNER, rel);
  return existsSync(weg) ? weg : join(wurzel, rel);
}

function dateien(wurzel) {
  const aus = [];
  (function gehen(ordner) {
    for (const n of readdirSync(ordner)) {
      const p = join(ordner, n);
      const rel = relative(wurzel, p);
      if (AUSGENOMMEN.test(rel)) continue;
      if (statSync(p).isDirectory()) gehen(p);
      else if (ENDUNGEN.test(n) || rel.startsWith('email-templates/') || rel.startsWith('mail-templates/')) aus.push(rel);
    }
  })(wurzel);
  return aus.filter((r) => ENDUNGEN.test(r));
}

export function neutraleSeite(rel, vorlage) {
  const en = EN_SEITEN.has(rel);
  const T = en ? {
    titel: 'Taking a break — VegetarianHulk', beschr: 'Partner picks and brand collaborations are on pause right now.',
    kicker: 'On pause', h1: 'Partners and brands<br><em>are taking a break.</em>',
    lead: 'Right now I am focusing on the hikes and the newsletter. Partner codes, picks and brand collaborations are on pause for the moment.',
    cta: '→ To the hikes', ziel: '/en/hikes/', start: '/en/', nl: '/en/newsletter/', nlText: 'Newsletter', hikes: 'Hulk Hikes', weg: 'Signpost',
    claim: 'Builder &amp; creator. Discipline over hype.', legal: 'Legal',
    impressum: '<a href="/impressum.html" hreflang="de">Legal notice (German)</a>', ds: '<a href="/datenschutz.html" hreflang="de">Privacy (German)</a>',
  } : {
    titel: 'Gerade Pause — VegetarianHulk', beschr: 'Partner-Picks und Kooperationen machen gerade Pause.',
    kicker: 'Gerade Pause', h1: 'Partner und Brands<br><em>machen gerade Pause.</em>',
    lead: 'Ich konzentrier mich gerade auf die Touren und den Newsletter. Partner-Codes, Picks und Kooperationen ruhen bis auf Weiteres.',
    cta: '→ Zu den Touren', ziel: '/touren/', start: '/', nl: '/newsletter', nlText: 'Newsletter', hikes: 'Hulk Hikes', weg: 'Wegweiser',
    claim: 'Builder &amp; Creator. Disziplin über Hype.', legal: 'Rechtliches',
    impressum: '<a href="/impressum.html">Impressum</a>', ds: '<a href="/datenschutz.html">Datenschutz</a>',
  };
  const kopf = vorlage.slice(0, vorlage.indexOf('<style>'))
    .replace('<html lang="de">', `<html lang="${en ? 'en' : 'de'}">`)
    .replace(/<title>[^<]*<\/title>/, `<title>${T.titel}</title>`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${T.beschr}">`)
    .replace('<meta name="robots" content="noindex,follow">', '<meta name="robots" content="noindex,follow" data-kanal-pausiert>');
  const stil = vorlage.slice(vorlage.indexOf('<style>'), vorlage.indexOf('</style>') + 8);
  const rumpf = `<main>
  <div class="wrap">
    <header class="topbar">
      <span class="brandbox">
        <a class="wordmark" href="${T.start}">VEGETARIAN<b>HULK</b></a>
        <span class="wordmark wordmark--invert" aria-hidden="true" data-invert-layer>VEGETARIAN<b>HULK</b></span>
      </span>
    </header>
    <section class="err-hero" aria-labelledby="pause-titel">
      <p class="kicker st st1">${T.kicker}</p>
      <h1 id="pause-titel" class="st st2">${T.h1}</h1>
      <p class="err-lead st st4">${T.lead}</p>
      <div class="err-cta st st4">
        <a class="th-btn th-btn--gelb th-btn--lg" href="${T.ziel}">${T.cta}</a>
      </div>
      <p class="err-links st st5">
        <b>${T.weg}</b><i>·</i>
        <a href="${T.ziel}">${T.hikes}</a><i>·</i>
        <a href="${T.nl}">${T.nlText}</a><i>·</i>
        <a href="https://www.instagram.com/${KANAL.handle}/" target="_blank" rel="noopener">@${KANAL.handle}</a>
      </p>
    </section>
  </div>
</main>

<footer>
  <div class="inner">
    <a class="wordmark" href="${T.start}">VEGETARIAN<b>HULK</b></a>
    <p class="claim">${T.claim}</p>
    <nav class="legal" aria-label="${T.legal}">
      ${T.impressum}
      ${T.ds}
      <span>© 2026 Sebastian Wimmer</span>
    </nav>
  </div>
</footer>
`;
  const fuss = vorlage.slice(vorlage.indexOf('<nav class="nav"'), vorlage.indexOf('</nav>', vorlage.indexOf('<nav class="nav"')) + 6);
  const navEn = en ? fuss.replace('aria-label="Hauptnavigation"', 'aria-label="Main navigation"').replace('<a href="/">Start</a>', '<a href="/en/">Home</a>')
    .replace('href="/touren/"', 'href="/en/hikes/"').replace('<a href="/newsletter">News</a>', '<a href="/en/newsletter/">News</a>')
    .replace('href="/partner-picks/"', 'href="/en/partner-picks/"').replace('href="/kooperationen.html"', 'href="/en/brands/"') : fuss;
  const v3 = (vorlage.match(/<script src="\/v3\.js[^"]*" defer><\/script>/) || [''])[0];
  return `${kopf}${stil}\n</head>\n<body>\n\n${rumpf}\n${linksSchalten(navEn, false)}\n\n${v3}\n</body>\n</html>\n`;
}

function verschieben(wurzel, rel, nachPause) {
  const von = join(wurzel, nachPause ? rel : join(PAUSE_ORDNER, rel));
  const nach = join(wurzel, nachPause ? join(PAUSE_ORDNER, rel) : rel);
  if (!existsSync(von)) return false;
  mkdirSync(dirname(nach), { recursive: true });
  renameSync(von, nach);
  return true;
}

function istNeutral(p) {
  return existsSync(p) && readFileSync(p, 'utf8').includes('data-kanal-pausiert');
}

/** Wendet KANAL auf den Baum an. Gibt die Zahl geänderter Dateien zurück. */
export function anwenden(wurzel = WURZEL) {
  let n = 0;
  const vorlage = readFileSync(join(wurzel, '404.html'), 'utf8');
  for (const rel of [...PAUSIERT_SEITEN, ...PAUSIERT_DATEN]) {
    const hier = join(wurzel, rel);
    const beiseite = join(wurzel, PAUSE_ORDNER, rel);
    if (!KANAL.partnerAn) {
      if (existsSync(hier) && !istNeutral(hier)) {
        if (existsSync(beiseite)) throw new Error(`${rel}: liegt hier und in ${PAUSE_ORDNER}/ — von Hand klären`);
        verschieben(wurzel, rel, true); n++;
      }
      // Eine schon stehende neutrale Seite bleibt, wie sie ist: sprachen-bauen und bump-asset-versions schreiben hinein.
      if (PAUSIERT_SEITEN.includes(rel) && !istNeutral(hier)) {
        const neu = stempeln(neutraleSeite(rel, vorlage));
        if (!existsSync(hier) || readFileSync(hier, 'utf8') !== neu) { mkdirSync(dirname(hier), { recursive: true }); writeFileSync(hier, neu); n++; }
      }
    } else if (existsSync(beiseite)) {
      if (existsSync(hier) && !istNeutral(hier)) throw new Error(`${rel}: Original liegt hier und in ${PAUSE_ORDNER}/ — von Hand klären`);
      verschieben(wurzel, rel, false); n++;
    }
  }
  // Beiseitegelegte Originale tragen denselben Kanal: sonst ändert jedes Zurückholen sie.
  for (const rel of [...PAUSIERT_SEITEN, ...PAUSIERT_DATEN]) {
    const p = join(wurzel, PAUSE_ORDNER, rel);
    if (!existsSync(p)) continue;
    const alt = readFileSync(p, 'utf8');
    const neu = /\.html$/.test(rel) ? zahlenSchalten(stempeln(alt)) : stempeln(alt);
    if (neu !== alt) { writeFileSync(p, neu); n++; }
  }
  for (const rel of dateien(wurzel)) {
    const p = join(wurzel, rel);
    const alt = readFileSync(p, 'utf8');
    let neu = stempeln(alt);
    if (/\.html$/.test(rel) && !PAUSIERT_SEITEN.includes(rel)) neu = linksSchalten(neu);
    if (/\.html$/.test(rel)) neu = zahlenSchalten(neu);
    if (/\.js$/.test(rel)) neu = schalterSetzen(neu);
    if (neu !== alt) { writeFileSync(p, neu); n++; }
  }
  return n;
}

/** Tor: Befunde, an denen der Baum nicht dem KANAL entspricht. */
export function pruefen(wurzel = WURZEL) {
  const befunde = [];
  for (const rel of dateien(wurzel)) {
    const t = readFileSync(join(wurzel, rel), 'utf8');
    for (const f of fremdeNennungen(t)) befunde.push(`${rel}: Konto ${f} statt @${KANAL.handle}`);
    if (KANAL.handle !== ZAHLEN_KONTO && /\.html$/.test(rel)) for (const z of offeneZahlen(t)) befunde.push(`${rel}: Zahl ${z} von @${ZAHLEN_KONTO} sichtbar unter @${KANAL.handle}`);
    for (const f of rotNennungen(t)) befunde.push(`${rel}: altes Konto ${f}`);
    if (!KANAL.partnerAn && /\.html$/.test(rel) && !PAUSIERT_SEITEN.includes(rel)) {
      for (const f of offeneLinks(t)) befunde.push(`${rel}: offener Partner-Link ${f.slice(0, 80)}`);
    }
    if (/\.js$/.test(rel) && /var PARTNER_AN = (true|false);/.test(t) && !t.includes(`var PARTNER_AN = ${KANAL.partnerAn};`)) {
      befunde.push(`${rel}: PARTNER_AN steht nicht auf ${KANAL.partnerAn}`);
    }
  }
  for (const s of ['nav.js', 'v3.js']) {
    if (!readFileSync(join(wurzel, s), 'utf8').includes('var PARTNER_AN = ')) befunde.push(`${s}: Schalter PARTNER_AN fehlt`);
  }
  for (const rel of [...PAUSIERT_SEITEN, ...PAUSIERT_DATEN]) {
    const hier = join(wurzel, rel);
    const beiseite = join(wurzel, PAUSE_ORDNER, rel);
    if (!KANAL.partnerAn) {
      if (!existsSync(beiseite)) befunde.push(`${rel}: Original fehlt in ${PAUSE_ORDNER}/`);
      if (PAUSIERT_SEITEN.includes(rel) && !istNeutral(hier)) befunde.push(`${rel}: keine neutrale Seite`);
      if (PAUSIERT_DATEN.includes(rel) && existsSync(hier)) befunde.push(`${rel}: Partner-Daten noch ausgeliefert`);
    } else if (existsSync(beiseite) || istNeutral(hier)) befunde.push(`${rel}: noch pausiert, Schalter steht auf an`);
  }
  const cfg = readFileSync(join(wurzel, '_config.yml'), 'utf8');
  if (!new RegExp(`^\\s*-\\s*${PAUSE_ORDNER}\\s*$`, 'm').test(cfg)) befunde.push(`_config.yml: ${PAUSE_ORDNER} nicht ausgeschlossen (Originale wären öffentlich)`);
  return befunde;
}

/** Was der Schalter wegnimmt, in Zahlen (gegen einen Baum mit Schalter an). */
export function liste(wurzel = WURZEL) {
  const links = {}; let summe = 0;
  for (const rel of dateien(wurzel)) {
    if (!/\.html$/.test(rel) || PAUSIERT_SEITEN.includes(rel)) continue;
    const t = readFileSync(join(wurzel, rel), 'utf8');
    const k = [...t.matchAll(RE_HUELLE)].length;
    if (k) { links[rel] = k; summe += k; }
  }
  return { seiten: PAUSIERT_SEITEN.length, daten: PAUSIERT_DATEN.length, links: summe, dateienMitLinks: Object.keys(links).length, je: links };
}

/** Schreibt die Konstante KANAL in den Quelltext dieses Skripts. */
export function konstanteSetzen(quelle, handle, partnerAn) {
  const re = /export const KANAL = Object\.freeze\(\{ handle: '[a-z0-9_.]+', partnerAn: (?:true|false) \}\);/;
  if (!re.test(quelle)) throw new Error('KANAL-Zeile nicht gefunden');
  return quelle.replace(re, `export const KANAL = Object.freeze({ handle: '${handle}', partnerAn: ${partnerAn} });`);
}

function setzen(args) {
  const w = Object.fromEntries(args.map((a) => a.split('=')));
  const handle = w.handle ?? KANAL.handle;
  const partnerAn = w.partner === undefined ? KANAL.partnerAn : w.partner === 'an';
  if (!BEKANNT.includes(handle)) throw new Error(`handle ${handle} unbekannt (erlaubt: ${BEKANNT.join(', ')})`);
  if (w.partner !== undefined && !['an', 'aus', 'pausiert'].includes(w.partner)) throw new Error('partner=an|aus');
  const datei = fileURLToPath(import.meta.url);
  writeFileSync(datei, konstanteSetzen(readFileSync(datei, 'utf8'), handle, partnerAn));
  console.log(`KANAL gesetzt: @${handle}, Partner ${partnerAn ? 'an' : 'pausiert'} — jetzt anwenden`);
}

function selbsttest() {
  const h = 'vegetarianhulkbusiness';
  const fall = (titel, ok) => { console.log(ok ? '🟢' : '🔴', titel); return ok; };
  const nav = '<nav><a href="/">Start</a>\n  <a href="/partner-picks/">P&amp;P</a>\n  <a href="/touren/">T</a></nav>';
  const aus = linksSchalten(nav, false);
  const ok = [
    fall('URL alt → Geschäftskanal', stempeln('href="https://instagram.com/vegetarianhulk"', h) === `href="https://www.instagram.com/${h}/"`),
    fall('@alt → @neu, Satzpunkt bleibt', stempeln('folg @vegetarianhulk.', h) === `folg @${h}.`),
    fall('Mailadresse bleibt', stempeln('info@vegetarianhulk.de', h) === 'info@vegetarianhulk.de'),
    fall('@neu bleibt @neu (idempotent)', stempeln(`@${h} @${h}`, h) === `@${h} @${h}`),
    fall('fremdes Konto bleibt', stempeln('@smashtheapp', h) === '@smashtheapp'),
    fall('Tor: alter Handle rot', fremdeNennungen('@vegetarianhulk', h).length === 1),
    fall('Tor: neuer Handle grün', fremdeNennungen(`https://www.instagram.com/${h}/ @${h}`, h).length === 0),
    fall('Link aus: eingepackt', offeneLinks(aus).length === 0 && aus.includes('<!--kanal:partner <a href="/partner-picks/">P&amp;P</a> -->')),
    fall('Link aus zweimal = einmal', linksSchalten(aus, false) === aus),
    fall('Link an: Original byte-gleich', linksSchalten(aus, true) === nav),
    fall('Tor: offener Partner-Link rot', offeneLinks(nav).length === 1),
    fall('li wird ganz eingepackt', linksSchalten('<ul><li style="--i:5"><a class="s" href="/partner-picks/"><span>P</span></a></li></ul>', false) === '<ul><!--kanal:partner <li style="--i:5"><a class="s" href="/partner-picks/"><span>P</span></a></li> --></ul>'),
    fall('Mail-Trenner mit eingepackt', linksSchalten('X &nbsp;·&nbsp; <a href="https://vegetarianhulk.de/kooperationen.html" style="a">K</a>', false) === 'X <!--kanal:partner &nbsp;·&nbsp; <a href="https://vegetarianhulk.de/kooperationen.html" style="a">K</a> -->'),
    fall('Zahlen aus: Block eingepackt, Kinder mitgezählt', zahlenSchalten('<p>a</p><div data-kanal-zahlen><div><b data-ig="views">1</b></div></div><p>b</p>', false) === '<p>a</p><!--kanal:zahlen <div data-kanal-zahlen><div><b data-ig="views">1</b></div></div> --><p>b</p>'),
    fall('Zahlen aus zweimal = einmal', zahlenSchalten(zahlenSchalten('<div data-kanal-zahlen>1</div>', false), false) === zahlenSchalten('<div data-kanal-zahlen>1</div>', false)),
    fall('Zahlen an: Original byte-gleich', zahlenSchalten(zahlenSchalten('x<span data-kanal-zahlen><span data-ig="f">2</span> F</span>y', false), true) === 'x<span data-kanal-zahlen><span data-ig="f">2</span> F</span>y'),
    fall('Tor: offene Zahl gesehen, eingepackte nicht', offeneZahlen('<b data-ig="reach">1</b><!--kanal:zahlen <b data-ig="views">2</b> -->').length === 1),
    fall('Tourenlink bleibt offen', linksSchalten('<a href="/touren/">T</a>', false) === '<a href="/touren/">T</a>'),
    fall('Tor: alter sidequest-Name rot', rotNennungen('folg <a href="https://www.instagram.com/sebastiansidequest/">').length === 1),
    fall('Tor: verworfener Name artificialhulk rot', rotNennungen('@artificialhulk').length === 1),
    fall('Tor: ähnlicher Name nicht rot', rotNennungen('@sebastiansidequestfan').length === 0),
    fall('Schalter Handle: vegetarianhulk → workinghulk', stempeln('@vegetarianhulk https://instagram.com/vegetarianhulk', 'workinghulk') === '@workinghulk https://www.instagram.com/workinghulk/'),
    fall('Schalter Handle zurück: workinghulk → vegetarianhulk', stempeln('@workinghulk', 'vegetarianhulk') === '@vegetarianhulk'),
    fall('Konstante setzen', konstanteSetzen("export const KANAL = Object.freeze({ handle: 'vegetarianhulk', partnerAn: false });", 'workinghulk', true) === "export const KANAL = Object.freeze({ handle: 'workinghulk', partnerAn: true });"),
    fall('Schalter im Skript', schalterSetzen('var PARTNER_AN = true;', false) === 'var PARTNER_AN = false;'),
  ];
  return ok.every(Boolean) ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = process.argv[2];
  if (arg === '--selbsttest') process.exit(selbsttest());
  if (arg === '--pruefen') {
    const b = pruefen();
    if (b.length) { for (const x of b.slice(0, 40)) console.error('✗ ' + x); console.error(`✗ kanal: ${b.length} Befunde (Soll @${KANAL.handle}, Partner ${KANAL.partnerAn ? 'an' : 'pausiert'})`); process.exit(1); }
    console.log(`✓ kanal: alles auf @${KANAL.handle}, Partner ${KANAL.partnerAn ? 'an' : 'pausiert'}`);
    process.exit(0);
  }
  if (arg === '--setzen') {
    setzen(process.argv.slice(3));
    const { execFileSync } = await import('node:child_process');
    execFileSync(process.execPath, [fileURLToPath(import.meta.url)], { stdio: 'inherit' });
    process.exit(0);
  }
  if (arg === '--liste') { console.log(JSON.stringify(liste(), null, 2)); process.exit(0); }
  const n = anwenden();
  console.log(`kanal: ${n} Dateien angepasst (@${KANAL.handle}, Partner ${KANAL.partnerAn ? 'an' : 'pausiert'})`);
}

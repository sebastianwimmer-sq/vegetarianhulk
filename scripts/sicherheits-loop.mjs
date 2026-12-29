#!/usr/bin/env node
/* sicherheits-loop.mjs — Sicherheit und Recht, Seite fuer Seite.
 *
 * WARUM
 * VH liegt seit 29.12.2026 auf Cloudflare Pages: ausgeliefert wird nur, was die
 * Erlaubnisliste in scripts/cf-bauen.mjs › darf() zulaesst, die Kopfzeilen kommen
 * aus _headers. Beides wird hier gemessen: am Arbeitsbaum, im Browser und live
 * (Kopfzeilen und interne Dateien gibt es nur live, also misst der Lauf sie dort).
 *
 * Am 18.09.2026 fand der erste Lauf: eine zweite, VERALTETE
 * Datenschutzerklaerung unter /legal-slim/ (Stand Juni, ohne Turnstile), eine
 * oeffentlich erreichbare Admin-Oberflaeche und den Quelltext des
 * Formular-Workers. Nichts davon war verlinkt — deshalb hatte es auch nie eine
 * Pruefung gesehen.
 *
 * GEPRUEFT WIRD JEDE SEITE EINZELN:
 *   Sicherheit   fremde Hosts · Mixed Content · Cookies/localStorage ohne
 *                Einwilligung · CSP vorhanden und eingehalten · noopener
 *   Recht        Impressum und Datenschutz von JEDER Seite erreichbar ·
 *                Werbekennzeichnung, wo Partnerlinks stehen · keine zweite
 *                Fassung eines Rechtstexts · Lizenznennung wo noetig
 *   Flaeche      Waisen · interne Dateien: Erlaubnisliste laesst sie draussen, live 404
 *   Kopfzeilen   live: HSTS, X-Frame-Options, nosniff, Permissions-Policy, CSP mit
 *                frame-ancestors (fehlt eine = rot, nicht erreichbar = rot, nicht gemessen)
 *
 * Aufruf:  node scripts/sicherheits-loop.mjs [--live] [--selbsttest]
 *          --live prueft gegen vegetarianhulk.de statt gegen den Arbeitsbaum.
 */

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, relative, resolve } from 'node:path';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { darf } from './cf-bauen.mjs';

const PW = '/opt/homebrew/lib/node_modules/playwright/index.mjs';
let chromium;
try { ({ chromium } = await import(PW)); }
catch { console.error(`Playwright nicht gefunden unter ${PW} — npm i -g playwright`); process.exit(2); }

const WURZEL = resolve(import.meta.dirname, '..');
const LIVE = process.argv.includes('--live');
const SELBSTTEST = process.argv.includes('--selbsttest');

/* Jeder Host mit Grund. Wer hier ergaenzt, traegt es im selben Zug in
   datenschutz.html ein — sonst laedt die Seite etwas, das dort nicht steht. */
const ERLAUBTE_HOSTS = {
  'challenges.cloudflare.com': 'Turnstile, Spam-Schutz der Formulare',
  'forms.vegetarianhulk.de': 'eigener Formular-Endpoint',
  'vh-forms.peaking.workers.dev': 'eigener Formular-Endpoint (Rückfall bis DNS überall)',
  'api.open-meteo.com': 'Live-Wetter auf den Tourseiten',
};

/* Hosts, deren eigene Konsolenmeldungen nicht uns gehoeren. Bewusst NUR
   Konsole: was sie LADEN wird weiter gegen ERLAUBTE_HOSTS geprueft, und
   ein CSP-Verstoss zaehlt auch von hier. */
const ERLAUBT_KONSOLE = ['challenges.cloudflare.com'];

/* Dateien, die zwar im Repo gebraucht werden, aber nichts im Netz zu suchen
   haben. Seit dem Umzug auf Cloudflare Pages laesst die Erlaubnisliste sie
   draussen; der Lauf prueft das an darf() und live per 404. */
const GEDULDET = {
  'workers/': 'Worker-Quelltext — wird per wrangler deployt, enthaelt keine Geheimnisse (gepruefte Bedingung)',
  'email-templates/': 'Vorlagen fuer den Tour-Newsletter, vom Bau-Skript gelesen',
  'mail-templates/': 'Vorlagen der Willkommensstrecke',
};

/* Händler am HOST erkennen, nie irgendwo in der Adresse: am 17.12.2026 hielt „awin“ den Lawinenbericht
   lawine.salzburg.at („l-awin-e“) für einen Partnerlink, zwei Tourenseiten standen grundlos rot. */
const HAENDLER = /(^|\.)(amazon\.(de|com|co\.uk|at)|amzn\.(to|eu)|alpinloacker\.com|nature-heart\.de|lidl\.[a-z]{2,3}|awin1\.com|digistore24\.com)$/i;
function istPartnerlink(u) {
  if (/\/go\//.test(u)) return true;
  try { return HAENDLER.test(new URL(u, 'https://vegetarianhulk.de/').hostname); } catch { return false; }
}
const KENNZEICHEN = /werbung|anzeige|affiliate|provision|partnerlink|werbelink/i;

const TYPEN = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.json': 'application/json', '.woff2': 'font/woff2', '.ico': 'image/x-icon',
  '.xml': 'application/xml', '.txt': 'text/plain' };

/* ---------- Seiten und Link-Graph ---------- */

function alleDateien(ordner = WURZEL, aus = []) {
  for (const e of readdirSync(ordner)) {
    if (e === '.git' || e === 'node_modules') continue;
    const p = join(ordner, e);
    if (statSync(p).isDirectory()) alleDateien(p, aus);
    else aus.push(p);
  }
  return aus;
}

const dateien = alleDateien();
/* Eine Search-Console-Bestaetigung endet auf .html, ist aber keine Seite:
   eine einzige Zeile, die Google byte-genau erwartet — wer ihr Impressum-Links
   gibt, macht die Bestaetigung ungueltig. Erkannt am INHALT, nicht am Namen,
   damit eine echte Seite namens google*.html weiter geprueft wird. 28.09.2026. */
const RE_BESTAETIGUNG = /^google-site-verification: google[0-9a-f]+\.html\s*$/;
const istBestaetigung = (text) => RE_BESTAETIGUNG.test(text);
const seiten = dateien.filter((p) => p.endsWith('.html'))
  .filter((p) => !istBestaetigung(readFileSync(p, 'utf8')))
  .map((p) => relative(WURZEL, p));

/* Wer verlinkt wen? Eine Seite, auf die nichts zeigt, existiert fuer Besucher
   nicht — ist aber trotzdem abrufbar. Genau dort lagen die Funde. */
const verlinkt = new Set();
for (const s of seiten) {
  const text = await readFile(join(WURZEL, s), 'utf8');
  for (const m of text.matchAll(/href\s*=\s*["']([^"']+)["']/g)) {
    let u = m[1].split('#')[0].split('?')[0];
    if (!u || u.startsWith('http') || u.startsWith('mailto') || u.startsWith('tel')) continue;
    if (u.startsWith('/')) u = u.slice(1);
    else u = relative(WURZEL, resolve(join(WURZEL, s, '..'), u));
    verlinkt.add(u.endsWith('/') || u === '' ? `${u}index.html` : u);
    verlinkt.add(u);
  }
}

/* ---------- Server fuer den lokalen Lauf ---------- */

function server() {
  return new Promise((fertig) => {
    const s = createServer(async (a, r) => {
      let pfad = join(WURZEL, decodeURIComponent(a.url.split('?')[0]));
      if (pfad.endsWith('/')) pfad += 'index.html';
      try {
        const inhalt = await readFile(pfad);
        r.writeHead(200, { 'Content-Type': TYPEN[extname(pfad)] || 'application/octet-stream' });
        r.end(inhalt);
      } catch { r.writeHead(404); r.end('weg'); }
    });
    s.listen(0, '127.0.0.1', () => fertig({ s, port: s.address().port }));
  });
}

/* ---------- Eine Seite pruefen ---------- */

async function seitePruefen(browser, basis, datei) {
  const rot = [];
  const gelb = [];
  const quelle = await readFile(join(WURZEL, datei), 'utf8');

  /* --- statisch, am Quelltext --- */
  const istRechtstext = /impressum|datenschutz/i.test(datei);
  const istVorlage = Object.keys(GEDULDET).some((g) => datei.startsWith(g));
  /* Eine Weiterleitungsseite ist kein Aufenthaltsort — der Besucher ist nach
     einer Sekunde weg. Fehlende Rechtslinks sind dort ein Hinweis, kein
     Verstoss; gaenzlich ignorieren waere aber auch falsch. */
  const istWeiterleitung = /http-equiv\s*=\s*["']refresh|location\.(replace|href)\s*=/i.test(quelle);
  const istEchteSeite = !istVorlage && !datei.startsWith('legal-slim/');

  if (istEchteSeite && !istRechtstext) {
    const fehlt = [];
    if (!/href\s*=\s*["'][^"']*impressum/i.test(quelle)) fehlt.push('Impressum');
    if (!/href\s*=\s*["'][^"']*datenschutz/i.test(quelle)) fehlt.push('Datenschutz');
    if (fehlt.length) {
      const text = `kein Link auf ${fehlt.join(' und ')} (§ 5 DDG: von jeder Seite erreichbar)`;
      (istWeiterleitung ? gelb : rot).push(istWeiterleitung ? text + ' — Weiterleitungsseite' : text);
    }
  }

  if (istVorlage) {
    /* Vorlagen sind E-Mails, keine Webseiten: Rechtslinks und CSP gehoeren
       dort nicht hin. Geprueft werden sie vom Mail-Tor (mail-check.mjs). */
    const kontextV = await browser.newContext();
    await kontextV.close();
    return { rot, gelb };
  }

  const partner = [...quelle.matchAll(/href\s*=\s*["']([^"']+)["']/g)]
    .map((m) => m[1]).filter(istPartnerlink);
  if (partner.length && !KENNZEICHEN.test(quelle))
    rot.push(`${partner.length} Partnerlink(s) ohne Werbekennzeichnung (§ 5a Abs. 4 UWG)`);

  /* Amazon verlangt vertraglich EINEN bestimmten Satz auf der Seite, auf der
     die Partnerlinks stehen. Die allgemeine Werbekennzeichnung nach UWG
     erfuellt das NICHT — es sind zwei verschiedene Pflichten aus zwei
     verschiedenen Quellen. Am 18.09.2026 standen vier direkte Amazon-Links auf
     partner-picks, die Formel aber nur auf der Weiterleitungsseite /go/amazon/,
     an der diese Links vorbeigehen. */
  const amazonGrund = amazonHinweisFehlt(quelle);
  if (amazonGrund) rot.push(amazonGrund);

  if (/(?:src|href)\s*=\s*["']http:\/\//i.test(quelle))
    rot.push('Mixed Content: Ressource über http:// eingebunden');

  if (istEchteSeite && !/http-equiv\s*=\s*["']Content-Security-Policy/i.test(quelle))
    gelb.push('keine CSP im Dokument (die Kopfzeile setzt nur frame-ancestors, object-src, base-uri)');

  const blank = [...quelle.matchAll(/<a\b[^>]*target\s*=\s*["']_blank["'][^>]*>/gi)]
    .filter((m) => !/rel\s*=\s*["'][^"']*noopener/i.test(m[0]));
  if (blank.length) gelb.push(`${blank.length}× target="_blank" ohne rel="noopener"`);

  if (istVorlage) {
    if (darf(datei)) rot.push('interne Datei steht in der Erlaubnisliste (cf-bauen.mjs › darf) und wird ausgeliefert');
  } else if (!verlinkt.has(datei) && datei !== 'index.html' && datei !== '404.html') {
    gelb.push('Waise: von keiner Seite verlinkt, aber abrufbar');
  }

  /* --- im Browser --- */
  const kontext = await browser.newContext();
  const seite = await kontext.newPage();
  const fremd = new Set();
  const konsole = [];
  seite.on('request', (r) => {
    const u = r.url();
    /* `blob:` und `data:` haben keinen Host — sie entstehen IM Browser und
       gehen nirgendwohin. Ohne diese Zeile meldete das Tor "laedt von ''". */
    if (!/^https?:/.test(u)) return;
    const h = new URL(u).host;
    if (h === basis.host || h.endsWith('vegetarianhulk.de')) return;
    /* Turnstile antwortet von wechselnden Unterdomains
       (hagen.challenges.cloudflare.com). Der Eintrag gilt fuer die Domain. */
    const erlaubt = Object.keys(ERLAUBTE_HOSTS)
      .some((e) => h === e || h.endsWith('.' + e));
    if (!erlaubt) fremd.add(h);
  });
  /* Nur UNSERE Konsolenmeldungen. Turnstile schreibt aus seinem eigenen
     Skript (challenges.cloudflare.com/.../flexible) auf jeder Konsolen-Ebene
     eine getarnte Zeile — das ist Anbieter-Rauschen, kein Befund bei uns.
     Ein Tor, das es bei jedem Lauf meldet, wird nach einer Woche ignoriert. */
  seite.on('console', (m) => {
    if (m.type() !== 'error') return;
    const quelle = m.location()?.url || '';
    if (ERLAUBT_KONSOLE.some((h) => quelle.includes(h))) return;
    konsole.push(m.text().slice(0, 90));
  });

  const url = `${basis.praefix}/${datei.replace(/index\.html$/, '')}`;
  await seite.goto(url, { waitUntil: 'domcontentloaded' }).catch(() => {});
  await seite.waitForTimeout(1400);

  for (const h of fremd) rot.push(`lädt von ${h} — nicht in der erlaubten Liste`);
  const kekse = await kontext.cookies();
  if (kekse.length) rot.push(`setzt ${kekse.length} Cookie(s) ohne Einwilligung: ${kekse.map((k) => k.name).join(', ')}`);
  const speicher = await seite.evaluate(() => { try { return Object.keys(localStorage); } catch { return []; } });
  if (speicher.length && !datei.startsWith('admin/'))
    gelb.push(`schreibt in localStorage ohne Einwilligung: ${speicher.join(', ')}`);

  /* CSP-Verstoesse zaehlen IMMER, auch aus fremdem Skript: ein blockierter
     Fremdaufruf ist unser Befund, egal wer ihn ausgeloest hat. */
  const cspBruch = konsole.filter((z) => /content security policy/i.test(z));
  if (cspBruch.length) rot.push(`CSP-Verstoß im Browser: ${cspBruch[0]}`);
  const andere = konsole.filter((z) => !/content security policy/i.test(z));
  if (andere.length) gelb.push(`Konsolenfehler: ${andere[0]}`);

  await kontext.close();
  return { rot, gelb };
}

/* ---------- Zweite Fassungen von Rechtstexten ---------- */

async function rechtstexteDoppelt() {
  const funde = [];
  const haupt = { impressum: 'impressum.html', datenschutz: 'datenschutz.html' };
  for (const [art, weg] of Object.entries(haupt)) {
    const andere = seiten.filter((s) => s !== weg && new RegExp(art, 'i').test(s)
      && !s.startsWith('email-templates/') && !s.startsWith('mail-templates/'));
    for (const a of andere) {
      const t = await readFile(join(WURZEL, a), 'utf8');
      const h = await readFile(join(WURZEL, weg), 'utf8');
      const standA = (t.match(/Stand:\s*([^<]{4,30})/) || [])[1];
      const standH = (h.match(/Stand:\s*([^<]{4,30})/) || [])[1];
      funde.push(`${a} ist eine zweite Fassung von ${weg}`
        + (standA && standH && standA.trim() !== standH.trim()
          ? ` — und veraltet (${standA.trim()} gegen ${standH.trim()})` : ''));
    }
  }
  return funde;
}

/* Amazon.de Teilnahmebedingungen Ziffer 5 (Stand 15.10.2025), Quelle in docs/partnerhinweis-evidenz.json:
   Pflichtsatz wörtlich, als Erlaubnisliste. DE-Seite: nur der deutsche Satz. EN-Seite: die offizielle englische
   Fassung (affiliate-program.amazon.co.uk, Section 5) oder der deutsche Originalsatz. 09.12.2026: das alte Tor
   suchte nur „als amazon-partner“, ließ „Käufen“ statt „Verkäufen“ durch und kannte die EN-Seite nicht. */
export const AMAZON_HINWEIS = {
  de: ['Als Amazon-Partner verdiene ich an qualifizierten Verkäufen'],
  en: ['As an Amazon Associate I earn from qualifying purchases', 'Als Amazon-Partner verdiene ich an qualifizierten Verkäufen'],
};
export function amazonHinweisFehlt(quelle) {
  const direkt = [...quelle.matchAll(/href\s*=\s*["'](https?:\/\/[^"']*amazon\.[^"']*tag=[^"']*)["']/gi)];
  if (!direkt.length) return null;
  const sprache = (quelle.match(/<html[^>]*\blang\s*=\s*["']([a-z]{2})/i) || [])[1]?.toLowerCase() === 'en' ? 'en' : 'de';
  const text = quelle.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/gi, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\s+/g, ' ');
  if (AMAZON_HINWEIS[sprache].some((s) => text.includes(s))) return null;
  return `${direkt.length} direkte Amazon-Partnerlink(s), aber der Pflichtsatz nach Ziffer 5 fehlt `
    + `(${sprache}: „${AMAZON_HINWEIS[sprache][0]}.“)`;
}

/* ---------- Kopfzeilen und interne Dateien, live ---------- */

/* Pflicht je HTML-Antwort (29.12.2026, nach dem Umzug: _headers). Fehlt eine, ist es rot. */
export function kopfzeilenFehlen(get) {
  const f = [];
  const hsts = get('strict-transport-security') || '';
  const alter = Number((hsts.match(/max-age=(\d+)/i) || [])[1] || 0);
  if (!alter) f.push('Strict-Transport-Security' + (hsts ? ' (max-age 0)' : ''));
  if (!/^(deny|sameorigin)$/i.test((get('x-frame-options') || '').trim())) f.push('X-Frame-Options');
  if ((get('x-content-type-options') || '').trim().toLowerCase() !== 'nosniff') f.push('X-Content-Type-Options nosniff');
  if (!(get('permissions-policy') || '').trim()) f.push('Permissions-Policy');
  if (!/frame-ancestors/i.test(get('content-security-policy') || '')) f.push('Content-Security-Policy mit frame-ancestors');
  return f;
}

export const KOPF_PFADE = ['/', '/en/', '/touren/', '/impressum.html'];
const INTERN_ORDNER = ['.github/', 'docs/', 'email-templates/', 'mail-templates/', 'scripts/', 'workers/'];

/* Je interner Ordner die erste Datei, die die Erlaubnisliste draussen laesst: sie muss live 404 sein. */
export function internProben(dateienListe, darfFn = darf) {
  const proben = [];
  for (const o of INTERN_ORDNER) {
    const p = dateienListe.find((d) => d.startsWith(o) && !darfFn(d));
    if (p) proben.push(p);
  }
  return proben;
}

export function internBefund(pfad, status) {
  if (status === null) return `/${pfad}: nicht erreichbar — nicht gemessen`;
  return status === 404 ? null : `/${pfad}: live ${status} statt 404 — interne Datei wird ausgeliefert`;
}

async function holen(url) {
  try {
    const r = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': 'vh-sicherheits-loop' } });
    return { status: r.status, get: (k) => r.headers.get(k) };
  } catch (e) { return { status: null, fehler: String(e.message || e).slice(0, 80) }; }
}

async function livePruefen() {
  const rot = [];
  for (const p of KOPF_PFADE) {
    const r = await holen('https://vegetarianhulk.de' + p);
    if (r.status === null) { rot.push(`Kopfzeilen ${p}: nicht erreichbar (${r.fehler}) — nicht gemessen`); continue; }
    const f = kopfzeilenFehlen(r.get);
    console.log(`  ${f.length ? '🔴' : '🟢'} Kopfzeilen ${p} (${r.status})${f.length ? ': fehlt ' + f.join(', ') : ''}`);
    if (f.length) rot.push(`Kopfzeilen ${p}: fehlt ${f.join(', ')}`);
  }
  const liste = execFileSync('git', ['ls-files'], { cwd: WURZEL, encoding: 'utf8' }).split('\n').filter(Boolean);
  const proben = internProben(liste);
  if (!proben.length) rot.push('interne Dateien: keine Probe gefunden — nicht gemessen');
  for (const p of proben) {
    const r = await holen('https://vegetarianhulk.de/' + p);
    const b = internBefund(p, r.status);
    console.log(`  ${b ? '🔴' : '🟢'} intern /${p}: ${r.status ?? 'nicht erreichbar'}`);
    if (b) rot.push(b);
  }
  return rot;
}

/* ---------- Lauf ---------- */

if (SELBSTTEST) {
  /* Zwei Fixtures im Speicher: einmal kaputt, einmal sauber. */
  const kaputt = '<html><body><a href="https://www.amazon.de/dp/X?tag=y">Kauf</a></body></html>';
  const sauber = '<html><body><a href="/impressum.html">Impressum</a><a href="/datenschutz.html">Datenschutz</a></body></html>';
  const hatPartner = (q) => [...q.matchAll(/href\s*=\s*["']([^"']+)["']/g)]
    .map((m) => m[1]).filter(istPartnerlink).length > 0 && !KENNZEICHEN.test(q);
  if (!hatPartner(kaputt)) { console.error('✗ SELBSTTEST: Partnerlink ohne Kennzeichnung nicht erkannt.'); process.exit(1); }
  if (hatPartner(sauber)) { console.error('✗ SELBSTTEST: Fehlalarm auf sauberer Seite.'); process.exit(1); }
  /* Host statt Teilwort: Lawinenbericht ist kein Händler (grün), ein echter awin-Link schon (rot) */
  if (hatPartner('<html><body><a href="https://lawine.salzburg.at/">Lawinenbericht</a></body></html>')) { console.error('✗ SELBSTTEST: lawine.salzburg.at als Partnerlink gezählt.'); process.exit(1); }
  if (!hatPartner('<html><body><a href="https://www.awin1.com/cread.php?awinmid=1">Shop</a></body></html>')) { console.error('✗ SELBSTTEST: awin-Partnerlink nicht erkannt.'); process.exit(1); }
  if (!hatPartner('<html><body><a href="/go/amazon/?a=1">Shop</a></body></html>')) { console.error('✗ SELBSTTEST: /go/-Weiterleitung nicht erkannt.'); process.exit(1); }
  if (!istBestaetigung('google-site-verification: google44187d5a4a7fe3f1.html')
      || istBestaetigung('<html><body>google-site-verification: google1.html</body></html>')) {
    console.error('✗ SELBSTTEST: Bestaetigungsdatei falsch erkannt.'); process.exit(1);
  }
  const amz = (lang, satz) => `<html lang="${lang}"><body><a href="https://www.amazon.de/dp/X?tag=y">Kauf</a><p>${satz}</p></body></html>`;
  const faelle = [
    ['DE richtig', amz('de', 'Als Amazon-Partner verdiene ich an qualifizierten Verkäufen.'), false],
    ['DE „Käufen“ (alter Wortlaut)', amz('de', 'Als Amazon-Partner verdiene ich an qualifizierten Käufen.'), true],
    ['DE englischer Satz', amz('de', 'As an Amazon Associate I earn from qualifying purchases.'), true],
    ['EN englischer Satz', amz('en', 'As an Amazon Associate I earn from qualifying purchases.'), false],
    ['EN deutscher Originalsatz', amz('en', 'Als Amazon-Partner verdiene ich an qualifizierten Verkäufen.'), false],
    ['EN ohne Satz', amz('en', 'Affiliate links.'), true],
    ['Satz nur im Kommentar', amz('de', '<!-- Als Amazon-Partner verdiene ich an qualifizierten Verkäufen -->'), true],
    ['keine Amazon-Links', '<html lang="de"><body></body></html>', false],
  ];
  for (const [name, q, rotSoll] of faelle) {
    if (Boolean(amazonHinweisFehlt(q)) !== rotSoll) { console.error(`✗ SELBSTTEST Amazon-Hinweis: ${name}`); process.exit(1); }
  }
  const kopf = (o) => (k) => o[k];
  const voll = { 'strict-transport-security': 'max-age=2592000', 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff',
    'permissions-policy': 'camera=()', 'content-security-policy': "frame-ancestors 'none'" };
  const kf = [
    ['alle Kopfzeilen da', voll, 0],
    ['HSTS fehlt', { ...voll, 'strict-transport-security': undefined }, 1],
    ['HSTS max-age 0', { ...voll, 'strict-transport-security': 'max-age=0' }, 1],
    ['X-Frame-Options ALLOWALL', { ...voll, 'x-frame-options': 'ALLOWALL' }, 1],
    ['nosniff fehlt', { ...voll, 'x-content-type-options': undefined }, 1],
    ['Permissions-Policy fehlt', { ...voll, 'permissions-policy': undefined }, 1],
    ['CSP ohne frame-ancestors', { ...voll, 'content-security-policy': "object-src 'none'" }, 1],
    ['gar keine (GitHub-Stand)', {}, 5],
  ];
  for (const [name, o, n] of kf) {
    if (kopfzeilenFehlen(kopf(o)).length !== n) { console.error(`✗ SELBSTTEST Kopfzeilen: ${name}`); process.exit(1); }
  }
  const liste = ['index.html', 'email-templates/assets/kopf.jpg', 'email-templates/willkommen.html', 'scripts/x.mjs', 'workers/a/w.js'];
  const pr = internProben(liste);
  if (pr.includes('email-templates/assets/kopf.jpg') || !pr.includes('email-templates/willkommen.html') || !pr.includes('scripts/x.mjs'))
    { console.error(`✗ SELBSTTEST interne Proben: ${pr}`); process.exit(1); }
  if (internProben(liste, () => true).length) { console.error('✗ SELBSTTEST: alles erlaubt muss keine Probe ergeben'); process.exit(1); }
  if (internBefund('scripts/x.mjs', 404) !== null || !internBefund('scripts/x.mjs', 200) || !/nicht gemessen/.test(internBefund('x', null)))
    { console.error('✗ SELBSTTEST intern live: 404 grün, 200 rot, keine Antwort nicht gemessen'); process.exit(1); }
  if (darf('email-templates/willkommen.html') || !darf('index.html'))
    { console.error('✗ SELBSTTEST: Erlaubnisliste aus cf-bauen.mjs nicht wie erwartet'); process.exit(1); }
  console.log('✓ Selbsttest: Kopfzeilen (8 Fälle: alle da grün, je eine fehlt rot, GitHub-Stand 5 rot), interne Dateien (Erlaubnisliste, live 404 grün / 200 rot / keine Antwort nicht gemessen).');
  console.log('✓ Selbsttest: Partnerlink ohne Kennzeichnung wird erkannt, saubere Seite nicht, Bestaetigungsdatei nur am Inhalt, Amazon-Pflichtsatz je Sprache (8 Fälle).');
  process.exit(0);
}

const { s, port } = LIVE ? { s: null, port: null } : await server();
const basis = LIVE
  ? { praefix: 'https://vegetarianhulk.de', host: 'vegetarianhulk.de' }
  : { praefix: `http://127.0.0.1:${port}`, host: `127.0.0.1:${port}` };

const browser = await chromium.launch();
const rotGesamt = [];
const gelbGesamt = [];

console.log(`\n── Seiten einzeln (${seiten.length}, ${LIVE ? 'LIVE' : 'Arbeitsbaum'})\n`);
for (const datei of seiten.sort()) {
  const { rot, gelb } = await seitePruefen(browser, basis, datei);
  const zeichen = rot.length ? '🔴' : (gelb.length ? '🟡' : '🟢');
  console.log(`  ${zeichen} ${datei}`);
  rot.forEach((z) => { console.log(`       ROT  ${z}`); rotGesamt.push(`${datei}: ${z}`); });
  gelb.forEach((z) => { console.log(`       gelb ${z}`); gelbGesamt.push(`${datei}: ${z}`); });
}
await browser.close();
if (s) s.close();

const doppelt = await rechtstexteDoppelt();
doppelt.forEach((z) => rotGesamt.push(z));

console.log('\n── Live: Kopfzeilen und interne Dateien (vegetarianhulk.de)\n');
(await livePruefen()).forEach((z) => rotGesamt.push(z));

console.log('\n── Ergebnis');
if (doppelt.length) {
  console.log('  Zweite Fassungen von Rechtstexten:');
  doppelt.forEach((z) => console.log(`    🔴 ${z}`));
}
console.log(`  🔴 ${rotGesamt.length} · 🟡 ${gelbGesamt.length}`);
console.log('\n  Geduldet, weil im Repo gebraucht und ohne Geheimnis:');
for (const [pfad, grund] of Object.entries(GEDULDET)) console.log(`    ${pfad} — ${grund}`);
console.log('\n  Nicht abgedeckt, damit die Liste ehrlich bleibt:');
console.log('    · Kopfzeilen nur an ' + KOPF_PFADE.join(', ') + ' (alle Seiten teilen den /*-Block in _headers).');
console.log('    · Rate-Limits der Worker-Endpunkte: nur durch echtes Hämmern prüfbar,');
console.log('      das verbrennt das eigene Fenster. Siehe workers/vh-forms/worker.js.');
console.log('    · Konten (2FA bei GitHub, Cloudflare, Brevo): kein API-Zugriff.');

process.exit(rotGesamt.length ? 1 : 0);

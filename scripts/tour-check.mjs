#!/usr/bin/env node
/**
 * tour-check.mjs — prueft eine Hulk-Hike-Tour gegen HUB-WORKFLOW.md,
 * BEVOR sie live geht.
 *
 *   node scripts/tour-check.mjs <slug>      # eine Tour
 *   node scripts/tour-check.mjs --alle      # alle Detailseiten + Hub
 *
 * Warum: Jeder Punkt hier ist ein Fehler, der schon einmal passiert ist
 * oder den die Spec ausdruecklich fordert. Ein Scan nach dem Bau ist
 * billiger als eine Korrekturrunde an einer Seite, die schon indexiert ist.
 *
 * Exit 1 = FEHLER (blockt Auslieferung). HINWEIS blockt nicht — ein Tor,
 * das bei jedem zweiten Fall grundlos rot steht, wird ignoriert.
 */
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const WURZEL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TOUREN = join(WURZEL, 'touren');
const HUB = join(TOUREN, 'index.html');
const MAX_BILD_KB = 400;

const fehler = [];
const hinweise = [];
const meld = (liste, tour, text) => liste.push(`${tour}: ${text}`);

/* ---------- Detailseite ---------- */
function pruefeDetail(slug) {
  const ordner = join(TOUREN, slug);
  const datei = join(ordner, 'index.html');

  // Ordner ist keine Seite: fehlt index.html, greift der Hosting-Fallback.
  if (!existsSync(datei)) {
    meld(fehler, slug, 'touren/' + slug + '/index.html fehlt (Ordner allein ist keine Seite)');
    return;
  }
  const html = readFileSync(datei, 'utf8');
  const url = `https://vegetarianhulk.de/touren/${slug}/`;

  // -- Pflicht-Kopf
  if (!/<title>[^<]{10,}<\/title>/.test(html)) meld(fehler, slug, '<title> fehlt oder ist zu kurz');
  if (!/<meta name="description" content="[^"]{50,}"/.test(html))
    meld(fehler, slug, 'meta description fehlt oder ist zu kurz (<50 Zeichen)');
  if (!html.includes(`<link rel="canonical" href="${url}"`))
    meld(fehler, slug, `canonical fehlt oder zeigt nicht auf ${url}`);
  if (!html.includes('og:image')) meld(fehler, slug, 'og:image fehlt');

  // -- JSON-LD: muss parsebar sein, nicht nur vorhanden
  const bloecke = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  const typen = [];
  for (const [, roh] of bloecke) {
    try { typen.push(JSON.parse(roh)['@type']); }
    catch { meld(fehler, slug, 'JSON-LD ist kein gueltiges JSON'); }
  }
  if (!typen.includes('Article')) meld(fehler, slug, 'JSON-LD Article fehlt');
  if (!typen.includes('BreadcrumbList')) meld(fehler, slug, 'JSON-LD BreadcrumbList fehlt');

  // -- Vorlagen-Reste: eine neue Tour, die noch von einer anderen erzaehlt
  for (const fremd of andereSlugs(slug)) {
    if (new RegExp(`/touren/${fremd}/`).test(html))
      meld(fehler, slug, `verweist noch auf die Vorlage /touren/${fremd}/ — Daten nicht vollstaendig getauscht`);
  }

  // -- Bilder: existieren, haben width/height, sind nicht ueberdimensioniert
  const bilder = [...html.matchAll(/<img\b[^>]*>/g)].map(m => m[0]);
  if (!bilder.length) meld(fehler, slug, 'kein <img> — die Vorlage braucht ein Hero-Foto');
  let heroGesehen = false;
  for (const tag of bilder) {
    const src = (tag.match(/src="([^"]+)"/) || [])[1];
    if (!src || !src.startsWith('/touren/')) continue;
    const pfad = join(WURZEL, src);
    if (!existsSync(pfad)) { meld(fehler, slug, `Bild fehlt: ${src}`); continue; }
    if (!/width="\d+"/.test(tag) || !/height="\d+"/.test(tag))
      meld(fehler, slug, `${src}: width/height fehlen (Layout-Shift, CLS)`);
    const kb = Math.round(statSync(pfad).size / 1024);
    if (kb > MAX_BILD_KB) meld(hinweise, slug, `${src} ist ${kb} KB (>${MAX_BILD_KB}) — ueberdimensioniert?`);
    if (tag.includes('fetchpriority="high"')) {
      heroGesehen = true;
      if (tag.includes('loading="lazy"'))
        meld(fehler, slug, `${src}: Hero ist fetchpriority=high UND lazy — widerspruechlich`);
    }
  }
  if (!heroGesehen) meld(fehler, slug, 'kein Hero-Bild mit fetchpriority="high" (LCP)');

  // -- Gipfelhoehe: EINE Zahl, ueberall gleich.
  //    Der H1-Untertitel (.tour-alt) ist die Quelle. Verglichen werden nur Stellen,
  //    die dieselbe Groesse meinen: Open-Meteo-elevation, die Profil-Beschriftung und
  //    das SVG-Label. Eine getrackte "max. Hoehe" ist eine ANDERE Groesse (GPS weicht
  //    von der amtlichen Hoehe ab) und wird bewusst nicht gegengeprueft — sonst stuende
  //    das Tor bei jeder ehrlich beschrifteten Tour rot.
  //    (Ristfeuchthorn trug 1.569 im H1 und "Gipfel 1.567 m" im Profil.)
  const gipfel = (html.match(/<p class="tour-alt[^"]*">([\d.]+)\s*m/) || [])[1]?.replace('.', '');
  const elev = (html.match(/data-hoehe="(\d{3,4})"/) || [])[1];
  if (!elev) meld(hinweise, slug, 'kein Live-Widget (data-hoehe) gefunden');
  if (!gipfel) {
    meld(hinweise, slug, 'keine Gipfelhoehe im H1-Untertitel (.tour-alt) gefunden — nicht gegengeprueft');
  } else {
    const mitPunkt = Number(gipfel).toLocaleString('de-DE');
    if (elev && elev !== gipfel)
      meld(fehler, slug, `data-hoehe=${elev}, H1 sagt ${mitPunkt} m — einer ist falsch`);

    const profilGipfel = (html.match(/Gipfel\s+([\d.]+)\s*m/) || [])[1];
    if (profilGipfel && profilGipfel.replace('.', '') !== gipfel)
      meld(fehler, slug, `Hoehenprofil beschriftet den Gipfel mit ${profilGipfel} m, H1 sagt ${mitPunkt} m`);

    // Die Gipfelmarke liegt als HTML ueber dem Profil (nicht mehr als <text> im SVG)
    const marke = (html.match(/marke--gipfel[\s\S]{0,160}?·\s*([\d.]+)\s*m/) || [])[1];

    /* Bei einer MEHRGIPFEL-Tour ist der hoechste Punkt nicht der Titelgipfel.
       Die Hoerndlwand heisst Hoerndlwand (1.684 m), ihr Scheitel im Profil ist
       aber der Gurnwandkopf (1.691 m). Erklaert die Seite mehrere Gipfel und
       nennt einen Hoechststand, wird gegen DEN verglichen — sonst waere die
       einzige Moeglichkeit, gruen zu werden, eine falsche Zahl.

       Erkannt wird das an der KACHEL "m Höchststand", nicht am Wort "Gipfel":
       die Beschriftung stand vorher auf "Gipfel" und wurde am 22.09.2026 zu
       "Gipfelkreuze" — da schlug das Tor an, obwohl sich an der Aussage
       nichts geaendert hatte. Wer einen Hoechststand NENNT, muss ihn auch am
       Profil markieren; wer keinen nennt, wird gegen die H1 geprueft. */
    const hoechst = (html.match(/data-count="(\d+)"[^>]*>[^<]*<\/b><span>m Höchststand/) || [])[1];
    const soll = hoechst || gipfel;
    const sollText = hoechst
      ? `${hoechst.replace(/^(\d)(\d{3})$/, '$1.$2')} m (Höchststand)`
      : `${mitPunkt} m (H1)`;
    if (marke && marke.replace('.', '') !== soll)
      meld(fehler, slug, `Gipfelmarke am Profil sagt ${marke} m, die Seite sagt ${sollText}`);
    if (!marke)
      meld(hinweise, slug, 'keine Gipfelmarke am Hoehenprofil gefunden');
  }


  /* Distanz-Behauptungen in Bildunterschriften gegen die echten Daten pruefen.
     Am 15.09.2026 stand unter dem Gipfelfoto "Nach 17,9 km" — das ist die
     GANZE Runde, der Gipfel lag bei 8,8 km. Solche Saetze klingen richtig
     und sind es nicht; kein Kontrast- oder Layout-Tor sieht das. */
  {
    const punkte = [...html.matchAll(/data-punkte="([^"]+)"/g)].map(m => m[1])[0];
    if (punkte) {
      const pk = punkte.trim().split(/\s+/).map(x => x.split(',').map(Number));
      const gesamt = pk[pk.length - 1][0];
      const gipfelKm = pk.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
      for (const m of html.matchAll(/<figcaption>([\s\S]*?)<\/figcaption>/g)) {
        const text = m[1].replace(/<[^>]+>/g, ' ');
        for (const z of text.matchAll(/(\d+[.,]?\d*)\s*km/gi)) {
          const km = parseFloat(z[1].replace(',', '.'));
          if (km > gesamt + 0.05) {
            meld(fehler, slug, `Bildunterschrift nennt ${z[1]} km, die Tour ist nur ${gesamt} km lang`);
          } else if (Math.abs(km - gesamt) < 0.05 && !/zur(ü|ue)ck|auto|ziel|ende|feierabend|daheim/i.test(text)) {
            meld(fehler, slug, `Bildunterschrift "${text.trim().slice(0, 40)}" nennt die volle Distanz (${z[1]} km) — nach ${gesamt} km ist man am Auto, nicht am Gipfel (der liegt bei ${gipfelKm} km)`);
          }
        }
      }
    }
  }

  // -- Design-Kodex (docs/design-kodex-v3.md): das gemeinsame Stylesheet MUSS
  //    die Gestaltung tragen. Frueher lag es als ~230-Zeilen-Block in jeder Tour;
  //    dabei drifteten Radien, Gaps und Flaechen gegen den Kodex.
  for (const geteilt of ['/touren/tour.css', '/touren/tour.js']) {
    if (!html.includes(geteilt))
      meld(fehler, slug, `${geteilt} nicht eingebunden — die Tour traegt eigenes Design statt des gemeinsamen`);
  }
  const eigenesCss = (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
  const kodexZeilen = eigenesCss.split('\n').filter(z => !z.trim().startsWith('/*') && !z.trim().startsWith('*'));
  const eigenerBlock = kodexZeilen.join('\n');
  // Regel 4: Radien kommen aus --r-karte / --r-control, nie als Zahl in der Seite
  const eigeneRadien = eigenerBlock.match(/border-radius:\s*\d+px/g);
  if (eigeneRadien)
    meld(fehler, slug, `page-scoped border-radius (${eigeneRadien[0]}) — Kodex Regel 4 kennt nur --r-karte und --r-control`);
  // Regel 1: zwei Flaechen, keine dritte
  if (/background:\s*linear-gradient/.test(eigenerBlock))
    meld(fehler, slug, 'page-scoped Flaechen-Verlauf — Kodex Regel 1 kennt nur .flaeche-wald und .flaeche-papier');
  if (eigenerBlock.split('\n').filter(z => z.trim()).length > 12)
    meld(hinweise, slug, 'mehr als 12 Zeilen eigenes CSS — gehoert das nicht nach touren/tour.css?');

  // -- Rails: statischer Text ohne data-hm wird vom Altimeter nie aktualisiert
  const railsOhne = [...html.matchAll(/<span class="hm"(?![^>]*data-hm)[^>]*>/g)];
  if (railsOhne.length)
    meld(fehler, slug, 'Rail-Hoehenmeter ohne data-hm — v3.js aktualisiert sie nicht, der Wert friert ein');

  // -- Asset-Refs: versioniert UND aktuell. Ein veralteter Hash faellt sonst erst
  //    im aggressiv cachenden Insta-In-App-Browser auf. Gleicher Algorithmus wie
  //    bump-asset-versions.sh: shasum -a 256, erste 8 Zeichen.
  for (const asset of ['v3.css', 'v3.js', 'fonts.css', 'touren/tour.css', 'touren/tour.js']) {
    if (!html.includes(`/${asset}`)) continue;
    const ref = (html.match(new RegExp(`/${asset.replace(/\./g, '\\.')}\\?v=([a-f0-9]{8})`)) || [])[1];
    if (!ref) {
      meld(fehler, slug, `/${asset} ohne ?v=-Hash eingebunden — bump-asset-versions.sh laufen lassen`);
      continue;
    }
    const quelle = join(WURZEL, asset);
    if (!existsSync(quelle)) continue;
    const ist = createHash('sha256').update(readFileSync(quelle)).digest('hex').slice(0, 8);
    if (ist !== ref)
      meld(fehler, slug, `/${asset}?v=${ref} ist veraltet (Datei hat ${ist}) — bump-asset-versions.sh laufen lassen`);
  }
}

/* ---------- Hub-Liste ---------- */
function pruefeHub(slugs) {
  if (!existsSync(HUB)) { meld(fehler, 'hub', 'touren/index.html fehlt'); return; }
  const html = readFileSync(HUB, 'utf8');
  const zeilen = [...html.matchAll(/<li class="tk-row[^"]*"([^>]*)>/g)].map(m => m[1]);

  // Jede gegangene Tour braucht eine Zeile, die auf sie verlinkt
  for (const slug of slugs) {
    if (!html.includes(`/touren/${slug}/`))
      meld(fehler, 'hub', `keine Liste-Zeile verlinkt auf /touren/${slug}/`);
    /* Jede Region, die in den Zeilen vorkommt, braucht einen Filter-Chip.
       Sonst ist die Tour nur ueber "Alle" erreichbar — beim Salzkammergut
       am 07.09.2026 genau so passiert, und es faellt niemandem auf, weil
       die Seite fehlerfrei aussieht. */
    const regionen = new Set([...html.matchAll(/data-region="([a-z0-9-]+)"/g)].map(m => m[1]));
    const chips = new Set([...html.matchAll(/data-f="region" data-v="([a-z0-9-]*)"/g)].map(m => m[1]));
    for (const r of regionen) {
      if (!chips.has(r)) meld(fehler, 'hub', `Region "${r}" hat keinen Filter-Chip — nur ueber "Alle" auffindbar`);
    }

    if (!new RegExp(`"position":\\d+,"name":"[^"]*","url":"https://vegetarianhulk\\.de/touren/${slug}/"`).test(html))
      meld(fehler, 'hub', `/touren/${slug}/ fehlt in der JSON-LD ItemList (SEO/KI-Findbarkeit)`);
  }

  // data-hm statt data-thm: v3.js-Altimeter ueberschreibt [data-hm] beim Scrollen
  for (const attr of zeilen) {
    if (/\bdata-hm\b/.test(attr)) {
      const name = (attr.match(/data-name="([^"]*)"/) || [])[1] || '?';
      meld(fehler, 'hub', `Zeile "${name}" nutzt data-hm — der Altimeter ueberschreibt das. data-thm nutzen.`);
    }
  }

  /* Jedes Bild auf dem Hub braucht width/height. Ohne Masse reserviert der
     Browser keinen Platz, und beim Laden springt alles darunter — auf dieser
     Seite gemessene 0,05 CLS, verursacht von zwei Polaroids ueber der
     gepinnten Karte. Die Tour-Seiten werden schon geprueft, der Hub nicht. */
  for (const m of html.matchAll(/<img[^>]*>/g)) {
    const tag = m[0];
    if (/width="\d+"/.test(tag) && /height="\d+"/.test(tag)) continue;
    const src = (tag.match(/src="([^"]+)"/) || [])[1] || '(ohne src)';
    meld(fehler, 'hub', `Bild ohne width/height: ${src} — beim Laden springt alles darunter`);
  }

  // Pflicht-Attribute je Zeile
  for (const attr of zeilen) {
    const name = (attr.match(/data-name="([^"]*)"/) || [])[1] || '(ohne data-name)';
    for (const pflicht of ['data-name', 'data-region', 'data-diff', 'data-thm', 'data-date']) {
      if (!new RegExp(`\\b${pflicht}=`).test(attr))
        meld(fehler, 'hub', `Zeile "${name}": ${pflicht} fehlt`);
    }
  }

  // Jeder verwendete Schwierigkeitsgrad braucht einen Filter-Chip, sonst ist die Tour unfilterbar
  const grade = new Set(zeilen.map(a => (a.match(/data-diff="(\d)"/) || [])[1]).filter(Boolean));
  for (const grad of grade) {
    if (!new RegExp(`data-f="diff" data-v="${grad}"`).test(html))
      meld(fehler, 'hub', `data-diff="${grad}" kommt vor, aber es gibt keinen Filter-Chip dafuer`);
  }

  // Zaehler muss zur Liste passen
  const zaehler = (html.match(/<b id="tkCount">(\d+)<\/b>/) || [])[1];
  if (zaehler && Number(zaehler) !== zeilen.length)
    meld(fehler, 'hub', `tkCount sagt ${zaehler}, die Liste hat ${zeilen.length} Zeilen`);


  // Der Hub gehoert ins selbe System wie die Detailseiten. Er war eine Insel:
  // 296 Zeilen eigenes CSS, vier verschiedene Radien (20/16/14/999px) und eigene
  // Flaechen — waehrend die Detailseiten laengst auf den Kodex-Tokens liefen.
  for (const [muster, was] of [
    ['/touren/tour.css', 'gemeinsames Stylesheet'],
    ['/touren/tour.js',  'gemeinsames Verhalten'],
  ]) {
    if (!html.includes(muster)) meld(fehler, 'hub', `${was} (${muster}) nicht eingebunden`);
  }
  const hubStil = (html.match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
  const harteRadien = [...new Set((hubStil.match(/border-radius:\s*(\d+)px/g) || []))]
    .filter(r => !/:\s*(1|2|3)px/.test(r));   // Haarlinien-Radien an Polaroids sind ok
  if (harteRadien.length)
    meld(fehler, 'hub', `feste Radien im Hub (${harteRadien.join(', ')}) — Kodex Regel 4 kennt nur --r-karte und --r-control`);
  if (/border-radius:\s*999px/.test(hubStil))
    meld(fehler, 'hub', 'Pillen-Radius (999px) — im Kodex nicht vorgesehen');
  // Hartkodierte Kennzahlen veralten still, sobald eine Tour dazukommt
  if (/<b data-count="\d+">[^<]*<\/b><span>Touren/.test(html))
    meld(fehler, 'hub', 'Kennzahl "Touren" ohne data-zahl — wird nicht aus der Liste gerechnet und veraltet');

  // Pinned = die neueste gegangene Tour (data-date als YYYYMMDD; Empfehlungen sind negativ)
  const gegangen = zeilen
    .map(a => ({
      datum: Number((a.match(/data-date="(\d{8})"/) || [])[1] || 0),
      name: (a.match(/data-name="([^"]*)"/) || [])[1] || '',
    }))
    .filter(z => z.datum > 0)
    .sort((a, b) => b.datum - a.datum);
  const pin = (html.match(/<a class="tk-pin[^"]*"[^>]*href="\/touren\/([^/]+)\//) || [])[1];
  if (pin && gegangen.length && !gegangen[0].name.includes(pin))
    meld(fehler, 'hub', `Pinned zeigt "${pin}", neueste gegangene Tour ist aber "${gegangen[0].name.split(' ')[0]}"`);
}


/* ---------- Level-Parität ----------
   Sebis Anforderung: eine Verbesserung muss auf ALLE Touren greifen, nicht nur
   auf die zuletzt gebaute. Genau das war schiefgegangen — die Kneifelspitze hatte
   ein ablesbares Profil mit Achsen, das Ristfeuchthorn eine nackte Linie im leeren
   Kasten. Kein Tor hat das gemeldet, weil beide Seiten fuer sich gueltig waren.

   PFLICHT = jede Tour muss den Baustein haben (Fehler, blockt).
   OPTIONAL = haengt vom Material ab, wird nur berichtet (kein Fehler). */
const PFLICHT = [
  ['/touren/tour.css',            'gemeinsames Stylesheet'],
  ['/touren/tour.js',             'gemeinsames Verhalten'],
  ['tour-bento',                  'Bento-Raster'],
  ['flaeche-wald',                'Wald-Flaeche (Kodex Regel 1)'],
  ['tour-profil',                 'Hoehenprofil'],
  ['data-punkte="',               'Messpunkte — ohne sie kein Ablesen und keine Achsen'],
  ['tour-profil__achse',          'Achsenbeschriftung'],
  ['tour-profil__zeiger',         'Ablese-Zeiger'],
  ['tour-profil__wert',           'Ablese-Wert'],
  ['tour-profil__hint',           'Hinweis, dass man ablesen kann'],
  ['id="tourVerlauf"',            'Verlaufsfuellung unter der Kurve'],
  ['tour-fakt--live',             'Live-Fakt am Gipfel'],

  /* Am 07.09.2026 nachgezogen — jedes davon war schon einmal eine stille Luecke: */
  ['<path class="fill"',          'Flaeche unter der Kurve (tour.js UEBERSCHREIBT nur, es legt nichts an)'],
  ['<path class="line"',          'Kurve selbst — ohne sie bleibt das Diagramm LEER, ohne Fehlermeldung'],
  ['data-lat="',                  'Wetter-Koordinate (sonst faellt die Tour auf fremde Werte zurueck)'],
  ['data-lon="',                  'Wetter-Koordinate'],
  ['data-hoehe="',                'Gipfelhoehe fuers Wetter'],
  ["script-src 'self'",           'CSP ohne unsafe-inline'],

  /* Wegverlauf, 16.09.2026. Die Karte wird zur Bauzeit aus OpenStreetMap
     gebaut (scripts/route-holen.py + route-einbauen.py). Ohne diese Zeilen
     haette die naechste Tour einfach keine Route — und es faellt erst auf,
     wenn jemand zwei Seiten nebeneinander legt. */
  ['tour-route',                  'Wegverlauf — route-holen.py + route-einbauen.py laufen lassen'],
  ['data-route="',                'Koordinaten der Route (einzige Quelle, tour.js zeichnet daraus)'],
  ['tour-route__weg',             'die Linie selbst — tour.js UEBERSCHREIBT nur, es legt nichts an'],
  ['tour-route__schatten',        'Unterlegung der Linie (sonst steht sie flach auf der Flaeche)'],
  /* Am 22.09.2026 vom Kartenfuss ans Seitenende gezogen: vier verteilte
     Fussnoten stoerten beim Ansehen. Die Lizenzpflicht ist unveraendert
     erfuellt, die Angabe steht nur an einer Stelle. */
  ['tour-quellen__liste',         'Quellenangabe vor dem Fuss'],
  ['tour-route__massstab',        'Massstabsbalken — ohne ihn ist die Karte eine Zeichnung ohne Groesse'],
];

/* Wendungen, die auf KEINER Tour stehen duerfen. Zwei Sorten:
   · Voice-Reflexe, die als generiert gelesen werden (07.09.2026, siehe
     HUB-WORKFLOW.md 4b) — sie standen auf zwei Seiten gleichzeitig, weil
     sie beim Kopieren der Vorlage mitgewandert sind.
   · Aussagen, die veralten: eine Aufzaehlung von Regionen stimmt spaetestens
     bei der naechsten Tour in einem neuen Gebiet nicht mehr.
   Absichtlich auf die AUSSAGE gezielt, nicht auf einen exakten Wortlaut. */
const VERBOTEN = [
  [/\b(der|die|das) eigentliche[nrs]?\b/i, 'Wendung „der/die eigentliche X" — Merksatz statt Erzaehlung'],
  [/,\s*nicht Empfehlung/i,                  '„X, nicht Empfehlung" — Vorschrift statt Erfahrung'],
  [/keine? Floskel/i,                        '„keine Floskel" — Zuspitzung statt Beschreibung'],
  [/im Chiemgau und Berchtesgadener Land/i,  'Regions-Aufzaehlung — veraltet bei jeder Tour ausserhalb'],
  /* Die ODbL schreibt die Form "OpenStreetMap-Mitwirkende" vor. Beim Kuerzen
     der Fussnoten wurde daraus einmal "© OpenStreetMap" — rechtlich nicht
     ausreichend. Eine PFLICHT-Zeile taugt hier nicht mehr: seit es Touren mit
     eigener GPS-Spur gibt, kommt die Linie gar nicht mehr aus OpenStreetMap,
     und dann waere die Nennung eine Quellenangabe fuer etwas Unbenutztes. */
  [/©\s*OpenStreetMap(?!-Mitwirkende)/,     'ODbL verlangt „OpenStreetMap-Mitwirkende", nicht „OpenStreetMap"'],
];
const OPTIONAL = [
  ['tour-arc',   'Zeitachse (nur wenn die Uhrzeit die Geschichte ist)'],
  ['tour-shot',  'Fotos im Raster'],
  // Hoehenlinien sind PFLICHT waere falsch: eine frisch gebaute Tour hat sie
  // erst nach `hoehenkarte.py`, und ein Tor, das dann rot steht, wird ignoriert.
  // Als Paritaets-Hinweis faellt trotzdem auf, wenn eine Tour ohne dasteht.
  ['tour-route__hoehenlinie', 'Hoehenlinien (scripts/hoehenkarte.py)'],
  ['tour-route__luftbild',    'Luftbild-Untergrund (scripts/satellit.py)'],
];

function pruefeParitaet(slugs) {
  // Kommentare raus, BEVOR gesucht wird. Sonst faellt der Check auf den eigenen
  // erklaerenden Kommentar herein: ein entferntes data-punkte-Attribut blieb
  // unentdeckt, weil "data-punkte" noch im Kommentar darueber stand.
  const ohneKommentare = h => h.replace(/<!--[\s\S]*?-->/g, '');
  const seiten = slugs
    .map(slug => ({ slug, datei: join(TOUREN, slug, 'index.html') }))
    .filter(s => existsSync(s.datei))
    .map(s => ({ ...s, html: ohneKommentare(readFileSync(s.datei, 'utf8')) }));
  if (seiten.length < 1) return;

  for (const [muster, was] of PFLICHT) {
    for (const s of seiten) {
      if (!s.html.includes(muster))
        meld(fehler, s.slug, `fehlt: ${was} (${muster}) — andere Touren haben es`);
    }
  }
  for (const [muster, was] of VERBOTEN) {
    for (const s2 of seiten) {
      const t = s2.html.match(muster);
      if (t) meld(fehler, s2.slug, `${was} — gefunden: „${t[0]}"`);
    }
  }

  for (const [muster, was] of OPTIONAL) {
    const mit = seiten.filter(s => s.html.includes(muster)).map(s => s.slug);
    const ohne = seiten.filter(s => !s.html.includes(muster)).map(s => s.slug);
    if (mit.length && ohne.length)
      meld(hinweise, 'parität', `${was}: ${mit.join(', ')} hat es, ${ohne.join(', ')} nicht`);
  }

  /* Bildmenge: kein Pflichtwert, aber der haeufigste stille Rueckstand.
     Eine Tour mit einem Foto neben zweien mit vier wirkt duenn, ohne dass
     irgendein Merkmal fehlt. Nur als Hinweis — nachliefern kann das nur
     Sebi, dafuer braucht es Bilder von genau dieser Tour. */
  const bilder = seiten.map(s => ({
    slug: s.slug,
    n: new Set([...s.html.matchAll(new RegExp(`/touren/${s.slug}/([a-z0-9-]+\\.jpg)`, 'g'))].map(m => m[1])).size
  }));
  const meiste = Math.max(...bilder.map(b => b.n));
  for (const b of bilder) {
    if (b.n * 2 <= meiste)
      meld(hinweise, 'parität', `${b.slug}: nur ${b.n} Foto(s), andere Touren haben bis zu ${meiste} — wirkt duenner`);
  }
}


/* ---------- Strecke: Fakt oben = Zahl an der Karte ----------
   Sebi 15.12.2026: alle Tourseiten zeigen die gemessene Spur. Vorher stand oben
   Stravas Uebersicht (Drachenwand 9,19) und an der Karte die Spur (7,59) — zwei
   Zahlen fuer dieselbe Strecke. Eine Quelle: route.json km, die Karte traegt sie
   als data-km. Schwelle: jede Abweichung auf zwei Nachkommastellen ist rot. */
function kmZahl(s) { return Number(String(s).trim().replace(/\s/g, '').replace(',', '.')); }
export function streckeVergleich(html, bisGipfel) {
  const fakt = [...html.matchAll(/<div class="tour-fakt"><b[^>]*>([^<]*)<\/b><span>([^<]*)<\/span>/g)]
    .find(m => /\bkm\b/.test(m[2]));
  const karte = (html.match(/class="tour-route__svg"[\s\S]*?data-km="([^"]+)"/) || [])[1];
  if (!fakt || !karte) return { stufe: 'nicht gemessen', text: `Strecke nicht gemessen: ${!fakt ? 'kein km-Fakt' : 'keine Karte mit data-km'}` };
  const oben = kmZahl(fakt[1]), an = kmZahl(karte);
  if (bisGipfel) return { stufe: 'hinweis', text: `Strecke nicht verglichen: Karte zeigt nur den Aufstieg (${an} km), oben ${fakt[1]} ${fakt[2]}` };
  if (Math.round(Math.abs(oben - an) * 100) >= 1)
    return { stufe: 'rot', text: `Strecke oben ${fakt[1]} km, an der Karte ${karte} km — eine Quelle (route.json) für beide` };
  return { stufe: 'gruen', text: `Strecke ${fakt[1]} km = Karte` };
}
function pruefeStrecke(slug) {
  const route = join(TOUREN, slug, 'route.json');
  const bisGipfel = existsSync(route) ? JSON.parse(readFileSync(route, 'utf8')).bis_gipfel === true : false;
  for (const datei of [join(TOUREN, slug, 'index.html'), join(WURZEL, 'en/hikes', slug, 'index.html')]) {
    if (!existsSync(datei)) continue;
    const r = streckeVergleich(readFileSync(datei, 'utf8'), bisGipfel);
    const wo = datei.includes('/en/hikes/') ? ' (EN)' : '';
    if (r.stufe === 'rot' || r.stufe === 'nicht gemessen') meld(fehler, slug + wo, r.text);
    else if (r.stufe === 'hinweis') meld(hinweise, slug + wo, r.text);
  }
}

function selbsttest() {
  const seite = (fakt, karte) => `<div class="tour-fakt"><b>${fakt}</b><span>km Rundtour</span></div>` +
    `<svg class="tour-route__svg" viewBox="0 0 1 1" data-km="${karte}"></svg>`;
  const faelle = [
    ['gleich (DE-Komma)', seite('7,06', '7.06'), false, 'gruen'],
    ['gleich (EN-Punkt)', seite('7.06', '7.06'), false, 'gruen'],
    ['Schwelle 0,01 daneben', seite('7,07', '7.06'), false, 'rot'],
    ['alter Fall Drachenwand', seite('9,19', '7.59'), false, 'rot'],
    ['ohne Karte', '<div class="tour-fakt"><b>7,06</b><span>km Rundtour</span></div>', false, 'nicht gemessen'],
    ['nur Aufstieg auf der Karte', seite('6,06', '2.88'), true, 'hinweis'],
  ];
  let rot = 0;
  for (const [name, html, bg, soll] of faelle) {
    const ist = streckeVergleich(html, bg).stufe;
    console.log(`${ist === soll ? '🟢' : '🔴'} ${name}: ${ist} (soll ${soll})`);
    if (ist !== soll) rot++;
  }
  process.exit(rot ? 1 : 0);
}

/* ---------- Hilfen ---------- */
function alleSlugs() {
  const { readdirSync } = require('node:fs');
  return readdirSync(TOUREN, { withFileTypes: true })
    .filter(e => e.isDirectory() && e.name !== 'assets')
    .map(e => e.name);
}
function andereSlugs(slug) {
  return alleSlugsCache.filter(s => s !== slug);
}

const argv = process.argv.slice(2);
if (argv.includes('--selbsttest')) selbsttest();
const { readdirSync } = await import('node:fs');
const alleSlugsCache = readdirSync(TOUREN, { withFileTypes: true })
  .filter(e => e.isDirectory() && e.name !== 'assets')
  .map(e => e.name);

const ziele = argv.includes('--alle') || !argv.length ? alleSlugsCache : argv.filter(a => !a.startsWith('--'));
if (!ziele.length) { console.error('Kein Slug angegeben. Nutzung: tour-check.mjs <slug> | --alle'); process.exit(2); }

for (const slug of ziele) { pruefeDetail(slug); pruefeStrecke(slug); }
pruefeHub(ziele);
pruefeParitaet(ziele);

const geprueft = ziele.join(', ');
if (hinweise.length) {
  console.log(`\nHINWEIS (blockt nicht):`);
  for (const h of hinweise) console.log('  · ' + h);
}
if (fehler.length) {
  console.log(`\nFEHLER (${fehler.length}) — ${geprueft}:`);
  for (const f of fehler) console.log('  ✗ ' + f);
  console.log('');
  process.exit(1);
}
console.log(`\n✓ tour-check: ${geprueft} — keine Befunde.\n`);

/* radar-test.mjs — der Weihnachtsmarkt-Radar im Browser, am Ergebnis gemessen.
 *
 *   node scripts/markt/radar-test.mjs            # prueft, Exit 1 bei Befund
 *   node scripts/markt/radar-test.mjs --bilder   # legt zusaetzlich Bildschirmfotos nach $TMPDIR/radar-bilder
 *
 * Gemessen wird, was ein Mensch sieht: Karten nach der Suche, Wirkung der Filter, der Radarschirm mit seinen Lichtern,
 * Fehlermeldung bei falscher Postleitzahl, Quittung der Rueckmeldung erst nach Server-OK.
 *
 * Zwei Tage mit fester Uhr im Browser (Sebi 23.12.2026, „Im November wieder da“): VOR ist der Tag mit den meisten
 * offenen Maerkten laut Daten, dort laeuft der volle Suchweg; NACH ist der Tag nach dem letzten Markttag laut Quelle
 * (stand.json › saison_ende), dort zeigt die Seite vor jeder Suche die Pause mit Rueckblick und „Bescheid geben“.
 * So misst das Tor beide Zustaende an jedem Tag des Jahres, statt nach der Saison rot zu stehen.
 */
import { pruefserver } from '../pruefserver.mjs';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const PW = '/opt/homebrew/lib/node_modules/playwright/index.mjs';
const { chromium, webkit, devices } = await import(PW);
const WURZEL = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const BILDER = process.argv.includes('--bilder') ? join(tmpdir(), 'radar-bilder') : null;
if (BILDER) mkdirSync(BILDER, { recursive: true });
const maerkte = JSON.parse(readFileSync(join(WURZEL, 'weihnachtsmarkt/daten/maerkte.json'), 'utf8'));
const plzListe = JSON.parse(readFileSync(join(WURZEL, 'weihnachtsmarkt/daten/plz.json'), 'utf8'));
const stand = JSON.parse(readFileSync(join(WURZEL, 'weihnachtsmarkt/daten/stand.json'), 'utf8'));
/* Tag mit den meisten offenen bestaetigten Maerkten (Termine laut Quelle) und der Tag nach dem letzten Markttag */
export function stichtage(liste, ende) {
  const zahl = {};
  for (const m of liste) if (m.status === 'bestaetigt') for (const [a, b] of m.termine || []) {
    for (let d = new Date(`${a}T12:00:00Z`); d.toISOString().slice(0, 10) <= b; d.setUTCDate(d.getUTCDate() + 1)) { const k = d.toISOString().slice(0, 10); zahl[k] = (zahl[k] || 0) + 1; }
  }
  const vor = Object.keys(zahl).sort((x, y) => zahl[y] - zahl[x] || (x < y ? -1 : 1))[0] || null;
  if (!ende) return { vor, nach: null };
  const n = new Date(`${ende}T12:00:00Z`); n.setUTCDate(n.getUTCDate() + 1);
  return { vor, nach: n.toISOString().slice(0, 10) };
}
const { vor: VOR, nach: NACH_ENDE } = stichtage(maerkte, stand.saison_ende);
/* Von Hand vorgezogene Pause (stand.json › geschlossen_ab): dann ist schon dieser Tag der erste Pausentag */
const NACH = stand.geschlossen_ab && (!NACH_ENDE || stand.geschlossen_ab < NACH_ENDE) ? stand.geschlossen_ab : NACH_ENDE;
const uhr = (tag) => new Date(`${tag}T12:00:00`);
/* Postleitzahl fuer die Suche: Burghausen, solange dort Maerkte laufen; sonst die mit den meisten offenen Maerkten im
   Umkreis von 25 km. 22.12.2026: um 84489 waren alle Maerkte mit Termin vorbei, die Seite blendet sie (richtig) aus,
   die Suche fand nichts und das Tor brach mit Timeout ab (nicht gemessen, rot). Gewaehlt wird nach denselben Regeln
   wie die Seite: bestaetigte Maerkte nur mit einem Termin ab heute, dieselbe Entfernungsformel. */
export function waehlePlz(liste, plz, heute, wunsch = '84489') {
  const h = heute.toISOString().slice(0, 10), r = Math.PI / 180;
  const sichtbar = liste.filter((m) => m.status === 'bestaetigt' && (m.termine || []).some((x) => x[1] >= h));
  const km = (a, b) => 12742 * Math.asin(Math.sqrt(Math.sin((b.lat * r - a[0] * r) / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a[1]) * r / 2) ** 2));
  const zaehle = (ort) => { const d = sichtbar.map((m) => km(ort, m)); return [10, 25, 100].map((g) => d.filter((x) => x <= g).length); };
  const taugt = ([z10, z25, z100]) => z25 >= 1 && z100 > z10;
  if (plz[wunsch] && taugt(zaehle(plz[wunsch]))) return wunsch;
  let beste = null, bestZahl = 0;
  for (const [k, ort] of Object.entries(plz).sort()) { const z = zaehle(ort); if (taugt(z) && z[1] > bestZahl) { beste = k; bestZahl = z[1]; } }
  return beste;
}
const PLZ = VOR ? waehlePlz(maerkte, plzListe, new Date(`${VOR}T12:00:00Z`)) : null;
const befunde = [];
const pruef = (ok, text) => { if (!ok) befunde.push(text); };

const { basis, schliessen } = await pruefserver(WURZEL);
const karten = (s) => s.locator('.wm-karte').count();

async function ablauf(browser, kontext, pfad, name, sprache) {
  const k = await browser.newContext(kontext);
  await k.clock.setFixedTime(uhr(VOR));
  const s = await k.newPage();
  const fehler = [];
  let quittung = { status: 200, body: '{"ok":true}' };
  s.on('pageerror', (e) => fehler.push(String(e)));
  // Ladefehler zaehlt die Antwort selbst (mit Adresse); die eigenen Proben (simulierter 500er, gesperrtes Turnstile) nimmt das Tor aus.
  s.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) fehler.push(m.text()); });
  s.on('response', (r) => { if (r.status() >= 400 && !/forms\.vegetarianhulk\.de/.test(r.url())) fehler.push(`${r.status()} ${r.url()}`); });
  s.on('requestfailed', (r) => { if (!/challenges\.cloudflare\.com|forms\.vegetarianhulk\.de/.test(r.url())) fehler.push(`nicht geladen ${r.url()}`); });
  await s.route('**/forms.vegetarianhulk.de/**', (r) => r.fulfill({ ...quittung, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } }));
  await s.route('**/challenges.cloudflare.com/**', (r) => r.abort());
  await s.goto(basis + pfad);
  pruef((await s.locator('html').getAttribute('lang')) === sprache, `${name}: Sprache der Seite ist nicht ${sprache}`);

  // Erste Handlung ueber dem Falz
  const knopf = await s.locator('#wm-form .wm-knopf').boundingBox();
  pruef(knopf && knopf.y + knopf.height <= s.viewportSize().height, `${name}: „Suchen“ liegt unter dem Falz (${Math.round(knopf?.y ?? -1)} px bei ${s.viewportSize().height})`);
  pruef(await s.locator('.wm-rueck').isHidden(), `${name}: Rückmeldung ist vor der Suche sichtbar`);
  pruef(await s.locator('.wm-arbeit').isHidden(), `${name}: Filter und Treffer sind vor der Suche sichtbar`);
  pruef(await s.locator('.wm-rueckblick').isHidden(), `${name}: Rückblick der Pause steht mitten in der Saison (${VOR}) da`);
  await s.waitForFunction(() => /\d/.test(document.querySelector('.wm-vertrauen').textContent), null, { timeout: 5000 }).catch(() => pruef(false, `${name}: Zeile unter der Suche nennt keine Zahl`));

  // Vor der Suche ist die Seite nicht leer: bis zu sechs Märkte mit Termin, die offen sind oder bald öffnen
  await s.waitForFunction(() => document.querySelectorAll('.wm-auf').length > 0, null, { timeout: 8000 }).catch(() => pruef(false, `${name}: keine Liste „offen und bald los“ vor der Suche`));
  const auf = await s.locator('.wm-auf').count();
  pruef(auf >= 1 && auf <= 6, `${name}: ${auf} Zeilen in der Liste vor der Suche (1 bis 6 erwartet)`);
  if (auf) pruef(/\d/.test(await s.locator('.wm-auf .wm-auf-wann').first().innerText()), `${name}: erste Zeile vor der Suche ohne Termin`);

  // Falsche Eingabe sagt, was zu tun ist
  await s.fill('#wm-plz', '123'); await s.click('#wm-form .wm-knopf');
  pruef(await s.locator('#wm-form .wm-fehler').isVisible(), `${name}: keine Meldung bei dreistelliger Postleitzahl`);
  await s.fill('#wm-plz', '00000'); await s.click('#wm-form .wm-knopf');
  await s.waitForFunction(() => !document.querySelector('#wm-form .wm-fehler').hidden);
  pruef((await karten(s)) === 0, `${name}: Karten trotz unbekannter Postleitzahl`);

  // Suche liefert Karten mit Name, Termin und Quelle
  await s.fill('#wm-plz', PLZ); await s.click('#wm-form .wm-knopf');
  await s.waitForFunction(() => document.querySelectorAll('.wm-karte').length > 0);
  // endliche Bewegung zu Ende fahren, dann messen: was danach unsichtbar ist, ist ein Befund
  await s.evaluate(() => document.getAnimations().forEach((a) => { if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish(); }));
  const sicht = await s.locator('.wm-karte').first().evaluate((e) => ({ o: getComputedStyle(e).opacity, h: e.getBoundingClientRect().height }));
  pruef(sicht.o === '1' && sicht.h > 80, `${name}: erste Karte nach der Bewegung nicht sichtbar (Deckkraft ${sicht.o}, Höhe ${Math.round(sicht.h)})`);
  pruef(await s.locator('.wm-auftakt').isHidden(), `${name}: Liste von vor der Suche steht noch neben den Treffern`);
  const n25 = await s.locator('.wm-tag').first().locator('span').last().innerText();
  const erste = s.locator('.wm-karte').first();
  pruef((await erste.locator('h3').innerText()).length > 3, `${name}: erste Karte ohne Namen`);
  pruef(/\d/.test(await erste.locator('.wm-wann').innerText()), `${name}: erste Karte ohne Termin`);
  pruef((await erste.locator('.wm-quelle').innerText()).length > 12, `${name}: erste Karte ohne Quelle`);
  const adresse = new URL(s.url());
  pruef(new URLSearchParams(adresse.hash.slice(1)).get('plz') === PLZ, `${name}: Postleitzahl steht nicht hinter dem # in der Adresse`);
  pruef(adresse.search === '', `${name}: Postleitzahl steht im Abfrageteil der Adresse (ginge an den Server): ${adresse.search}`);
  // Ordnung: breit steht die Filterleiste links neben der Tafel, schmal steht die Zahl über den Filtern und die über der Tafel
  const lage = await s.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(); return { zahl: r('.wm-zahl'), filter: r('.wm-filter'), liste: r('.wm-liste'), breit: innerWidth >= 900 }; });
  if (lage.breit) pruef(lage.filter.right <= lage.liste.left && lage.filter.top < lage.liste.top + 200, `${name}: Filterleiste steht nicht links neben den Treffern (Filter rechts ${Math.round(lage.filter.right)}, Tafel links ${Math.round(lage.liste.left)})`);
  else pruef(lage.zahl.bottom <= lage.filter.top && lage.filter.bottom <= lage.liste.top, `${name}: Reihenfolge Zahl, Filter, Tafel stimmt nicht (${Math.round(lage.zahl.bottom)}, ${Math.round(lage.filter.top)}, ${Math.round(lage.filter.bottom)}, ${Math.round(lage.liste.top)})`);
  // schmal: nach der Suche steht die erste Trefferzeile mit Namen im Bild, wenn der Ergebnis-Kopf oben anliegt
  // 440 px: mit Überschriften über Umkreis und Art waren es rund 500 px, die Zeile lag am unteren Rand (17.11.2026); jetzt 411 px
  if (!lage.breit) pruef(lage.liste.top - lage.zahl.top <= 440, `${name}: erste Trefferzeile liegt ${Math.round(lage.liste.top - lage.zahl.top)} px unter dem Ergebnis-Kopf (höchstens 440)`);
  // Kalender: der erste Tag steht breit in der Spalte seines Wochentags (Montag = 1)
  const spalte = await s.evaluate(() => { const t = document.querySelectorAll('.wm-tag')[1], k = document.querySelectorAll('.wm-kalkopf'); const m = t.getBoundingClientRect(); return [...k].findIndex((e) => { const r = e.getBoundingClientRect(); return r.width && Math.abs((r.left + r.right) / 2 - (m.left + m.right) / 2) < 3; }) + 1; });
  const wtag = (uhr(VOR).getDay() + 6) % 7 + 1;
  if (lage.breit) pruef(spalte === wtag, `${name}: erster Kalendertag steht in Spalte ${spalte}, am ${VOR} wäre ${wtag}`);
  // Trefferfläche der Wege reicht fürs Tippen
  const weg = await s.locator('.wm-karte .wm-wege a').first().boundingBox();
  pruef(weg && weg.height >= 44, `${name}: „Karte“ ist nur ${Math.round(weg?.height ?? 0)} px hoch`);
  if (BILDER) await s.screenshot({ path: join(BILDER, `${name}-suche.png`), fullPage: true });

  const zahl = async () => parseInt(await s.locator('.wm-tag').first().locator('span').last().innerText(), 10);
  const z25 = await zahl();

  // Radarschirm: dieselben Treffer als Lichter. Breit steht er über der Tafel, schmal ersetzt er sie auf den Knopf „Radar“.
  const schirm = () => s.evaluate(() => {
    const r = (e) => e.getBoundingClientRect(), k = r(document.querySelector('.wm-scheibe')), mx = k.left + k.width / 2, my = k.top + k.height / 2;
    const weit = [...document.querySelectorAll('.wm-licht .wm-s-kern')].map((e) => { const b = r(e); return Math.hypot(b.left + b.width / 2 - mx, b.top + b.height / 2 - my); });
    return { breite: Math.round(k.width), lichter: weit.length, warm: document.querySelectorAll('.wm-licht--warm').length, aussen: weit.filter((d) => d > k.width / 2).length,
      ohne: document.querySelectorAll('.wm-offen li').length, name: document.querySelector('.wm-z-text b')?.textContent ?? '', liste: r(document.querySelector('.wm-liste')).height > 0,
      knopf: r(document.querySelector('.wm-umschalt')).width > 0, orte: document.querySelectorAll('.wm-s-orte text').length };
  });
  let sch = await schirm();
  if (lage.breit) pruef(sch.breite >= 280 && sch.liste && !sch.knopf, `${name}: breit stehen Schirm und Tafel nicht beide da (Schirm ${sch.breite} px, Tafel ${sch.liste}, Knopf „Radar“ sichtbar ${sch.knopf})`);
  else {
    pruef(sch.breite === 0 && sch.liste && sch.knopf, `${name}: schmal steht vor dem Knopf „Radar“ nicht nur die Tafel da (Schirm ${sch.breite} px, Tafel ${sch.liste}, Knopf ${sch.knopf})`);
    await s.click('.wm-umschalt'); sch = await schirm();
    pruef(sch.breite >= 280 && !sch.liste, `${name}: nach „Radar“ steht der Schirm nicht statt der Tafel da (Schirm ${sch.breite} px, Tafel ${sch.liste})`);
    pruef((await s.locator('.wm-umschalt').getAttribute('aria-pressed')) === 'true', `${name}: Knopf „Radar“ zeigt seinen Zustand nicht`);
  }
  await s.evaluate(() => document.getAnimations().forEach((a) => { if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish(); }));
  const nachFahrt = await s.evaluate(() => ({ licht: getComputedStyle(document.querySelector('.wm-licht')).opacity, strahl: getComputedStyle(document.querySelector('.wm-strahl')).opacity }));
  pruef(nachFahrt.licht === '1' && nachFahrt.strahl === '0', `${name}: nach der Fahrt des Strahls stehen die Lichter nicht (Licht ${nachFahrt.licht}, Strahl ${nachFahrt.strahl})`);
  pruef(sch.lichter === z25 + sch.ohne && sch.warm === z25, `${name}: Schirm zeigt ${sch.lichter} Lichter, ${sch.warm} warm; die Suche hat ${z25} mit Termin und ${sch.ohne} ohne`);
  pruef(sch.lichter > 0 && sch.aussen === 0, `${name}: ${sch.aussen} von ${sch.lichter} Lichtern liegen außerhalb der Scheibe`);
  const ersteKarte = await s.locator('.wm-karte h3').first().evaluate((e) => e.textContent);
  pruef(sch.name === ersteKarte, `${name}: der Schirm beginnt nicht beim nächsten Markt der Liste („${sch.name}“ statt „${ersteKarte}“)`);
  if (sch.lichter > 1) {
    // der Zettel beginnt beim nächsten Markt MIT Termin; liegt der ganz außen, ist „weiter“ zu Recht aus und „näher“ geht
    const pfeil = (await s.locator('.wm-z-weiter').isDisabled()) ? '.wm-z-vor' : '.wm-z-weiter';
    await s.click(pfeil);
    pruef((await schirm()).name !== sch.name, `${name}: der Pfeil (${pfeil === '.wm-z-vor' ? 'näher' : 'weiter'}) wechselt den Markt auf dem Zettel nicht`);
    // das oberste warme Licht ist der nächste Markt mit Termin: ein Tipp darauf holt ihn zurück auf den Zettel
    const oben = s.locator('.wm-licht--warm').last();
    await oben.locator('.wm-s-kern').click({ force: true });
    pruef((await schirm()).name === (await oben.locator('title').evaluate((e) => e.textContent)), `${name}: Tipp auf ein Licht zeigt nicht dessen Markt`);
  }
  await s.click('.wm-z-zeige');
  await s.waitForFunction(() => { const k = document.querySelector('.wm-karte.wm-gezeigt'); if (!k) return false; const r = k.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.top < innerHeight; }, null, { timeout: 6000 })
    .catch(() => pruef(false, `${name}: „In der Liste zeigen“ bringt die Zeile des Marktes nicht ins Bild`));
  pruef((await s.locator('.wm-karte.wm-gezeigt h3').evaluate((e) => e.textContent).catch(() => '')) === ersteKarte, `${name}: „In der Liste zeigen“ hebt nicht den gewählten Markt hervor`);

  // Umkreis: 10 km zeigt nie mehr als 25 km, 100 km nie weniger
  await s.click('#wm-umkreis [data-km="10"]'); const z10 = await zahl();
  await s.click('#wm-umkreis [data-km="100"]'); const z100 = await zahl();
  pruef(z10 <= z25 && z25 <= z100 && z100 > z10, `${name}: Umkreis wirkt nicht (10 km ${z10}, 25 km ${z25}, 100 km ${z100}; erste Angabe ${n25})`);

  // Art: ein Filter verkleinert die Menge und laesst nur passende Namen uebrig
  const art = s.locator('#wm-arten .wm-wahl').first();
  pruef(await art.isVisible(), `${name}: kein Art-Filter bei 100 km`);
  await art.click(); const zArt = await zahl();
  pruef(zArt > 0 && zArt < z100, `${name}: Art-Filter wirkt nicht (${zArt} von ${z100})`);
  await art.click();

  // Tag: eine goldene Kugel zeigt nur Maerkte, die an dem Tag offen sind
  const kugel = s.locator('.wm-tag.wm-hat').nth(1);
  if (await kugel.count()) {
    const angabe = parseInt(await kugel.locator('span').last().innerText(), 10);
    await kugel.click();
    const sichtbar = await karten(s), mehr = await s.locator('.wm-mehr').count();
    pruef(mehr ? sichtbar === 12 : sichtbar === angabe, `${name}: Tag zeigt ${sichtbar} Karten, die Kugel sagt ${angabe}`);
    const warmAmTag = await s.locator('.wm-licht--warm').count();
    pruef(warmAmTag === angabe, `${name}: am gewählten Tag leuchten ${warmAmTag} Lichter warm, die Kugel sagt ${angabe}`);
    await s.locator('.wm-tag').first().click();
  } else pruef(false, `${name}: nicht gemessen – kein Tag mit offenem Markt in 100 km um ${PLZ}`);

  // Rueckmeldung: Fehler vom Server zeigt keine Quittung, Erfolg schon
  await s.locator('.wm-rueck').scrollIntoViewIfNeeded();
  await s.click('#wm-r-nein');
  await s.click('.wm-r-nein .wm-knopf');
  pruef(await s.locator('.wm-r-meldung').isVisible(), `${name}: „Nein“ ohne Text wird angenommen`);
  await s.fill('#wm-r-text-nein', 'Probe aus dem Prüflauf');
  quittung = { status: 500, body: '{"ok":false}' };
  await s.click('.wm-r-nein .wm-knopf');
  await s.waitForFunction(() => !document.querySelector('.wm-r-meldung').hidden && /@/.test(document.querySelector('.wm-r-meldung').textContent));
  pruef(await s.locator('.wm-r-fertig').isHidden(), `${name}: Quittung trotz Serverfehler`);
  quittung = { status: 200, body: '{"ok":true}' };
  await s.click('.wm-r-nein .wm-knopf');
  await s.waitForFunction(() => !document.querySelector('.wm-r-fertig').hidden);
  if (BILDER) await s.screenshot({ path: join(BILDER, `${name}-ende.png`), fullPage: true });
  await knopfFrei(s, name, 'in der Saison');

  pruef(await s.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: Seite ist breiter als der Schirm`);
  pruef(fehler.length === 0, `${name}: Konsolenfehler: ${fehler.slice(0, 3).join(' | ')}`);
  await k.close();
}

/* Der Absende-Knopf von „Bescheid geben“ laesst sich so scrollen, dass nichts darueber liegt (feste Leiste unten, iPhone SE) */
async function knopfFrei(s, name, wann) {
  const r = await s.locator('vh-newsletter-form').evaluate((host) => {
    const k = host.shadowRoot?.querySelector('button[type="submit"]') || host.shadowRoot?.querySelector('button');
    if (!k) return null;
    k.scrollIntoView({ block: 'center', behavior: 'instant' });
    const b = k.getBoundingClientRect();
    const punkte = [[b.left + 3, b.top + 3], [b.right - 3, b.top + 3], [b.left + 3, b.bottom - 3], [b.right - 3, b.bottom - 3], [(b.left + b.right) / 2, (b.top + b.bottom) / 2]];
    const drauf = punkte.map(([x, y]) => document.elementFromPoint(x, y)).find((e) => e !== host);
    return { h: b.height, unten: b.bottom, hoch: innerHeight, drauf: drauf === undefined ? '' : (drauf ? (drauf.closest('nav')?.getAttribute('aria-label') || drauf.tagName) : 'ausserhalb des Schirms') };
  });
  pruef(r && r.h >= 44 && !r.drauf, `${name}: Absende-Knopf „Bescheid geben“ ${wann} nicht frei erreichbar (${r ? `darueber: ${r.drauf || '-'}, Hoehe ${Math.round(r.h)}, unten ${Math.round(r.unten)} von ${r.hoch}` : 'kein Knopf'})`);
}

/* Nach dem letzten Markttag: die Seite sagt vor jeder Suche, was im November kommt, und hat eine Handlung */
async function pause(browser, kontext, pfad, name, sprache) {
  const k = await browser.newContext(kontext);
  await k.clock.setFixedTime(uhr(NACH));
  const s = await k.newPage();
  const fehler = [];
  s.on('pageerror', (e) => fehler.push(String(e)));
  s.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) fehler.push(m.text()); });
  s.on('response', (r) => { if (r.status() >= 400) fehler.push(`${r.status()} ${r.url()}`); });
  s.on('requestfailed', (r) => { if (!/challenges\.cloudflare\.com/.test(r.url())) fehler.push(`nicht geladen ${r.url()}`); });
  await s.route('**/challenges.cloudflare.com/**', (r) => r.abort());
  await s.goto(basis + pfad);
  pruef((await s.locator('html').getAttribute('lang')) === sprache, `${name}: Sprache der Seite ist nicht ${sprache}`);
  const da = await s.waitForFunction(() => { const b = document.querySelector('.wm-rueckblick'); return b && !b.hidden && b.getBoundingClientRect().height > 0; }, null, { timeout: 8000 }).then(() => true, () => false);
  pruef(da, `${name}: am ${NACH} (erster Pausentag, letzter Markttag ${stand.saison_ende}) steht kein Rückblick da`);
  if (!da) { await k.close(); return; }
  await s.evaluate(() => document.getAnimations().forEach((a) => { if (a.effect?.getComputedTiming().iterations !== Infinity) a.finish(); }));
  for (const [sel, was] of [['#wm-form', 'Suchfeld'], ['.wm-auftakt', 'Liste „offen und bald los“'], ['.wm-arbeit', 'Filter und Treffer'], ['.wm-rueck', 'Rückmeldung zur Suche']])
    pruef(await s.locator(sel).isHidden(), `${name}: ${was} steht nach der Saison noch da`);
  const zahlen = (n) => Number(n).toLocaleString(sprache === 'en' ? 'en-GB' : 'de-DE');
  const blick = await s.locator('.wm-rueckblick').innerText();
  for (const [wert, was] of [[zahlen(stand.maerkte), 'Zahl der Märkte'], [zahlen(stand.bestaetigt), 'Zahl mit bestätigtem Termin']])
    pruef(blick.includes(wert), `${name}: Rückblick nennt die ${was} aus stand.json nicht (${wert})`);
  pruef(/\d{4}/.test(blick) && blick.includes(String(+stand.saison_ende.slice(8, 10))), `${name}: Rückblick nennt den letzten Markttag laut Quelle nicht (${stand.saison_ende})`);
  const laeuftNoch = NACH <= stand.saison_ende, soll = sprache === 'en' ? (laeuftNoch ? 'market is open' : 'market was open') : (laeuftNoch ? 'Markt hat ' : 'Markt hatte ');
  pruef(blick.includes(soll), `${name}: Rückblick spricht in der falschen Zeit vom letzten Markt (erwartet „${soll}“)`);
  pruef(/November/.test(await s.locator('.wm-kopf').innerText()), `${name}: Kopf der Seite sagt nicht, was im November kommt`);
  // die eine Handlung: Mailfeld „Bescheid geben“ über dem Falz, ohne zu scrollen
  const feld = await s.locator('vh-newsletter-form').evaluate((e) => { const i = e.shadowRoot?.querySelector('input[type="email"]'); if (!i) return null; const r = i.getBoundingClientRect(); return { unten: r.bottom, h: r.height }; });
  const hoch = s.viewportSize().height;
  pruef(feld && feld.h >= 44 && feld.unten <= hoch, `${name}: Mailfeld „Bescheid geben“ liegt nicht über dem Falz (unten ${Math.round(feld?.unten ?? -1)} px bei ${hoch}, Höhe ${Math.round(feld?.h ?? 0)})`);
  // nichts verdeckt den Kopf: die Karte beginnt unter der Unterzeile, der Halte-Knopf schneidet keine Textzeile
  const kopf = await s.evaluate(() => {
    const box = (b) => ({ l: b.left, r: b.right, o: b.top, u: b.bottom });
    const zeilen = (q) => { const g = document.createRange(); g.selectNodeContents(document.querySelector(q)); return [...g.getClientRects()].map(box); };
    const r = (q) => { const e = document.querySelector(q); return e && e.getClientRects().length ? box(e.getBoundingClientRect()) : null; };
    return { text: [...zeilen('.wm-kopf h1'), ...zeilen('.wm-kopf p')], halt: r('.wm-halt'), karte: r('.wm-bescheid') };
  });
  const schneidet = (a, b) => a && b && a.l < b.r && b.l < a.r && a.o < b.u && b.o < a.u;
  const textUnten = Math.max(...kopf.text.map((z) => z.u));
  pruef(kopf.text.length && textUnten <= kopf.karte.o, `${name}: die Karte „Bescheid geben“ verdeckt Titel oder Unterzeile (Text bis ${Math.round(textUnten)} px, Karte ab ${Math.round(kopf.karte.o)})`);
  pruef(!kopf.text.some((z) => schneidet(z, kopf.halt)), `${name}: der Halte-Knopf liegt auf Titel oder Unterzeile`);
  const reihe = await s.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect().top; return { bescheid: r('.wm-bescheid'), blick: r('.wm-rueckblick') }; });
  pruef(reihe.bescheid < reihe.blick, `${name}: Rückblick steht vor „Bescheid geben“ (${Math.round(reihe.blick)} vor ${Math.round(reihe.bescheid)})`);
  await knopfFrei(s, name, 'nach der Saison');
  if (BILDER) await s.screenshot({ path: join(BILDER, `${name}-pause.png`), fullPage: true });
  // eine alte geteilte Suche (#plz=…) sucht nach der Saison nicht los, die Pause bleibt
  await s.goto(`${basis}${pfad}#plz=${PLZ || '84489'}`);
  await s.waitForFunction(() => !document.querySelector('.wm-rueckblick').hidden, null, { timeout: 8000 }).catch(() => pruef(false, `${name}: mit #plz in der Adresse kommt keine Pause`));
  pruef((await karten(s)) === 0 && await s.locator('.wm-arbeit').isHidden(), `${name}: mit #plz in der Adresse sucht die Seite nach der Saison trotzdem`);
  pruef(await s.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: Seite ist breiter als der Schirm`);
  pruef(fehler.length === 0, `${name}: Konsolenfehler: ${fehler.slice(0, 3).join(' | ')}`);
  await k.close();
}

pruef(maerkte.length > 300, `nicht gemessen: nur ${maerkte.length} Märkte in den Daten`);
pruef(!!NACH, 'nicht gemessen: stand.json nennt keinen letzten Markttag (saison_ende), die Pause lässt sich nicht prüfen');
if (!PLZ) { console.log(`ROT  nicht gemessen: keine Postleitzahl mit offenem Markt im Umkreis am ${VOR}`); process.exit(1); }
console.log(`Suche mit Postleitzahl ${PLZ} am ${VOR} · Pause am ${NACH} (letzter Markttag ${stand.saison_ende})`);
const chrom = await chromium.launch(), safari = await webkit.launch();
try {
  await ablauf(chrom, { viewport: { width: 1280, height: 900 } }, '/weihnachtsmarkt/', 'desktop-de', 'de');
  await ablauf(safari, devices['iPhone 15 Pro'], '/weihnachtsmarkt/', 'iphone-de', 'de');
  await ablauf(safari, devices['iPhone SE'], '/en/christmas-markets/', 'iphone-se-en', 'en');
  if (NACH) {
    await pause(chrom, { viewport: { width: 1280, height: 900 } }, '/weihnachtsmarkt/', 'pause-desktop-de', 'de');
    await pause(safari, devices['iPhone 15 Pro'], '/weihnachtsmarkt/', 'pause-iphone-de', 'de');
    await pause(safari, devices['iPhone SE'], '/en/christmas-markets/', 'pause-iphone-se-en', 'en');
  }
  // Ruhig: kein Halte-Knopf, Karten trotzdem sichtbar
  const k = await chrom.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await k.clock.setFixedTime(uhr(VOR));
  const s = await k.newPage();
  await s.goto(`${basis}/weihnachtsmarkt/#plz=${PLZ}`);
  await s.waitForFunction(() => document.querySelectorAll('.wm-karte').length > 0);
  pruef(await s.locator('.wm-halt').isHidden(), 'ruhig: Halte-Knopf sichtbar, obwohl nichts läuft');
  pruef((await s.locator('.wm-karte').first().evaluate((e) => getComputedStyle(e).opacity)) === '1', 'ruhig: erste Karte nicht voll sichtbar');
  await s.click('.wm-umschalt');
  const ruhe = await s.evaluate(() => ({ laeuft: document.querySelector('.wm-schirm').getAnimations({ subtree: true }).length, licht: getComputedStyle(document.querySelector('.wm-licht')).opacity, breite: document.querySelector('.wm-scheibe').getBoundingClientRect().width }));
  pruef(ruhe.laeuft === 0 && ruhe.licht === '1' && ruhe.breite >= 280, `ruhig: der Schirm bewegt sich oder steht nicht da (${ruhe.laeuft} Bewegungen, Licht ${ruhe.licht}, ${Math.round(ruhe.breite)} px)`);
  await k.close();
  // Tipp auf einen Markt vor der Suche sucht rund um ihn, ohne Postleitzahl in der Adresse; „Markt melden“ öffnet die Meldung auch ohne Suche
  const k2 = await safari.newContext(devices['iPhone 15 Pro']); await k2.clock.setFixedTime(uhr(VOR)); const t = await k2.newPage();
  await t.goto(`${basis}/weihnachtsmarkt/`);
  await t.waitForFunction(() => document.querySelectorAll('.wm-auf').length > 0);
  const ort = await t.locator('.wm-auf span').last().innerText();
  await t.click('.wm-melden');
  pruef(await t.locator('#wm-r-text-nein').isVisible(), 'melden: „Markt melden“ öffnet die Meldung nicht');
  await t.locator('.wm-auf').first().click();
  await t.waitForFunction(() => document.querySelectorAll('.wm-karte').length > 0, null, { timeout: 15000 }).catch(() => pruef(false, 'tipp: keine Treffer nach Tipp auf einen Markt'));
  pruef((await t.locator('.wm-zahl').innerText()).length > 5 && new URL(t.url()).hash === '', `tipp: Titel oder Adresse stimmt nicht (${await t.locator('.wm-zahl').innerText()} · ${new URL(t.url()).hash}; letzter Ort der Liste ${ort})`);
  await k2.close();
  // Radar-Anmeldung: eigenes Formular mit eigenem Versprechen (kein Berg-Starter), Rückkehr aus der Mail zeigt den Stand und räumt die Adresse auf
  const k3 = await chrom.newContext({ viewport: { width: 390, height: 844 } }); await k3.clock.setFixedTime(uhr(VOR)); const b = await k3.newPage();
  await b.route('**/challenges.cloudflare.com/**', (r) => r.abort());
  await b.goto(`${basis}/weihnachtsmarkt/#dabei`);
  await b.waitForFunction(() => !document.querySelector('.wm-bescheid-stand').hidden);
  pruef(/Du bist dabei/.test(await b.locator('.wm-bescheid-stand').innerText()) && new URL(b.url()).hash === '', `anmeldung: Rückkehr aus der Mail zeigt den Stand nicht (${await b.locator('.wm-bescheid-stand').innerText()} · ${new URL(b.url()).hash})`);
  const formText = await b.locator('vh-newsletter-form').evaluate((e) => e.shadowRoot.textContent);
  pruef(/Bescheid geben/.test(formText) && /Weihnachtsmarkt-Radar/.test(formText) && !/Berg-Starter/.test(formText), 'anmeldung: Formular trägt nicht den Radar-Wortlaut oder verspricht den Berg-Starter');
  pruef(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'anmeldung: Seite ist breiter als der Schirm');
  await k3.close();
} catch (e) {
  befunde.push(`Lauf abgebrochen (nicht gemessen): ${String(e).slice(0, 300)}`);
} finally {
  await chrom.close(); await safari.close(); await schliessen();
}
for (const b of befunde) console.log('ROT ', b);
if (befunde.length) { console.log(`${befunde.length} Befunde`); process.exit(1); }
console.log('GRÜN Radar: Suche, Schirm, Umkreis, Art, Tag, Rückmeldung, drei Geräte, ruhig, Pause nach der Saison' + (BILDER ? ` · Bilder in ${BILDER}` : ''));

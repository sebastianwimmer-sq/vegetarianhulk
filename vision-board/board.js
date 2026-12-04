/* Vision Board 2027: Steuerung. Schritte start → wort → ziele → bilder → fertig.
   Jeder Tastendruck wird gemerkt (localStorage), Zurück-Taste und Neuladen verlieren nichts. */
import { texte } from './texte.js';
import { istSaison } from './saison.js';
import { leer, neuesZiel, merken, holen, vergessen, fotos, SCHRITTE, MAX_ZIELE } from './zustand.js';
import { zeichnen, schriftenLaden, alsBlob } from './zeichnen.js';
import { vorrat } from './vorrat.js';
import { FORMATE } from './layout.js';
import { motiveLaden, fotoAnnehmen, fotoVergessen, bilderFuer, daumenUrl, allesVergessen, verloreneFotosLoesen } from './bilder.js';
import { zieleZeichnen, bilderZeichnen, motiveZeichnen } from './liste.js';
import { hakenStarten } from './senden.js';
import { laden } from './laden.js';
import { szeneStarten } from './szene.js';

const sprache = document.documentElement.lang === 'en' ? 'en' : 'de';
const t = texte(sprache);
const $ = (sel) => document.querySelector(sel);
const speicher = (() => { try { return window.localStorage; } catch { return null; } })();

let z = holen(speicher);
let gewarnt = false;
let dauerHinweis = '';   // Speicher-Warnung: bleibt stehen, bis sie nicht mehr stimmt
const bildFehler = {};

for (const knoten of document.querySelectorAll('[data-t]')) if (t[knoten.dataset.t]) knoten.textContent = t[knoten.dataset.t];
for (const knoten of document.querySelectorAll('[data-stand]')) knoten.textContent = t.schritt_von.replace('{n}', knoten.dataset.stand);

function hinweis(text) {
  const p = $('#vb-hinweis');
  p.textContent = text || dauerHinweis;
  p.hidden = !p.textContent;
}

function speichern() {
  const r = merken(z, speicher);
  $('#vb-vergessen').hidden = !hatInhalt();
  if (!r.ok && !gewarnt) { gewarnt = true; dauerHinweis = r.grund === 'voll' ? t.speicher_voll : t.speicher_aus; hinweis(''); }
  vorschauPlanen();
}

/* ---- Vorschau im Telefon ---- */
let vorschauZeit = 0;
let schriftenDa = false;
function vorschauPlanen() {
  clearTimeout(vorschauZeit);
  vorschauZeit = setTimeout(vorschauMalen, 120);
}
async function vorschauMalen() {
  const leinwand = $('#vb-vorschau');
  if (!schriftenDa) { await schriftenLaden(); schriftenDa = true; }
  const dpr = Math.min(2, devicePixelRatio || 1);
  const breite = Math.round(leinwand.getBoundingClientRect().width * dpr) || 390;
  const faktor = breite / FORMATE.handy.w;
  leinwand.width = breite;
  leinwand.height = Math.round(FORMATE.handy.h * faktor);
  const ctx = leinwand.getContext('2d');
  ctx.setTransform(faktor, 0, 0, faktor, 0, 0);
  zeichnen(ctx, z, 'handy', await bilderFuer(z), t);
}

/* ---- Schritte ---- */
const hatInhalt = () => Boolean(z.wort || z.ziele.some((ziel) => ziel.wunsch || ziel.hindernis || ziel.schritt || ziel.bild.art));
const gefuellt = () => z.ziele.filter((ziel) => ziel.wunsch || ziel.hindernis || ziel.schritt);

/* Fertige Bilder liegen bereit, sobald „Fertig“ erreicht ist (vorrat.js, Abschlussprüfung I4).
   Stand = alles, was gezeichnet wird; der Schritt gehört nicht dazu. */
const boardStand = () => JSON.stringify({ ...z, schritt: undefined });
const bildVorrat = vorrat(async (format) => alsBlob(z, format, await bilderFuer(z), t));

function zeigen(name, { push = true, rollen = true } = {}) {
  const schritt = SCHRITTE.includes(name) ? name : 'start';
  for (const s of document.querySelectorAll('.vb-schritt')) s.hidden = s.dataset.schritt !== schritt;
  $('#vb-fuss').hidden = schritt === 'start';
  $('#vb-weiter').hidden = schritt === 'fertig';
  if (schritt === 'fertig') setTimeout(() => bildVorrat.vorbereiten(['handy', 'a4', 'story'], boardStand()), 0);
  if (schritt === 'start') {
    $('#vb-start').textContent = hatInhalt() ? t.weiter_bauen : t.start;
    $('#vb-neu').hidden = !hatInhalt();
  }
  if (schritt === 'wort') $('#vb-wort').value = z.wort;
  if (schritt === 'ziele') { if (!z.ziele.length) z.ziele.push(neuesZiel(neueId())); zieleNeu(); }
  if (schritt === 'bilder') bilderNeu();
  z.schritt = schritt;
  speichern();
  if (push) history.pushState({ vb: schritt }, '', location.pathname);
  if (rollen) {
    $('#vb-werkbank').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    const kopf = document.querySelector(`.vb-schritt[data-schritt="${schritt}"] h2`);
    if (kopf) kopf.focus({ preventScroll: true });
  }
}

const neueId = () => `z${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function weiter() {
  hinweis('');
  if (z.schritt === 'wort' && !z.wort.trim()) hinweis(t.wort_fehlt);
  if (z.schritt === 'ziele' && !gefuellt().length) {
    hinweis(t.ziel_leer);
    const erstes = $('#vb-ziel-1-wunsch');
    if (erstes) erstes.focus();
    return;
  }
  const i = SCHRITTE.indexOf(z.schritt);
  zeigen(SCHRITTE[Math.min(i + 1, SCHRITTE.length - 1)]);
}

/* ---- Ziele ---- */
function zieleNeu() {
  zieleZeichnen($('#vb-ziele'), z, t, {
    aendern: (id, teil) => { z.ziele = z.ziele.map((ziel) => (ziel.id === id ? { ...ziel, ...teil } : ziel)); speichern(); },
    entfernen: (id) => {
      const weg = z.ziele.find((ziel) => ziel.id === id);
      if (weg && weg.bild.art === 'foto') fotoVergessen(weg.bild.ref);
      z.ziele = z.ziele.filter((ziel) => ziel.id !== id);
      speichern(); zieleNeu();
      $('#vb-ziel-dazu').focus();
    },
  });
  $('#vb-ziel-dazu').hidden = z.ziele.length >= MAX_ZIELE;
}

$('#vb-ziel-dazu').addEventListener('click', () => {
  if (z.ziele.length >= MAX_ZIELE) { hinweis(t.ziele_voll); return; }
  z.ziele.push(neuesZiel(neueId()));
  speichern(); zieleNeu();
  const neu = $(`#vb-ziel-${z.ziele.length}-wunsch`);
  if (neu) neu.focus();
});

/* ---- Bilder ---- */
let motive = [];
const FOTO_FEHLER = { format: t.foto_format, heic: t.foto_heic, gross: t.foto_gross, kaputt: t.foto_kaputt };

function bildSetzen(id, bild) {
  z.ziele = z.ziele.map((ziel) => (ziel.id === id ? { ...ziel, bild } : ziel));
  speichern(); bilderNeu();
}

function bilderNeu() {
  bilderZeichnen($('#vb-bilder'), gefuellt(), t, {
    daumen: daumenUrl,
    hatMotive: motive.length > 0,
    fehler: bildFehler,
    foto: async (id, datei) => {
      const ziel = z.ziele.find((x) => x.id === id);
      delete bildFehler[id];
      const r = await fotoAnnehmen(id, datei, ziel && ziel.bild.art === 'foto' ? ziel.bild.ref : null);
      if (!r.ok) { bildFehler[id] = FOTO_FEHLER[r.grund] || t.foto_kaputt; bilderNeu(); return; }
      if (!r.gemerkt && !gewarnt) { gewarnt = true; dauerHinweis = r.grund === 'voll' ? t.speicher_voll : t.speicher_aus; hinweis(''); }
      bildSetzen(id, { art: 'foto', ref: r.ref });
    },
    motiv: (id, ausloeser) => motivWaehlen(id, ausloeser),
    ohne: (id) => {
      const ziel = z.ziele.find((x) => x.id === id);
      if (ziel && ziel.bild.art === 'foto') fotoVergessen(ziel.bild.ref);
      delete bildFehler[id];
      bildSetzen(id, { art: null, ref: null });
    },
  });
}

function motivWaehlen(id, ausloeser) {
  const ziel = z.ziele.find((x) => x.id === id);
  const passend = motive.filter((m) => m.bereich === ziel.bereich);
  const dialog = $('#vb-motive');
  motiveZeichnen($('#vb-motiv-raster'), passend.length ? passend : motive, ziel.bild.art === 'motiv' ? ziel.bild.ref : null, sprache, (datei) => {
    if (ziel.bild.art === 'foto') fotoVergessen(ziel.bild.ref);
    delete bildFehler[id];
    dialog.close();
    bildSetzen(id, { art: 'motiv', ref: datei });
  });
  dialog.addEventListener('close', () => ausloeser.isConnected ? ausloeser.focus() : $('#vb-bilder-titel').focus(), { once: true });
  dialog.showModal();
}
$('#vb-motive-zu').addEventListener('click', () => $('#vb-motive').close());
// Das Bild zum Sichern entsteht erst, wenn es gebraucht wird: ein leeres <img> in der Seite zählt sonst als „nicht geladen“
const haltenBild = () => $('#vb-halten-bild') || $('#vb-halten-platz').appendChild(Object.assign(document.createElement('img'), { id: 'vb-halten-bild', alt: '' }));
$('#vb-halten-zu').addEventListener('click', () => $('#vb-halten').close());

/* ---- Download ---- */
for (const knopf of document.querySelectorAll('[data-format]')) {
  knopf.addEventListener('click', async () => {
    knopf.disabled = true;
    try {
      const vorab = bildVorrat.sofort(knopf.dataset.format, boardStand());
      const bilder = vorab ? null : await bilderFuer(z);
      await laden({ format: knopf.dataset.format, zustand: z, bilder, t, dialog: $('#vb-halten'), bildEl: haltenBild(), vorab });
    } catch {
      hinweis(t.laden_fehler);
    } finally {
      knopf.disabled = false;
    }
  });
}

/* ---- Start, Neu, Vergessen ---- */
async function allesLoeschen() {
  await vergessen(speicher, fotos);
  allesVergessen();
  z = leer();
  gewarnt = false;
  dauerHinweis = '';
}
/* Springt zu einem späteren Schritt und legt die Zwischenschritte in den Verlauf: Zurück geht dann
   immer genau einen Schritt zurück, auch nach dem Neuladen. */
function springen(ziel, { rollen = true } = {}) {
  const von = SCHRITTE.indexOf(z.schritt);
  const bis = SCHRITTE.indexOf(ziel);
  for (let i = Math.max(von, 0) + 1; i < bis; i++) history.pushState({ vb: SCHRITTE[i] }, '', location.pathname);
  zeigen(ziel, { push: bis > 0, rollen });
}
const letzterSchritt = () => (gefuellt().length ? 'bilder' : z.wort ? 'ziele' : 'wort');
$('#vb-start').addEventListener('click', () => springen(hatInhalt() ? letzterSchritt() : 'wort'));
$('#vb-neu').addEventListener('click', async () => { await allesLoeschen(); zeigen('wort'); });
$('#vb-vergessen').addEventListener('click', async () => { await allesLoeschen(); zeigen('start', { rollen: false }); hinweis(t.vergessen_ok); });
$('#vb-zurueck').addEventListener('click', () => history.back());
$('#vb-weiter').addEventListener('click', weiter);
$('#vb-wort').addEventListener('input', (e) => { z.wort = e.target.value; speichern(); });
$('#vb-wort').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); weiter(); } });
addEventListener('popstate', (e) => zeigen(e.state && e.state.vb ? e.state.vb : 'start', { push: false }));

/* ---- Rückkehr aus der Bestätigungsmail (#reset-unterwegs …) ---- */
function rueckkehr() {
  const art = location.hash.slice(1);
  const text = t[`rueck_${art.replaceAll('-', '_')}`];
  if (!text) return false;
  hinweis(text);
  history.replaceState(history.state, '', location.pathname);
  return true;
}

/* ---- Los ---- */
szeneStarten({ szene: $('.vb-szene'), leinwand: $('.vb-sterne'), knopf: $('#vb-halt'), telefon: $('.vb-telefon'), texte: t });
if (!istSaison(new Date())) {
  for (const s of document.querySelectorAll('.vb-schritt, #vb-fuss')) s.hidden = true;
  $('#vb-saison').hidden = false;
  vorschauPlanen();
} else {
  hakenStarten({ form: $('#vb-haken'), t, sprache });
  motive = await motiveLaden();
  // Fotos, die nur für die letzte Sitzung galten, sind nach dem Neuladen weg: Feld leeren und sagen, statt leer zu zeigen
  const { ziele: geprueft, verloren } = await verloreneFotosLoesen(z.ziele);
  if (verloren.length) { z.ziele = geprueft; for (const id of verloren) bildFehler[id] = t.foto_weg; speichern(); }
  const zurueckAusMail = rueckkehr();
  const ziel = zurueckAusMail && hatInhalt() ? 'fertig' : z.schritt;
  history.replaceState({ vb: 'start' }, '', location.pathname);
  z.schritt = 'start';
  if (ziel === 'start') zeigen('start', { push: false, rollen: false });
  else springen(ziel, { rollen: zurueckAusMail });
}

/* Wo was auf dem Board steht. Rein rechnerisch (ohne Canvas), damit Überlauf und Sperrzonen
   testbar sind: messe(text, px, gewicht) liefert die Breite, im Browser aus ctx.measureText. */
import { texte } from './texte.js';

export const FORMATE = {
  handy: { w: 1170, h: 2532, frei: [[0, 720], [2232, 2532]] },   // Uhr oben, Taschenlampe/Kamera unten
  a4: { w: 1240, h: 1754, frei: [[0, 110], [1644, 1754]] },       // Druckrand
  story: { w: 1080, h: 1920, frei: [[0, 250], [1670, 1920]] },    // Instagram-Kopf und Antwortfeld
};

const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter() : null;
const zeichen = (t) => (segmenter ? Array.from(segmenter.segment(t), (s) => s.segment) : Array.from(t));

export function umbrechen(text, breite, messe, px, gewicht, art) {
  const zeilen = [];
  let zeile = '';
  for (const wort of String(text).split(/\s+/).filter(Boolean)) {
    const kandidat = zeile ? `${zeile} ${wort}` : wort;
    if (messe(kandidat, px, gewicht, art) <= breite) { zeile = kandidat; continue; }
    if (zeile) zeilen.push(zeile);
    zeile = '';
    if (messe(wort, px, gewicht, art) <= breite) { zeile = wort; continue; }
    for (const z of zeichen(wort)) {
      if (zeile && messe(zeile + z, px, gewicht, art) > breite) { zeilen.push(zeile); zeile = z; } else zeile += z;
    }
  }
  if (zeile) zeilen.push(zeile);
  return zeilen;
}

function kuerzen(zeilen, max, breite, messe, px, gewicht, art) {
  if (zeilen.length <= max) return zeilen;
  const rest = zeilen.slice(0, max);
  let letzte = zeichen(rest[max - 1]);
  while (letzte.length && messe(`${letzte.join('').trimEnd()}…`, px, gewicht, art) > breite) letzte = letzte.slice(0, -1);
  rest[max - 1] = `${letzte.join('').trimEnd()}…`;
  return rest;
}

/* Größte Schrift zwischen start und min, bei der der Text in maxZeilen passt; sonst min und gekürzt. */
function setzen(text, breite, start, min, maxZeilen, messe, gewicht, art) {
  for (let px = start; px >= min; px -= 2) {
    const zeilen = umbrechen(text, breite, messe, px, gewicht, art);
    if (zeilen.length <= maxZeilen) return { zeilen, px };
  }
  return { zeilen: kuerzen(umbrechen(text, breite, messe, min, gewicht, art), maxZeilen, breite, messe, min, gewicht, art), px: min };
}

const ZH = 1.2;
const istGefuellt = (z) => Boolean(z.wunsch || z.hindernis || z.schritt || z.bild.art);

function zielTexte(ziel, t) {
  return [
    ziel.wunsch && { art: 'wunsch', text: ziel.wunsch, basis: 46, gewicht: 600 },
    ziel.schritt && { art: 'schritt', text: `${t.heute} ${ziel.schritt}`, basis: 36, gewicht: 400 },
    ziel.hindernis && { art: 'hindernis', text: `${t.im_weg} ${ziel.hindernis}`, basis: 32, gewicht: 400 },
  ].filter(Boolean);
}

/* Texte eines Ziels in die Höhe hoehe bringen: erst Schrift verkleinern, dann Zeilen kürzen,
   zuletzt das Hindernis weglassen (das Wichtigste auf dem Sperrbildschirm ist der erste Schritt). */
function zielSetzen(bloecke, breite, hoehe, u, messe) {
  const min = 30 * u;
  const abstand = 8 * u;
  const gesamt = (gesetzt) => gesetzt.reduce((s, b) => s + b.zeilen.length * b.px * ZH, 0) + abstand * Math.max(0, gesetzt.length - 1);
  for (let s = 1; s >= 0.5; s -= 0.05) {
    const gesetzt = bloecke.map((b) => ({ ...b, px: Math.max(min, b.basis * u * s), zeilen: umbrechen(b.text, breite, messe, Math.max(min, b.basis * u * s), b.gewicht) }));
    if (gesamt(gesetzt) <= hoehe) return { gesetzt, hoehe: gesamt(gesetzt) };
  }
  const kappe = { wunsch: 2, schritt: 2, hindernis: 1 };
  let gesetzt = bloecke.map((b) => ({ ...b, px: min, zeilen: kuerzen(umbrechen(b.text, breite, messe, min, b.gewicht), kappe[b.art], breite, messe, min, b.gewicht) }));
  const ohne = (art) => gesetzt.filter((g) => g.art !== art);
  const eineZeile = (art) => gesetzt.forEach((g) => { if (g.art === art) g.zeilen = kuerzen(g.zeilen, 1, breite, messe, g.px, g.gewicht); });
  const schritte = [() => { gesetzt = ohne('hindernis'); }, () => eineZeile('wunsch'), () => eineZeile('schritt')];
  for (const schritt of schritte) { if (gesamt(gesetzt) <= hoehe) break; schritt(); }
  return { gesetzt, hoehe: gesamt(gesetzt) };
}

export function layout(zustand, format, messe, t = texte('de')) {
  const f = FORMATE[format];
  const u = f.w / 1170;
  const rand = 72 * u;
  const oben = f.frei[0][1];
  let unten = f.frei[1][0];
  const breite = f.w - 2 * rand;
  const kaesten = [];

  const wort = setzen(zustand.wort || '2027', breite, 110 * u, 64 * u, 2, messe, 600, 'wort');
  kaesten.push({ art: 'wort', x: rand, y: oben, w: breite, h: wort.zeilen.length * wort.px * 1.1, zeilen: wort.zeilen, px: wort.px, zeilenhoehe: 1.1, gewicht: 600 });
  const ziele = zustand.ziele.filter(istGefuellt);
  if (!ziele.length) return kaesten;

  if (ziele.some((z) => z.bereich === 'glaube')) {
    const vers = setzen(t.vers_text, breite, 36 * u, 30 * u, 3, messe, 400, 'vers');
    const quellePx = 28 * u;
    const h = vers.zeilen.length * vers.px * 1.3 + quellePx * 1.6;
    unten -= h;
    kaesten.push({ art: 'vers', x: rand, y: unten, w: breite, h, zeilen: vers.zeilen, px: vers.px, zeilenhoehe: 1.3, gewicht: 400, quelle: t.vers_quelle, quellePx });
    unten -= 40 * u;
  }

  const lueckeKarten = 28 * u;
  const pad = 26 * u;
  let y = oben + kaesten[0].h + 56 * u;
  const maxH = Math.floor(Math.min(380 * u, (unten - y - lueckeKarten * (ziele.length - 1)) / ziele.length));
  for (const ziel of ziele) {
    const bildSeite = ziel.bild.art ? Math.min(maxH - 2 * pad, 220 * u, breite * 0.34) : 0;
    const textX = rand + pad + (bildSeite ? bildSeite + pad : 0);
    const textW = rand + breite - pad - textX;
    const { gesetzt, hoehe } = zielSetzen(zielTexte(ziel, t), textW, maxH - 2 * pad, u, messe);
    const kartenH = Math.min(maxH, Math.max(hoehe, bildSeite) + 2 * pad);
    kaesten.push({ art: 'ziel', x: rand, y, w: breite, h: kartenH, zielId: ziel.id });
    if (bildSeite) kaesten.push({ art: 'bild', x: rand + pad, y: y + (kartenH - bildSeite) / 2, w: bildSeite, h: bildSeite, zielId: ziel.id, bild: ziel.bild });
    let ty = y + (kartenH - hoehe) / 2;
    for (const b of gesetzt) {
      const h = b.zeilen.length * b.px * ZH;
      kaesten.push({ art: b.art, x: textX, y: ty, w: textW, h, zeilen: b.zeilen, px: b.px, zeilenhoehe: ZH, gewicht: b.gewicht, zielId: ziel.id });
      ty += h + 8 * u;
    }
    y += kartenH + lueckeKarten;
  }
  return kaesten;
}

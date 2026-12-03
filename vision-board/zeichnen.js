/* Zeichnet das Board im Look „4:50 Uhr“: Nacht vor dem ersten Licht, Sterne in drei Tiefen,
   Berge, Glas-Karten. Wo was steht, entscheidet layout.js. */
import { layout, FORMATE } from './layout.js';

const FARBE = { grund: '#06231A', tief: '#041a12', berg: '#0b3324', licht: '#ecd9a6', text: '#f4ead4', mint: '#D1F2EB', quelle: '#cfe3da' };
const SCHRIFT = { wort: '"Playfair Display", Georgia, serif', text: 'Inter, -apple-system, system-ui, sans-serif' };

export async function schriftenLaden() {
  if (!document.fonts) return;
  await Promise.all([
    document.fonts.load(`600 100px ${SCHRIFT.wort}`, 'Dranbleiben'),
    document.fonts.load(`italic 400 36px ${SCHRIFT.wort}`, 'Siebenmal'),
    document.fonts.load(`600 40px ${SCHRIFT.text}`, 'Heute'),
    document.fonts.load(`400 40px ${SCHRIFT.text}`, 'Heute'),
  ]).catch(() => {});
}

const schrift = (art, px, gewicht) => (art === 'wort' ? `600 ${px}px ${SCHRIFT.wort}` : art === 'vers' ? `italic 400 ${px}px ${SCHRIFT.wort}` : `${gewicht} ${px}px ${SCHRIFT.text}`);

export function messerFuer(ctx) {
  return (text, px, gewicht = 400, art = 'text') => { ctx.font = schrift(art, px, gewicht); return ctx.measureText(text).width; };
}

/* Zufall mit festem Startwert: dasselbe Board sieht bei jedem Download gleich aus. */
function zufall(start) {
  let s = start >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
}
const hash = (text) => Array.from(text).reduce((h, z) => (h * 31 + z.codePointAt(0)) >>> 0, 7);

function himmel(ctx, w, h, rnd) {
  const verlauf = ctx.createLinearGradient(0, 0, 0, h);
  verlauf.addColorStop(0, FARBE.tief); verlauf.addColorStop(0.55, FARBE.grund); verlauf.addColorStop(1, '#2c4a36');
  ctx.fillStyle = verlauf; ctx.fillRect(0, 0, w, h);
  const glut = ctx.createRadialGradient(w / 2, h, 0, w / 2, h, h * 0.45);
  glut.addColorStop(0, 'rgba(236,217,166,0.42)'); glut.addColorStop(1, 'rgba(236,217,166,0)');
  ctx.fillStyle = glut; ctx.fillRect(0, 0, w, h);
  for (const [anzahl, groesse, alpha] of [[140, 1.2, 0.5], [60, 2, 0.75], [18, 3.2, 0.95]]) {
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    for (let i = 0; i < anzahl; i++) { ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h * 0.7, groesse * (w / 1170) * (0.6 + rnd() * 0.6), 0, Math.PI * 2); ctx.fill(); }
  }
}

function berge(ctx, w, h) {
  const lage = (punkte, farbe) => { ctx.beginPath(); ctx.moveTo(0, h); for (const [x, y] of punkte) ctx.lineTo(x * w, y * h); ctx.lineTo(w, h); ctx.closePath(); ctx.fillStyle = farbe; ctx.fill(); };
  lage([[0, 0.93], [0.2, 0.895], [0.37, 0.915], [0.5, 0.865], [0.64, 0.905], [0.81, 0.885], [1, 0.91]], FARBE.berg);
  lage([[0, 0.955], [0.24, 0.945], [0.5, 0.96], [0.77, 0.94], [1, 0.955]], FARBE.tief);
}

function rund(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

function bildMalen(ctx, k, bitmap, r) {
  ctx.save(); rund(ctx, k.x, k.y, k.w, k.h, r); ctx.clip();
  const faktor = Math.max(k.w / bitmap.width, k.h / bitmap.height);
  const bw = bitmap.width * faktor; const bh = bitmap.height * faktor;
  ctx.drawImage(bitmap, k.x + (k.w - bw) / 2, k.y + (k.h - bh) / 2, bw, bh);
  ctx.restore();
}

function textMalen(ctx, k, farbe) {
  ctx.fillStyle = farbe; ctx.textBaseline = 'top'; ctx.font = schrift(k.art, k.px, k.gewicht);
  k.zeilen.forEach((zeile, i) => ctx.fillText(zeile, k.x, k.y + i * k.px * k.zeilenhoehe + (k.zeilenhoehe - 1) * k.px / 2));
}

const TEXTFARBE = { wort: FARBE.text, wunsch: FARBE.text, schritt: FARBE.mint, hindernis: 'rgba(244,234,212,0.74)', vers: FARBE.licht };

export function zeichnen(ctx, zustand, format, bilder, t) {
  const { w, h } = FORMATE[format];
  const u = w / 1170;
  himmel(ctx, w, h, zufall(hash(zustand.wort + format)));
  berge(ctx, w, h);
  for (const k of layout(zustand, format, messerFuer(ctx), t)) {
    if (k.art === 'ziel') {
      rund(ctx, k.x, k.y, k.w, k.h, 28 * u);
      ctx.fillStyle = 'rgba(4,26,18,0.62)'; ctx.fill();
      ctx.fillStyle = 'rgba(244,234,212,0.08)'; ctx.fill();
      ctx.strokeStyle = 'rgba(244,234,212,0.18)'; ctx.lineWidth = 2 * u; ctx.stroke();
    } else if (k.art === 'bild') {
      const bitmap = bilder.get(k.zielId);
      if (bitmap) bildMalen(ctx, k, bitmap, 20 * u);
      else { rund(ctx, k.x, k.y, k.w, k.h, 20 * u); ctx.fillStyle = 'rgba(209,242,235,0.12)'; ctx.fill(); }
    } else {
      if (k.art === 'wort') { ctx.save(); ctx.shadowColor = 'rgba(236,217,166,0.35)'; ctx.shadowBlur = 30 * u; textMalen(ctx, k, TEXTFARBE.wort); ctx.restore(); continue; }
      textMalen(ctx, k, TEXTFARBE[k.art] || FARBE.text);
      if (k.art === 'vers') { ctx.font = `400 ${k.quellePx}px ${SCHRIFT.text}`; ctx.fillStyle = FARBE.quelle; ctx.fillText(k.quelle, k.x, k.y + k.zeilen.length * k.px * k.zeilenhoehe + k.quellePx * 0.3); }
    }
  }
}

export async function alsBlob(zustand, format, bilder, t) {
  await schriftenLaden();
  const { w, h } = FORMATE[format];
  const leinwand = document.createElement('canvas');
  leinwand.width = w; leinwand.height = h;
  zeichnen(leinwand.getContext('2d'), zustand, format, bilder, t);
  return new Promise((ok, nein) => leinwand.toBlob((b) => (b ? ok(b) : nein(new Error('leer'))), 'image/png'));
}

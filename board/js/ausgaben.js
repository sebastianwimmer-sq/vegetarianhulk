// Ausgaben (VB4/VB5): Sperrbild, Abzug, Countdown. Alles im Browser gezeichnet, nichts geht zum Server.
import { T } from './texte.js';
import { esc, vorschau } from './bild.js';
import { quelle } from './bilder.js';
import { plan } from './modell.js';
import { fotoHolen } from './fotos.js';
import { speichere } from './datei.js';

const SERIF = "'Playfair Display', Georgia, serif";
const SANS = 'Inter, system-ui, sans-serif';

export function tageBis(b, jahr, heute = new Date()) {
  const ziel = b.datum ? new Date(b.datum + 'T00:00:00') : new Date(jahr, 11, 31);
  const start = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate());
  return Math.max(0, Math.round((ziel - start) / 864e5));
}

async function bildFuer(b, praefix) {
  const blob = b.bild.art === 'eigen' ? await fotoHolen(praefix + b.id) : null;
  const src = blob ? URL.createObjectURL(blob) : quelle(b.bild.ref, 900);
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}
function deckend(ctx, img, w, h) {
  const f = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const iw = img.naturalWidth * f; const ih = img.naturalHeight * f;
  ctx.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih);
}
function verlauf(ctx, w, h, von) {
  const g = ctx.createLinearGradient(0, h * von, 0, h);
  g.addColorStop(0, 'rgba(3,21,14,0)'); g.addColorStop(1, 'rgba(3,21,14,.92)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}
/** Text umbrechen, gibt die Höhe zurück. Von unten nach oben setzen geht über y + Höhe. */
function zeilen(ctx, text, maxB) {
  const out = []; let z = '';
  for (const w of String(text).split(/\s+/)) { const t = z ? z + ' ' + w : w; if (ctx.measureText(t).width > maxB && z) { out.push(z); z = w; } else z = t; }
  if (z) out.push(z);
  return out;
}
function setze(ctx, text, x, yUnten, maxB, zeilenHoehe) {
  const z = zeilen(ctx, text, maxB);
  z.forEach((t, i) => ctx.fillText(t, x, yUnten - (z.length - 1 - i) * zeilenHoehe));
  return z.length * zeilenHoehe;
}
async function leinwand(w, h, b, praefix) {
  await document.fonts.ready;
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = c.getContext('2d');
  deckend(ctx, await bildFuer(b, praefix), w, h);
  verlauf(ctx, w, h, 0.42);
  ctx.fillStyle = '#f4ead4';
  return { c, ctx };
}
const alsPng = (c) => new Promise((ok) => c.toBlob(ok, 'image/png'));

export async function sperrbild(b, praefix) {
  const W = 1179; const H = 2556; const R = 96;
  const { c, ctx } = await leinwand(W, H, b, praefix);
  let y = H - 300;
  ctx.font = `500 44px ${SANS}`; ctx.globalAlpha = 0.9;
  y -= setze(ctx, plan(b), R, y, W - 2 * R, 60) + 40;
  ctx.globalAlpha = 1; ctx.font = `600 120px ${SERIF}`;
  y -= setze(ctx, b.ziel || b.name, R, y, W - 2 * R, 128) + 24;
  ctx.font = `600 52px ${SERIF}`; ctx.fillStyle = '#8fe0aa';
  ctx.fillText(b.name, R, y);
  return alsPng(c);
}

export async function countdown(b, jahr, praefix) {
  const W = 1080; const H = 1920; const R = 90;
  const { c, ctx } = await leinwand(W, H, b, praefix);
  const tage = tageBis(b, jahr);
  ctx.font = `800 300px ${SANS}`;
  ctx.fillText(String(tage), R - 10, H - 470);
  ctx.font = `600 64px ${SERIF}`;
  setze(ctx, b.datum ? T.tageBis(b.ziel || b.name) : T.tageJahr(jahr), R, H - 360, W - 2 * R, 76);
  ctx.font = `500 40px ${SANS}`; ctx.globalAlpha = 0.88;
  setze(ctx, plan(b), R, H - 200, W - 2 * R, 54);
  return alsPng(c);
}

/** Druckfassung aller sechs Bereiche, nur für @media print sichtbar. */
export function druckAbzug(board) {
  document.getElementById('druck')?.remove();
  const d = document.createElement('section');
  d.id = 'druck';
  d.innerHTML = `<h1>${T.titel} ${board.jahr}</h1><div class="druck-raster">${board.bereiche.map((b) =>
    `<figure><img src="${quelle(b.bild.ref, 500)}" alt=""><figcaption><b>${esc(b.name)}${b.geschafft ? ' ✓' : ''}</b><span>${esc(b.ziel)}</span><em>${esc(plan(b))}</em></figcaption></figure>`).join('')}</div>`;
  document.body.append(d);
  Promise.all([...d.querySelectorAll('img')].map((i) => i.decode().catch(() => {}))).then(() => print());
}

export function markup(board, aktiv) {
  const b = board.bereiche[aktiv] || board.bereiche[0];
  const kurz = (b.ziel || b.name).split(' ')[0];
  const bg = `background-image:url(${quelle(b.bild.ref)}),${vorschau(b).replace('background-image:', '')}`;
  return `<section class="abschnitt" aria-labelledby="ag"><h2 id="ag">${T.ausgaben}</h2><p class="zu">${T.ausgabenZu(esc(b.name))}</p><div class="ausgaben">` +
    `<button class="ausgabe" data-ausgabe="sperrbild"><div class="buehne"><div class="mini-tel"><div style="${bg}"><span>${esc(kurz)}</span></div></div></div><div><h3>${T.sperrbild}</h3><p>${T.sperrbildZu}</p></div></button>` +
    `<button class="ausgabe" data-ausgabe="abzug"><div class="buehne"><div class="mini-abzug"><div style="${bg}"></div></div></div><div><h3>${T.abzug}</h3><p>${T.abzugZu}</p></div></button>` +
    `<button class="ausgabe" data-ausgabe="countdown"><div class="buehne"><div class="mini-story" style="${bg}"><b>${tageBis(b, board.jahr)}</b><small>${esc(b.datum ? T.tageBis(kurz) : T.tageJahr(board.jahr))}</small></div></div><div><h3>${T.countdown}</h3><p>${T.countdownZu}</p></div></button>` +
    `</div></section>`;
}

export function leben(wurzel, board, { aktiv, fotoPraefix }) {
  const b = () => board.bereiche[aktiv()] || board.bereiche[0];
  wurzel.querySelectorAll('[data-ausgabe]').forEach((k) => k.addEventListener('click', async () => {
    const art = k.dataset.ausgabe;
    if (art === 'abzug') return druckAbzug(board);
    k.setAttribute('aria-busy', 'true');
    try {
      const png = art === 'sperrbild' ? await sperrbild(b(), fotoPraefix) : await countdown(b(), board.jahr, fotoPraefix);
      speichere(`${art === 'sperrbild' ? T.dateiSperrbild : T.dateiCountdown}-${b().id}.png`, png);
    } finally { k.removeAttribute('aria-busy'); }
  }));
}

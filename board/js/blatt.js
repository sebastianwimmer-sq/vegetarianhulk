// Seitenblatt (Handy: von unten): einen Bereich bearbeiten. Für alle drei Ansichten gleich (WOOP, VB3/VB4).
import { T } from './texte.js';
import { esc } from './bild.js';
import { WELT, quelle } from './bilder.js';
import { MAX_SCHWERPUNKTE } from './modell.js';
import { fotoAblegen, fotoHolen } from './fotos.js';

const blatt = () => document.getElementById('blatt');
let zuletzt = null;
let beimSchliessen = () => {};

function feld(id, f, label, wert, art = 'text') {
  return `<div class="feld"><label for="${id}">${label}</label><input id="${id}" data-f="${f}" type="${art}" maxlength="140" value="${esc(wert)}"></div>`;
}
function bildWahl(b) {
  return `<div class="feld"><span class="label">${T.bild}</span><div class="bildwahl" role="radiogroup" aria-label="${T.bild}">` +
    WELT.map((w) => `<button type="button" role="radio" aria-checked="${b.bild.art === 'welt' && b.bild.ref === w}" data-welt="${w}" style="background-image:url(${quelle(w)})"><span class="nur-sr">${w}</span></button>`).join('') +
    `<label class="eigen${b.bild.art === 'eigen' ? ' an' : ''}"><input type="file" accept="image/*" data-foto><span>${T.eigenesFoto}</span></label></div>` +
    `<p class="hinweis">${T.fotoHinweis}</p></div>`;
}

export function oeffneBlatt(board, i, { aendern, fotoPraefix, schliessen }) {
  const b = board.bereiche[i];
  const el = blatt();
  zuletzt = document.activeElement;
  beimSchliessen = schliessen;
  const voll = board.bereiche.filter((x) => x.schwerpunkt).length >= MAX_SCHWERPUNKTE && !b.schwerpunkt;
  el.innerHTML = `<div class="kopfbild"><img src="${quelle(b.bild.ref, 900)}" alt="" data-kopf><button class="zu-knopf" data-zu aria-label="${T.schliessen}">✕</button></div>` +
    `<div class="innen"><h2 id="blatt-titel">${esc(b.name)}</h2>` +
    feld('f-ziel', 'ziel', T.felder.ziel, b.ziel) +
    feld('f-hind', 'hindernis', T.felder.hindernis, b.hindernis) +
    `<div class="feld"><span class="label">${T.felder.plan}</span><div class="wenn"><span>${T.wenn}</span><input aria-label="${T.wenn}" data-f="wenn" maxlength="140" value="${esc(b.wenn)}"><span>${T.dann}</span><input aria-label="${T.dann}" data-f="dann" maxlength="140" value="${esc(b.dann)}"></div></div>` +
    feld('f-datum', 'datum', T.felder.datum, b.datum, 'date') +
    `<label class="schalter"><input type="checkbox" data-schwer ${b.schwerpunkt ? 'checked' : ''} ${voll ? 'disabled' : ''}><span>${T.schwerpunkt}</span><small>${T.schwerpunktZu}</small></label>` +
    `<button class="knopf geschafft-knopf" aria-pressed="${b.geschafft}" data-geschafft>${b.geschafft ? T.geschafftKnopf : T.abhaken}</button>` +
    bildWahl(b) + feld('f-name', 'name', T.felder.name, b.name) + `</div>`;
  el.setAttribute('aria-labelledby', 'blatt-titel');
  document.body.classList.add('offen-blatt');
  el.setAttribute('aria-hidden', 'false');
  el.inert = false;
  el.scrollTop = 0;
  if (b.bild.art === 'eigen') fotoHolen(fotoPraefix + b.id).then((blob) => { if (blob) el.querySelector('[data-kopf]').src = URL.createObjectURL(blob); });

  el.querySelectorAll('[data-f]').forEach((inp) => inp.addEventListener('input', () => {
    b[inp.dataset.f] = inp.value;
    if (inp.dataset.f === 'name') el.querySelector('#blatt-titel').textContent = inp.value || b.id;
    aendern();
  }));
  el.querySelector('[data-schwer]').addEventListener('change', (e) => { b.schwerpunkt = e.target.checked; aendern(); });
  el.querySelector('[data-geschafft]').addEventListener('click', (e) => {
    b.geschafft = !b.geschafft;
    b.geschafft_am = b.geschafft ? new Date().toISOString().slice(0, 10) : '';
    e.currentTarget.setAttribute('aria-pressed', b.geschafft);
    e.currentTarget.textContent = b.geschafft ? T.geschafftKnopf : T.abhaken;
    aendern();
  });
  el.querySelectorAll('[data-welt]').forEach((k) => k.addEventListener('click', () => {
    b.bild = { art: 'welt', ref: k.dataset.welt };
    el.querySelectorAll('[data-welt]').forEach((x) => x.setAttribute('aria-checked', x === k));
    el.querySelector('.eigen').classList.remove('an');
    el.querySelector('[data-kopf]').src = quelle(b.bild.ref, 900);
    aendern();
  }));
  el.querySelector('[data-foto]').addEventListener('change', async (e) => {
    const datei = e.target.files && e.target.files[0];
    if (!datei) return;
    await fotoAblegen(fotoPraefix + b.id, datei);
    b.bild = { art: 'eigen', ref: b.bild.ref };
    el.querySelector('.eigen').classList.add('an');
    el.querySelectorAll('[data-welt]').forEach((x) => x.setAttribute('aria-checked', 'false'));
    el.querySelector('[data-kopf]').src = URL.createObjectURL(datei);
    aendern();
  });
  setTimeout(() => el.querySelector('#f-ziel').focus({ preventScroll: true }), 350);
}

export function schliesseBlatt() {
  if (!document.body.classList.contains('offen-blatt')) return false;
  const el = blatt();
  document.body.classList.remove('offen-blatt');
  el.setAttribute('aria-hidden', 'true');
  el.inert = true;
  beimSchliessen();
  if (zuletzt && document.contains(zuletzt)) zuletzt.focus({ preventScroll: true });
  return true;
}

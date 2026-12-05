// Ansicht Wand: Abzüge im Salon-Raster an der Hüttenwand, das Lampenlicht folgt dem Zeiger.
import { T } from '../texte.js';
import { esc, bildTag, vorschau } from '../bild.js';

const GROSS = { berg: '(max-width: 860px) 66vw, 480px' };
const KLEIN = '(max-width: 860px) 50vw, 340px';

export function markup(board) {
  return `<section class="wand" id="f-wand"><div class="salon">${board.bereiche.map((b, i) =>
    `<button class="abzug s-${b.id}${b.geschafft ? ' geschafft' : ''}" data-auf="${i}" aria-label="${esc(T.oeffnen(b.name))}">` +
    `<div class="foto" style="${vorschau(b)}">${bildTag(b, { sizes: GROSS[b.id] || KLEIN, wichtig: i === 0 })}</div>` +
    `<div class="unter"><span class="name">${esc(b.name)}${b.schwerpunkt ? ' <i class="stern" aria-hidden="true">★</i>' : ''}</span>${b.geschafft ? `<span class="haken">${T.geschafft}</span>` : ''}</div>` +
    `<p class="ziel${b.ziel ? '' : ' leer'}">${esc(b.ziel || T.leer)}</p></button>`).join('')}</div></section>`;
}

export function leben(wurzel, _board, { still, fein }) {
  const w = wurzel.querySelector('#f-wand');
  if (!w || still || !fein) return () => {};
  const zieh = (e) => { const r = w.getBoundingClientRect(); w.style.setProperty('--lx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%'); };
  w.addEventListener('pointermove', zieh);
  return () => w.removeEventListener('pointermove', zieh);
}

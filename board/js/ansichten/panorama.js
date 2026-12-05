// Ansicht Panorama: sechs randlose Streifen, einer ist offen und zeigt Ziel und Wenn-dann.
import { T } from '../texte.js';
import { esc, bildTag, vorschau } from '../bild.js';
import { plan } from '../modell.js';

export function markup(board, { aktiv }) {
  return `<section class="pano" id="f-pano">${board.bereiche.map((b, i) =>
    `<div class="streifen${i === aktiv ? ' offen' : ''}" data-streifen="${i}" tabindex="0" role="button" aria-expanded="${i === aktiv}" aria-label="${esc(b.name)}" style="${vorschau(b)}">` +
    bildTag(b, { sizes: '(max-width: 860px) 100vw, 60vw', wichtig: i === aktiv }) +
    (b.geschafft ? `<span class="marke-h">${T.geschafft}</span>` : '') +
    `<div class="text"><p class="name">${esc(b.name)}</p><p class="ziel${b.ziel ? '' : ' leer'}">${esc(b.ziel || T.leer)}</p>` +
    `<p class="plan">${esc(plan(b))}</p><button class="knopf" data-auf="${i}" tabindex="${i === aktiv ? 0 : -1}">${T.bearbeiten}</button></div></div>`).join('')}</section>`;
}

export function leben(wurzel, _board, { still, fein, setzeAktiv, aktiv }) {
  const p = wurzel.querySelector('#f-pano');
  if (!p) return () => {};
  let jetzt = aktiv;
  const oeffne = (i) => {
    jetzt = i; setzeAktiv(i);
    p.querySelectorAll('.streifen').forEach((s, j) => { s.classList.toggle('offen', j === i); s.setAttribute('aria-expanded', j === i); s.querySelector('.knopf').tabIndex = j === i ? 0 : -1; });
  };
  p.addEventListener('click', (e) => { const s = e.target.closest('[data-streifen]'); if (s && !e.target.closest('[data-auf]')) oeffne(+s.dataset.streifen); });
  p.addEventListener('keydown', (e) => { const s = e.target.closest('[data-streifen]'); if (s && (e.key === 'Enter' || e.key === ' ') && e.target === s) { e.preventDefault(); oeffne(+s.dataset.streifen); } });
  if (fein) p.addEventListener('pointerover', (e) => { const s = e.target.closest('[data-streifen]'); if (s && +s.dataset.streifen !== jetzt) oeffne(+s.dataset.streifen); });
  if (fein && !still) p.addEventListener('pointermove', (e) => {
    const s = e.target.closest('[data-streifen]'); if (!s) return;
    const r = s.getBoundingClientRect();
    s.querySelector('img.bb').style.setProperty('--ox', (40 + (e.clientX - r.left) / r.width * 20).toFixed(1) + '%');
  });
  return () => {};
}

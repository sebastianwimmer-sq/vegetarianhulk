// Ansicht Tiefe: Bilder hintereinander im Raum, das vordere trägt das Zielwort, beim Berg steht der Läufer davor.
import { T } from '../texte.js';
import { esc, bildTag, vorschau, freiTag } from '../bild.js';
import { plan } from '../modell.js';

function zielGroesse(t) {
  const l = String(t || '').split(/\s+/).reduce((m, w) => Math.max(m, w.length), 1);
  return Math.max(8, Math.min(20, 76 / (l * 0.6)));
}

export function markup(board, { aktiv }) {
  return `<section class="tiefe" id="f-tiefe" aria-roledescription="carousel">${board.bereiche.map((b, i) =>
    `<button class="tafel" data-tafel="${i}" aria-label="${esc(b.name)}: ${esc(b.ziel || T.leer)}" style="${vorschau(b)}">` +
    bildTag(b, { sizes: 'min(340px, 62vw)', wichtig: i === aktiv, sofort: Math.abs(i - aktiv) <= 1 }) +
    `<div class="wort${b.ziel ? '' : ' leer'}" style="--zg:${zielGroesse(b.ziel || T.leer).toFixed(1)}cqi">${esc(b.ziel || T.leer)}</div>` +
    (i === aktiv || Math.abs(i - aktiv) === 1 ? freiTag(b) : '') +
    `<div class="fuss"><p class="name">${esc(b.name)}${b.geschafft ? ' ✓' : ''}</p><p class="plan">${esc(plan(b))}</p></div></button>`).join('')}</section>` +
    `<div class="tiefe-steuer"><button data-schritt="-1" aria-label="${T.vor}">‹</button><span class="wo" id="wo" aria-live="polite"></span><button data-schritt="1" aria-label="${T.weiter}">›</button></div>`;
}

export function leben(wurzel, board, { still, fein, aktiv, setzeAktiv, oeffne }) {
  const t = wurzel.querySelector('#f-tiefe');
  if (!t) return () => {};
  const tafeln = t.querySelectorAll('.tafel');
  const wo = wurzel.querySelector('#wo');
  let jetzt = aktiv;
  const setze = (n) => {
    jetzt = Math.max(0, Math.min(board.bereiche.length - 1, n)); setzeAktiv(jetzt);
    tafeln.forEach((el, i) => {
      const d = i - jetzt;
      el.style.setProperty('--i', d); el.style.setProperty('--a', Math.abs(d)); el.tabIndex = d === 0 ? 0 : -1;
      el.classList.toggle('vorn', d === 0);
      if (Math.abs(d) <= 1) el.querySelector('img.bb').loading = 'eager';
    });
    wo.textContent = `${board.bereiche[jetzt].name} · ${T.von(jetzt + 1, board.bereiche.length)}`;
  };
  setze(jetzt);
  const knoepfe = wurzel.querySelectorAll('[data-schritt]');
  knoepfe.forEach((k) => k.addEventListener('click', () => setze(jetzt + Number(k.dataset.schritt))));
  t.addEventListener('click', (e) => { const el = e.target.closest('[data-tafel]'); if (!el) return; const i = +el.dataset.tafel; if (i === jetzt) oeffne(i); else setze(i); });
  let sperre = 0;
  t.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) < Math.abs(e.deltaY) * 0.6 && !e.shiftKey) return;
    e.preventDefault();
    const n = Date.now(); if (n - sperre < 380) return; sperre = n;
    setze(jetzt + (e.deltaX + e.deltaY > 0 ? 1 : -1));
  }, { passive: false });
  let x0 = null;
  t.addEventListener('pointerdown', (e) => { x0 = e.clientX; });
  t.addEventListener('pointerup', (e) => { if (x0 !== null && Math.abs(e.clientX - x0) > 40) setze(jetzt + (e.clientX < x0 ? 1 : -1)); x0 = null; });
  const taste = (e) => { if (document.body.classList.contains('offen-blatt')) return; if (e.key === 'ArrowRight') setze(jetzt + 1); if (e.key === 'ArrowLeft') setze(jetzt - 1); };
  document.addEventListener('keydown', taste);
  if (fein && !still) t.addEventListener('pointermove', (e) => {
    const r = t.getBoundingClientRect();
    tafeln[jetzt].style.setProperty('--glanz', ((e.clientX - r.left) / r.width * 40).toFixed(1) + '%');
  });
  return () => document.removeEventListener('keydown', taste);
}

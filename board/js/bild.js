// Bild eines Bereichs: Bildwelt mit srcset und Vorschau statt Schwarz, oder das eigene Foto vom Gerät.
import { VORSCHAU, quelle, srcset } from './bilder.js';
import { FREISTELLER } from './modell.js';

export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const weltRef = (b) => b.bild.ref;

/** Hintergrund der Fassung: unscharfe 24-px-Vorschau, steht vom ersten Moment an. */
export const vorschau = (b) => `background-image:url(${VORSCHAU[weltRef(b)] || ''})`;

/** <img> mit srcset. sizes je Ansicht; wichtig=true lädt sofort und mit Vorrang. */
export function bildTag(b, { sizes, wichtig = false, sofort = true, klasse = '' } = {}) {
  const r = weltRef(b);
  return `<img class="bb ${klasse}" src="${quelle(r)}" srcset="${srcset(r)}" sizes="${sizes}" alt="" decoding="async"` +
    `${sofort ? '' : ' loading="lazy"'}${wichtig ? ' fetchpriority="high"' : ''}${b.bild.art === 'eigen' ? ` data-eigen="${esc(b.id)}"` : ''}>`;
}
export function freiTag(b) {
  const f = b.bild.art === 'welt' && FREISTELLER[b.bild.ref];
  return f ? `<img class="frei" src="${quelle(f, 900)}" srcset="${srcset(f)}" sizes="min(340px, 62vw)" alt="" decoding="async">` : '';
}

/** Weich einblenden, sobald ein Bild da ist (auch aus dem Cache). */
export function einblenden(wurzel) {
  wurzel.querySelectorAll('img.bb').forEach((img) => {
    const da = () => img.classList.add('da');
    if (img.complete && img.naturalWidth) da(); else img.addEventListener('load', da, { once: true });
  });
}

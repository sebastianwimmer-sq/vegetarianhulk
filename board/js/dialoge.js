// „Link sichern“ und „Board löschen“ als native <dialog> (Esc, Fokusfalle vom Browser).
import { T, SPRACHE } from './texte.js';
import { esc } from './bild.js';

function dialog(id, html) {
  document.getElementById(id)?.remove();
  const d = document.createElement('dialog');
  d.id = id; d.className = 'dlg';
  document.body.append(d);
  d.innerHTML = html;
  d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-dlg-zu]')) d.close(); });
  d.showModal();
  return d;
}

export function zeigeLink(link, laeuftAb) {
  const datum = laeuftAb ? new Date(laeuftAb).toLocaleDateString(SPRACHE === 'en' ? 'en-GB' : 'de-DE', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const d = dialog('dlg-link', `<div class="dlg-innen"><h2>${T.linkTitel}</h2><p>${T.linkZu}</p>` +
    `<input class="link-feld" readonly value="${esc(link)}" aria-label="${T.meinLink}">` +
    `<div class="dlg-knoepfe"><button class="knopf" data-kopieren>${T.kopieren}</button>` +
    (navigator.share ? `<button class="knopf zweit" data-teilen>${T.teilen}</button>` : '') + `</div>` +
    `<p class="hinweis">${T.homescreen}</p>${datum ? `<p class="hinweis">${T.ablauf(datum)}</p>` : ''}` +
    `<button class="zu-knopf" data-dlg-zu aria-label="${T.schliessen}">✕</button></div>`);
  d.querySelector('[data-kopieren]').addEventListener('click', async (e) => {
    const k = e.currentTarget;
    try { await navigator.clipboard.writeText(link); } catch { d.querySelector('.link-feld').select(); document.execCommand('copy'); }
    k.textContent = T.kopiert;
  });
  const t = d.querySelector('[data-teilen]');
  if (t) t.addEventListener('click', () => navigator.share({ title: T.titel, url: link }).catch(() => {}));
}

export function frageLoeschen() {
  return new Promise((ok) => {
    const d = dialog('dlg-loeschen', `<div class="dlg-innen"><h2>${T.loeschen}</h2><p>${T.loeschenFrage}</p>` +
      `<div class="dlg-knoepfe"><button class="knopf gefahr" data-ja>${T.loeschenJa}</button><button class="knopf zweit" data-dlg-zu autofocus>${T.loeschenNein}</button></div></div>`);
    let antwort = false;
    d.querySelector('[data-ja]').addEventListener('click', () => { antwort = true; d.close(); });
    d.addEventListener('close', () => ok(antwort), { once: true });
  });
}

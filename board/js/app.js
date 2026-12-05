// Vision Board: setzt Datenmodell, Speicher, Ansichten und gemeinsame Bausteine zusammen.
import { T } from './texte.js';
import { ANSICHTEN, geschafftZahl, leer } from './modell.js';
import { Speicher } from './speicher.js';
import { einblenden, esc } from './bild.js';
import { fotosEinsetzen, fotosLoeschen } from './fotos.js';
import { oeffneBlatt, schliesseBlatt } from './blatt.js';
import { zeigeLink, frageLoeschen } from './dialoge.js';
import * as wand from './ansichten/wand.js';
import * as panorama from './ansichten/panorama.js';
import * as tiefe from './ansichten/tiefe.js';
import * as rueckblick from './rueckblick.js';
import * as ausgaben from './ausgaben.js';

const ANSICHT = { wand, panorama, tiefe };
const flaeche = document.getElementById('flaeche');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fein = matchMedia('(pointer: fine)').matches;
let board = leer();
let aktiv = 0;
let aufraeumen = () => {};
let urls = [];

const speicher = new Speicher({
  beiStatus: (s) => {
    const el = document.getElementById('status');
    if (el) { el.textContent = T.status[s] || ''; el.dataset.s = s; }
    document.querySelector('[data-link]').hidden = !speicher.id;
    document.querySelector('[data-loeschen]').hidden = !speicher.id && s === 'neu';
  },
  beiNeuemLink: (link) => zeigeLink(link, speicher.laeuftAb),
});
const fotoPraefix = () => `${board.erstellt}:`;
const aendern = () => { speicher.aendern(board); stand(); };

function stand() {
  const s = document.querySelector('.stand');
  if (s) s.textContent = T.stand(geschafftZahl(board), board.bereiche.length);
}

// Die eine <h1> steht schon im HTML (Suchmaschinen, ohne JS); hier wird sie nur gefüllt.
function titel(h1, satz) {
  const t = document.getElementById('titel');
  t.classList.toggle('meldung', !!satz.knopf);
  t.innerHTML = `<h1>${h1}</h1><p>${satz.html}</p>${satz.knopf ? `<button class="knopf" data-neu>${T.neu}</button>` : ''}`;
}

function zeichne() {
  aufraeumen();
  urls.forEach((u) => URL.revokeObjectURL(u)); urls = [];
  const a = ANSICHT[board.ansicht];
  titel(`${T.titel} ${board.jahr}`, { html: `${T.ansichtZu[board.ansicht]} <span class="stand">${T.stand(geschafftZahl(board), board.bereiche.length)}</span>` });
  flaeche.innerHTML = a.markup(board, { aktiv }) + rueckblick.markup(board) + ausgaben.markup(board, aktiv) +
    `<p class="ende">${T.ende}<a href="${T.datenschutzUrl}">${T.datenschutz}</a>.</p>`;
  einblenden(flaeche);
  fotosEinsetzen(flaeche, fotoPraefix(), (u) => urls.push(u));
  const weg = a.leben(flaeche, board, { still, fein, aktiv, setzeAktiv: (i) => { aktiv = i; }, oeffne });
  rueckblick.leben(flaeche, board, { aendern, link: () => speicher.link() });
  ausgaben.leben(flaeche, board, { aktiv: () => aktiv, fotoPraefix: fotoPraefix() });
  aufraeumen = weg;
  document.querySelectorAll('[data-r]').forEach((k) => k.setAttribute('aria-current', k.dataset.r === board.ansicht));
}

function oeffne(i) {
  aktiv = i;
  oeffneBlatt(board, i, {
    aendern, fotoPraefix: fotoPraefix(),
    schliessen: () => { zeichne(); flaeche.querySelector(`[data-auf="${i}"],[data-tafel="${i}"]`)?.focus({ preventScroll: true }); },
  });
}

function meldung(text) {
  aufraeumen(); aufraeumen = () => {};
  titel(T.titel, { html: esc(text), knopf: true });
  flaeche.innerHTML = '';
  document.querySelector('[data-neu]').addEventListener('click', () => { history.replaceState(null, '', location.pathname); localStorage.removeItem('vb:letztes'); start(); });
}

async function start() {
  const { zustand, board: b } = await speicher.laden(location.hash);
  if (zustand === 'weg') return meldung(T.weg);
  if (zustand === 'kaputt') return meldung(T.kaputt);
  board = b;
  zeichne();
}

document.addEventListener('click', (e) => {
  if (e.target.closest('[data-zu]')) { schliesseBlatt(); return; }
  const auf = e.target.closest('[data-auf]');
  if (auf) { e.stopPropagation(); oeffne(Number(auf.dataset.auf)); return; }
  const r = e.target.closest('[data-r]');
  if (r && ANSICHTEN.includes(r.dataset.r) && r.dataset.r !== board.ansicht) {
    board.ansicht = r.dataset.r; aktiv = 0; aendern(); zeichne(); scrollTo({ top: 0 });
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') schliesseBlatt(); });
document.querySelector('[data-link]').addEventListener('click', () => zeigeLink(speicher.link(), speicher.laeuftAb));
document.querySelector('[data-loeschen]').addEventListener('click', async () => {
  if (!(await frageLoeschen())) return;
  const praefix = fotoPraefix();
  await speicher.loeschen();
  await fotosLoeschen(praefix);
  meldung(T.geloescht);
});
addEventListener('hashchange', () => { if (speicher.id && !location.hash.includes(speicher.id)) location.reload(); });

start();

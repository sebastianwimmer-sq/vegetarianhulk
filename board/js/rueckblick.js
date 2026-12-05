// Rückblick-Takt: März, Juni, September, Dezember (VB5). Keine Mail, keine Push: Kalenderdatei aus dem Browser.
import { T } from './texte.js';
import { esc, bildTag, vorschau } from './bild.js';
import { geschafftZahl } from './modell.js';
import { speichere } from './datei.js';

export const HALTE = [3, 6, 9, 12];

/** Stand im Jahr des Boards: 0 vor Januar, 12 nach Dezember. */
export function monatImJahr(jahr, heute = new Date()) {
  if (heute.getFullYear() < jahr) return 0;
  if (heute.getFullYear() > jahr) return 12;
  return heute.getMonth() + 1;
}
export function ersterSonntag(jahr, monat) {
  const d = new Date(jahr, monat - 1, 1);
  d.setDate(1 + ((7 - d.getDay()) % 7));
  return d;
}
const icsDatum = (d) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
const icsText = (s) => String(s).replace(/[\;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n');

export function kalender(jahr, link) {
  const stempel = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const termine = HALTE.map((m) => {
    const tag = icsDatum(ersterSonntag(jahr, m));
    return ['BEGIN:VEVENT', `UID:vb-${jahr}-${m}@vegetarianhulk.de`, `DTSTAMP:${stempel}`, `DTSTART:${tag}T090000`, `DTEND:${tag}T093000`,
      `SUMMARY:${icsText(T.kalenderTitel + ' ' + T.monate[m - 1])}`, `DESCRIPTION:${icsText(link)}`, `URL:${link}`,
      'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(T.kalenderTitel)}`, 'END:VALARM', 'END:VEVENT'].join('\r\n');
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//vegetarianhulk//vision-board//DE', 'CALSCALE:GREGORIAN', ...termine, 'END:VCALENDAR', ''].join('\r\n');
}

export function markup(board, heute = new Date()) {
  const monat = monatImJahr(board.jahr, heute);
  const fertig = board.bereiche.filter((b) => b.geschafft);
  const halt = [...HALTE].reverse().find((m) => m <= monat);
  const notiz = halt && (board.rueckblicke.find((r) => r.monat === halt) || { notiz: '' }).notiz;
  const satz = monat === 0 ? T.rueckblickVor(board.jahr) : T.rueckblickJetzt(T.monate[monat - 1], geschafftZahl(board));
  return `<section class="abschnitt" aria-labelledby="rb"><h2 id="rb">${T.rueckblick} ${board.jahr}</h2><p class="zu">${T.rueckblickZu} ${satz}</p>` +
    `<div class="jahr" style="--fort:${(monat / 12) * 100}%"><div class="linie"></div><div class="weg"></div>` +
    HALTE.map((m) => `<div class="halt${m <= monat ? ' erreicht' : ''}" style="left:${(m / 12) * 100 - 4}%"><b>${T.monate[m - 1]}</b><i></i><span>${m <= monat ? T.stand(fertig.length, 6) : T.kommt}</span></div>`).join('') +
    `</div><div class="geschafft-reihe">${fertig.map((b) => `<figure><div class="mini" style="${vorschau(b)}">${bildTag(b, { sizes: '88px', sofort: false })}</div><figcaption>${esc(b.name)}</figcaption></figure>`).join('')}</div>` +
    (halt ? `<div class="feld notiz"><label for="f-notiz">${T.notiz(T.monate[halt - 1])}</label><textarea id="f-notiz" data-notiz="${halt}" maxlength="600" rows="3">${esc(notiz)}</textarea></div>` : '') +
    `<div class="kal"><button class="knopf zweit" data-kalender>${T.kalender}</button><p class="hinweis">${T.kalenderZu}</p></div></section>`;
}

export function leben(wurzel, board, { aendern, link }) {
  const n = wurzel.querySelector('[data-notiz]');
  if (n) n.addEventListener('input', () => {
    const monat = Number(n.dataset.notiz);
    const r = board.rueckblicke.find((x) => x.monat === monat);
    if (r) r.notiz = n.value; else board.rueckblicke.push({ monat, notiz: n.value });
    aendern();
  });
  wurzel.querySelector('[data-kalender]').addEventListener('click', () =>
    speichere(`vision-board-${board.jahr}.ics`, new Blob([kalender(board.jahr, link() || location.href)], { type: 'text/calendar' })));
}

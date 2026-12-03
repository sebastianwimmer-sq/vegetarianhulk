/* Die zwei Listen der Werkbank: Ziele (Schritt 2) und Bilder (Schritt 3). Nur DOM-APIs, nie innerHTML
   mit Eingaben: was die Besucherin tippt, landet als Text oder value, nie als Markup. */
import { BEREICHE } from './zustand.js';

const el = (tag, attr = {}, ...kinder) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) {
    if (k === 'text') e.textContent = v;
    else if (k in e && k !== 'list') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kinder);
  return e;
};

const formatieren = (vorlage, n) => vorlage.replace('{n}', String(n));

function feld(id, label, wert, beispiel, beimTippen) {
  const input = el('input', { id, type: 'text', maxLength: 140, autocomplete: 'off', value: wert, placeholder: beispiel, enterKeyHint: 'next' });
  input.addEventListener('input', () => beimTippen(input.value));
  return el('label', { className: 'vb-feld' }, el('span', { text: label }), input);
}

export function zieleZeichnen(platz, zustand, t, { aendern, entfernen }) {
  platz.replaceChildren(...zustand.ziele.map((ziel, i) => {
    const n = i + 1;
    const bereiche = el('fieldset', { className: 'vb-bereiche' }, el('legend', { text: t.bereich_label }),
      ...BEREICHE.map((b) => {
        const radio = el('input', { type: 'radio', name: `vb-bereich-${ziel.id}`, value: b, checked: ziel.bereich === b, id: `vb-ziel-${n}-bereich-${b}` });
        radio.addEventListener('change', () => aendern(ziel.id, { bereich: b }));
        return el('label', { className: 'vb-bereich' }, radio, el('span', { text: t[`bereich_${b}`] }));
      }));
    const kinder = [
      el('legend', { text: formatieren(t.ziel_nr, n) }),
      bereiche,
      feld(`vb-ziel-${n}-wunsch`, t.wunsch_label, ziel.wunsch, t.wunsch_beispiel, (v) => aendern(ziel.id, { wunsch: v })),
      feld(`vb-ziel-${n}-hindernis`, t.hindernis_label, ziel.hindernis, t.hindernis_beispiel, (v) => aendern(ziel.id, { hindernis: v })),
      feld(`vb-ziel-${n}-schritt`, t.schritt_label, ziel.schritt, t.schritt_beispiel, (v) => aendern(ziel.id, { schritt: v })),
    ];
    if (zustand.ziele.length > 1) {
      const weg = el('button', { type: 'button', className: 'vb-ziel-weg', text: t.ziel_weg, 'aria-label': `${t.ziel_weg}: ${formatieren(t.ziel_nr, n)}` });
      weg.addEventListener('click', () => entfernen(ziel.id));
      kinder.push(weg);
    }
    return el('fieldset', { className: 'vb-ziel', id: `vb-ziel-${n}` }, ...kinder);
  }));
}

export function bilderZeichnen(platz, ziele, t, { daumen, foto, motiv, ohne, hatMotive, fehler }) {
  platz.replaceChildren(...ziele.map((ziel, i) => {
    const n = i + 1;
    const bild = el('img', { className: 'vb-daumen', alt: '', width: 84, height: 84 });
    daumen(ziel.bild).then((url) => { if (url) bild.src = url; else bild.removeAttribute('src'); });
    const datei = el('input', { type: 'file', accept: 'image/*', className: 'vb-datei', id: `vb-bild-${n}-foto` });
    datei.addEventListener('change', () => { if (datei.files[0]) foto(ziel.id, datei.files[0]); datei.value = ''; });
    const fotoKnopf = el('label', { className: 'vb-knopf vb-knopf--leise', htmlFor: datei.id, tabIndex: 0, role: 'button', text: t.foto_knopf });
    fotoKnopf.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); datei.click(); } });
    const wege = [datei, fotoKnopf];
    if (hatMotive) {
      const m = el('button', { type: 'button', className: 'vb-knopf vb-knopf--leise', id: `vb-bild-${n}-motiv`, text: t.motiv_knopf });
      m.addEventListener('click', () => motiv(ziel.id, m));
      wege.push(m);
    }
    if (ziel.bild.art) {
      const o = el('button', { type: 'button', className: 'vb-knopf vb-knopf--leise', id: `vb-bild-${n}-ohne`, text: t.ohne_bild });
      o.addEventListener('click', () => ohne(ziel.id));
      wege.push(o);
    }
    const zeile = el('div', { className: 'vb-bildzeile', id: `vb-bild-${n}` }, bild,
      el('div', {}, el('h3', { text: ziel.wunsch || formatieren(t.ziel_nr, n) }), el('div', { className: 'vb-bildwege' }, ...wege)));
    if (fehler[ziel.id]) zeile.append(el('p', { className: 'vb-bildfehler', role: 'alert', text: fehler[ziel.id] }));
    return zeile;
  }));
}

export function motiveZeichnen(platz, motive, gewaehlt, sprache, waehlen) {
  platz.replaceChildren(...motive.map((m) => {
    const knopf = el('button', { type: 'button', className: 'vb-motiv', 'aria-pressed': String(m.datei === gewaehlt), 'aria-label': sprache === 'en' ? m.alt_en : m.alt_de },
      el('img', { src: `/vision-board/${m.datei}`, alt: '', loading: 'lazy', width: 120, height: 160 }));
    knopf.addEventListener('click', () => waehlen(m.datei));
    return knopf;
  }));
}

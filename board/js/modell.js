// Ein Datenmodell für alle drei Ansichten (Bauplan Abschnitt 2). Alles, was gespeichert wird, läuft durch pruefe().
import { T } from './texte.js';
import { WELT } from './bilder.js';

export const VERSION = 1;
export const ANSICHTEN = ['wand', 'panorama', 'tiefe'];
export const MAX_SCHWERPUNKTE = 3;
const MAX_TEXT = 140;
const MAX_NOTIZ = 600;
const STANDARDBILD = { berg: 'grat', arbeit: 'tisch', menschen: 'menschen', glaube: 'kapelle', orte: 'huette', gefuehl: 'weg' };
export const FREISTELLER = { grat: 'grat-person' };

const text = (v, max = MAX_TEXT) => (typeof v === 'string' ? v.slice(0, max) : '');
const datum = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');

/** Jahr des Boards: ab Oktober plant man das nächste Jahr. */
export function boardJahr(heute = new Date()) {
  return heute.getMonth() >= 9 ? heute.getFullYear() + 1 : heute.getFullYear();
}

export function leer(heute = new Date()) {
  const t = heute.getTime();
  return {
    v: VERSION, jahr: boardJahr(heute), ansicht: 'wand',
    bereiche: T.bereiche.map(([id, name]) => ({
      id, name, bild: { art: 'welt', ref: STANDARDBILD[id] },
      ziel: '', hindernis: '', wenn: '', dann: '', datum: '', schwerpunkt: false, geschafft: false, geschafft_am: '',
    })),
    rueckblicke: [], erstellt: t, geaendert: t,
  };
}

function pruefeBereich(b, vorlage) {
  // ref ist immer ein Bild der Bildwelt; bei 'eigen' der Rückfall für Geräte ohne das Foto.
  const bild = b && b.bild && ['welt', 'eigen'].includes(b.bild.art) && WELT.includes(b.bild.ref)
    ? { art: b.bild.art, ref: b.bild.ref } : vorlage.bild;
  return {
    id: vorlage.id, name: text(b && b.name) || vorlage.name, bild,
    ziel: text(b && b.ziel), hindernis: text(b && b.hindernis), wenn: text(b && b.wenn), dann: text(b && b.dann),
    datum: datum(b && b.datum), schwerpunkt: !!(b && b.schwerpunkt), geschafft: !!(b && b.geschafft), geschafft_am: datum(b && b.geschafft_am),
  };
}

/** Prüft und repariert ein geladenes Board (fremde Felder fallen weg, Längen gekappt, sechs Bereiche fest). */
export function pruefe(roh) {
  const basis = leer();
  if (!roh || typeof roh !== 'object') return basis;
  const nachId = new Map((Array.isArray(roh.bereiche) ? roh.bereiche : []).map((b) => [b && b.id, b]));
  let schwer = 0;
  const bereiche = basis.bereiche.map((v) => {
    const b = pruefeBereich(nachId.get(v.id), v);
    if (b.schwerpunkt && ++schwer > MAX_SCHWERPUNKTE) b.schwerpunkt = false;
    return b;
  });
  const rueckblicke = (Array.isArray(roh.rueckblicke) ? roh.rueckblicke : [])
    .filter((r) => r && [3, 6, 9, 12].includes(r.monat))
    .map((r) => ({ monat: r.monat, notiz: text(r.notiz, MAX_NOTIZ) }));
  return {
    v: VERSION,
    jahr: Number.isInteger(roh.jahr) && roh.jahr > 2000 && roh.jahr < 2100 ? roh.jahr : basis.jahr,
    ansicht: ANSICHTEN.includes(roh.ansicht) ? roh.ansicht : 'wand',
    bereiche, rueckblicke,
    erstellt: Number.isFinite(roh.erstellt) ? roh.erstellt : basis.erstellt,
    geaendert: Number.isFinite(roh.geaendert) ? roh.geaendert : basis.geaendert,
  };
}

/** Hat das Board etwas, das sich zu speichern lohnt? Nur Ansicht wechseln legt noch kein Board beim Server an. */
export function hatInhalt(board) {
  const v = leer();
  return board.rueckblicke.some((r) => r.notiz) || board.bereiche.some((b, i) =>
    b.ziel || b.hindernis || b.wenn || b.dann || b.datum || b.schwerpunkt || b.geschafft || b.name !== v.bereiche[i].name || b.bild.art !== 'welt' || b.bild.ref !== v.bereiche[i].bild.ref);
}

export const geschafftZahl = (board) => board.bereiche.filter((b) => b.geschafft).length;
export const plan = (b) => T.plan(b.wenn, b.dann);
export function schwerpunkte(board) {
  const s = board.bereiche.filter((b) => b.schwerpunkt);
  return s.length ? s : board.bereiche.filter((b) => b.ziel).slice(0, 1);
}

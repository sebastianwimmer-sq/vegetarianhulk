/* Bilder je Ziel: eigenes Foto (bleibt im Browser, IndexedDB) oder Motiv aus der Auswahl.
   Ein Foto bekommt bei jedem Tausch eine neue Kennung (ref), damit nie ein altes Bild hängen bleibt. */
import { fotoPruefen, fotoVerkleinern, grundNachFehler } from './foto.js';
import { fotos } from './zustand.js';

const MOTIV_LISTE = '/vision-board/motive/register.json';
const notfall = new Map();      // Fotos, die der Browser nicht speichern durfte: nur für diese Sitzung
const bitmaps = new Map();      // fertige Bitmaps je ref

let motivListe = null;
export async function motiveLaden() {
  if (motivListe) return motivListe;
  try {
    const antwort = await fetch(MOTIV_LISTE, { cache: 'force-cache' });
    const liste = antwort.ok ? await antwort.json() : [];
    motivListe = Array.isArray(liste) ? liste.filter((m) => m && typeof m.datei === 'string') : [];
  } catch {
    motivListe = [];
  }
  return motivListe;
}

const neueRef = (zielId) => `foto-${zielId}-${Date.now().toString(36)}`;

/* Gibt { ok: true, ref, gemerkt } oder { ok: false, grund } zurück. gemerkt=false heißt: Foto gilt nur bis zum Neuladen. */
export async function fotoAnnehmen(zielId, datei, alteRef) {
  const pruefung = fotoPruefen(datei, { heicGeht: true });
  if (!pruefung.ok) return pruefung;
  let blob;
  try {
    blob = await fotoVerkleinern(datei);
  } catch {
    return { ok: false, grund: grundNachFehler(datei) };
  }
  const ref = neueRef(zielId);
  const abgelegt = await fotos.ablegen(ref, blob);
  if (!abgelegt.ok) notfall.set(ref, blob);
  if (alteRef) { fotos.entfernen(alteRef); notfall.delete(alteRef); bitmaps.delete(alteRef); }
  return { ok: true, ref, gemerkt: abgelegt.ok, grund: abgelegt.grund };
}

/* Nach dem Laden: Foto-Refs, deren Foto nicht (mehr) im Speicher liegt, werden geleert statt als leeres Feld
   stehen zu bleiben (Abschlussprüfung I1: Foto galt nur für die Sitzung). Gibt neue Ziele + betroffene Ziel-IDs. */
export async function verloreneFotosLoesen(ziele, gibtEs = async (ref) => Boolean(await fotos.holen(ref))) {
  const verloren = [];
  const neu = [];
  for (const ziel of ziele) {
    if (ziel.bild && ziel.bild.art === 'foto') {
      let da = notfall.has(ziel.bild.ref);
      if (!da) { try { da = await gibtEs(ziel.bild.ref); } catch { da = false; } }
      if (!da) { verloren.push(ziel.id); neu.push({ ...ziel, bild: { art: null, ref: null } }); continue; }
    }
    neu.push(ziel);
  }
  return { ziele: neu, verloren };
}

export async function fotoVergessen(ref) {
  if (!ref) return;
  notfall.delete(ref); bitmaps.delete(ref);
  await fotos.entfernen(ref);
}

async function blobFuer(bild) {
  if (bild.art === 'foto') return notfall.get(bild.ref) || (await fotos.holen(bild.ref));
  if (bild.art === 'motiv') {
    const antwort = await fetch(`/vision-board/${bild.ref}`, { cache: 'force-cache' });
    return antwort.ok ? antwort.blob() : null;
  }
  return null;
}

async function bitmapFuer(bild) {
  if (!bild.art || !bild.ref) return null;
  if (bitmaps.has(bild.ref)) return bitmaps.get(bild.ref);
  try {
    const blob = await blobFuer(bild);
    if (!blob) return null;
    const bitmap = await createImageBitmap(blob);
    bitmaps.set(bild.ref, bitmap);
    return bitmap;
  } catch {
    return null;
  }
}

/* Map zielId → ImageBitmap für alle Ziele mit Bild. Fehlende Bilder fehlen einfach (Platzhalter im Board). */
export async function bilderFuer(zustand) {
  const paare = await Promise.all(zustand.ziele.map(async (z) => [z.id, await bitmapFuer(z.bild)]));
  return new Map(paare.filter(([, b]) => b));
}

/* Daumen-URL für die Liste im Schritt „Bilder“. */
export async function daumenUrl(bild) {
  if (!bild.art || !bild.ref) return '';
  if (bild.art === 'motiv') return `/vision-board/${bild.ref}`;
  const blob = await blobFuer(bild);
  return blob ? URL.createObjectURL(blob) : '';
}

export function allesVergessen() { notfall.clear(); bitmaps.clear(); }

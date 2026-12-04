/* Eigenes Foto annehmen. Es verlässt das Gerät nie: prüfen, verkleinern, als Blob in IndexedDB. */
export const MAX_BYTES = 40e6;
export const MAX_KANTE = 1600;
const ERLAUBT = ['image/jpeg', 'image/png', 'image/webp'];
const HEIC = ['image/heic', 'image/heif'];
const ENDUNG = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif' };

function typVon({ type, name }) {
  if (type) return type.toLowerCase();
  const endung = String(name || '').split('.').pop().toLowerCase();
  return ENDUNG[endung] || '';
}

export function fotoPruefen(datei, { heicGeht = false } = {}) {
  const typ = typVon(datei);
  if (HEIC.includes(typ)) {
    if (!heicGeht) return { ok: false, grund: 'heic' };
  } else if (!ERLAUBT.includes(typ)) {
    return { ok: false, grund: 'format' };
  }
  if (!(datei.size > 0)) return { ok: false, grund: 'kaputt' };
  if (datei.size > MAX_BYTES) return { ok: false, grund: 'gross' };
  return { ok: true };
}

export function zielMasse(w, h, maxKante = MAX_KANTE) {
  const faktor = Math.min(1, maxKante / Math.max(w, h));
  return { w: Math.round(w * faktor), h: Math.round(h * faktor) };
}

/* Safari öffnet HEIC selbst, Chrome und Firefox nicht. Darum wird HEIC erst einmal zugelassen
   (fotoPruefen mit heicGeht: true) und erst, wenn das Öffnen scheitert, erklärt. */
export function grundNachFehler(datei) {
  return HEIC.includes(typVon(datei)) ? 'heic' : 'kaputt';
}

/* Dreht nach EXIF, verkleinert auf MAX_KANTE, gibt JPEG zurück. Wirft bei kaputtem Bild. */
/* Ältere WebKit (iOS 16) kennen imageOrientation 'from-image' nicht und werfen TypeError (Abschlussprüfung I3):
   dann ohne Option öffnen; die Kamera-Drehung übernimmt dort der Browser ohnehin selbst. */
export async function bitmapOeffnen(datei, erstellen = (d, opt) => createImageBitmap(d, opt)) {
  try {
    return await erstellen(datei, { imageOrientation: 'from-image' });
  } catch (err) {
    if (err instanceof TypeError) return erstellen(datei);
    throw err;
  }
}

export async function fotoVerkleinern(datei, maxKante = MAX_KANTE) {
  const bild = await bitmapOeffnen(datei);
  try {
    const { w, h } = zielMasse(bild.width, bild.height, maxKante);
    const leinwand = document.createElement('canvas');
    leinwand.width = w; leinwand.height = h;
    leinwand.getContext('2d').drawImage(bild, 0, 0, w, h);
    return await new Promise((ok, nein) => leinwand.toBlob((b) => (b ? ok(b) : nein(new Error('kaputt'))), 'image/jpeg', 0.86));
  } finally {
    bild.close();
  }
}

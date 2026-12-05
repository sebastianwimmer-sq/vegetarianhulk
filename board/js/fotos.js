// Eigene Fotos: nur auf dem Gerät (IndexedDB), nie zum Server (Bauplan Abschnitt 5).
const DB = 'vb-fotos';
const LAGER = 'fotos';
const KANTE = 1200;

function oeffnen() {
  return new Promise((ok, nein) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(LAGER);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => nein(r.error);
  });
}
async function vorgang(art, fn) {
  const db = await oeffnen();
  return new Promise((ok, nein) => {
    const tx = db.transaction(LAGER, art);
    const r = fn(tx.objectStore(LAGER));
    tx.oncomplete = () => ok(r && r.result);
    tx.onerror = () => nein(tx.error);
  });
}

/** Foto verkleinern (längste Kante 1200 px, WebP) und unter board:bereich ablegen. */
export async function fotoAblegen(schluessel, datei) {
  const bild = await createImageBitmap(datei);
  const f = Math.min(1, KANTE / Math.max(bild.width, bild.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bild.width * f); c.height = Math.round(bild.height * f);
  c.getContext('2d').drawImage(bild, 0, 0, c.width, c.height);
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/webp', 0.82));
  await vorgang('readwrite', (s) => s.put(blob, schluessel));
}
export const fotoHolen = (schluessel) => vorgang('readonly', (s) => s.get(schluessel)).catch(() => null);
export const fotosLoeschen = (praefix) => vorgang('readwrite', (s) => s.delete(IDBKeyRange.bound(praefix, praefix + '￿'))).catch(() => null);

/** Ersetzt in einer Fläche alle Bilder mit data-eigen durch das Foto vom Gerät, falls vorhanden. */
export async function fotosEinsetzen(wurzel, praefix, merken) {
  for (const img of wurzel.querySelectorAll('img[data-eigen]')) {
    const blob = await fotoHolen(praefix + img.dataset.eigen);
    if (!blob) continue;
    const url = URL.createObjectURL(blob);
    merken(url);
    img.removeAttribute('srcset');
    img.src = url;
  }
}

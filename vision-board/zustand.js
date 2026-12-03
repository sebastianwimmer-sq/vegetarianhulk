/* Zustand des Boards. Bleibt nur auf dem Gerät: Text in localStorage, Fotos in IndexedDB.
   Alles, was zurückgelesen wird, läuft durch pruefen(): fremde oder alte Daten können die Seite
   nicht kaputt machen. */
export const SCHLUESSEL = 'vh-vision-2027';
export const MAX_ZIELE = 4;
export const MAX_TEXT = 140;
export const SCHRITTE = ['start', 'wort', 'ziele', 'bilder', 'fertig'];
export const BEREICHE = ['disziplin', 'glaube', 'koerper', 'bauen', 'eigenes'];
const BILD_ARTEN = ['foto', 'motiv', 'ki'];
const AUSGABEN = ['handy', 'a4', 'story'];

export const leer = () => ({ v: 1, schritt: 'start', wort: '', ziele: [], ausgabe: 'handy' });

export const neuesZiel = (id) => ({ id, bereich: 'eigenes', wunsch: '', hindernis: '', schritt: '', bild: { art: null, ref: null } });

const text = (wert) => (typeof wert === 'string' ? Array.from(wert).slice(0, MAX_TEXT).join('') : '');
const eins = (wert, erlaubt, standard) => (erlaubt.includes(wert) ? wert : standard);

function zielPruefen(roh, index) {
  const z = roh && typeof roh === 'object' ? roh : {};
  const bild = z.bild && typeof z.bild === 'object' ? z.bild : {};
  const art = eins(bild.art, BILD_ARTEN, null);
  return {
    id: typeof z.id === 'string' && /^[\w-]{1,40}$/.test(z.id) ? z.id : `z${index}`,
    bereich: eins(z.bereich, BEREICHE, 'eigenes'),
    wunsch: text(z.wunsch),
    hindernis: text(z.hindernis),
    schritt: text(z.schritt),
    bild: art && typeof bild.ref === 'string' && /^[\w./-]{1,80}$/.test(bild.ref) ? { art, ref: bild.ref } : { art: null, ref: null },
  };
}

export function pruefen(roh) {
  if (!roh || typeof roh !== 'object' || roh.v !== 1) return leer();
  const ziele = Array.isArray(roh.ziele) ? roh.ziele.slice(0, MAX_ZIELE).map(zielPruefen) : [];
  return {
    v: 1,
    schritt: eins(roh.schritt, SCHRITTE, 'start'),
    wort: text(roh.wort),
    ziele,
    ausgabe: eins(roh.ausgabe, AUSGABEN, 'handy'),
  };
}

export function merken(zustand, speicher) {
  if (!speicher) return { ok: false, grund: 'aus' };
  try {
    speicher.setItem(SCHLUESSEL, JSON.stringify(pruefen(zustand)));
    return { ok: true };
  } catch (fehler) {
    const voll = fehler && (fehler.name === 'QuotaExceededError' || fehler.code === 22);
    return { ok: false, grund: voll ? 'voll' : 'aus' };
  }
}

export function holen(speicher) {
  try {
    const roh = speicher ? speicher.getItem(SCHLUESSEL) : null;
    return roh ? pruefen(JSON.parse(roh)) : leer();
  } catch {
    return leer();
  }
}

export async function vergessen(speicher, fotos) {
  try { if (speicher) speicher.removeItem(SCHLUESSEL); } catch { /* gesperrter Speicher: nichts zu löschen */ }
  if (fotos) await fotos.leeren();
}

/* ---- Fotos in IndexedDB (nur im Browser; Tests in scripts/vision-board-test.mjs) ---- */
const DB_NAME = 'vh-vision';
const STORE = 'fotos';

function dbOeffnen() {
  return new Promise((ok, nein) => {
    if (typeof indexedDB === 'undefined') { nein(new Error('aus')); return; }
    const anfrage = indexedDB.open(DB_NAME, 1);
    anfrage.onupgradeneeded = () => anfrage.result.createObjectStore(STORE);
    anfrage.onsuccess = () => ok(anfrage.result);
    anfrage.onerror = () => nein(anfrage.error || new Error('aus'));
  });
}

async function vorgang(modus, arbeit) {
  const db = await dbOeffnen();
  try {
    return await new Promise((ok, nein) => {
      const tx = db.transaction(STORE, modus);
      const anfrage = arbeit(tx.objectStore(STORE));
      tx.oncomplete = () => ok(anfrage ? anfrage.result : undefined);
      tx.onerror = () => nein(tx.error);
      tx.onabort = () => nein(tx.error);
    });
  } finally {
    db.close();
  }
}

export const fotos = {
  /* Als ArrayBuffer, nicht als Blob: WebKit (Safari) lehnt Blobs in IndexedDB teils ab (gemessen 03.12.). */
  async ablegen(id, blob) {
    try {
      const eintrag = { typ: blob.type || 'image/jpeg', daten: await blob.arrayBuffer() };
      await vorgang('readwrite', (s) => s.put(eintrag, id));
      return { ok: true };
    }
    catch (fehler) { return { ok: false, grund: fehler && fehler.name === 'QuotaExceededError' ? 'voll' : 'aus' }; }
  },
  async holen(id) {
    try {
      const e = await vorgang('readonly', (s) => s.get(id));
      if (e instanceof Blob) return e;
      return e && e.daten instanceof ArrayBuffer ? new Blob([e.daten], { type: e.typ }) : null;
    }
    catch { return null; }
  },
  async entfernen(id) {
    try { await vorgang('readwrite', (s) => s.delete(id)); } catch { /* nichts da */ }
  },
  async leeren() {
    try { await vorgang('readwrite', (s) => s.clear()); } catch { /* nichts da */ }
  },
};

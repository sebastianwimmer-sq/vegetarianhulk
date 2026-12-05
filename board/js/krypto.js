// Verschlüsselung im Browser (Bauplan Abschnitt 5). Der Schlüssel verlässt das Gerät nur im Link nach dem #.
const enc = new TextEncoder();
const dec = new TextDecoder();

export function b64(bytes) {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unb64(text) {
  const s = atob(text.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((text.length + 3) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

export function neuerSchluessel() { return b64(crypto.getRandomValues(new Uint8Array(32))); }

const aesSchluessel = (schluessel) => crypto.subtle.importKey('raw', unb64(schluessel), 'AES-GCM', false, ['encrypt', 'decrypt']);

/** Schreibschlüssel per HKDF aus dem Board-Schlüssel: der Server kennt nur dessen Hash, nie den Board-Schlüssel. */
export async function schreibSchluessel(schluessel) {
  const basis = await crypto.subtle.importKey('raw', unb64(schluessel), 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode('vh-board'), info: enc.encode('schreiben') }, basis, 256);
  return b64(bits);
}

export async function verschluessle(daten, schluessel) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesSchluessel(schluessel), enc.encode(JSON.stringify(daten)));
  return { ct: b64(ct), iv: b64(iv) };
}

export async function entschluessle({ ct, iv }, schluessel) {
  const klar = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await aesSchluessel(schluessel), unb64(ct));
  return JSON.parse(dec.decode(klar));
}

/** Link-Teil nach dem #: "<id>.<schlüssel>" (id 22, Schlüssel 43 Zeichen base64url). */
export function leseFragment(hash) {
  const m = /^#?([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})$/.exec(hash || '');
  return m ? { id: m[1], schluessel: m[2] } : null;
}
export const fragment = (id, schluessel) => `#${id}.${schluessel}`;

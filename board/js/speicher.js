// Speichern auf dem Gerät und verschlüsselt beim Worker vh-board (Bauplan Abschnitte 4–6).
import { pruefe, leer, hatInhalt } from './modell.js';
import { neuerSchluessel, schreibSchluessel, verschluessle, entschluessle, leseFragment, fragment } from './krypto.js';

const WARTEN_MS = 2000;
const NOCHMAL_MS = 15000;
const LETZTES = 'vb:letztes';
const lokalSchluessel = (id) => 'vb:board:' + (id || 'lokal');

/** Adresse des Workers: auf der echten Seite board.vegetarianhulk.de, in der lokalen Vorschau /api, sonst nur Gerät. */
export function apiBasis(ort = location) {
  if (ort.hostname === 'vegetarianhulk.de' || ort.hostname === 'www.vegetarianhulk.de') return 'https://board.vegetarianhulk.de';
  if (ort.hostname === '127.0.0.1' || ort.hostname === 'localhost') return ort.origin + '/api';
  return null;
}

function lies(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } }
function schreib(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* voll oder privat: Server bleibt */ } }

export class Speicher {
  constructor({ beiStatus = () => {}, beiNeuemLink = () => {}, api = apiBasis() } = {}) {
    Object.assign(this, { beiStatus, beiNeuemLink, api, id: null, schluessel: null, schreib: null, rev: 0, laeuftAb: null, board: null, uhr: null, laeuft: null });
    addEventListener('pagehide', () => this.jetzt(true));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') this.jetzt(true); });
  }

  status(s) { this.zustand = s; this.beiStatus(s); }
  link() { return this.id ? location.origin + location.pathname + fragment(this.id, this.schluessel) : null; }

  async abruf(methode, pfad, body, keepalive = false) {
    const h = { 'Content-Type': 'application/json' };
    if (this.schreib && methode !== 'GET') h['X-Schreib'] = this.schreib;
    const r = await fetch(this.api + pfad, { method: methode, headers: h, body: body && JSON.stringify(body), keepalive, cache: 'no-store', referrerPolicy: 'no-referrer' });
    const j = r.status === 204 ? null : await r.json().catch(() => null);
    return { status: r.status, j };
  }

  /** Lädt das Board aus dem Link, sonst das zuletzt benutzte, sonst ein leeres. */
  async laden(hash = location.hash) {
    let f = leseFragment(hash);
    if (!f && hash && hash.length > 20 && hash.includes('.')) return { zustand: 'kaputt', board: leer() };
    if (!f) f = leseFragment(lies(LETZTES) || '');
    if (!f) {
      const lokal = lies(lokalSchluessel());
      this.board = pruefe(lokal && lokal.board);
      this.status(lokal ? 'lokal' : 'neu');
      if (lokal && lokal.offen) this.planen();
      return { zustand: 'ok', board: this.board };
    }
    Object.assign(this, { id: f.id, schluessel: f.schluessel, schreib: await schreibSchluessel(f.schluessel) });
    const lokal = lies(lokalSchluessel(f.id));
    if (!this.api) return this.vomGeraet(lokal);
    let antwort;
    try { antwort = await this.abruf('GET', '/b/' + f.id); } catch { return this.vomGeraet(lokal, 'fehler'); }
    if (antwort.status === 404) return { zustand: 'weg', board: leer() };
    if (antwort.status !== 200) return this.vomGeraet(lokal, 'fehler');
    let daten;
    try { daten = await entschluessle(antwort.j, f.schluessel); } catch { return { zustand: 'kaputt', board: leer() }; }
    this.laeuftAb = antwort.j.laeuft_ab;
    this.rev = antwort.j.rev;
    const lokalNeuer = lokal && lokal.offen && lokal.board && lokal.board.geaendert > (daten.geaendert || 0);
    this.board = pruefe(lokalNeuer ? lokal.board : daten);
    schreib(LETZTES, fragment(f.id, f.schluessel));
    this.merke(!!lokalNeuer);
    this.status(lokalNeuer ? 'speichert' : 'ok');
    if (lokalNeuer) this.planen();
    return { zustand: 'ok', board: this.board };
  }

  vomGeraet(lokal, status = 'lokal') {
    this.board = pruefe(lokal && lokal.board);
    this.rev = (lokal && lokal.rev) || 0;
    this.status(status);
    if (lokal && lokal.offen) this.planen(NOCHMAL_MS);
    return { zustand: lokal ? 'ok' : 'kaputt', board: this.board };
  }

  merke(offen) { schreib(lokalSchluessel(this.id), { board: this.board, rev: this.rev, offen }); }

  /** Jede Änderung: sofort aufs Gerät, gesammelt nach 2 s zum Server. */
  aendern(board) {
    this.board = board;
    board.geaendert = Date.now();
    this.merke(true);
    if (!this.id && !hatInhalt(board)) return this.status('neu');
    if (!this.api) return this.status('lokal');
    this.status('speichert');
    this.planen();
  }
  planen(ms = WARTEN_MS) { clearTimeout(this.uhr); this.uhr = setTimeout(() => this.jetzt(), ms); }

  async jetzt(beimVerlassen = false) {
    clearTimeout(this.uhr);
    const offen = lies(lokalSchluessel(this.id));
    if (!this.api || !offen || !offen.offen || this.laeuft) return;
    this.laeuft = this.senden(beimVerlassen).finally(() => { this.laeuft = null; });
    return this.laeuft;
  }

  async senden(beimVerlassen) {
    try {
      if (!this.id) { if (!hatInhalt(this.board)) return; return await this.anlegen(beimVerlassen); }
      const paket = await verschluessle(this.board, this.schluessel);
      let r = await this.abruf('PUT', '/b/' + this.id, { ...paket, rev: this.rev }, beimVerlassen);
      if (r.status === 409 && r.j) { this.rev = r.j.rev; r = await this.abruf('PUT', '/b/' + this.id, { ...paket, rev: this.rev }, beimVerlassen); }
      if (r.status === 404) { this.status('weg'); return; }
      if (r.status !== 200) throw new Error('status ' + r.status);
      Object.assign(this, { rev: r.j.rev, laeuftAb: r.j.laeuft_ab });
      this.merke(false);
      this.status('ok');
    } catch {
      this.status('fehler');
      if (!beimVerlassen) this.planen(NOCHMAL_MS);
    }
  }

  async anlegen(beimVerlassen) {
    const schluessel = neuerSchluessel();
    const schreibS = await schreibSchluessel(schluessel);
    const paket = await verschluessle(this.board, schluessel);
    this.schreib = schreibS;
    const r = await this.abruf('POST', '/b', paket, beimVerlassen);
    if (r.status !== 201) { this.schreib = null; throw new Error('status ' + r.status); }
    Object.assign(this, { id: r.j.id, schluessel, rev: r.j.rev, laeuftAb: r.j.laeuft_ab });
    this.merke(false);
    try { localStorage.removeItem(lokalSchluessel()); } catch { /* egal */ }
    schreib(LETZTES, fragment(this.id, schluessel));
    history.replaceState(null, '', fragment(this.id, schluessel));
    this.status('ok');
    this.beiNeuemLink(this.link());
  }

  async loeschen() {
    clearTimeout(this.uhr);
    if (this.id && this.api) {
      const r = await this.abruf('DELETE', '/b/' + this.id);
      if (r.status !== 204 && r.status !== 404) throw new Error('status ' + r.status);
    }
    try {
      localStorage.removeItem(lokalSchluessel(this.id));
      localStorage.removeItem(LETZTES);
    } catch { /* egal */ }
    Object.assign(this, { id: null, schluessel: null, schreib: null, rev: 0, board: null });
    history.replaceState(null, '', location.pathname);
  }
}

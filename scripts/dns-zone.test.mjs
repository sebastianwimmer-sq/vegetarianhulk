// Tests für scripts/dns-zone.mjs: der Abgleich muss eine fehlende oder abweichende Antwort rot melden.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { erwartet, istCloudflare, normalisieren, vergleichen } from './dns-zone.mjs';

const SOLL = {
  zone: 'beispiel.de',
  records: [
    { type: 'MX', name: '@', content: 'mx00.udag.de', priority: 10 },
    { type: 'MX', name: '@', content: 'mx01.udag.de', priority: 20 },
    { type: 'TXT', name: '_dmarc', content: 'v=DMARC1; p=none' },
    { type: 'CNAME', name: 'www', content: 'x.github.io' },
  ],
};

test('erwartet: gruppiert je Name und Typ, MX mit Priorität', () => {
  const e = erwartet(SOLL);
  assert.deepEqual(e.get('MX beispiel.de'), ['10 mx00.udag.de', '20 mx01.udag.de']);
  assert.deepEqual(e.get('TXT _dmarc.beispiel.de'), ['v=DMARC1; p=none']);
  assert.deepEqual(e.get('CNAME www.beispiel.de'), ['x.github.io']);
});

test('normalisieren: Punkt am Ende, Anführungszeichen, geteilte TXT-Strings, Reihenfolge', () => {
  assert.deepEqual(normalisieren('TXT', '"v=spf1 a" "b ~all"\n'), ['v=spf1 ab ~all']);
  assert.deepEqual(normalisieren('MX', '20 mx01.udag.de.\n10 mx00.udag.de.\n'), ['10 mx00.udag.de', '20 mx01.udag.de']);
  assert.deepEqual(normalisieren('CNAME', ''), []);
});

test('vergleichen: gleiche Antworten → keine Abweichung', () => {
  const antwort = (typ, name) => ({
    'MX beispiel.de': '10 mx00.udag.de.\n20 mx01.udag.de.',
    'TXT _dmarc.beispiel.de': '"v=DMARC1; p=none"',
    'CNAME www.beispiel.de': 'x.github.io.',
  })[`${typ} ${name}`];
  assert.deepEqual(vergleichen(erwartet(SOLL), antwort), []);
});

test('vergleichen: fehlender MX ist rot und nennt den Eintrag', () => {
  const antwort = (typ, name) => ({
    'MX beispiel.de': '10 mx00.udag.de.',
    'TXT _dmarc.beispiel.de': '"v=DMARC1; p=none"',
    'CNAME www.beispiel.de': 'x.github.io.',
  })[`${typ} ${name}`];
  const fehler = vergleichen(erwartet(SOLL), antwort);
  assert.equal(fehler.length, 1);
  assert.match(fehler[0], /MX beispiel\.de/);
  assert.match(fehler[0], /20 mx01\.udag\.de/);
});

test('vergleichen: keine Antwort (Abfrage gescheitert) ist „nicht gemessen“, nie grün', () => {
  const fehler = vergleichen(erwartet(SOLL), () => null);
  assert.equal(fehler.length, 3);
  assert.ok(fehler.every((f) => /nicht gemessen/.test(f)));
});

test('proxied: nur Cloudflare-Adressen sind grün, GitHub und leer sind rot', () => {
  const soll = erwartet({ zone: 'beispiel.de', records: [{ type: 'CNAME', name: '@', content: 'x.pages.dev', proxied: true }] });
  assert.deepEqual(vergleichen(soll, () => '104.21.22.189\n172.67.206.162'), []);
  assert.match(vergleichen(soll, () => '185.199.108.153')[0], /Cloudflare-Proxy/);
  assert.equal(vergleichen(soll, () => '104.21.22.189\n185.199.108.153').length, 1);
  assert.equal(vergleichen(soll, () => '').length, 1);
  assert.match(vergleichen(soll, () => null)[0], /nicht gemessen/);
});

test('istCloudflare: Netzgrenzen treffen genau', () => {
  assert.ok(istCloudflare('104.16.0.0') && istCloudflare('104.23.255.255') && istCloudflare('172.71.255.255'));
  assert.ok(!istCloudflare('104.15.255.255') && !istCloudflare('172.72.0.0') && !istCloudflare('x.github.io'));
});

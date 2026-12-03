import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layout, FORMATE, umbrechen } from '../layout.js';
import { leer, neuesZiel } from '../zustand.js';

const messe = (text, px) => Array.from(text).length * px * 0.55;   // feste Breite je Zeichen
const ziel = (i, x = {}) => ({ ...neuesZiel('z' + i), wunsch: 'Halbmarathon im Mai', hindernis: 'Winter', schritt: 'Di und Do um 6 laufen', bild: { art: 'motiv', ref: 'motive/a.webp' }, ...x });
const z4 = { ...leer(), wort: 'Dranbleiben', ziele: [0, 1, 2, 3].map((i) => ziel(i)) };
const lang = 'x'.repeat(140);
const zVoll = { ...leer(), wort: lang, ziele: [0, 1, 2, 3].map((i) => ziel(i, { wunsch: lang, hindernis: lang, schritt: lang })) };
const zLangesWort = { ...leer(), wort: 'Donaudampfschifffahrtsgesellschaftskapitän'.repeat(3), ziele: [ziel(0, { wunsch: 'A'.repeat(140) })] };
const zGlaube = { ...z4, ziele: [ziel(0, { bereich: 'glaube' })] };
const zOhneGlaube = { ...z4, ziele: [ziel(0, { bereich: 'koerper' })] };
const textKaesten = (ks) => ks.filter((k) => k.zeilen);
const drin = (k, f) => k.x >= 0 && k.y >= 0 && k.x + k.w <= FORMATE[f].w && k.y + k.h <= FORMATE[f].h;

test('Formate haben die festgelegten Maße', () => {
  assert.deepEqual([FORMATE.handy.w, FORMATE.handy.h, FORMATE.a4.w, FORMATE.a4.h, FORMATE.story.w, FORMATE.story.h], [1170, 2532, 1240, 1754, 1080, 1920]);
});
test('Handy: kein Kasten in der Uhr- oder Leistenzone', () => {
  for (const z of [z4, zVoll, zGlaube]) for (const k of layout(z, 'handy', messe)) assert.ok(k.y >= 720 && k.y + k.h <= 2232, `${k.art} y=${k.y} h=${k.h}`);
});
test('Story: Kästen bleiben aus den oberen und unteren 250 px', () => {
  for (const k of layout(zVoll, 'story', messe)) assert.ok(k.y >= 250 && k.y + k.h <= 1670, `${k.art} y=${k.y} h=${k.h}`);
});
test('kein Kasten ragt aus dem Format', () => {
  for (const f of ['handy', 'a4', 'story']) for (const z of [z4, zVoll]) for (const k of layout(z, f, messe)) assert.ok(drin(k, f), `${f} ${k.art}`);
});
test('keine Zeile ist breiter als ihr Kasten, auch bei 140 Zeichen ohne Leerzeichen', () => {
  for (const f of ['handy', 'a4', 'story']) for (const z of [zLangesWort, zVoll]) for (const k of textKaesten(layout(z, f, messe))) for (const l of k.zeilen) assert.ok(messe(l, k.px) <= k.w + 0.01, `${f} ${k.art}: ${l}`);
});
test('Textzeilen passen in die Höhe ihres Kastens', () => {
  for (const f of ['handy', 'a4', 'story']) for (const k of textKaesten(layout(zVoll, f, messe))) assert.ok(k.zeilen.length * k.px * k.zeilenhoehe <= k.h + 0.01, `${f} ${k.art}`);
});
test('Schrift nie unter 30 px im Handyformat', () => assert.ok(textKaesten(layout(zVoll, 'handy', messe)).every((k) => k.px >= 30)));
test('Ziel-Kästen überlappen sich nicht', () => {
  const ks = layout(z4, 'handy', messe).filter((k) => k.art === 'ziel').sort((a, b) => a.y - b.y);
  for (let i = 1; i < ks.length; i++) assert.ok(ks[i].y >= ks[i - 1].y + ks[i - 1].h);
});
test('gekürzter Text endet mit …', () => {
  const w = textKaesten(layout(zVoll, 'handy', messe)).find((k) => k.art === 'wunsch');
  assert.ok(w.zeilen.at(-1).endsWith('…'));
});
test('Vers nur wenn Bereich glaube gewählt', () => {
  assert.equal(layout(zOhneGlaube, 'handy', messe).some((k) => k.art === 'vers'), false);
  assert.equal(layout(zGlaube, 'handy', messe).some((k) => k.art === 'vers'), true);
});
test('null Ziele: nur Wort, kein Absturz', () => assert.deepEqual(layout({ ...leer(), wort: 'Ruhe' }, 'handy', messe).map((k) => k.art), ['wort']));
test('leeres Wort zeigt 2027', () => assert.deepEqual(layout(leer(), 'handy', messe)[0].zeilen, ['2027']));
test('Ziel ohne Bild bekommt keinen Bild-Kasten', () => assert.equal(layout({ ...leer(), ziele: [ziel(0, { bild: { art: null, ref: null } })] }, 'handy', messe).some((k) => k.art === 'bild'), false));
test('leeres Ziel (nichts eingetragen) wird nicht gezeichnet', () => assert.equal(layout({ ...leer(), ziele: [neuesZiel('q')] }, 'handy', messe).some((k) => k.art === 'ziel'), false));
test('Emoji zählt als ein Zeichen und wird nicht zerrissen', () => {
  const zeilen = umbrechen('🏔️🏔️🏔️🏔️', 2 * 0.55 * 10, (t, px) => Array.from(new Intl.Segmenter().segment(t)).length * px * 0.55, 10);
  assert.ok(zeilen.every((z) => z === '🏔️🏔️'));
});
test('voller Text: erster Schritt behält Inhalt hinter „Heute:“', () => {
  const s = layout(zVoll, 'handy', messe).find((k) => k.art === 'schritt');
  assert.ok(s && s.zeilen.join(' ').length > 'Heute: …'.length + 10, s && s.zeilen.join('|'));
});
test('Messer bekommt die Art des Kastens (Wort und Vers haben eigene Schrift)', () => {
  const arten = new Set();
  layout(zGlaube, 'handy', (t, px, g, art) => { arten.add(art); return messe(t, px); });
  assert.ok(arten.has('wort') && arten.has('vers'));
});
test('Karte ohne Bild schmiegt sich an den Text (kein Leerraum)', () => {
  const zk = { ...leer(), wort: 'Ruhe', ziele: [ziel(0, { bild: { art: null, ref: null } })] };
  const ks = layout(zk, 'handy', messe);
  const karte = ks.find((k) => k.art === 'ziel');
  const texte = ks.filter((k) => k.zielId === karte.zielId && k.zeilen);
  const textH = texte.at(-1).y + texte.at(-1).h - texte[0].y;
  assert.ok(karte.h <= textH + 2 * 26 + 1, `Karte ${karte.h} Text ${textH}`);
});
test('Karte mit Bild ist mindestens so hoch wie das Bild plus Rand', () => {
  const ks = layout({ ...leer(), ziele: [ziel(0)] }, 'handy', messe);
  const karte = ks.find((k) => k.art === 'ziel'); const bild = ks.find((k) => k.art === 'bild');
  assert.ok(bild.h >= 180 && karte.h >= bild.h + 2 * 26 - 0.01);
});

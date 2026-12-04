#!/usr/bin/env node
/**
 * vision-board-ki-kosten.mjs — misst die echten Neurons je Bild für Bildweg 3 (Workers AI flux-1-schnell), 05.12.2026.
 * Erzeugt genau ANZAHL Bilder mit Standard-Schritten, liest danach die Neurons aus der Account-Analytics
 * (aiInferenceAdaptiveGroups, nur dieses Modell, nur das Zeitfenster des Laufs) und schreibt das Ergebnis
 * nach docs/vision-board/ki-messung.json. Kostet nichts außer ANZAHL × Neurons aus dem Tageskontingent.
 *
 *   node scripts/vision-board-ki-kosten.mjs [bilder-ordner]
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ANZAHL = 3;
const MODELL = '@cf/black-forest-labs/flux-1-schnell';
const GRATIS_JE_TAG = 10000;
const BILDER_JE_NUTZERIN = 2;          // ein Bild je Ziel, im Mittel zwei Ziele (Annahme aus ki-messung.json)
const WARTEN_MS = 20000;
const WARTEN_MAX = 30;                  // höchstens 10 Minuten auf die Analytics warten
const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATEI = join(WURZEL, 'docs/vision-board/ki-messung.json');

const konto = process.env.CLOUDFLARE_ACCOUNT_ID;
const token = process.env.CLOUDFLARE_API_TOKEN;
if (!konto || !token) { console.error('🔴 CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN fehlen'); process.exit(1); }
const kopf = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

async function bild(prompt) {
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${konto}/ai/run/${MODELL}`, {
    method: 'POST', headers: kopf, body: JSON.stringify({ prompt }),
  });
  const d = await res.json();
  if (!d.success) throw new Error(`Workers AI: ${JSON.stringify(d.errors)}`);
  return Buffer.from(d.result.image, 'base64');
}

async function neurons(ab, bis) {
  const query = `{viewer{accounts(filter:{accountTag:"${konto}"}){aiInferenceAdaptiveGroups(limit:10,
    filter:{datetime_geq:"${ab}",datetime_leq:"${bis}",modelId:"${MODELL}"}){count sum{totalNeurons}}}}}`;
  const res = await fetch('https://api.cloudflare.com/client/v4/graphql', { method: 'POST', headers: kopf, body: JSON.stringify({ query }) });
  const d = await res.json();
  if (d.errors) throw new Error(`Analytics: ${JSON.stringify(d.errors)}`);
  const g = d.data.viewer.accounts[0].aiInferenceAdaptiveGroups;
  return { aufrufe: g.reduce((s, x) => s + x.count, 0), neurons: g.reduce((s, x) => s + x.sum.totalNeurons, 0) };
}

const ordner = process.argv[2];
if (ordner) mkdirSync(ordner, { recursive: true });
const ab = new Date(Date.now() - 60000).toISOString();
const prompts = ['sunrise over alpine mountains, soft light, photo', 'open bible on a wooden table, morning light, photo', 'running shoes on a forest trail, photo'];
for (let i = 0; i < ANZAHL; i++) {
  const b = await bild(prompts[i % prompts.length]);
  if (ordner) writeFileSync(join(ordner, `ki-${i + 1}.jpg`), b);
  console.log(`Bild ${i + 1}: ${b.length} Bytes`);
}

let m = { aufrufe: 0, neurons: 0 };
for (let v = 0; v < WARTEN_MAX && m.aufrufe < ANZAHL; v++) {
  await new Promise((r) => setTimeout(r, WARTEN_MS));
  m = await neurons(ab, new Date(Date.now() + 60000).toISOString());
}
if (m.aufrufe < ANZAHL) { console.error(`🔴 nicht gemessen: Analytics zeigt ${m.aufrufe}/${ANZAHL} Aufrufe`); process.exit(1); }

const jeBild = m.neurons / m.aufrufe;
const alt = JSON.parse(readFileSync(DATEI, 'utf8'));
const neu = {
  ...alt,
  datum: new Date().toISOString().slice(0, 10),
  status: 'gemessen',
  warum_nicht_gemessen: undefined,
  messung: {
    modell: MODELL, schritte: 'Standard (4)', aufrufe: m.aufrufe, neurons_gesamt: Number(m.neurons.toFixed(2)),
    neurons_je_bild: Number(jeBild.toFixed(2)), quelle: 'GraphQL aiInferenceAdaptiveGroups, Zeitfenster des Laufs',
    nutzerinnen_tag_hoechstens: Math.floor(GRATIS_JE_TAG / (jeBild * BILDER_JE_NUTZERIN)),
    annahme: `${BILDER_JE_NUTZERIN} Bilder je Nutzerin, ganzes Tageskontingent nur für das Board`,
  },
};
writeFileSync(DATEI, JSON.stringify(neu, null, 2) + '\n');
console.log(`🟢 ${m.aufrufe} Aufrufe, ${jeBild.toFixed(2)} Neurons je Bild → höchstens ${neu.messung.nutzerinnen_tag_hoechstens} Nutzerinnen am Tag`);

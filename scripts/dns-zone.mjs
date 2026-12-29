#!/usr/bin/env node
/**
 * dns-zone.mjs — DNS-Umzug vegetarianhulk.de zu Cloudflare (05.12.2026).
 * Soll-Liste: docs/dns/zone-vegetarianhulk.json (aus dig gegen die autoritativen udag-Server).
 *
 *   node scripts/dns-zone.mjs --pruefen ns.udag.de [weitere Server …]
 *        fragt jeden Soll-Eintrag direkt beim Server ab; Exit 1 bei Abweichung oder fehlender Antwort
 *   node scripts/dns-zone.mjs --anlegen
 *        legt fehlende Einträge in der Cloudflare-Zone an (DNS only, außer proxied: true im Soll), druckt die zwei Nameserver;
 *        braucht CLOUDFLARE_API_TOKEN mit Zone:Edit und DNS:Edit, ändert nichts an der laufenden Auflösung
 *
 * Reihenfolge des Umzugs: --anlegen → --pruefen <cloudflare-ns> und --pruefen ns.udag.de grün
 * → Sebi stellt die Nameserver bei united-domains um → --pruefen 1.1.1.1 → Website, Mail rein/raus, Formulare.
 */
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOLL_DATEI = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs/dns/zone-vegetarianhulk.json');
const API = 'https://api.cloudflare.com/client/v4';
const TTL_STANDARD = 600;
/** Marke im Soll für Einträge hinter dem Cloudflare-Proxy: von außen sieht man nur Cloudflare-Adressen, nie das Ziel */
const PROXY = 'Cloudflare-Proxy';
/** IPv4-Netze von https://www.cloudflare.com/ips-v4 (abgerufen 29.12.2026) */
const CF_NETZE = ['173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18',
  '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22'];
const zahl = (ip) => ip.split('.').reduce((s, x) => s * 256 + Number(x), 0);
export function istCloudflare(ip) {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return false;
  return CF_NETZE.some((n) => { const [netz, bits] = n.split('/'); const g = 2 ** (32 - bits); return Math.floor(zahl(ip) / g) === Math.floor(zahl(netz) / g); });
}

const fqdn = (name, zone) => (name === '@' ? zone : `${name}.${zone}`);
const wert = (r) => (r.type === 'MX' ? `${r.priority} ${r.content}` : r.content);

/** Map „TYP name“ → sortierte Soll-Werte */
export function erwartet(soll) {
  const m = new Map();
  for (const r of soll.records) {
    if (r.proxied) { m.set(`A ${fqdn(r.name, soll.zone)}`, [PROXY]); continue; }
    const k = `${r.type} ${fqdn(r.name, soll.zone)}`;
    m.set(k, [...(m.get(k) || []), wert(r)].sort());
  }
  return m;
}

/** dig +short-Ausgabe → sortierte Werte ohne Schlusspunkt; TXT-Teilstrings zusammengefügt */
export function normalisieren(typ, ausgabe) {
  return ausgabe.split('\n').map((z) => z.trim()).filter(Boolean)
    .map((z) => (typ === 'TXT' ? z.replace(/"\s+"/g, '').replace(/^"|"$/g, '') : z.replace(/\.$/, '')))
    .sort();
}

/** antwort(typ, name) liefert die dig-Ausgabe oder null, wenn die Abfrage scheiterte */
export function vergleichen(soll, antwort) {
  const fehler = [];
  for (const [k, werte] of soll) {
    const [typ, name] = k.split(' ');
    const roh = antwort(typ, name);
    if (roh == null) { fehler.push(`${k}: nicht gemessen (Abfrage gescheitert)`); continue; }
    const ist = normalisieren(typ, roh);
    if (werte[0] === PROXY) {
      if (!ist.length || !ist.every(istCloudflare)) fehler.push(`${k}: soll hinter dem Cloudflare-Proxy liegen, ist ${JSON.stringify(ist)}`);
      continue;
    }
    if (JSON.stringify(ist) !== JSON.stringify(werte)) {
      fehler.push(`${k}: soll ${JSON.stringify(werte)}, ist ${JSON.stringify(ist)}`);
    }
  }
  return fehler;
}

function dig(server, typ, name) {
  try {
    return execFileSync('dig', ['+short', '+time=3', '+tries=2', `@${server}`, typ, name], { encoding: 'utf8' });
  } catch {
    return null;
  }
}

async function cf(pfad, opt = {}) {
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!token) throw new Error('CLOUDFLARE_API_TOKEN fehlt (neue Shell, ~/.zshenv)');
  const res = await fetch(API + pfad, {
    ...opt,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  const d = await res.json();
  if (!d.success) throw new Error(`${pfad}: ${JSON.stringify(d.errors)}`);
  return d.result;
}

async function zoneHolen(zone) {
  const da = await cf(`/zones?name=${zone}`);
  if (da.length) return da[0];
  const konto = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!konto) throw new Error('CLOUDFLARE_ACCOUNT_ID fehlt');
  return cf('/zones', { method: 'POST', body: JSON.stringify({ name: zone, account: { id: konto }, type: 'full', jump_start: false }) });
}

async function anlegen(soll) {
  const z = await zoneHolen(soll.zone);
  const da = await cf(`/zones/${z.id}/dns_records?per_page=500`);
  const schluessel = (typ, name, inhalt, prio) => `${typ}|${name}|${inhalt}|${prio ?? ''}`;
  const vorhanden = new Set(da.map((r) => schluessel(r.type, r.name, r.content, r.priority)));
  let neu = 0;
  for (const r of soll.records) {
    const name = fqdn(r.name, soll.zone);
    if (vorhanden.has(schluessel(r.type, name, r.content, r.priority))) continue;
    await cf(`/zones/${z.id}/dns_records`, {
      method: 'POST',
      body: JSON.stringify({ type: r.type, name, content: r.content, ttl: r.ttl || TTL_STANDARD, proxied: Boolean(r.proxied), ...(r.priority != null ? { priority: r.priority } : {}) }),
    });
    neu++;
  }
  const fremd = da.filter((r) => !soll.records.some((s) => schluessel(s.type, fqdn(s.name, soll.zone), s.content, s.priority) === schluessel(r.type, r.name, r.content, r.priority)));
  console.log(`Zone ${soll.zone}: Status ${z.status}, ${neu} Einträge neu angelegt, ${da.length} lagen schon da`);
  if (fremd.length) console.log('🟡 In der Zone, aber nicht in der Soll-Liste:', fremd.map((r) => `${r.type} ${r.name} ${r.content}`));
  console.log('Nameserver für united-domains:', (z.name_servers || []).join(' und '));
}

async function main() {
  const soll = JSON.parse(readFileSync(SOLL_DATEI, 'utf8'));
  const arg = process.argv.slice(2);
  if (arg[0] === '--anlegen') return anlegen(soll);
  if (arg[0] === '--pruefen' && arg.length > 1) {
    let rot = 0;
    for (const server of arg.slice(1)) {
      const fehler = vergleichen(erwartet(soll), (typ, name) => dig(server, typ, name));
      if (fehler.length) { rot++; console.log(`🔴 ${server}:\n  ${fehler.join('\n  ')}`); }
      else console.log(`🟢 ${server}: alle ${soll.records.length} Einträge wie die Soll-Liste`);
    }
    process.exit(rot ? 1 : 0);
  }
  console.log('Aufruf: --pruefen <server …> | --anlegen');
  process.exit(2);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error('🔴', e.message); process.exit(1); });
}

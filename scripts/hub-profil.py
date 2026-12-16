#!/usr/bin/env python3
"""hub-profil.py — Mini-Höhenprofil einer Tour-Zeile im Hub (/touren/, /en/hikes/) aus der Tourseite.

    python3 scripts/hub-profil.py <slug> [...]     baut/ersetzt das Profil in beiden Hubs
    python3 scripts/hub-profil.py --pruefen         Exit 1, wenn eine Tour mit route.json keins hat

WARUM
Die Hub-Zeilen wurden von Hand gebaut; bei der Hochalm (15.12.2026) fehlte das Profil, Sebi sah es
in Safari. Eine Quelle: data-punkte der Tourseite (dieselben Messwerte wie das große Profil).
Formel wie in den Bestandszeilen: x = km/gesamt*120, y = 3 + (1 - (h-min)/(max-min)) * 28.
"""
import re
import sys
from pathlib import Path

WURZEL = Path(__file__).resolve().parent.parent
HUBS = [WURZEL / "touren" / "index.html", WURZEL / "en" / "hikes" / "index.html"]
PROFIL = re.compile(r'<svg class="tk-row__profile".*?</svg>', re.S)


def punkte(slug):
    t = (WURZEL / "touren" / slug / "index.html").read_text(encoding="utf-8")
    m = re.search(r'data-punkte="([^"]+)"', t)
    if not m:
        raise SystemExit(f"🔴 {slug}: Tourseite ohne data-punkte — kein Profil ableitbar")
    return [tuple(map(float, p.split(","))) for p in m.group(1).split()]


def svg(pk):
    km = pk[-1][0]
    hs = [h for _, h in pk]
    mn, mx = min(hs), max(hs)
    xy = [(k / km * 120, 3 + (1 - (h - mn) / (mx - mn)) * 28) for k, h in pk]
    linie = " ".join(f"{'M' if i == 0 else 'L'}{x:.1f},{y:.1f}" for i, (x, y) in enumerate(xy))
    return ('<svg class="tk-row__profile" viewBox="0 0 120 34" preserveAspectRatio="none" aria-hidden="true">'
            f'<path class="pfill" d="{linie} L120,34 L0,34 Z"/><path class="pline" d="{linie}"/></svg>')


def zeile(html, slug):
    """→ (anfang, ende) der Hub-Zeile, deren data-name mit dem Slug beginnt."""
    m = re.search(r'<li class="tk-row[^"]*" data-name="' + re.escape(slug) + r'[ "]', html)
    if not m:
        return None
    return m.start(), html.index("</li>", m.start())


def einbauen(slug):
    neu = svg(punkte(slug))
    for hub in HUBS:
        t = hub.read_text(encoding="utf-8")
        z = zeile(t, slug)
        if not z:
            raise SystemExit(f"🔴 {hub.relative_to(WURZEL)}: keine Zeile für {slug}")
        a, e = z
        stueck = t[a:e]
        if PROFIL.search(stueck):
            stueck = PROFIL.sub(lambda _: neu, stueck, count=1)
        else:
            alt = '<span class="tk-row__chev">'
            if stueck.count(alt) != 1:
                raise SystemExit(f"🔴 {hub.relative_to(WURZEL)} {slug}: Anker tk-row__chev nicht eindeutig")
            stueck = stueck.replace(alt, neu + "\n          " + alt)
        hub.write_text(t[:a] + stueck + t[e:], encoding="utf-8")
        print(f"  ✓ {hub.relative_to(WURZEL)}: Profil {slug}")


def fehlende(html, slugs):
    """Slugs mit Zeile, aber ohne Profil; Slugs ohne Zeile zählen als 'nicht gemessen'."""
    ohne, keine_zeile = [], []
    for s in slugs:
        z = zeile(html, s)
        if not z:
            keine_zeile.append(s)
        elif not PROFIL.search(html[z[0]:z[1]]):
            ohne.append(s)
    return ohne, keine_zeile


def pruefen():
    slugs = sorted(p.parent.name for p in (WURZEL / "touren").glob("*/route.json"))
    rot = 0
    for hub in HUBS:
        ohne, keine = fehlende(hub.read_text(encoding="utf-8"), slugs)
        for s in ohne:
            print(f"🔴 {hub.relative_to(WURZEL)}: Zeile {s} ohne Mini-Profil — scripts/hub-profil.py {s}")
        for s in keine:
            print(f"🔴 {hub.relative_to(WURZEL)}: {s} hat route.json, aber keine Hub-Zeile (nicht gemessen)")
        rot += len(ohne) + len(keine)
    if not slugs:
        print("🔴 hub-profil: keine Tour mit route.json gefunden (nicht gemessen)")
        return 1
    if not rot:
        print(f"🟢 hub-profil: {len(slugs)} Touren mit Spur, jede Hub-Zeile DE/EN hat ihr Profil")
    return 1 if rot else 0


def selbsttest():
    mit = ('<li class="tk-row rv" data-name="aa x"><span class="tk-row__side">'
           + svg([(0, 1000), (1, 1500), (2, 1000)]) + '<span class="tk-row__chev">x</span></span></li>')
    ohne = '<li class="tk-row rv" data-name="bb x"><span class="tk-row__side"><span class="tk-row__chev">x</span></span></li>'
    faelle = [("Zeile mit Profil", mit, ["aa"], ([], [])),
              ("Zeile ohne Profil", ohne, ["bb"], (["bb"], [])),
              ("Tour ohne Zeile", mit, ["cc"], ([], ["cc"])),
              ("Präfix trifft nicht fremd", mit + ohne, ["a"], ([], ["a"]))]
    rot = 0
    for name, html, slugs, soll in faelle:
        ist = fehlende(html, slugs)
        ok = ist == soll
        rot += not ok
        print(f"{'🟢' if ok else '🔴'} {name}: {ist} (soll {soll})")
    return 1 if rot else 0


if __name__ == "__main__":
    a = sys.argv[1:]
    if "--selbsttest" in a:
        sys.exit(selbsttest())
    if "--pruefen" in a or not a:
        sys.exit(pruefen())
    for s in a:
        einbauen(s)

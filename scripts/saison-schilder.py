#!/usr/bin/env python3
"""Nimmt Saison-Schilder am Wegweiser (links/index.html) und an der Gabelung der Startseite
(index.html, en/index.html) nach ihrem letzten Tag von selbst ab.

Sebi 16.11.2026: das Wichteln soll sich „anfang dezember“ selbst archivieren. Ein Schild mit
`data-bis="JJJJ-MM-TT"` am <li> hängt bis einschließlich dieses Tages; danach nimmt der tägliche
Lauf (.github/workflows/saison-schilder.yml) die Zeile heraus und zählt die Reihenfolge (--i) neu.
Zurück geht es per Commit: die Zeile wieder einsetzen, neues Datum.
`data-bis="radar"` (Sebi 23.12.2026, „Im November wieder da“): das Datum kommt aus der Quelle, dem letzten
Markttag laut weihnachtsmarkt/daten/stand.json › saison_ende. Fehlt es dort, bleibt das Schild und der Lauf
endet rot (nicht gemessen).

    python3 scripts/saison-schilder.py                 # abnehmen, was abgelaufen ist
    python3 scripts/saison-schilder.py --heute=2026-12-07
    python3 scripts/saison-schilder.py --selbsttest    # abgelaufen geht, gültig bleibt, Zählung stimmt
"""
import json
import re
import sys
from datetime import date
from pathlib import Path

WURZEL = Path(__file__).resolve().parents[1]
SEITEN = ('links/index.html', 'index.html', 'en/index.html')
ZEILE = re.compile(r'^[ \t]*<li\b[^>]*\bdata-bis="(\d{4}-\d{2}-\d{2}|radar)"[^>]*>.*?</li>[ \t]*\n', re.M | re.S)
# Gabelung der Startseite: ein Schild je Zeile, das Datum steht am Link selbst.
GABEL = re.compile(r'^[ \t]*<a\b[^>]*\bclass="gab-schild[^"]*"[^>]*\bdata-bis="(\d{4}-\d{2}-\d{2}|radar)"[^>]*>([^<]*)</a>[ \t]*\n', re.M)
STAND = WURZEL / 'weihnachtsmarkt/daten/stand.json'
ZAEHLER = re.compile(r'(<li\b[^>]*style="--i:)\d+(")')


def radar_ende_lesen(datei=STAND):
    """Letzter Markttag laut Quelle oder None, wenn die Datei oder das Feld fehlt."""
    try:
        wert = json.loads(datei.read_text(encoding='utf-8')).get('saison_ende')
    except (OSError, ValueError):
        return None
    return date.fromisoformat(wert) if wert else None


def abnehmen(html, heute, radar_ende=None):
    """Gibt (neues HTML, Liste der abgenommenen Ziele) zurück. Unveränderlich: html bleibt, wie es ist.
    ValueError, wenn ein Schild data-bis="radar" trägt und die Quelle kein Datum hat (nicht gemessen)."""
    weg = []

    def bis(wert):
        if wert != 'radar':
            return date.fromisoformat(wert)
        if radar_ende is None:
            raise ValueError('data-bis="radar", aber stand.json nennt kein saison_ende')
        return radar_ende

    def pruefe(m):
        if bis(m.group(1)) >= heute:
            return m.group(0)
        ziel = re.search(r'schild__ziel">([^<]*)<', m.group(0))
        weg.append(f'{ziel.group(1) if ziel else "?"} (bis {bis(m.group(1))})')
        return ''

    def pruefe_gabel(m):
        if bis(m.group(1)) >= heute:
            return m.group(0)
        weg.append(f'{m.group(2).strip()} (bis {bis(m.group(1))})')
        return ''

    neu = GABEL.sub(pruefe_gabel, ZEILE.sub(pruefe, html))
    if not weg:
        return html, weg
    nummer = iter(range(1, 10_000))
    return ZAEHLER.sub(lambda m: f'{m.group(1)}{next(nummer)}{m.group(2)}', neu), weg


def selbsttest():
    probe = ('<ul>\n'
             '  <li class="start" style="--i:1">\n    <a class="schild" href="/a"><span class="schild__ziel">Start</span></a>\n  </li>\n'
             '  <li style="--i:2" data-bis="2026-12-06"><a class="schild" href="/w"><span class="schild__ziel">Wichteln</span></a></li>\n'
             '  <li style="--i:3" data-bis="2027-01-06"><a class="schild" href="/r"><span class="schild__ziel">Radar</span></a></li>\n'
             '  <li style="--i:4"><a class="schild" href="/k"><span class="schild__ziel">Kooperation</span></a></li>\n'
             '</ul>\n')
    faelle = [
        ('letzter Tag: alles hängt', date(2026, 12, 6), [], ['Wichteln', 'Radar'], 4),
        ('Tag danach: Wichteln ab, Radar bleibt', date(2026, 12, 7), ['Wichteln (bis 2026-12-06)'], ['Radar'], 3),
        ('nach der Saison: beide ab', date(2027, 1, 7), ['Wichteln (bis 2026-12-06)', 'Radar (bis 2027-01-06)'], [], 2),
    ]
    rot = 0
    for name, heute, soll_weg, soll_da, soll_zahl in faelle:
        neu, weg = abnehmen(probe, heute)
        zaehler = [int(z) for z in re.findall(r'--i:(\d+)', neu)]
        gut = (weg == soll_weg and all(f'>{s}<' in neu for s in soll_da) and zaehler == list(range(1, soll_zahl + 1))
               and '>Start<' in neu and '>Kooperation<' in neu)
        print(('GRÜN ' if gut else 'ROT  ') + name + ('' if gut else f' → ab {weg}, Zählung {zaehler}'))
        rot += not gut
    gabel = ('<nav class="gabelung">\n'
             '        <a class="gab-schild gab-schild--gelb" href="/newsletter">Newsletter</a>\n'
             '        <a class="gab-schild gab-schild--dunkel" href="/weihnachtsmarkt/" data-bis="2027-01-06">Weihnachtsmärkte &#183; Radar</a>\n'
             '</nav>\n')
    for name, heute, soll_da in [('Gabelung, letzter Tag: Schild hängt', date(2027, 1, 6), True),
                                 ('Gabelung, Tag danach: Schild ab, Rest bleibt', date(2027, 1, 7), False)]:
        neu, weg = abnehmen(gabel, heute)
        gut = (('/weihnachtsmarkt/' in neu) == soll_da and '>Newsletter<' in neu and bool(weg) != soll_da
               and neu.count('\n') == gabel.count('\n') - (0 if soll_da else 1))
        print(('GRÜN ' if gut else 'ROT  ') + name + ('' if gut else f' → ab {weg}'))
        rot += not gut
    # data-bis="radar": das Datum kommt aus der Quelle (stand.json › saison_ende), nicht von Hand
    radar = gabel.replace('data-bis="2027-01-06"', 'data-bis="radar"')
    for name, heute, soll_da in [('Radar-Schild, letzter Markttag laut Quelle: hängt', date(2027, 1, 10), True),
                                 ('Radar-Schild, Tag danach: ab', date(2027, 1, 11), False)]:
        neu, weg = abnehmen(radar, heute, radar_ende=date(2027, 1, 10))
        gut = ('/weihnachtsmarkt/' in neu) == soll_da and '>Newsletter<' in neu and bool(weg) != soll_da
        print(('GRÜN ' if gut else 'ROT  ') + name + ('' if gut else f' → ab {weg}'))
        rot += not gut
    try:
        abnehmen(radar, date(2027, 1, 11), radar_ende=None)
        print('ROT  Radar-Schild ohne Datum in der Quelle: still behalten statt „nicht gemessen“')
        rot += 1
    except ValueError as e:
        print(f'GRÜN Radar-Schild ohne Datum in der Quelle: nicht gemessen ({e})')
    return 1 if rot else 0


def main():
    if '--selbsttest' in sys.argv:
        return selbsttest()
    heute = next((date.fromisoformat(a.split('=', 1)[1]) for a in sys.argv[1:] if a.startswith('--heute=')), date.today())
    alle, radar_ende = [], radar_ende_lesen()
    for name in SEITEN:
        seite = WURZEL / name
        try:
            neu, weg = abnehmen(seite.read_text(encoding='utf-8'), heute, radar_ende)
        except ValueError as e:
            print(f'ROT  {name}: nicht gemessen, {e}')
            return 1
        if weg:
            seite.write_text(neu, encoding='utf-8')
            alle += [f'{name}: {w}' for w in weg]
    print('Saison-Schilder abgenommen: ' + ', '.join(alle) if alle else f'Saison-Schilder: nichts abgelaufen am {heute}')
    return 0


if __name__ == '__main__':
    sys.exit(main())

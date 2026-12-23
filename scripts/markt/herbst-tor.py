#!/usr/bin/env python3
"""Herbst-Schritt des Weihnachtsmarkt-Radars: ist er vor der Saison getan?

Nach der Saison stellt sich die Seite von selbst auf „Im November wieder da“ und verspricht eine Mail, sobald die
neuen Termine drin sind (cc 23.12.2026). Zurück kommt der Radar aber nicht von selbst. Ab 15.10. meldet dieses Tor
gelb, ab 01.11. rot (bis 31.12.), solange eines fehlt:
  1. neue Saison in den Daten: weihnachtsmarkt/daten/stand.json › saison_ende liegt nicht in der Vergangenheit,
  2. Wegweiser zurück: Startseite DE, EN und Linkseite tragen wieder ein Radar-Schild mit data-bis,
  3. die Mail „Der Radar ist wieder da“ ist in scripts/markt/herbst.json für das Jahr vermerkt (datum + beleg, oder
     entfaellt + grund). Den Versand selbst gibt nur Sebi frei; das Tor fragt nur, ob er vermerkt ist.

    python3 scripts/markt/herbst-tor.py                  # Exit 0 grün, 2 gelb (🟡), 1 rot
    python3 scripts/markt/herbst-tor.py --heute=2027-11-01
    python3 scripts/markt/herbst-tor.py --selbsttest     # Fixtures an beiden Schwellen
"""
import json
import re
import sys
from datetime import date
from pathlib import Path

WURZEL = Path(__file__).resolve().parents[2]
STAND = WURZEL / 'weihnachtsmarkt/daten/stand.json'
HERBST = WURZEL / 'scripts/markt/herbst.json'
SCHILD_SEITEN = {'index.html': '/weihnachtsmarkt/', 'en/index.html': '/en/christmas-markets/',
                 'links/index.html': '/weihnachtsmarkt/'}
GELB_AB, ROT_AB = (10, 15), (11, 1)


def hat_schild(html, ziel):
    """Ein Schild auf das Radar, das sich von selbst abnimmt (data-bis an derselben Zeile)."""
    return any(f'href="{ziel}"' in z and 'data-bis="' in z for z in html.splitlines())


def befund(heute, saison_ende, schilder_fehlen, mail):
    """(stufe, gruende). stufe: gruen | gelb | rot. Reine Funktion, liest nichts."""
    if (heute.month, heute.day) < GELB_AB:
        return 'gruen', []
    gruende = []
    if saison_ende is None:
        gruende.append('nicht gemessen: stand.json nennt kein saison_ende')
    elif saison_ende < heute:
        gruende.append(f'keine neue Saison in den Daten (saison_ende {saison_ende} liegt zurück)')
    if schilder_fehlen:
        gruende.append('Wegweiser fehlt auf ' + ', '.join(schilder_fehlen))
    if not mail or not (mail.get('datum') and mail.get('beleg') or mail.get('entfaellt')):
        gruende.append(f'„wieder da“-Mail {heute.year} nicht vermerkt (scripts/markt/herbst.json, Versand nur mit Sebis Ja)')
    if not gruende:
        return 'gruen', []
    return ('rot' if (heute.month, heute.day) >= ROT_AB else 'gelb'), gruende


def messen(heute, wurzel=WURZEL):
    try:
        wert = json.loads((wurzel / STAND.relative_to(WURZEL)).read_text(encoding='utf-8')).get('saison_ende')
        ende = date.fromisoformat(wert) if wert else None
    except (OSError, ValueError):
        ende = None
    fehlen = []
    for seite, ziel in SCHILD_SEITEN.items():
        try:
            html = (wurzel / seite).read_text(encoding='utf-8')
        except OSError:
            html = ''
        if not hat_schild(html, ziel):
            fehlen.append(seite)
    try:
        mails = json.loads((wurzel / HERBST.relative_to(WURZEL)).read_text(encoding='utf-8')).get('wieder_da_mail', {})
    except (OSError, ValueError):
        mails = {}
    return befund(heute, ende, fehlen, mails.get(str(heute.year)))


def selbsttest():
    d = date.fromisoformat
    ok_mail = {'datum': '2027-10-28', 'beleg': 'Brevo Kampagne 12'}
    faelle = [  # (name, heute, saison_ende, schilder_fehlen, mail, erwartet, grund_enthaelt)
        ('vor 15.10. still', d('2027-10-14'), d('2027-01-10'), ['index.html'], None, 'gruen', ''),
        ('15.10. nichts getan: gelb', d('2027-10-15'), d('2027-01-10'), ['index.html'], None, 'gelb', 'keine neue Saison'),
        ('31.10. noch gelb', d('2027-10-31'), d('2027-01-10'), [], ok_mail, 'gelb', 'keine neue Saison'),
        ('01.11. nichts getan: rot', d('2027-11-01'), d('2027-01-10'), ['index.html'], None, 'rot', 'Wegweiser fehlt'),
        ('01.11. alles getan: grün', d('2027-11-01'), d('2028-01-09'), [], ok_mail, 'gruen', ''),
        ('01.11. Mail fehlt: rot', d('2027-11-01'), d('2028-01-09'), [], None, 'rot', 'Mail 2027 nicht vermerkt'),
        ('Mail ohne Beleg: rot', d('2027-11-01'), d('2028-01-09'), [], {'datum': '2027-10-28'}, 'rot', 'nicht vermerkt'),
        ('entfällt mit Grund: grün', d('2027-11-01'), d('2028-01-09'), [], {'entfaellt': 'x'}, 'gruen', ''),
        ('ohne saison_ende: rot', d('2027-11-01'), None, [], ok_mail, 'rot', 'nicht gemessen'),
        ('31.12. rot', d('2027-12-31'), d('2027-01-10'), [], ok_mail, 'rot', 'keine neue Saison'),
        ('01.01. still (Saison läuft)', d('2028-01-01'), d('2027-01-10'), [], None, 'gruen', ''),
    ]
    rot = 0
    for name, heute, ende, fehlen, mail, soll, grund in faelle:
        stufe, gruende = befund(heute, ende, fehlen, mail)
        passt = stufe == soll and grund in ' '.join(gruende)
        rot |= not passt
        print(('GRÜN ' if passt else 'ROT  ') + f'{name}: {stufe} {gruende}')
    html_ja = '<a class="gab-schild" href="/weihnachtsmarkt/" data-bis="radar">x</a>'
    html_nein = '<a class="gab-schild" href="/weihnachtsmarkt/">x</a>'
    for name, html, soll in (('Schild mit data-bis', html_ja, True), ('Link ohne data-bis', html_nein, False)):
        passt = hat_schild(html, '/weihnachtsmarkt/') is soll
        rot |= not passt
        print(('GRÜN ' if passt else 'ROT  ') + name)
    return 1 if rot else 0


def main(argv):
    if '--selbsttest' in argv:
        return selbsttest()
    heute = date.today()
    for a in argv:
        if a.startswith('--heute='):
            heute = date.fromisoformat(a.split('=', 1)[1])
    stufe, gruende = messen(heute)
    if stufe == 'gruen':
        print(f'grün: Radar-Herbst-Schritt {heute} in Ordnung oder noch nicht dran')
        return 0
    zeichen = '🔴' if stufe == 'rot' else '🟡'
    for g in gruende:
        print(f'{zeichen} Radar-Herbst {heute}: {g}')
    return 1 if stufe == 'rot' else 2


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))

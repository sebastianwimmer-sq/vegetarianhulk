#!/usr/bin/env bash
# premium-check.sh — alle Tore der Site in einem Lauf.
#
#   ./scripts/premium-check.sh          # alles
#   ./scripts/premium-check.sh --schnell # ohne die Browser-Laeufe (~5 s statt ~5 min)
#
# Gedacht als der eine Befehl vor jedem Merge. Reihenfolge nach Laufzeit:
# die statischen Tore zuerst, damit ein Tippfehler nicht erst nach fuenf
# Minuten Browser-Arbeit auffaellt.
#
# Exit 1, sobald ein Tor rot ist. Was NICHT geprueft wird, steht am Ende —
# ein Tor, das Luecken verschweigt, wiegt in falscher Sicherheit.
set -u
cd "$(dirname "${BASH_SOURCE[0]}")/.."

# Nicht parallel zu einem anderen Pruefwerkzeug starten: jedes bringt seinen
# eigenen HTTP-Server und mehrere Browser mit. Ein a11y-Lauf neben einem
# laufenden tour-visual meldete einmal rot und danach dreimal gruen —
# Ressourcenkonkurrenz, kein Befund.
#
# SPERRDATEI statt `pgrep -f <skriptname>`. Die Namenssuche traf die eigene
# Prozesskette: enthielt schon der AUFRUFENDE Befehl einen der Namen (etwa beim
# Einbauen eines neuen Tors), meldete sie "laeuft bereits" und der voellig
# korrekte Lauf brach ab. Am 16.09.2026 dreimal passiert. Eine PID plus
# `kill -0` weiss dagegen genau, ob der Prozess lebt.
SPERRE="${TMPDIR:-/tmp}/vh-premium-check.pid"
if [ -f "$SPERRE" ] && kill -0 "$(cat "$SPERRE" 2>/dev/null)" 2>/dev/null; then
  echo "Es laeuft bereits ein Pruefwerkzeug (PID $(cat "$SPERRE")). Erst abwarten —"
  echo "sonst sind die Ergebnisse Rauschen."
  exit 2
fi
echo $$ > "$SPERRE"
trap 'rm -f "$SPERRE"' EXIT INT TERM

# Ein schwerer Lauf zur Zeit ueber alle Sitzungen und Repos (05.12.2026: Speichermangel, Claude Code beendete
# Hintergrundlaeufe in zwei Sitzungen): kit-build/schwer.sh stellt diesen Lauf in die gemeinsame Reihe und startet
# erst bei genug freiem Speicher. Die Sperre gehoert dieser Shell und faellt mit ihrem Ende frei.
SCHWER="$HOME/.s2s-wachen/kit-build/schwer.sh"; [ -x "$SCHWER" ] || SCHWER="$HOME/kit-build/schwer.sh"
if [ -x "$SCHWER" ]; then
  S2S_SCHWER_PID=$$ "$SCHWER" anstellen vh-premium-check "${1:-voll}" --klasse pruefen || exit $?
  trap 'rm -f "$SPERRE"; S2S_SCHWER_PID=$$ "$SCHWER" frei' EXIT INT TERM
else
  echo "⚠ schwer.sh nicht gefunden (kit-build nicht auf origin/main): schwerer Lauf NICHT angestellt" >&2
fi

SCHNELL=0
[ "${1:-}" = "--schnell" ] && SCHNELL=1
FEHLER=0
START=$(date +%s)
ZEITEN=""

titel() { printf "\n\033[1m── %s\033[0m\n" "$1"; }
lauf() {
  local name="$1"; shift
  printf "  %-38s " "$name"
  local ausgabe t0=$SECONDS
  if ausgabe=$("$@" 2>&1); then
    printf "\033[32mgrün\033[0m %ss\n" "$((SECONDS - t0))"
  else
    printf "\033[31mROT\033[0m %ss\n" "$((SECONDS - t0))"
    # Die Befunde stehen oft in den Zeilen UNTER der ✗-Kopfzeile (je Seite
    # eingerueckt) — nur die Kopfzeile zu zeigen, verschwieg WELCHE Seite.
    echo "$ausgabe" | grep -E -A6 "✗|FEHLER|🔴" | head -12 | sed 's/^/      /'
    FEHLER=$((FEHLER + 1))
  fi
  ZEITEN="$ZEITEN$((SECONDS - t0))s  $name"$'\n'
}

# Rueckweg zuerst. Sebi am 22.09.2026: "bitte davor aber immer sicherstellen
# ... dass wir falls es noetig waere auch ein backup haben". `--auto` legt nur
# an, wenn es fuer den aktuellen Live-Stand noch keinen Schnappschuss gibt —
# und es laeuft HIER, weil dieses Skript vor jeder Auslieferung laeuft. Eine
# Sicherung, an die man denken muss, ist genau der Fehler.
titel "Rueckweg"
bash scripts/sicherung.sh --auto "automatisch vor premium-check" || true

# Cache-Buster nachziehen, statt ihn anzumahnen. Am 22.09.2026 standen fuenf
# Tourseiten rot, weil v3.js von Hand geaendert wurde — ein mechanischer
# Schritt, der niemanden aufhalten sollte. kern.md: ein Nachlauf-Schritt, den
# man vergessen kann, gehoert ans Tor.
bash scripts/bump-asset-versions.sh >/dev/null 2>&1 || true

# Sitemap aus den Seiten ableiten. Bis 27.09.2026 von Hand gepflegt — vier von
# fuenf Tourseiten fehlten darin. Das Tor unten prueft die Deckung trotzdem,
# falls der Bau hier einmal still scheitert.
python3 scripts/sitemap-bauen.py >/dev/null 2>&1 || true

titel "Statisch (Sekunden)"
lauf "Design-Kodex: Radien"          python3 scripts/kodex-radien.py --pruefen
# 05.12.2026: hoehenmeter-check horchte im WLAN (jobradar-wache); Testserver nur auf 127.0.0.1, Pfad im Baum. Tor aus kit-build (origin/main).
lauf "Testserver nur lokal"           node "$HOME/.s2s-wachen/kit-build/server-lokal-check.mjs" scripts
# Neue Seite nur nach Sebis Abnahme (10.12.2026: Vision Board ging fast ohne seine Abnahme live). Register kit-build/abnahmen.json.
lauf "Abnahme neuer Seiten"          python3 "$HOME/.s2s-wachen/kit-build/abnahme-tor.py" seiten "$PWD" --bereich vh
lauf "Schild-Material"               python3 scripts/schild-check.py
lauf "Erklaer-Fussnoten"             python3 scripts/text-check.py
lauf "Text (Fixtures)"               python3 scripts/text-check.py --selbsttest
lauf "Quellen (Fixtures)"            python3 scripts/quellen-einbauen.py --selbsttest
lauf "Schild (Fixtures)"             python3 scripts/schild-check.py --selbsttest
lauf "Saison-Schilder (Fixtures)"    python3 scripts/saison-schilder.py --selbsttest
lauf "Radar-Herbst (Fixtures)"        python3 scripts/markt/herbst-tor.py --selbsttest
# Radar-Herbst-Schritt (cc 23.12.2026): ab 15.10. gelb (Hinweis, haelt nichts auf), ab 01.11. rot, bis neue Termine in
# den Daten, Wegweiser zurueck und die "wieder da"-Mail in scripts/markt/herbst.json vermerkt sind.
HERBST_RC=0; HERBST=$(python3 scripts/markt/herbst-tor.py 2>&1) || HERBST_RC=$?
if [ "$HERBST_RC" -eq 2 ]; then
  printf "  %-38s \033[33mgelb\033[0m\n" "Radar-Herbst-Schritt"; echo "$HERBST" | sed 's/^/      /'
else
  lauf "Radar-Herbst-Schritt"           python3 scripts/markt/herbst-tor.py
fi
lauf "DNS-Abgleich (Fixtures)"     node --test scripts/dns-zone.test.mjs
lauf "Kanal + Partner-Schalter (Fixtures)" node scripts/kanal.mjs --selbsttest
lauf "Datenschutz-Entwurf passt noch"  node scripts/datenschutz-kanal.mjs --selbsttest
lauf "Kanal + Partner-Schalter"       node scripts/kanal.mjs --pruefen
lauf "PEAKING getrennt (Fixtures)" node scripts/peaking-check.mjs --selbsttest
lauf "Kein PEAKING in VH-Ausgaben"   node scripts/peaking-check.mjs
lauf "Formular-Rückfall (DNS)"        node scripts/formular-rueckfall-test.mjs
lauf "DNS = Soll-Liste (1.1.1.1)"    node scripts/dns-zone.mjs --pruefen 1.1.1.1
lauf "Fremde Hosts & Ordner"         python3 scripts/fremdhosts-check.py
lauf "Inline-Handler gegen CSP"      python3 scripts/inline-handler-check.py
lauf "Inline-Handler (Fixtures)"      python3 scripts/inline-handler-check.py --selbsttest
lauf "Sitemap deckt alle Seiten"     python3 scripts/sitemap-bauen.py --pruefen
lauf "Sitemap (Fixtures)"            python3 scripts/sitemap-bauen.py --selbsttest
lauf "Sprachen DE/EN"               node scripts/sprachen-check.mjs
lauf "Keine Platzhalter-Werte"  python3 "$HOME/kit-build/platzhalter-check.py" .
lauf "Sprachen (Fixtures)"           node scripts/sprachen-check.mjs --selbsttest
lauf "Platzhalter (Fixtures)"   python3 "$HOME/kit-build/platzhalter-check.py" --selbsttest
lauf "EN-Flächen aus DE erzeugt"     node scripts/en-flaechen.mjs --pruefen
lauf "EN-Flächen (Fixtures)"        node scripts/en-flaechen.mjs --selbsttest
lauf "Newsletter DE/EN (Worker)"     node scripts/newsletter-sprachen-test.mjs
lauf "Brands-Zahlen frisch (<=45 T)" node scripts/ig-zahlen.mjs --pruefen
lauf "Brands-Zahlen (Fixtures)"      node scripts/ig-zahlen.mjs --selbsttest
lauf "Zahlen-Loop (Fixtures)"        python3 scripts/ig-zahlen-loop.py --selbsttest
lauf "Marken-Signale fuer die Suche" python3 scripts/seo-check.py
lauf "Marken-Signale (Fixtures)"      python3 scripts/seo-check.py --selbsttest
lauf "Produktliste & Affiliate-Tags" node scripts/produkte-sync.mjs --pruefen
lauf "Touren gegen die Spec"         node scripts/tour-check.mjs --alle
lauf "Hub-Zeilen mit Profil"        python3 scripts/hub-profil.py --pruefen
lauf "Tore selbst (Fixtures)"        ./scripts/tour-check-fixtures.sh
lauf "E-Mail-Vorlagen"               node scripts/mail-check.mjs --selbsttest
lauf "Sicherungs-Werkzeug"           ./scripts/sicherung.sh --selbsttest
lauf "Uebergaenge (Fixtures)"        node scripts/vt-check.mjs --selbsttest
lauf "Sichtbarkeit (Fixtures)"       node scripts/sichtbar-check.mjs --selbsttest
lauf "Sicherheit + Recht (Fixtures)" node scripts/sicherheits-loop.mjs --selbsttest
lauf "Radar: Termin-Leser + Daten-Tor" bash -c "cd scripts/markt && python3 -m unittest test_datum test_pruefen test_kuratiert test_bezirk test_bauen"
lauf "Radar: Daten"                  python3 scripts/markt/pruefen.py
# 17.11.2026: radar.css/js standen nie in bump-asset-versions.sh, die Seiten trugen ?v=0 – alter Stil im Zwischenspeicher
lauf "Radar: Versionsstempel"        bash -c '! grep -HoE "[a-z./-]+\?v=0\b" weihnachtsmarkt/index.html en/christmas-markets/index.html'
lauf "Radar: Rueckmeldung (Worker)"  node --test workers/vh-forms/radar.test.mjs
lauf "Strecke: wer schickt den Starter" node --test workers/vh-forms/strecke.test.mjs
lauf "Vision Board: Link-Speicher (Worker)" node --test workers/vh-board/worker.test.mjs
lauf "Formulare: Sicherheits-Kopfzeilen (Worker)" node --test workers/vh-forms/kopf.test.mjs
lauf "Motion-Loop (Fixtures)"        node "$HOME/kit-build/motion-loop/mess.mjs" --selbsttest

# Browser-Sperre nur um diesen Block (09.12.2026: ein leerer Halter von aussen hielt sie 33 min, gebraucht wurden ~8 min,
# eine Kundenlieferung wartete). Eine aufrufende Kette, die sie schon haelt, vererbt S2S_BROWSER_SPERRE (dann kein zweites Nehmen).
BS="$HOME/.s2s-wachen/kit-build/browser-sperre.py"; [ -f "$BS" ] || BS="$HOME/kit-build/browser-sperre.py"
sperre_frei() { [ -n "${BROWSER_GENOMMEN:-}" ] && python3 "$BS" frei --pid $$ >/dev/null 2>&1; BROWSER_GENOMMEN=""; }
trap 'sperre_frei; rm -f "$SPERRE"; [ -x "${SCHWER:-}" ] && S2S_SCHWER_PID=$$ "$SCHWER" frei' EXIT INT TERM
if [ "$SCHNELL" -eq 0 ]; then
  if [ ! -f "$BS" ]; then
    printf "  %-38s \033[31mROT\033[0m\n      ✗ browser-sperre.py nicht gefunden, Browser-Block nicht gelaufen\n" "Browser-Sperre"
    FEHLER=$((FEHLER + 1)); SCHNELL=2
  elif [ -z "${S2S_BROWSER_SPERRE:-}" ]; then
    if python3 "$BS" nehmen --pid $$ --name "premium-check (VH)" --klasse pruefen --warten 1800; then
      BROWSER_GENOMMEN=1; export S2S_BROWSER_SPERRE=$$
    else
      printf "  %-38s \033[31mROT\033[0m\n      ✗ Browser-Sperre nicht bekommen, Browser-Block nicht gelaufen\n" "Browser-Sperre"
      FEHLER=$((FEHLER + 1)); SCHNELL=2
    fi
  fi
fi

if [ "$SCHNELL" -eq 0 ]; then
  titel "Im Browser (Minuten)"
  lauf "Seitenwechsel-Kette"             node scripts/vt-check.mjs
  lauf "Seitenwechsel (Selbsttest)"     node scripts/uebergang-check.mjs --selbsttest
  lauf "Seitenwechsel: Richtung + Foto"  node scripts/uebergang-check.mjs
  lauf "Hoehenmeter (Selbsttest)"       node scripts/hoehenmeter-check.mjs --selbsttest
  lauf "Hoehenmeter-Leiste"             node scripts/hoehenmeter-check.mjs
  lauf "Nichts bleibt unsichtbar"        node scripts/sichtbar-check.mjs
  lauf "Radar im Browser (3 Geraete)"    node scripts/markt/radar-test.mjs
  # Bewegung gegen die Entscheidung (motion-loop/marken/vh.json) — misst DIESEN Baum, mit dem Tor aus frischem
  # origin/main (05.12.2026: ~/kit-build lag 287 Commits zurueck und hat fremde Aenderungen; ein Tor liest nie aus einem
  # festen Checkout). Fehlt das Archiv, findet node mess.mjs nicht und der Lauf ist rot, nie still gruen.
  MOTION_TOR=$(mktemp -d); git -C "$HOME/kit-build" fetch -q origin 2>/dev/null
  git -C "$HOME/kit-build" archive origin/main motion-loop | tar -x -C "$MOTION_TOR" && mkdir -p "$MOTION_TOR/motion-loop/stand"
  lauf "Bewegung gegen Entscheidung"    env MOTION_WURZEL="$PWD" node "$MOTION_TOR/motion-loop/mess.mjs" vh
  rm -rf "${MOTION_TOR:?}"
  lauf "Barrierefreiheit, alle v3-Seiten" node scripts/a11y-check.mjs
  lauf "Darstellung, 4 Engines"        node scripts/tour-visual.mjs --site
  lauf "Bildbeschnitt der Kacheln"     node scripts/foto-check.mjs
  lauf "Nav beim Scrollen"             node scripts/nav-check.mjs
  # Sicherheit + Recht je Seite (17.12.2026: lag in keiner Kette, ein Fehlalarm auf der Hochalm-Tour fiel niemandem auf)
  lauf "Sicherheit + Recht je Seite"    node scripts/sicherheits-loop.mjs
fi
sperre_frei   # sofort nach dem Browser-Block, nicht erst am Skriptende

DAUER=$(( $(date +%s) - START ))

titel "Ergebnis"
printf "  Langsamste Schritte:\n%s" "$(printf '%s' "$ZEITEN" | sort -rn | head -5 | sed 's/^/    /')"; echo
if [ "$FEHLER" -eq 0 ]; then
  printf "  \033[32mAlle Tore grün\033[0m (%s s)\n" "$DAUER"
else
  printf "  \033[31m%s Tor(e) rot\033[0m (%s s)\n" "$FEHLER" "$DAUER"
fi

cat <<'OFFEN'

  Nicht abgedeckt — bewusst, damit die Liste ehrlich bleibt:
  · Turnstile-Widget-Modus (kein API-Zugriff, Cloudflare-Dashboard)
  · Clickjacking-Schutz (frame-ancestors braucht einen HTTP-Header,
    den GitHub Pages nicht zulaesst)
  · CLS-Ausreisser auf /newsletter/, wenn v3.css (66 kB) langsam kommt:
    live liegt der Median bei 0,01–0,015 und WebKit bei 0, einzelne Laeufe
    gehen auf 0,109. Loesungsweg waere kritisches CSS fuer den ersten
    Viewport — zwei einfachere Versuche haben es verschlechtert (einer auf
    0,414), deshalb steht es offen statt halb gefixt.
  · Kontrast auf Fotos und stark gespreizten Verlaeufen: rechnerisch nicht
    bestimmbar, das a11y-Tor weist die Zahl der Faelle aus. Per Auge pruefen.
OFFEN
exit "$FEHLER"

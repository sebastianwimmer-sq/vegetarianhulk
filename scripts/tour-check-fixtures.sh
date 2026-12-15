#!/usr/bin/env bash
# tour-check-fixtures.sh — beweist, dass tour-check.mjs anschlaegt.
#
# Ein Tor, das man nie hat anschlagen sehen, ist keins. Dieses Skript baut
# je einen bekannten Fehler in eine Wegwerf-Kopie des Baums ein und verlangt,
# dass das Tor rot wird — und dass der unveraenderte Baum gruen bleibt.
# Nach JEDER Aenderung an tour-check.mjs laufen lassen.
set -u

WURZEL="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SLUG="${1:-kneifelspitze}"
FEHLGESCHLAGEN=0

pruefe() { # name, sed-ausdruck, zieldatei-relativ
  local name="$1" ausdruck="$2" ziel="$3"
  local tmp; tmp="$(mktemp -d)"
  cp -R "$WURZEL/touren" "$WURZEL/scripts" "$tmp/" 2>/dev/null
  local vorher; vorher="$(shasum "$tmp/$ziel" | cut -d" " -f1)"
  perl -0pi -e "$ausdruck" "$tmp/$ziel" 2>/dev/null
  # Greift das Muster nicht mehr, prueft dieses Fixture NICHTS — und meldete
  # das bisher als "NICHT ERKANNT", was wie ein Fehler im Tor aussah.
  # Am 07.09.2026 waren drei Muster auf die jeweils neueste Tour festgenagelt
  # und liefen nach dem naechsten Hub-Update ins Leere.
  if [ "$vorher" = "$(shasum "$tmp/$ziel" | cut -d" " -f1)" ]; then
    echo "  ✗ FIXTURE GREIFT NICHT (Muster trifft nichts): $name"
    FEHLGESCHLAGEN=1
    rm -rf "$tmp"
    return
  fi

  if node "$tmp/scripts/tour-check.mjs" "$SLUG" >/dev/null 2>&1; then
    echo "  ✗ NICHT ERKANNT: $name"
    FEHLGESCHLAGEN=1
  else
    echo "  ✓ erkannt: $name"
  fi
  rm -rf "$tmp"
}

echo "Negativtests (jeder MUSS rot werden):"
pruefe "canonical zeigt woandershin" \
  's{<link rel="canonical" href="[^"]*"}{<link rel="canonical" href="https://example.com/"}' \
  "touren/$SLUG/index.html"
pruefe "Hero-Bild fehlt auf der Platte" \
  's{gipfelkreuz-nacht\.jpg}{gibtsnicht.jpg}g' \
  "touren/$SLUG/index.html"
pruefe "width/height am Hero entfernt" \
  's{width="1125" height="1500"}{}' \
  "touren/$SLUG/index.html"
pruefe "data-hoehe weicht von der Gipfelhoehe ab" \
  's{data-hoehe="1188"}{data-hoehe="1569"}' \
  "touren/$SLUG/index.html"
pruefe "JSON-LD kaputt" \
  's{"\@type": "Article",}{"\@type" "Article",}' \
  "touren/$SLUG/index.html"
pruefe "Vorlagen-Rest: Link auf die falsche Tour" \
  's{/touren/kneifelspitze/gipfelkreuz-nacht\.jpg}{/touren/ristfeuchthorn/ausblick.jpg}' \
  "touren/$SLUG/index.html"
pruefe "Wegverlauf ganz entfernt" \
  's{<section class="tour-route.*?</section>}{}s' \
  "touren/$SLUG/index.html"
pruefe "Route ohne Koordinaten (nur der statische Pfad bleibt)" \
  's{data-route="[^"]*"}{}' \
  "touren/$SLUG/index.html"
pruefe "Quellenangabe vor dem Fuss fehlt" \
  's{tour-quellen__liste}{tour-quellen__nichts}g' \
  "touren/$SLUG/index.html"
pruefe "ODbL-Nennung auf die unzulaessige Kurzform gekuerzt" \
  's{Sentinel-2 cloudless}{© OpenStreetMap und Sentinel-2 cloudless}' \
  "touren/$SLUG/index.html"
pruefe "Linie fehlt — tour.js legt sie NICHT an" \
  's{tour-route__weg}{tour-route__nichts}g' \
  "touren/$SLUG/index.html"
pruefe "Liste nutzt data-hm statt data-thm" \
  's{data-thm="456"}{data-hm="456"}' \
  "touren/index.html"
pruefe "Filter-Chip fuer den Grad fehlt" \
  's{<button class="tk-chip" data-f="diff" data-v="1"[^>]*>Leicht</button>\s*}{}' \
  "touren/index.html"
pruefe "tkCount passt nicht zur Liste" \
  's{<b id="tkCount">\d+</b>}{<b id="tkCount">0</b>}' \
  "touren/index.html"
pruefe "Pinned zeigt auf die aeltere Tour" \
  's{(<a class="tk-pin[^"]*" href=")/touren/[a-z0-9-]+/}{$1/touren/ristfeuchthorn/}' \
  "touren/index.html"
pruefe "Tour fehlt in der JSON-LD ItemList" \
  "s|\\{\"\\@type\":\"ListItem\",\"position\":\\d+,[^}]*?/touren/$SLUG/\"\\},\\s*||" \
  "touren/index.html"
pruefe "Asset ohne Cache-Bust eingebunden" \
  's{/v3\.css\?v=[a-f0-9]{8}}{/v3.css}' \
  "touren/$SLUG/index.html"
pruefe "veralteter Cache-Bust-Hash" \
  's{/touren/tour\.css\?v=[a-f0-9]{8}}{/touren/tour.css?v=deadbeef}' \
  "touren/$SLUG/index.html"
pruefe "gemeinsames tour.css nicht eingebunden" \
  's{<link rel="stylesheet" href="/touren/tour\.css[^>]*>}{}' \
  "touren/$SLUG/index.html"
pruefe "gemeinsames tour.js nicht eingebunden" \
  's{<script src="/touren/tour\.js[^>]*></script>}{}' \
  "touren/$SLUG/index.html"
pruefe "Gipfelmarke widerspricht der H1-Hoehe" \
  's{(marke--gipfel[\s\S]{0,200}?Kneifelspitze · 1\.)188( m)}{${1}166${2}}' \
  "touren/$SLUG/index.html"
pruefe "Kodex Regel 4: eigener border-radius in der Seite" \
  's{(\.tour-hero \{ --hero-fokus)}{.tour-shot { border-radius: 18px; }\n  $1}' \
  "touren/$SLUG/index.html"
pruefe "Kodex Regel 1: eigene Flaeche in der Seite" \
  's{(\.tour-hero \{ --hero-fokus)}{.tour-arc { background: linear-gradient(122deg, #0A1526, #7C4A18); }\n  $1}' \
  "touren/$SLUG/index.html"
pruefe "Paritaet: Tour ohne Achsenbeschriftung" \
  's{<span class="tour-profil__achse"[^>]*></span>\n}{}' \
  "touren/$SLUG/index.html"
pruefe "Paritaet: Tour ohne Messpunkte" \
  's{ data-punkte="[^"]*"}{}' \
  "touren/$SLUG/index.html"
pruefe "Paritaet: Tour ohne Verlaufsfuellung" \
  's{<linearGradient id="tourVerlauf"}{<linearGradient id="anderer"}' \
  "touren/$SLUG/index.html"

echo
echo "Positivtest (MUSS gruen bleiben):"
if node "$WURZEL/scripts/tour-check.mjs" --alle >/dev/null 2>&1; then
  echo "  ✓ unveraenderter Baum ist gruen"
else
  echo "  ✗ unveraenderter Baum ist ROT — echter Befund oder Tor zu streng:"
  node "$WURZEL/scripts/tour-check.mjs" --alle 2>&1 | sed 's/^/      /'
  FEHLGESCHLAGEN=1
fi

echo
# Strecke oben = Zahl an der Karte (15.12.2026): Fixtures an der Schwelle 0,01 km
if ! node "$(dirname "$0")/tour-check.mjs" --selbsttest; then
  echo "✗ tour-check --selbsttest (Strecke) rot"
  FEHLGESCHLAGEN=1
fi

# Hub-Zeile jeder Tour mit Spur hat ihr Mini-Profil (15.12.2026, Hochalm fehlte)
if ! python3 "$(dirname "$0")/hub-profil.py" --selbsttest; then
  echo "✗ hub-profil.py --selbsttest rot"
  FEHLGESCHLAGEN=1
fi

if [ "$FEHLGESCHLAGEN" -eq 0 ]; then
  echo "Alle Fixtures bestanden."
else
  echo "FIXTURES FEHLGESCHLAGEN — dem Tor noch nicht glauben."
fi
exit "$FEHLGESCHLAGEN"

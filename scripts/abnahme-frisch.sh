#!/usr/bin/env bash
# Abnahme-Tor mit dem Stand von kit-build origin/main, ohne den Wachen-Baum umzustellen (28.12.2026).
# Der Baum ~/.s2s-wachen/kit-build wird nur von den Wachen-Jobs selbst umgestellt und kann Stunden hinter main liegen:
# ein Tor-Fix auf main griff hier deshalb nicht. Tor, Register und Übersichten kommen per git archive in einen
# Wegwerf-Ordner. Lässt sich das nicht holen, ist das „nicht gemessen“ und rot, nie grün.
#   bash scripts/abnahme-frisch.sh <website-wurzel>
set -u
KB="$HOME/.s2s-wachen/kit-build"; [ -d "$KB" ] || KB="$HOME/kit-build"
AT="$(mktemp -d)"; trap 'rm -rf "${AT:?}"' EXIT
git -C "$KB" fetch -q origin 2>/dev/null || echo "Hinweis: kit-build nicht abrufbar, Tor aus dem zuletzt geholten origin/main"
if ! git -C "$KB" archive origin/main abnahme-tor.py abnahmen.json abnahmen 2>/dev/null | tar -x -C "$AT" 2>/dev/null \
   || [ ! -s "$AT/abnahme-tor.py" ] || [ ! -s "$AT/abnahmen.json" ]; then
  echo "🔴 abnahme-tor: nicht gemessen (Tor oder Register aus kit-build origin/main nicht lesbar)"
  exit 1
fi
python3 "$AT/abnahme-tor.py" seiten "${1:?website-wurzel fehlt}" --bereich vh

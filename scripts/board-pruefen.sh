#!/usr/bin/env bash
# board-pruefen.sh — alle Tore des Vision Boards in einem Lauf (Worker, Browser). Exit 1 bei Rot.
#   ./scripts/board-pruefen.sh [--fotos <ordner>] [--alt <entwurfsordner>]
set -u
cd "$(dirname "${BASH_SOURCE[0]}")/.."
KB="$HOME/.s2s-wachen/kit-build"
"$KB/schwer.sh" anstellen board-pruefen "Vision Board Tore" --klasse pruefen --warten 10800 || exit $?
python3 "$KB/browser-sperre.py" nehmen --pid $$ --name board-pruefen --warten 3600 || exit $?
trap 'python3 "$KB/browser-sperre.py" frei --pid $$ >/dev/null 2>&1; "$KB/schwer.sh" frei >/dev/null 2>&1' EXIT INT TERM
FEHLER=0
echo "── Tor 2: Worker"
node --test workers/vh-board/ 2>&1 | grep -E "^(✔|✖)|^ℹ (pass|fail)" || true
node --test workers/vh-board/ >/dev/null 2>&1 || FEHLER=1
echo "── Tore 1, 3, 4, 5 + Tastatur, EN: Browser"
node scripts/board-check.mjs "$@" || FEHLER=1
[ $FEHLER = 0 ] && echo "🟢 board-pruefen grün" || echo "🔴 board-pruefen rot"
exit $FEHLER

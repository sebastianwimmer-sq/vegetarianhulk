#!/usr/bin/env bash
# Ein Schalter für Kanal und Partner (Sebi 18.12.2026): setzt KANAL in scripts/kanal.mjs und baut alles nach,
# was davon abhängt. Danach muss `git status` die ganze Änderung zeigen und premium-check grün sein.
#   ./scripts/kanal-umschalten.sh handle=workinghulk             Instagram-Verweise auf den Geschäftskanal
#   ./scripts/kanal-umschalten.sh partner=an                     Partner-Seiten, Codes, Brands zurück
#   ./scripts/kanal-umschalten.sh handle=vegetarianhulk partner=aus
set -euo pipefail
cd "$(dirname "$0")/.."
[ $# -ge 1 ] || { sed -n 2,6p "$0"; exit 2; }
node scripts/kanal.mjs --setzen "$@"
node scripts/en-flaechen.mjs >/dev/null
node scripts/sprachen-bauen.mjs >/dev/null
# Neutrale EN-Seiten entstehen aus demselben Baustein wie ihre DE-Schwester: Stempel setzen (Originale tragen ihren eigenen).
for p in en/partner-picks/index.html en/brands/index.html en/brand-inquiry/index.html; do
  grep -qE 'data-kanal-pausiert|data-welt="rot"' "$p" && node scripts/sprachen-stempel.mjs "/${p%index.html}" >/dev/null
done
python3 scripts/sitemap-bauen.py >/dev/null
bash scripts/bump-asset-versions.sh >/dev/null
node scripts/kanal.mjs --pruefen
node scripts/sprachen-check.mjs >/dev/null
node scripts/en-flaechen.mjs --pruefen >/dev/null
echo "✓ umgeschaltet; jetzt ./scripts/premium-check.sh, dann committen"

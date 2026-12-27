#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP_DIR="${TMPDIR:-/tmp}/slide-studio-assets"
mkdir -p "$TMP_DIR" "$ROOT/assets/fonts/sc"

# IBM Plex Sans SC 1.1.0 (Simplified Chinese), SIL OFL 1.1.
FONT_ZIP="$TMP_DIR/ibm-plex-sans-sc.zip"
wget 'https://github.com/IBM/plex/releases/download/%40ibm%2Fplex-sans-sc%401.1.0/ibm-plex-sans-sc.zip' -O "$FONT_ZIP"
unzip -j -o "$FONT_ZIP" \
  'ibm-plex-sans-sc/fonts/complete/otf/hinted/IBMPlexSansSC-Regular.otf' \
  'ibm-plex-sans-sc/fonts/complete/otf/hinted/IBMPlexSansSC-SemiBold.otf' \
  'ibm-plex-sans-sc/fonts/complete/otf/hinted/IBMPlexSansSC-Bold.otf' \
  -d "$ROOT/assets/fonts/sc"
unzip -p "$FONT_ZIP" ibm-plex-sans-sc/LICENSE.txt > "$ROOT/assets/fonts/sc/LICENSE.txt"
chmod 644 "$ROOT/assets/fonts/sc/"*.otf

printf 'Offline Chinese fonts are ready. Run npm ci and docker compose up --build next.\n'

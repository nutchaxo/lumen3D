#!/usr/bin/env bash
# Local only (never shipped, never CI). Opens the fiji lane's Bleach Correction and Temporal-Color Code dialogs in the REAL Fiji (a desktop
# session is needed: java.awt dialogs appear while it runs) and writes what they show to <out.json> (default: a temp file, printed).
# merge_fiji_dialogs.mjs then replaces the `probed` entries of tests/fixtures/ij-macro/fiji-macro-keys.json with these captures.
set -euo pipefail
FIJI="${FIJI:-D:/APT/3A/BIOIMAGING/Fiji}"
HERE="$(cd "$(dirname "$0")" && pwd)"
TMP="$(mktemp -d)"; if command -v cygpath >/dev/null 2>&1; then TMP="$(cygpath -m "$TMP")"; fi
OUT="${1:-$TMP/fiji-dialogs.json}"
JH="$(ls -d "$FIJI"/java/win64/*/ | head -1)"
CP="$FIJI/jars/*;$FIJI/plugins/*"
mkdir -p "$TMP/home"
"$JH/bin/javac" -nowarn -encoding UTF-8 -cp "$CP" -d "$TMP" "$HERE/../macro/DialogKeys.java" "$HERE/PfDlgFiji.java"
"$JH/bin/java" -Duser.home="$TMP/home" -Dplugins.dir="$FIJI" -Dij.dir="$FIJI" -Dfile.encoding=UTF-8 -cp "$TMP;$CP" PfDlgFiji "$OUT"
echo "$OUT"

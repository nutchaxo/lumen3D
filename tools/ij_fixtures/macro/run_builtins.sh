#!/usr/bin/env bash
# Regenerates tests/fixtures/ij-macro/builtins-golden.json and roi-golden.json: the macro built-ins of the finish phase (Color.*,
# Image.*, Property.*, getInfo keys, makePoint options, shift/alt combining, saveSettings, setLut, newImage variants, Stack / Table /
# Roi / RoiManager members, roiManager commands, ellipse / rotated / rounded rectangles, arrows, doWand) run through ImageJ 1.54p by
# BuiltinGolden.java (NOT headless: the ROI Manager of a batch-mode macro is a hidden AWT frame; every case calls setBatchMode(true)
# so no window shows). Local only (desktop session), never CI. Contract: DOCS/studio-advanced/macros/FINISH.md (package PA).
#   tools/ij_fixtures/macro/run_builtins.sh [builtins|roi|all] [path/to/ij-1.54p.jar]
set -euo pipefail
WHAT="${1:-all}"
FIJI="${FIJI:-D:/APT/3A/BIOIMAGING/Fiji}"
JAR="${2:-$FIJI/jars/ij-1.54p.jar}"
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$HERE/../../../tests/fixtures/ij-macro"
TMP="$(mktemp -d)"
if command -v cygpath >/dev/null 2>&1; then TMP="$(cygpath -m "$TMP")"; JAR="$(cygpath -m "$JAR")"; ROOT="$(cygpath -m "$ROOT")"; HERE="$(cygpath -m "$HERE")"; fi
trap 'rm -rf "$TMP"' EXIT
SEP=":"; case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) SEP=";";; esac
mkdir -p "$TMP/home" "$TMP/stub"
javac -nowarn -encoding UTF-8 -cp "$JAR" -d "$TMP" "$HERE/MacroProbe.java" "$HERE/BuiltinGolden.java"
javac -nowarn -encoding UTF-8 -d "$TMP/stub" "$HERE/stub/ij/gui/GenericDialog.java"
JOPTS=(-Duser.home="$TMP/home" -Dfile.encoding=UTF-8 -Duser.language=en -Duser.country=US -Duser.timezone=UTC -Dijm.only="${IJM_ONLY:-}" -Dmacro.stubdir="$TMP/stub")
# run from the Fiji folder: Roi.setGroup reads luts/glasbey.lut there (IJ.getDir("luts") = <user.dir>/luts)
run_one() { ( cd "$FIJI" && java "${JOPTS[@]}" -cp "$TMP$SEP$JAR" BuiltinGolden "$ROOT/$1" "$ROOT/$1-golden.json" ); }
case "$WHAT" in
  all) run_one builtins; run_one roi ;;
  builtins|roi) run_one "$WHAT" ;;
  *) echo "unknown: $WHAT" >&2; exit 2 ;;
esac

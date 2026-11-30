#!/usr/bin/env bash
# Regenerates the goldens of the graphics namespaces of ImageJ macros (package PB of the finish phase, FINISH.md §1):
#   tests/fixtures/ij-macro/overlay-golden.json   from the corpus tests/fixtures/ij-macro/overlay/<group>/*.ijm (Overlay.*, text, Flatten,
#                                                 Image › Overlay commands, newImage label)
#   tests/fixtures/ij-macro/plotfit-golden.json   from tests/fixtures/ij-macro/plotfit/<group>/*.ijm (Plot.*, Fit.*)
#   tests/fixtures/ij-macro/d2s-golden.json       IJ.d2s(n, places) of a fixed set of doubles
# run by OverlayGolden.java (NOT headless: overlays, plot windows and the ROI Manager of a batch-mode macro are AWT objects; every case
# calls setBatchMode(true) so no window shows). Local only (desktop session), never CI.
#   tools/ij_fixtures/macro/run_gfx.sh [overlay|plotfit|d2s|all] [path/to/ij-1.54p.jar]      IJM_ONLY=<substring> runs matching cases only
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
javac -nowarn -encoding UTF-8 -cp "$JAR" -d "$TMP" "$HERE/MacroProbe.java" "$HERE/OverlayGolden.java"
javac -nowarn -encoding UTF-8 -d "$TMP/stub" "$HERE/stub/ij/gui/GenericDialog.java"
JOPTS=(-Duser.home="$TMP/home" -Dfile.encoding=UTF-8 -Duser.language=en -Duser.country=US -Duser.timezone=UTC -Dijm.only="${IJM_ONLY:-}" -Dmacro.stubdir="$TMP/stub")
run_one() {
  case "$1" in
    d2s) java "${JOPTS[@]}" -cp "$TMP$SEP$JAR" OverlayGolden d2s "$ROOT/d2s-golden.json" ;;
    overlay|plotfit) java "${JOPTS[@]}" -cp "$TMP$SEP$JAR" OverlayGolden corpus "$ROOT/$1" "$ROOT/$1-golden.json" ;;
    *) echo "unknown: $1" >&2; exit 2 ;;
  esac
}
case "$WHAT" in
  all) for w in d2s overlay plotfit; do run_one "$w"; done ;;
  *) run_one "$WHAT" ;;
esac

#!/usr/bin/env bash
# Regenerates tests/fixtures/ij-pf/adjust with ImageJ 1.54p (Window/Level + Brightness/Contrast arithmetic, Color Balance, Color Threshold,
# LUT Editor). The first three are windows of the real jar: needs a desktop session. Local only, never CI.
# Usage: tools/ij_fixtures/pf/run_adjust.sh <path-to-ij-1.54p.jar> [ca] [balance] [ct] [lut]
set -euo pipefail
JAR="${1:?path to ij-1.54p.jar}"; shift || true
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$HERE/../../../tests/fixtures/ij-pf"
TMP="$(mktemp -d)"; if command -v cygpath >/dev/null 2>&1; then TMP="$(cygpath -m "$TMP")"; fi
trap 'rm -rf "$TMP"' EXIT
SEP=":"; case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) SEP=";";; esac
mkdir -p "$OUT" "$TMP/home"
javac -nowarn -encoding UTF-8 -cp "$JAR" -d "$TMP/out" "$HERE/../Fx.java" "$HERE/PfAdjustCA.java" "$HERE/PfAdjustCT.java" "$HERE/PfAdjustLut.java" "$HERE/PfAdjust.java"
# a clean user home: ImageJ reads IJ_Prefs from it, which would leak the operator's settings into the fixtures
java -Duser.home="$TMP/home" -cp "$TMP/out$SEP$JAR" PfAdjust "$OUT" "$@"

#!/usr/bin/env bash
# Regenerates tests/fixtures/ij-pf/fft with ImageJ 1.54p (FD Math, Custom Filter, Redisplay, complex FFT, circular selection and masks).
# A few of them open ImageWindows: needs a desktop session. Local only, never CI.
# Usage: tools/ij_fixtures/pf/run_fft.sh [path-to-ij-1.54p.jar]
set -euo pipefail
JAR="${1:-D:/APT/3A/BIOIMAGING/Fiji/jars/ij-1.54p.jar}"
JH="${IJ_JAVA_HOME:-D:/APT/3A/BIOIMAGING/Fiji/java/win64/zulu21.42.19-ca-jdk21.0.7-win_x64}"
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$HERE/../../../tests/fixtures/ij-pf"
TMP="$(mktemp -d)"; if command -v cygpath >/dev/null 2>&1; then TMP="$(cygpath -m "$TMP")"; fi
trap 'rm -rf "$TMP"' EXIT
SEP=":"; case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) SEP=";";; esac
# only the shared helpers (Fx = J + Fx, Gen) and this lane's driver: another lane's file may be mid-edit
"$JH/bin/javac" -nowarn -encoding UTF-8 -cp "$JAR" -d "$TMP" "$HERE/../Fx.java" "$HERE/../Gen.java" "$HERE"/PfFft*.java
rm -rf "$OUT/fft"
mkdir -p "$OUT" "$TMP/home"
"$JH/bin/java" -Duser.home="$TMP/home" -cp "$TMP$SEP$JAR" PfFftMain "$OUT"

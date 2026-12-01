#!/usr/bin/env bash
# Regenerates tests/fixtures/ij-pf/shade with ImageJ 1.54p (package PF, lane shade). Local only, never CI, never shipped.
# Usage: tools/ij_fixtures/pf/run_shade.sh [path/to/ij-1.54p.jar] [group ...]     group: shadows luts displayluts calbar label
# env: FIJI (default D:/APT/3A/BIOIMAGING/Fiji): its luts/ folder is read by the luts group. Needs a desktop session (java.awt).
set -euo pipefail
FIJI="${FIJI:-D:/APT/3A/BIOIMAGING/Fiji}"
if [ $# -gt 0 ] && [ "${1%.jar}" != "$1" ]; then JAR="$1"; shift; else JAR="$FIJI/jars/ij-1.54p.jar"; fi
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$HERE/../../../tests/fixtures/ij-pf"
TMP="$(mktemp -d)"
if command -v cygpath >/dev/null 2>&1; then TMP="$(cygpath -m "$TMP")"; JAR="$(cygpath -m "$JAR")"; HERE="$(cygpath -m "$HERE")"; OUT="$(cygpath -m "$OUT")"; fi
trap 'rm -rf "$TMP"' EXIT
SEP=":"; case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) SEP=";";; esac
JH="$(ls -d "$FIJI"/java/win64/*/ 2>/dev/null | head -1 || true)"
JAVA=java; JAVAC=javac
[ -n "$JH" ] && [ -x "$JH/bin/java" ] && { JAVA="$JH/bin/java"; JAVAC="$JH/bin/javac"; [ -x "$JAVAC" ] || JAVAC=javac; }
"$JAVAC" -nowarn -encoding UTF-8 -cp "$JAR" -d "$TMP" "$HERE/../Fx.java" "$HERE/../Gen.java" "$HERE"/PfShade*.java
mkdir -p "$OUT" "$TMP/home"
# clean user.home: IJ_Prefs would leak the operator's settings into the fixtures; root locale and UTC like the other drivers
"$JAVA" -Duser.home="$TMP/home" -Dfile.encoding=UTF-8 -Duser.language=en -Duser.country=US -Duser.timezone=UTC -cp "$TMP$SEP$JAR" PfShade "$OUT" "$FIJI/luts" "$@"

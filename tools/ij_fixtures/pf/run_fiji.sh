#!/usr/bin/env bash
# Local only (never shipped, never CI). Compiles the fiji lane's Java drivers against Fiji's own jars and runs one.
# Usage: run_fiji.sh <MainClass> [args...]      env: FIJI (default D:/APT/3A/BIOIMAGING/Fiji), FIJI_TMP (class dir)
set -euo pipefail
FIJI="${FIJI:-D:/APT/3A/BIOIMAGING/Fiji}"
HERE="$(cd "$(dirname "$0")" && pwd)"
TMP="${FIJI_TMP:-$(mktemp -d)}"; mkdir -p "$TMP"; if command -v cygpath >/dev/null 2>&1; then TMP="$(cygpath -m "$TMP")"; fi
JH="$(ls -d "$FIJI"/java/win64/*/ | head -1)"
JAVA="$JH/bin/java"; JAVAC="$JH/bin/javac"
[ -x "$JAVAC" ] || JAVAC=javac
CP="$FIJI/jars/*;$FIJI/plugins/*"
"$JAVAC" -nowarn -encoding UTF-8 -cp "$CP" -d "$TMP" "$HERE"/../Fx.java "$HERE"/PfFiji*.java
CLS="$1"; shift
mkdir -p "$TMP/home"
"$JAVA" -Duser.home="$TMP/home" -Dplugins.dir="$FIJI" -Dij.dir="$FIJI" -Dfile.encoding=UTF-8 -cp "$TMP;$CP" "$CLS" "$@"

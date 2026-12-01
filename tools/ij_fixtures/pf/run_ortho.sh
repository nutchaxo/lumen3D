#!/usr/bin/env bash
# Regenerates tests/fixtures/ij-pf/ortho with ImageJ 1.54p (Orthogonal Views opens ImageWindows: needs a desktop session). Local only, never CI.
# Usage: tools/ij_fixtures/pf/run_ortho.sh [macro]      (macro = only the Stack.*OrthoViews case)
set -euo pipefail
JAR="${IJ_JAR:-D:/APT/3A/BIOIMAGING/Fiji/jars/ij-1.54p.jar}"
JH="${IJ_JAVA_HOME:-D:/APT/3A/BIOIMAGING/Fiji/java/win64/zulu21.42.19-ca-jdk21.0.7-win_x64}"
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$HERE/../../../tests/fixtures/ij-pf/ortho"
TMP="$(mktemp -d)"; if command -v cygpath >/dev/null 2>&1; then TMP="$(cygpath -m "$TMP")"; fi
trap 'rm -rf "$TMP"' EXIT
SEP=":"; case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) SEP=";";; esac
"$JH/bin/javac" -nowarn -encoding UTF-8 -cp "$JAR" -d "$TMP" "$HERE"/../*.java "$HERE"/PfOrtho.java
mkdir -p "$OUT" "$TMP/home"
"$JH/bin/java" -Duser.home="$TMP/home" -cp "$TMP$SEP$JAR" PfOrtho "$OUT" "$@"

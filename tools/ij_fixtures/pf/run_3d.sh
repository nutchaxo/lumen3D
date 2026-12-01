#!/usr/bin/env bash
# Regenerates tests/fixtures/ij-pf/3d with ImageJ 1.54p (GUI-less ImageJ instance; needs a desktop session for java.awt dialogs). Local only, never CI.
# Usage: tools/ij_fixtures/pf/run_3d.sh <path-to-ij-1.54p.jar> [group ...]     group: gauss filters project
set -euo pipefail
JAR="${1:?path to ij-1.54p.jar}"; shift || true
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$HERE/../../../tests/fixtures/ij-pf"
TMP="$(mktemp -d)"; if command -v cygpath >/dev/null 2>&1; then TMP="$(cygpath -m "$TMP")"; fi
trap 'rm -rf "$TMP"' EXIT
SEP=":"; case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) SEP=";";; esac
javac -nowarn -encoding UTF-8 -cp "$JAR" -d "$TMP" "$HERE"/../*.java "$HERE"/Pf3d.java
mkdir -p "$OUT"
# clean preferences: ImageJ reads IJ_Prefs from the user home, which would leak the operator's settings into the fixtures
mkdir -p "$TMP/home"
java -Duser.home="$TMP/home" -cp "$TMP$SEP$JAR" Pf3d "$OUT" "$@"

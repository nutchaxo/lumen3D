#!/usr/bin/env bash
# Regenerates tests/fixtures/ij-macro/legacy-options-golden.json (run() option strings: legacy rewrites, conditional fields, aliases, the PC
# dialogs of DOCS/studio-advanced/macros/FINISH.md) from the cases in tests/fixtures/ij-macro/legacy-options/<group>/*.ijm, through
# ImageJ 1.54p (OptionsGolden.java + MacroProbe.java). NOT headless: a desktop session is needed (every case calls setBatchMode(true),
# no window shows). Local only, never CI.
#   tools/ij_fixtures/macro/run_options.sh [path/to/ij-1.54p.jar]      IJM_ONLY=<substring of a case id> runs only the matching cases
set -euo pipefail
FIJI="${FIJI:-D:/APT/3A/BIOIMAGING/Fiji}"
JAR="${1:-$FIJI/jars/ij-1.54p.jar}"
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$HERE/../../../tests/fixtures/ij-macro"
TMP="$(mktemp -d)"
if command -v cygpath >/dev/null 2>&1; then TMP="$(cygpath -m "$TMP")"; JAR="$(cygpath -m "$JAR")"; ROOT="$(cygpath -m "$ROOT")"; HERE="$(cygpath -m "$HERE")"; fi
trap 'rm -rf "$TMP"' EXIT
SEP=":"; case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) SEP=";";; esac
mkdir -p "$TMP/home"
javac -nowarn -encoding UTF-8 -cp "$JAR" -d "$TMP" "$HERE/MacroProbe.java" "$HERE/OptionsGolden.java"
JOPTS=(-Duser.home="$TMP/home" -Dfile.encoding=UTF-8 -Duser.language=en -Duser.country=US -Duser.timezone=UTC -Dijm.only="${IJM_ONLY:-}")
java "${JOPTS[@]}" -cp "$TMP$SEP$JAR" OptionsGolden "$ROOT/legacy-options" "$ROOT/legacy-options-golden.json"

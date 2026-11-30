#!/usr/bin/env bash
# Regenerates tests/fixtures/ij-macro/include-golden.json: the "#include" line of a macro file (Editor.doInclude 1.54p) through the real jar
# (IncludeGolden.java + MacroProbe.java, headless). Local only, never CI. Package PC of DOCS/studio-advanced/macros/FINISH.md.
#   tools/ij_fixtures/macro/run_include.sh [path/to/ij-1.54p.jar]
set -euo pipefail
FIJI="${FIJI:-D:/APT/3A/BIOIMAGING/Fiji}"
JAR="${1:-$FIJI/jars/ij-1.54p.jar}"
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$HERE/../../../tests/fixtures/ij-macro"
TMP="$(mktemp -d)"
if command -v cygpath >/dev/null 2>&1; then TMP="$(cygpath -m "$TMP")"; JAR="$(cygpath -m "$JAR")"; ROOT="$(cygpath -m "$ROOT")"; HERE="$(cygpath -m "$HERE")"; fi
trap 'rm -rf "$TMP"' EXIT
SEP=":"; case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) SEP=";";; esac
mkdir -p "$TMP/cls" "$TMP/files"
javac -nowarn -encoding UTF-8 -cp "$JAR" -d "$TMP/cls" "$HERE/MacroProbe.java" "$HERE/IncludeGolden.java"
java -Djava.awt.headless=true -Dfile.encoding=UTF-8 -Duser.language=en -Duser.country=US -cp "$TMP/cls$SEP$JAR" IncludeGolden "$ROOT/include-golden.json" "$TMP/files"

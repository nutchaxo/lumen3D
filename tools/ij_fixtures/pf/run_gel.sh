#!/usr/bin/env bash
# Regenerates tests/fixtures/ij-pf/gel (Analyze > Gels, Line Graph, Surface Plot, Plot XY Profile) with ImageJ 1.54p. Local only, never CI.
# Needs a desktop session (the gel plots are real image windows).
# Usage: tools/ij_fixtures/pf/run_gel.sh [path/to/ij-1.54p.jar] [group ...]     groups: gel line surface xy
set -euo pipefail
FIJI="${FIJI:-D:/APT/3A/BIOIMAGING/Fiji}"
JAR="${1:-$FIJI/jars/ij-1.54p.jar}"; shift || true
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="$HERE/../../../tests/fixtures/ij-pf"
TMP="$(mktemp -d)"; if command -v cygpath >/dev/null 2>&1; then TMP="$(cygpath -m "$TMP")"; JAR="$(cygpath -m "$JAR")"; OUT="$(cygpath -m "$OUT")"; HERE="$(cygpath -m "$HERE")"; fi
trap 'rm -rf "$TMP"' EXIT
SEP=":"; case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) SEP=";";; esac
JH="$(ls -d "$FIJI"/java/win64/*/ | head -1)"
JAVA="$JH/bin/java"; JAVAC="$JH/bin/javac"
mkdir -p "$OUT" "$TMP/home"
"$JAVAC" -nowarn -encoding UTF-8 -cp "$JAR" -d "$TMP" "$HERE/../Fx.java" "$HERE"/PfGel*.java "$HERE"/PfLine*.java "$HERE"/PfSurface*.java "$HERE"/PfXy*.java
# a clean user.home: ImageJ reads IJ_Prefs from it, which would leak the operator's settings into the fixtures
"$JAVA" -Duser.home="$TMP/home" -Dfile.encoding=UTF-8 -Duser.language=en -Duser.country=US -cp "$TMP$SEP$JAR" PfGelMain "$OUT" "$@"
# the goldens are stored deflated (the plots are mostly white): tests/js/test_ij_pf_gel.mjs reads <case>.json.gz
for f in "$OUT"/gel/*.json; do gzip -9 -n -f "$f"; done

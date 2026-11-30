#!/usr/bin/env bash
# Regenerates tests/fixtures/ij-macro/particles-golden.json (Analyze Particles on 16 / 32-bit, four, in_situ; getImageInfo(); Duplicate "use")
# from the real ij-1.54p.jar (DOCS/studio-advanced/macros/FINISH.md, package PE). Local only, never CI, never shipped.
#
#   tools/ij_fixtures/macro/run_page.sh [path/to/ij-1.54p.jar]
#
# GUI-less but NOT headless (IJ.run builds the menus: a desktop session), Fiji's JDK, a clean user.home and the root locale (d2s follows it). IJM_ONLY=<substring of a case id> runs only those cases.
set -euo pipefail
FIJI="${FIJI:-D:/APT/3A/BIOIMAGING/Fiji}"
JAR="${1:-$FIJI/jars/ij-1.54p.jar}"
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$HERE/../../../tests/fixtures/ij-macro"
TMP="$(mktemp -d)"
if command -v cygpath >/dev/null 2>&1; then TMP="$(cygpath -m "$TMP")"; JAR="$(cygpath -m "$JAR")"; ROOT="$(cygpath -m "$ROOT")"; HERE="$(cygpath -m "$HERE")"; fi
trap 'rm -rf "$TMP"' EXIT
SEP=":"; case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) SEP=";";; esac
JH="$(ls -d "$FIJI"/java/win64/*/ | head -1)"; JAVA="$JH/bin/java"; JAVAC="$JH/bin/javac"; [ -x "$JAVAC" ] || JAVAC=javac
mkdir -p "$TMP/home" "$TMP/ij"
"$JAVAC" -nowarn -encoding UTF-8 -cp "$JAR" -d "$TMP/ij" "$HERE/ParticlesGolden.java"
"$JAVA" -Duser.home="$TMP/home" -Dfile.encoding=UTF-8 -Duser.language=en -Duser.country=US -Duser.timezone=UTC -Dijm.only="${IJM_ONLY:-}" \
  -cp "$TMP/ij$SEP$JAR" ParticlesGolden "$ROOT"

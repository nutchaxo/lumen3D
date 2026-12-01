#!/usr/bin/env bash
# Regenerates tests/fixtures/ij-macro/bioformats-golden.json: the Bio-Formats Importer of Fiji 2.18 on the TIFF / OME-TIFF / LSM
# fixtures of tests/fixtures/ij-macro/formats/_bio/ (BioFormatsGolden.java, headless, Fiji's own jars and JDK). Local only, never CI.
#   tools/ij_fixtures/macro/run_bioformats.sh            (FIJI defaults to D:/APT/3A/BIOIMAGING/Fiji)
set -euo pipefail
FIJI="${FIJI:-D:/APT/3A/BIOIMAGING/Fiji}"
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$HERE/../../../tests/fixtures/ij-macro"
TMP="$(mktemp -d)"
if command -v cygpath >/dev/null 2>&1; then TMP="$(cygpath -m "$TMP")"; ROOT="$(cygpath -m "$ROOT")"; HERE="$(cygpath -m "$HERE")"; fi
trap 'rm -rf "$TMP"' EXIT
SEP=":"; case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) SEP=";";; esac
JH="$(ls -d "$FIJI"/java/win64/*/ | head -1)"
CP="$FIJI/jars/*$SEP$FIJI/plugins/*"
mkdir -p "$TMP/cls" "$TMP/home"
"$JH/bin/javac" -nowarn -encoding UTF-8 -cp "$CP" -d "$TMP/cls" "$HERE/BioFormatsGolden.java"
"$JH/bin/java" --add-opens=java.base/java.lang=ALL-UNNAMED -Duser.home="$TMP/home" -Dfile.encoding=UTF-8 -Duser.language=en -Duser.country=US \
  -Duser.timezone=UTC -Djava.awt.headless=true -Dplugins.dir="$FIJI" -Dij.dir="$FIJI" -Dscijava.log.level=warn \
  -cp "$TMP/cls$SEP$CP" BioFormatsGolden "$ROOT/formats" "$ROOT/bioformats-golden.json"

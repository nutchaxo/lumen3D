#!/usr/bin/env bash
# Local only (never shipped, never CI). Regenerates tests/fixtures/ij-pf/fiji/*.json from Fiji 2.18.0 (env FIJI, default D:/APT/3A/BIOIMAGING/Fiji).
# The Java side is PfFijiProbe (run_fiji.sh compiles it against Fiji's jars and runs it; the Node scripts feed it cases and read what it wrote).
# Fiji's plugins are GPL: they are only RUN here, never read.
#   skeletonize.json  Plugins > Skeleton > Skeletonize (2D/3D)     bleach.json  Image > Adjust > Bleach Correction
#   temporal.json     Image > Hyperstacks > Temporal-Color Code (the Fiji script, run through IJ.runMacroFile with macro options)
#   aniso.json        Plugins > Process > Anisotropic Diffusion 2D (IJ.run with an option string; the Log values with show_filter)
# The dialogs captured for tests/fixtures/ij-macro/fiji-macro-keys.json come from tools/ij_fixtures/macro/run_dialogkeys.sh fiji (names file).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
for g in skeleton bleach temporal aniso 3doc; do node "$HERE/pf_fiji_${g}_gen.mjs"; done

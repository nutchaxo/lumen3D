#!/bin/bash
cd "$(dirname "$0")"
export DEMO_PORT=8141 DEMO_DIR="$(pwd)/../../demo-adm"
node "$@"

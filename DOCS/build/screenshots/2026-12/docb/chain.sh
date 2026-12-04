#!/bin/bash
cd "$(dirname "$0")"
export DEMO_PORT=8143
for job in "a fr 2x" "a en 2x"; do
  set -- $job
  echo "=== $1 $2 $(date +%T)" >> chain.log
  node docb_$1.mjs $2 $3 >> chain.log 2>&1 || echo "FAILED $1 $2" >> chain.log
done
echo CHAIN_DONE >> chain.log

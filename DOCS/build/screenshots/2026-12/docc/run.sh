#!/bin/bash
# usage: run.sh <n> ; reads cmd/<n>.js (written by caller) and waits for output
d=$(dirname "$0")/cmd; n=$1
for i in $(seq 1 ${2:-100}); do [ -f $d/$n.out ] && { cat $d/$n.out; echo; exit; }; sleep 1; done; echo TIMEOUT

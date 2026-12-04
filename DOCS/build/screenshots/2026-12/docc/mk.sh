#!/bin/bash
d=$(dirname "$0"); n=$1; shift
t=$d/cmd.tmp.$n; cat $d/snippets/common.js > $t; for s in "$@"; do cat $d/snippets/$s >> $t; echo >> $t; done
mv $t $d/cmd/$n.js

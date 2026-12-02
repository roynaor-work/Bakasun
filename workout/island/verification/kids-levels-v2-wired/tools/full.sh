#!/bin/bash
# Full 20-seed runs on the tuned cells, off and on. Run from the worktree root.
export KIDS_V2_REPOSITORY=$PWD/   # set PLAYWRIGHT_MODULE and CHROMIUM_PATH as in engine-bots-v1/README.md
S=$(dirname "$0")
R=${OUT_DIR:-/tmp/kids-v2-wired-full}; mkdir -p $R
for spec in tennis:30 alpineRush:3 navalDuel:15 islandRacing:15,30; do
  g=${spec%%:*}; st=${spec#*:}
  for arm in off on; do
    flag=(); [ $arm = on ] && flag=(--kids-level-v2 1)
    out=$R/$arm-$g.json
    [ -f $out ] && continue
    node $S/wired-verify.mjs --fast-repeat --games $g --stages $st --jobs 3 "${flag[@]}" --journal $R/$arm-$g.jsonl --out $out > $R/$arm-$g.log 2>&1
    echo "$arm $g exit $? $(tail -1 $R/$arm-$g.log)" >> $R/progress.txt
  done
done
echo done >> $R/progress.txt

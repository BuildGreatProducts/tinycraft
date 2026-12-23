#!/bin/bash
# parallel screenshots: tools/shots.sh out1 "query1" out2 "query2" ...
export NODE_PATH=$(npm root -g)
while [ $# -gt 1 ]; do timeout 110 node tools/shot.cjs "$1" "$2" ${SW:-1280} ${SH:-800} 2>&1 | grep -iE "err|tris|warn.*shader" & shift 2; done; wait

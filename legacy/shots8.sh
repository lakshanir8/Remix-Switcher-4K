#!/bin/bash
node mock-obs.js >/tmp/mock.log 2>&1 & MP=$!; sleep 1
HH="document.querySelector('#launcher').classList.add('hide');"
run(){ W=$3 H=$4 SHOT=/tmp/shots/$1.png SHOT_DELAY=1800 SCRIPT="$HH$2" timeout 60 xvfb-run -a -s "-screen 0 $3x$4x24" node_modules/electron/dist/electron --no-sandbox --disable-gpu . >/dev/null 2>&1; }
run m720 "0" 1280 720



run m1080 "0" 1920 1080
run m600 "0" 1024 600
kill $MP

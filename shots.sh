#!/bin/bash
# usage: shots.sh  -> captures main + each window into /tmp/shots
mkdir -p /tmp/shots; node mock-obs.js > /tmp/mock.log 2>&1 & MP=$!; sleep 1
run(){ SHOT=/tmp/shots/$1.png SHOT_DELAY=1800 SCRIPT="$2" timeout 60 xvfb-run -a -s "-screen 0 1280x720x24" node_modules/electron/dist/electron --no-sandbox --disable-gpu . >/dev/null 2>&1; }
run main "document.querySelector('[data-sel=\"Input 1\"]').click();document.querySelector('#auto').click();0"
for k in playlist streaming recording logo ticker audio trans; do run $k "openDlg('$k');0"; done
kill $MP

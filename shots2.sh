#!/bin/bash
mkdir -p /tmp/shots
run(){ SHOT=/tmp/shots/$1.png SHOT_DELAY=1500 SCRIPT="$2" timeout 60 xvfb-run -a -s "-screen 0 1280x720x24" node_modules/electron/dist/electron --no-sandbox --disable-gpu . >/dev/null 2>&1; }
run launch-idle "0"
run launch-loading "document.querySelector('#lstart').click();new Promise(r=>setTimeout(r,500))"
run launch-error "document.querySelector('#lstart').click();new Promise(r=>setTimeout(r,4500))"
node mock-obs.js > /tmp/mock.log 2>&1 & MP=$!; sleep 1
run launch-ok-main "document.querySelector('#lstart').click();new Promise(r=>setTimeout(r,4500))"
kill $MP

#!/bin/bash
node mock-obs.js > /tmp/mock.log 2>&1 & MP=$!; sleep 1
for i in 0 1 2; do SHOT=/tmp/shots/theme$i.png SHOT_DELAY=1500 SCRIPT="document.querySelector('#launcher').classList.add('hide');setTheme($i);document.querySelector('[data-sel=\"Input 2\"]').click();0" timeout 60 xvfb-run -a -s "-screen 0 1280x720x24" node_modules/electron/dist/electron --no-sandbox --disable-gpu . >/dev/null 2>&1; done; kill $MP

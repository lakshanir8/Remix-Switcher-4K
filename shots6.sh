#!/bin/bash
run(){ SHOT=/tmp/shots/$1.png SHOT_DELAY=1500 SCRIPT="$2" timeout 60 xvfb-run -a -s "-screen 0 1280x720x24" node_modules/electron/dist/electron --no-sandbox --disable-gpu . >/dev/null 2>&1; }
rm -rf ~/.config/remix* ~/.config/Electron ~/.config/*witcher*; run f-idle "0"
run f-vert "document.querySelector('[data-v=\"0\"]').click();document.querySelector('[data-v=\"2\"]').click();document.querySelector('.rtile[data-i=\"0\"]').click();0"
node mock-obs.js > /tmp/mock.log 2>&1 & MP=$!; sleep 1
H="document.querySelector('#launcher').classList.add('hide');"
run f-main "document.querySelector('#lstart').click();new Promise(r=>setTimeout(r,4500))"
run f-ov "$H;['Audio','Logo','Clock','Ticker','Roll Text'].forEach(k=>document.querySelector('.tgb[data-ov=\"'+k+'\"]').click());['Audio','Logo','Clock'].forEach(k=>document.querySelector('.xb[data-x=\"'+k+'\"]').click());0"
kill $MP; grep SetVideoSettings /tmp/mock.log | head -2

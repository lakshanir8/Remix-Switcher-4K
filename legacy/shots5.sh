#!/bin/bash
H="document.querySelector('#launcher').classList.add('hide');"
run(){ SHOT=/tmp/shots/$1.png SHOT_DELAY=1500 SCRIPT="$H$2" timeout 60 xvfb-run -a -s "-screen 0 1280x720x24" node_modules/electron/dist/electron --no-sandbox --disable-gpu . >/dev/null 2>&1; }
run ov-before "0"
run ov-after "['Audio','Logo','Clock','Ticker','Roll Text'].forEach(k=>document.querySelector('.tgb[data-ov=\"'+k+'\"]').click());['Audio','Logo','Clock'].forEach(k=>document.querySelector('.xb[data-x=\"'+k+'\"]').click());0"

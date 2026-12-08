#!/bin/bash
node mock-obs.js >/tmp/mock.log 2>&1 & MP=$!; sleep 1
H="document.querySelector('#launcher').classList.add('hide');openDlg('ctl');"
run(){ SHOT=/tmp/shots/$1.png SHOT_DELAY=1800 SCRIPT="$H$2" timeout 60 xvfb-run -a -s "-screen 0 1280x720x24" node_modules/electron/dist/electron --no-sandbox --disable-gpu . >/dev/null 2>&1; }
run t-sw "document.querySelector('[data-trn=\"Swipe\"]').click();document.querySelector('#d-rec').click();document.querySelector('#d-stm').click();0"
run t-lay "document.querySelector('[data-tab=lay]').click();document.querySelector('[data-ovs=Logo]').click();document.querySelector('[data-ovs=Ticker]').click();0"
run t-aud "document.querySelector('[data-tab=aud]').click();0"
kill $MP; grep REQ /tmp/mock.log | tail -9 | cut -c1-120

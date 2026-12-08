#!/bin/bash
# Real screenshots: runs the mock OBS, then Electron under a virtual display.
cd "$(dirname "$0")"; mkdir -p /tmp/s
npx tsx mock/mock-obs.ts >/tmp/s/mock.log 2>&1 & MP=$!; sleep 2
run(){ W=$3 H=$4 SHOT=/tmp/s/$1.png SHOT_DELAY=${5:-1500} SCRIPT="$2" timeout 40 xvfb-run -a -s "-screen 0 $3x$4x24" $HOME/remix/node_modules/electron/dist/electron --no-sandbox --disable-gpu . >/dev/null 2>&1; }
GO="new Promise(r=>{document.querySelector('.lbtns .bev').click();setTimeout(()=>r(0),2600)})"
run launcher "0" 1280 720
run main720 "$GO" 1280 720
run main1080 "$GO" 1920 1080
run main600 "$GO" 1024 600
run dock720 "new Promise(r=>{document.querySelector('.lbtns .bev').click();setTimeout(()=>{document.querySelector('.dockbtn').click();r(0)},2600)})" 1280 720
kill $MP; grep -c REQ /tmp/s/mock.log

# Windows and OBS 33 release check

What this Linux build container cannot prove, written as a checklist for the show PC.
Each line states the action and what must be observed. If an observation does not match,
the engine is not ready to ship, whatever the local suite says.

## 0. Before anything
- [ ] Windows 11, OBS Studio 33.x, obs-websocket 5.x enabled in Tools > WebSocket Server Settings, a password set.
- [ ] Blackmagic Desktop Video installed, cards visible in Desktop Video Setup.
- [ ] Per-source recorder plugin (obs-source-record) installed if ISO is required.
- [ ] `node engine/src/index.js --obs-password <pw> --data-dir C:\remux` starts and prints `engine listening`.

## 1. Adoption, not restart
- [ ] Start OBS by hand, add two scenes and two sources, then start the engine.
- [ ] `GET /v1/state` shows `processes[].state = "adopted"` for obs, and `scenes[]` lists the OBS scenes.
- [ ] Kill the engine, leave OBS running, start the engine again: OBS must **not** restart (no black frame), and the state must come back identical.

## 2. Recording that survives a crash
- [ ] `POST /v1/commands {"commandId":"c1","type":"session.open","params":{"title":"check"}}`
- [ ] `recording.start`. Confirm OBS writes to `sessions/<id>/recordings/` and that AdvOut shows MKV and time-based splitting (the engine sets RecFormat2=mkv, RecSplitFile=true, RecSplitFileTime).
- [ ] Record three minutes, then kill OBS from Task Manager mid-record.
- [ ] Expected: engine journals `process.exited`, restarts OBS, re-arms nothing automatically, and `recording.segments[]` shows the closed segment. The MKV must open in an editor.
- [ ] `recording.stop` while running: each segment must be remuxed to MP4 and the journal must carry `remuxed` with a duration.

## 3. ISO
- [ ] `GET /v1/capabilities` reports `recording.iso = true` only when the recorder filter kind is present.
- [ ] `recording.setIso {"sourceId":"<camera>","enabled":true}` creates a filter named `Remux ISO` on that source.
- [ ] After 30 seconds, `recording.iso[].state` must read `writing` and `bytes` must be growing. A file that stays at zero for 10 seconds must read `stalled`.
- [ ] Stop and confirm the ISO file plays and is in sync with program.

## 4. Program and preview pictures
- [ ] `GET /v1/frames/program` and `/v1/frames/preview` return JPEGs of what is on each bus, at 320 and at 1280 wide.
- [ ] With studio mode off in OBS, `/frames/preview` must return 409 (nothing on that bus), not a stale frame.

## 5. Graphics
- [ ] `graphics.trigger {"key":"lower-third-1","data":{"headline":"Test","subhead":"Check"}}` makes a browser source at `http://127.0.0.1:8738/cg/lower-third-1` show the name over program with alpha, no key colour.
- [ ] `graphics.update` changes the text without the card leaving.
- [ ] `graphics.clear` takes it off air within a frame or two.
- [ ] `graphics.ticker.set` scrolls a crawl at the requested speed.
- [ ] Kill the browser source in OBS: the state still reports the graphic as in, so the panel is not lied to; reloading the source brings the same graphic back without re-sending it.

## 6. Streaming and the second destination
- [ ] With MediaMTX running and `destinations` configured, `streaming.start` points OBS at `rtmp://127.0.0.1:1935/program` and MediaMTX forwards to every destination.
- [ ] Both destinations show the stream; `streaming.destinations[].state` reads `live`.
- [ ] Kill one destination: the other keeps running, the recording is untouched, and the state moves to `reconnecting` rather than `live`.
- [ ] MediaMTX must be started with `moq: no` unless only one instance runs; the default MoQ listener binds a fixed port and a second instance will not start.

## 7. Failure drills
- [ ] Unplug a camera: `sources[].online` goes false within one health interval and `lastFrameAt` stops moving. Program holds the last frame.
- [ ] Fill the disk to the threshold: ISO stops first, then program, both journalled, and the panel shows the warning.
- [ ] Pull the PC power: on restart the engine resumes the same session id, marks the last segment `recovered`, and the journal has no gap in sequence numbers.

## What to send back
For any failed line: the journal file (`GET /v1/journal/export`), the OBS log from Help > Log Files, and the machine's GPU and CPU.

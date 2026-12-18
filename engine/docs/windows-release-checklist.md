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

## 8. Playback and transport
- [ ] With `players` configured (or with two media sources in OBS), `GET /v1/state` lists a player per media input, each with a `state` that follows OBS.
- [ ] `playback.load` with a real MP4/MKV path plays it from the top; a path that does not exist is refused with INVALID_PARAMS and OBS is not touched.
- [ ] `playback.pause` freezes on the current frame, `playback.play` resumes, `playback.restart` goes back to zero. `positionMs` moves while playing.
- [ ] A clip that ends reports `ended`, not `playing`.

## 9. Reliability on the real machine
- [ ] Kill OBS mid-recording, restart it, restart the engine: the open session resumes, the segment on disk is marked `recovered` or `remuxed`, and `recording.recovered` is in the journal with the segment count.
- [ ] Kill the stream path (unplug the network, or stop MediaMTX): `stream.dropped` is journalled per attempt with growing backoff, then `stream.gaveup` after six, and `streaming.active` goes false. The panel must not keep showing live.
- [ ] Restore the path: `stream.restored` is journalled and destinations return to `live`.

## 10. Network tally
- [ ] `GET /v1/tally` reports program and preview per source, read from OBS scene membership, not from the last command sent.
- [ ] Change the program scene in OBS directly (not through the engine): tally follows within about a second.
- [ ] A tally consumer on `WS /v1/tally` receives the current tally on connect.
- [ ] Kill OBS while a phone is showing tally: the phone receives `valid: false` with a reason and must show no tally. It must never hold the last lamp.
- [ ] Bring OBS back: `tally.restored` is journalled and the lamps come back.

## 11. Hardware tier gates (M3)
Each gate is read from `GET /v1/capabilities` -> `gates`. A gate the engine cannot decide reads `unknown` with a `howToCheck`; that is expected, not a failure. What each must show on this machine:
- [ ] `inputs.sdi8` reads `yes` with eight DeckLink inputs listed by name. With fewer cards it reads `no` and names what it found.
- [ ] `inputs.hdmi4k` stays `unknown` from software: OBS does not report per-source resolution over obs-websocket. Record the resolution the source properties show (expect 2160p25) in the sign-off.
- [ ] `outputs.sdiKeyFill` reads `yes` only with `config.casparcg.enabled` true and CasparCG answering on 5250, and the CasparCG console shows a DeckLink consumer on the card with fill and key. Without CasparCG it reads `no`, and every graphics command must still work through OBS browser sources.
- [ ] `outputs.sdiDirectFromObs` must stay `no`: OBS 33 has no DeckLink output. If a future OBS exposes one, this gate and the contract change together.
- [ ] `audio.xlr4` stays `unknown` from software. Record what Windows and OBS show for the interface's four channels in the sign-off.
- [ ] `timing.genlock` and `audio.embedded16` must stay `no`: they are off the feature list (decisions D8, D9), and nothing may claim them.
- [ ] `power.bypass` stays `unknown`. Bench check: pull mains during a show; the program feed passes with the machine off.
- [ ] `tally.network` reads `yes` only while tally is valid, and `unknown` before the first tally has computed.
- [ ] 8-hour soak: record continuously for eight hours with four inputs and one stream. No dropped segment, no unrecovered gap in the journal, RSS growth under 15 percent, and the disk guard never trips on a drive with the specified headroom.

## 12. Keyed SDI output: not built, waiting on a decision
Remux can put a graphic on the program feed today, as a browser source inside OBS. A separate
keyed SDI output (fill on one channel, matte on another) is not built and must not be
described as working.

What it would need: a card with a free output channel; CasparCG running with a DeckLink
consumer bound to that channel; and an engine AMCP client driving CasparCG's layers.
Why it is not built: the part that fails is the consumer binding to a card, and that cannot be
proved without both. A client written against documentation alone would look finished and be
unproven.

If the answer is yes, proving it on this machine means:
- [ ] CasparCG 2.4.3 starts with a DeckLink consumer on the card, and its console shows a fill channel and a key channel on the chosen output.
- [ ] The engine's AMCP client loads a lower third to a CasparCG layer and it appears on the SDI output, keyed, with the program feed untouched.
- [ ] `graphics.trigger`, `graphics.update` and `graphics.clear` reach the CasparCG layer and the read-back of what is on air matches the panel.
- [ ] Kill CasparCG mid-show: the panel is told the keyed output is gone and the program feed keeps running. The engine does not pretend the keyed output survived.
- [ ] With CasparCG not installed at all, every graphics command still works through OBS and `GET /v1/capabilities` reads `outputs.sdiKeyFill: no`.

If the answer is no, nothing changes: this section stays unbuilt, the gate reads `no`, and the checklist above is the whole hardware pass.

## What to send back
For any failed line: the journal file (`GET /v1/journal/export`), the OBS log from Help > Log Files, and the machine's GPU and CPU.

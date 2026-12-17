# Remux UltraHD (repo: Remix-Switcher-4K)

Renamed from Remix Switcher to **Remux UltraHD** on 16 December 2026. The GitHub repo keeps its old name
(`lakshanir8/Remix-Switcher-4K`) until the owner says otherwise. The OBS scene collection, the OBS profile and
the internal storage keys also keep their old `Remix` names, so an OBS setup that already imported the Remix
scene collection keeps working after the rename.

Free, open-source live switcher front-end that drives [OBS Studio](https://obsproject.com) through its built-in obs-websocket (v5). OBS stays the engine for capture, encoding, streaming and recording. This app is the control surface: a four-input switcher with tally, transition grid, recording and streaming panels, logo, ticker, playlist and audio windows.

Layout and functions only. No third-party artwork, names or logos are used; all icons and placeholder thumbnails are drawn in `src/art.js`.

## Status: v0.4 (test build, not released)

Driven against the bundled mock OBS server (`npm run mock`, obs-websocket v5 on 127.0.0.1:4455), checked by the
request log and by screenshots of the running UI: preview and program select, Cut/Mix/Auto, transition pick and
speed, record/pause/stop, stream start/stop, tally, meters, audio AUTO/ON/MUTE with gain, project save and load,
and the incident blackbox.

Visual only (drawn in the app, not sent to OBS): Logo, Ticker, Clock, Roll Text, Playlist, FTB (expects a scene
named `Black`).

Not built: second simultaneous stream, real OBS thumbnails, DUMP, broadcast delay, Replay (see above).
Not tested: real OBS on Windows, NDI, real streaming.

## OBS connection: what the client does

`src/renderer/obs/client.ts` speaks obs-websocket v5 directly:

- **Hello and Identify.** If OBS asks for authentication, the client answers with the SHA-256 challenge
  (password + salt, then that result + challenge). No password, or a wrong one, puts the client in
  `auth-failed` and it stops: obs-websocket closes with 4009 AuthenticationFailed and the client does not
  retry, so a wrong password cannot turn into a reconnect storm.
- **Scoped event subscriptions.** Identify asks only for General, Scenes, Inputs, Transitions, Outputs and
  InputVolumeMeters. No scene-item, filter, media or vendor events are requested.
- **Request batches.** The connect-time status read is one RequestBatch (scene list, transitions, record,
  stream) instead of four round trips, and a mute-plus-gain change is one batch too.
- **Timeouts.** Every request has a 10 s deadline (batches 20 s) and fails with `timeout` instead of hanging
  a control that never answers. A request on a closed socket fails at once with `offline`.
- **Reconnect with backoff.** After a drop the client retries at 1, 2, 4, 8 then 15 s, capped at 15 s with
  up to 250 ms of jitter, and resets the backoff on a successful Identify. The top bar shows
  `OBS reconnecting` while it retries and the incident blackbox records every attempt.

## Installer

The installer bundles OBS Studio as files, so nothing has to be installed from outside: `npm run dist:win`
builds it. `npm run dist:win:app-only` builds the small control-surface-only variant instead.

OBS Studio is GPL-2.0-or-later and is shipped unmodified: its own licence files stay next to the binary in
`resources/obs/COPYING`, `resources/obs/OBS-VERSION.txt` records the exact release, asset name and SHA-256, and
`resources/obs/OBS-SOURCE-OFFER.txt` is the written offer of the corresponding source
(github.com/obsproject/obs-studio/releases/tag/<version>). The same line is in the app's About box.
`scripts/fetch-obs.mjs` verifies the asset digest and fails with the URL when it cannot fetch it; pin a release
with `OBS_VERSION` and its digest with `OBS_SHA256`. See docs/WINDOWS-BUILD.md.

## Runtime OBS fetch (written, dormant, off)

src/main/obs-fetch.ts is the path for pulling OBS through GitHub release API at runtime instead of carrying it in
the installer. It is off: OBS_FETCH_ENABLED = false, nothing calls it, and fetchObsAtRuntime() refuses while the
flag is down. It requires a pinned tag and a pinned sha256 digest, refuses if the release published digest
disagrees, and writes nothing unless the downloaded bytes match the pin. Tests: tests/obs-fetch.test.ts, 8 cases
including the refusals. Turning it on is the owner decision.

## Waiting on a real OBS on Windows

These are not built and are not stubbed to look finished. Each one needs a real OBS on Windows to build against:

- **DUMP** (drop the buffered seconds before they air) needs a real OBS output and a real delay buffer.
- **Broadcast delay** needs the same buffer plus real timing against OBS output.
- **Replay** needs OBS's replay buffer output, which the mock server does not implement.
- **NDI** needs the DistroAV plugin and the NDI runtime installed.
- **Real streaming and recording to a platform** needs his stream key and a real OBS output.

Everything else below runs against the bundled mock OBS server (`npm run mock`) and is checked in this build.

## Use (test)

1. Install OBS Studio 28 or newer, turn on Studio Mode and the WebSocket server (no password for now).
2. Create scenes named `Input 1`, `Input 2`, `Input 3`, `Input 4`, `Media Clip`, `Media Sequencer`.
3. `npm install` then `npm start`. To try without OBS: `npm run mock` in another terminal.

NDI input needs the separate DistroAV plugin and NDI runtime.

## Updates

- v0.2 (Dec 9, 2026): layout rebuilt to the planned panel arrangement; seven floating windows (Playlist, Streaming, Recording, Logo, Ticker Controls, Audio, Transitions) opened from the Windows menu.
- v0.1 (Dec 9, 2026): first test UI.

License: GPL-3.0-or-later.

## Updates
- Launcher screen: Session, three output tiles (4K, 2K, 1080P), Start, "Loading Devices..." checks, error dialog. Start sets the OBS output size.
- Three themes: OLED black (default), glassmorphic, studio grey-blue. Click "Theme" in the menu bar.
- Ideas and engine options credit Eyevinn (MIT/Apache-2.0): open-live-studio, open-live, strom, webrtc-player.
- Overlay buttons: red dot blinks only when the tick box is on and the element shows in the preview.
- Launcher: Vertical option on each size (9:16). No green in the brand. New logo mark (assets/).
- Main window bottom row resized to match the reference proportions. Fixed REC column style clash.
- Launcher: removed the left hologram art; larger logo and wordmark.
- Logo: round mark (two overlapping circles with play) in launcher and main window.
- Detailed controls window (Windows menu): PGM/PRV buses, play control, auto play, 8-channel audio mixer.
- Detailed controls: tabs (Input, DDR, Layers, Audio, Replay, Record, Stream), record/stream status bars, transition grid, overlay buttons, PIP layouts (visual).
- Detailed controls: all panels visible at once (transition gallery on top, switcher and play control, decks, overlays, mixer).
- Main page: buses, transitions, rate and auto play docked in the page (no floating window); window scales to any size.
- Restyle toward the reference: blue-grey default theme, bevel buttons, pill tabs, round REC, GFX bin header with search.

## v0.3-react (test branch)
- New UI: Electron + TypeScript + React + Vite, Radix UI faders and dialogs, Zustand store, CSS grid layout that scales with the window.
- obs-websocket v5 client and the mock OBS server are in TypeScript (`mock/mock-obs.ts`), with a Vitest test.
- Old plain HTML/JS version is kept in `legacy/`.
- Run: `npm install`, `npm run build`, `npm start`. Screenshots: `./shots.sh`.
- Studio UI merged from the user's own TSX, rebranded and wired to OBS (v0.3-react).
- Separate Preview and Program pop-out windows (Windows menu), fed by OBS GetSourceScreenshot.
- Studio layout re-tuned to the reference (all 14 regions within 2.5 pp at 600p, 720p, 1080p).
- Bundled free stock video, images and music (CC0 / CC BY, credits in src/renderer/assets/stock/CREDITS.md). Drives input tiles, monitors and meters offline.
- Topbar tools: OBS link status, REC / ON AIR timers, Fullscreen, Pre-Flight check, Scripts (ideas from HongMix and 3Mix, own code).
- Audio AUTO/ON/MUTE + gain (right-click the dot), Project save/load, Incident blackbox (test build, mock-tested).
- Real OBS integration: password login, bundled OBS launcher, OBS setup, real Pre-Flight, installer config. See docs/OBS-MAPPING.md.
- Startup check screen: real progress bar, live step list with info, Proceed or auto soft-open.

## v0.4 (16 Dec, 2026) — renamed Remux UltraHD

- The app, window title, launcher, top-bar wordmark, About box, README, package name, product name and app id now read **Remux UltraHD**. Repo path, OBS scene collection, OBS profile and local storage keys keep the old `Remix` names so nothing he already has on disk breaks.
- Project file: now saves and restores the whole session, not just the mixer. Audio (level, mute, AUTO, gain), transitions and speeds, master level, the five overlays, the GFX card, ticker and roll text, video standard, recording format and the Scripts text. New files carry `app: "remux-ultrahd"`, version 2; files written by v0.3 (`remix-switcher`) still open.
- Audio AUTO/ON/MUTE with gain, project save/load and the incident blackbox were already in the v0.3 code; this build is the first one they have been driven through in a browser against the mock OBS and screenshotted.
- DUMP, broadcast delay and Replay are documented as waiting on a real OBS on Windows. They are not stubbed.

## Verified where (16 Dec 2026)

| Check | Where it ran | Result |
| --- | --- | --- |
| Rename, audio AUTO/ON/MUTE with gain, project save/load, blackbox | Electron app driven over CDP against the repo mock OBS | Screenshots and the mock's request log |
| 4-hour soak, active use | GitHub Actions windows-2022, runs 49735660716 (4 h 01 m 58 s) and 49780684709 on 161ae48 (4 h 01 m 46 s) | 226 samples every 1.1 min, 1,795 actions, 0 errors, 0 reloads, 1 WebSocket connection. Heap sawtooth 5.0 to 30.3 MB with flat hourly means (16.7, 16.0, 17.7, 15.5), DOM nodes flat 1,219 to 1,408, process RSS flat 885 to 903 MB after startup. No leak signature, in either run |
| Kill the socket mid-session | local Electron app, and the soak fault block | pill goes to "OBS reconnecting", last real program/preview kept, blackbox logs the loss. The first run's own UI check read false because it read the DOM in the same tick as the click; with the harness fix in 161ae48 the re-run's check reads true |
| Socket held down 30 s | local Electron app, and the soak fault block | recovered by itself, 9.7 s locally and 7.0 s in the soak re-run, inside the 15 s backoff cap |
| Wrong then right OBS password | mock with authentication enabled | wrong password sits at "OBS offline" after 2 attempts and stops (no retry storm), right password reconnects at once |
| Bundled Windows installer | GitHub Actions, windows-2022, run 49737524043 on 5c6ae5b | success. `Remux UltraHD Setup 0.4.0.exe`, 278,030,222 bytes. Listed inside the exe: `resources/obs/bin/64bit/obs64.exe` (5,609,232 bytes), `resources/obs/COPYING`, `OBS-VERSION.txt` (OBS Studio 33.0.3, asset sha256:18a68c32...), `OBS-SOURCE-OFFER.txt`, 2,371 files in total |
| App-only test installer | GitHub Actions, run 49736553353 on 10a3ef7 | success, 119,008,343 bytes. Test artifact only, not a release |
| The installed app launching the bundled OBS and connecting to that instance | not run anywhere yet | needs the exe run on Windows |
| Real OBS on Windows, NDI, real streaming, Replay, DUMP, broadcast delay | not run anywhere yet | his machine |

The soak is the renderer in headless Chrome on a Windows runner, not the packaged Electron app, and the Electron main process was not measured. The 161ae48 re-run confirmed the numbers above and closed the one gap the first run left: its fault-block UI checks now wait for a render tick and pass.




## Panel (V0.51)

`panel/` is the browser control surface: it holds a projection of the engine's
state over one WebSocket and sends the contract's commands, nothing else. It runs
against the engine at `127.0.0.1:8737/v1`, or against the dev mock with
`npm run mock`. See `panel/README.md` for how to run it, `panel/docs/engine-contract.md`
for the six places the contract left the panel without a control, and
`panel/docs/verification.md` for the measurements at 320, 390, 768 and 1440 in
light and dark.

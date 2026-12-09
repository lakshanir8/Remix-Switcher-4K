# Remix Switcher (Remix-Switcher-4K)

Free, open-source live switcher front-end that drives [OBS Studio](https://obsproject.com) through its built-in obs-websocket (v5). OBS stays the engine for capture, encoding, streaming and recording. This app is the control surface: a four-input switcher with tally, transition grid, recording and streaming panels, logo, ticker, playlist and audio windows.

Layout and functions only. No third-party artwork, names or logos are used; all icons and placeholder thumbnails are drawn in `src/art.js`.

## Status: v0.2 (test build, not released)

Works against a fake OBS server (`mock-obs.js`), checked by request log: input select (preview), Cut/Mix/Auto, transition pick and speed, record/pause/stop, stream start/stop, tally, meters.

Visual only so far: Logo, Ticker, Clock, Roll Text, Playlist, Audio-window faders, FTB (expects a scene named `Black`).
Not built: second simultaneous stream, OBS password login, real OBS thumbnails, Windows packaging.
Not tested: real OBS, Windows, NDI, real streaming.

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

# Remix Switcher

A free, open-source live production switcher that drives [OBS Studio](https://obsproject.com) over obs-websocket v5. OBS stays the engine for capture, encoding, streaming and recording. Remix is the control surface: preview and program, bus rows, transitions with a T-bar, media players, capture, audio mixer, replay, titles and a pre-flight check.

> **Status: test build, not released.** Everything below was run against a mock OBS only. See [What is verified](#what-is-verified).

## Screens (real renders of the installed Windows build, from CI)

| V1 | V2 | V3 |
| --- | --- | --- |
| ![V1](docs/screens/layout-v1.png) | ![V2](docs/screens/layout-v2.png) | ![V3](docs/screens/layout-v3.png) |

## Features

- **Switching:** preview and program, CUT, AUTO, MIX, DVE, FTB, four bus rows, T-bar (sends `SetTBarPosition`), keyboard shortcuts.
- **Media players and graphics:** folder load, speed, volume, seek, transport, loop, overlay toggles.
- **Capture tab:** stills, REC start and stop through OBS, file size, free disk, event log.
- **Layouts:** V1, V2 and V3. Panel sizes can be changed from the Windows menu (Unlock).
- **Dual output:** 16:9 and 9:16 through the bundled Aitum Vertical plugin (GPL-2.0). Real vertical output is not proven yet.
- **One logo file:** `src/renderer/brand/logo.svg`. Change it, then run `npm run logo` to rebuild the window and installer icons.

## Run it

```bash
npm install
npm run mock      # fake OBS on ws://127.0.0.1:4455 (second terminal)
npm run dev       # or: npm run build && npm start
```

With real OBS 28+: turn on Studio Mode and the WebSocket server, then create scenes named `Input 1` to `Input 4`, `Media Clip`, `Media Sequencer` and `Black`.

Windows installer (test build): `npm run dist:win`. Stream keys are kept with Electron safeStorage and are never written to the repo, logs or screenshots.

## Tests

- `npm test` runs the unit tests.
- `node scripts/e2e/run.mjs` starts the mock OBS, runs each layout and writes `e2e-out/events.log` (Remix and OBS events on one timeline) and `summary.txt`. On Linux use `XVFB=1`.
- The `Windows install and E2E check` workflow installs the exe silently on a Windows runner and runs the same driver.

## What is verified

- Passed on a Windows runner with the mock OBS: install, shortcuts, V1/V2/V3 START, CUT, AUTO, FTB, T-bar, media PLAY, capture still and REC.
- Layout positions of the Transition, Media Players and Capture panels were measured against reference images (worst gap 1.4%).

## Not verified

- Real OBS, macOS, NDI, cameras, encoders, hardware drivers, touchscreen, the installed exe icon, real vertical video.
- Pixel parity is close, not 100%: icon art, slider knob details and button sheen differ from the reference.

## Credits and licence

Layout and function ideas only. No third-party artwork, names, logos or fonts. Engine ideas credit Eyevinn (MIT/Apache-2.0). Icons are Lucide (ISC). License: GPL-3.0-or-later. Third-party notices are in `licenses/`.

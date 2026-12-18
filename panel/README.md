# Remux UltraHD panel

The browser control surface for the Remux engine. The version comes from `package.json`
and is injected at build time, so the header, the footer and this file cannot drift apart. The engine owns the show: it
supervises OBS, MediaMTX and CasparCG, switches, records and journals. This panel
is a remote control. It can be closed, reloaded or opened on a second device and
nothing about the show changes.

It speaks the engine contract in `contract/openapi.yaml` (API v1.0.0). The TypeScript
types are generated from that file, not copied from it: `npm run contract` writes
`src/engine/contract.generated.ts`, and `npm test` fails when the generated file is
stale against the contract. A contract change therefore cannot drift away from what
the panel compiles against.

One
WebSocket at `/v1/events` carrying `hello`, `snapshot`, `delta`, `commandResult`,
`journal`, `health` and `ping`, and the same command vocabulary over `POST
/v1/commands` for scripts.

![Control surface at 1440 in light mode](docs/screens/control-1440-light.png)

## Run it

```bash
cd panel
npm install
npm run dev          # panel on http://127.0.0.1:5173
```

The engine binds `127.0.0.1:8737/v1` by default, so a panel on the same machine
needs no configuration. On a tablet, open the panel with the engine address:

```
http://<panel-host>:5173/?engine=http://<engine-host>:8737/v1
```

Other URL parameters: `?theme=light|dark|system`, `?view=control|multiview|audio|graphics|output|show`.

## Walking it through without a show

```bash
npm run mock         # dev mock engine on http://127.0.0.1:4199/v1
npm run build && npm run preview
# open http://127.0.0.1:4173/?engine=http://127.0.0.1:4199/v1
```

The mock is a development harness, not a product feature. It reports
`engine.version = 0.5.0-mock`, the panel shows a **Dev mock** chip when it sees
that, and it returns SVG frames where the real engine returns JPEG. Nothing else
in the panel knows the difference, which is the point: the panel is only ever
reading the contract.

## What it does

| Area | Bound to | Controls |
| --- | --- | --- |
| Connection | `hello`, `snapshot`, `delta`, `ping` | engine chip (ok / degraded / stale / offline), lock banner, controls disabled when not live |
| Scenes | `scenes[]` with `id`, `name`, `index` | tap a scene to set preview; scene ids and source ids are different namespaces |
| Sources | `sources[]` with `online`, `lastFrameAt`, `framesPerSecond`, `format`, `isoRecording` | visibility toggle, ISO toggle, measured dropout shown with its duration |
| Buses | `program`, `preview`, `GET /frames/{bus}` | PGM / PVW monitors show the engine's own frame for that bus |
| Transition | `transition.kind`, `durationMs`, `inProgress`, `tbar`, `fadeToBlack` | CUT (one call, `transition.cut`), TAKE, kind, duration, T-bar, fade to black |
| Multiview | `sources[]` | every input with live tally |
| Audio | `audio.tracks[]` with `volumeDb`, `muted`, `afv`, `delayMs`, `peakDb`, and `audio.masterDb` | fader, mute, AFV, lip-sync delay, peak meter, master fader (`audio.setMaster`, a documented fan-out) |
| Graphics | `graphics[]` with `key`, `state`, `data` | fire, clear, edit the data the engine echoes back, ticker text and on/off |
| Output | `recording`, `streaming` | start / stop / split, segments, ISO paths, disk free and estimated minutes, every destination with state, bitrate and uptime |
| Show | `session`, `GET /shows`, `processes[]`, `health` | open / close session, pick a show from the engine's list, save by path, restart a supervised process, health reasons, journal, bearer token |

Nothing on the surface is a local guess. A command is marked pending until the
engine's `commandResult` arrives, and every value on screen comes from the
snapshot or a delta. When the link drops, the panel says so and locks every
control rather than showing the last picture as if it were live.

## Layout and design

Built to the owner's design language, not to a generic dashboard:

- Light ground is warm cream (`#faf6ec`), dark ground is pure black (`#000`), both from DevLang.
- Apple system blue is the one accent; green only ever marks a healthy state; red is on air; amber is preview and stale.
- One icon set (Lucide) everywhere, Inter for UI, Space Mono for numbers, Lora italic unused except where a serif accent is needed.
- Top bar tabs are a filled pill for the active item and plain text for the rest.
- One appearance control: a single icon button that cycles system, light and dark, animated, remembered, following the OS live, set before first paint so there is no flash.
- Apple HIG geometry: 44px minimum hit regions, a real type scale with nothing under 11px, safe-area and home-indicator clearance, sheets that swipe down.

## Testing

```bash
npm run mock &                 # dev engine
npm run preview &              # built panel
npm run audit                  # measurements and screenshots at 320, 390, 768, 1440 in light and dark
node scripts/walkthrough.mjs   # drives the real UI and asserts the engine followed
```

`scripts/audit.mjs` measures, for every viewport and theme: horizontal overflow,
the smallest rendered font size, every interactive control's hit region, and any
text that clips. `scripts/walkthrough.mjs` taps a source, takes it, cuts, mutes a
track, records, stops through the confirmation sheet, fires a graphic, cycles the
appearance and drops the link. Results are in `docs/verification.md`.

## Known contract gaps

Listed in `docs/engine-contract.md`. The short version: the contract has no scene
list, no program/preview frame, and no cut command, so the panel switches using
source ids as scene ids, shows a scene's frame only when a source matches it, and
implements CUT as the cut transition taken. Each is a question for the engine
side, not something the panel hides.

## Layout of this folder

```
panel/
  src/engine/       generated contract types, WebSocket client, command ids, resync
  src/state/        the projection, delta application, commands, theme
  src/components/   top bar, monitors, sources, transition, audio, graphics, output, show
  src/styles/       tokens and the whole surface
  mock/             dev engine (contract-shaped, clearly marked)
  scripts/          gen-contract.mjs (types from the contract), audit.mjs (measurements), walkthrough.mjs (driven test)
  docs/             engine-contract.md (gaps), verification.md (measured results)
```

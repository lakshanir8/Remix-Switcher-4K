# Panel side of the engine contract

Against `engine/contract/openapi.yaml`, API 1.4.0, on 18 December 2026. Types are
generated from that file, so nothing here restates a schema.

## What the panel now binds, and what changed

| Was a gap in 1.0.0 | Now | Panel does |
| --- | --- | --- |
| No scene list | `scenes[]` in the snapshot, with `id`, `name`, `index`, and the statement that scene ids and source ids are different namespaces | the switcher lists scenes; the multiview and audio list sources; nothing assumes the two match |
| No program or preview picture | `GET /frames/{bus}` | both monitors show that frame, and fall back to a stated "no frame for this bus" on 409 rather than a stale image |
| No cut command | `transition.cut` | CUT is one call and the engine restores the selected transition itself |
| Master level read only | `audio.setMaster` | the master fader moves every source fader, which is what the engine documents it as |
| Show files cannot be listed | `GET /shows` | the Show page lists what the engine can load; save still takes a path |
| Bearer token unstated | header for REST, query parameter for the socket | Show page takes a token, keeps it in this browser, and reconnects with it |

## Closed in 1.4.0

| Added | Panel does |
| --- | --- |
| `GET /capabilities` | gates the controls that need a plugin, a card or a second process: the split button only when `obs.recordSplit`, ISO toggles and readouts only when `recording.iso`, the fan-out note from `destinations.mediamtxForward`, and the CG page template on the Show page |
| `GET /transitions`, `TransitionPreset.available`, `transition.setPreset` | offers only the presets this OBS can perform, names the unavailable ones in a line rather than drawing them, and shows the engine's NOT_READY message if one is refused |
| `recording.iso` rows with `bytes`, `state`, `error`, `startedAt`, `lastGrewAt` | one row per source with its file size and state; `stalled` and `failed` are coloured as trouble |

Nothing is left on the engine side as of 1.4.0. The next contract change is
picked up by regenerating, and `npm test` fails until the generated file matches.

## Panel behaviour that is not engine state

- The confirmation sheet before recording stop, streaming start or stop, session
  close and show load. It is a panel guard and is never drawn as engine state.
- The appearance control, the view tabs and the token are panel-local.

## Wire details the document leaves to prose

- Client messages carry the command type in `type`, with no wrapper; the only
  other client message is `{ "type": "resync", "sinceVersion": n }`. Confirmed by
  the engine on 18 December 2026.
- Server messages are read by `type`: `hello`, `snapshot`, `delta`,
  `commandResult`, `journal`, `health`, `ping`.

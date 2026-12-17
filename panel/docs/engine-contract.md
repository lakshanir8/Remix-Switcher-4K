# Panel side of the engine contract

Transcribed from `contract/openapi.yaml`, API v1.0.0, on 18 December 2026.
This file records the places where the panel could not bind a control to the
contract as written, and what it does instead. None of these are hidden in the
code: each one is a visible decision, and each is a question for the engine side.

## 1. There is no scene list

`Snapshot` carries `program` and `preview`, each with `sceneId` and `sceneName`,
and the commands `program.setScene` and `preview.setScene` take a `sceneId`. But
nothing in the snapshot enumerates the scenes that can be taken.

What the panel does: builds its tiles from `sources[]` and sends the source id as
the `sceneId`. That is an assumption about the engine's model, not a contract
fact. If the engine has scenes that are not sources, or source ids that are not
scene ids, the tiles will set the wrong thing.

What the engine needs to provide: either `scenes: [{ id, name, sourceIds }]` in
the snapshot, or a statement that a scene id equals a source id for the switchable
scenes.

## 2. There is no program or preview frame

`GET /sources/{sourceId}/snapshot` is the only picture path. A panel therefore
cannot show what is actually on air when the program bus carries a scene that is
not a single source.

What the panel does: shows the frame of the source whose id matches the program
or preview `sceneId`, and otherwise shows the scene name and the reason there is
no picture. It never shows a stale frame as if it were live.

What the engine could provide: `GET /program/snapshot` and `/preview/snapshot`,
or a `snapshotUrl` on the bus.

## 3. There is no cut command

`transition.trigger` runs the selected transition. A cut is a different intent,
and an operator expects CUT not to change which transition is selected.

What the panel does: CUT sends `transition.set { kind: "cut" }` then
`transition.trigger {}`. The transition kind is drawn from engine state, so the
operator sees that the selected kind is now cut. TAKE uses whatever is selected.

What the engine could provide: `transition.cut`, or a `kind` parameter on
`transition.trigger` that overrides the selection for one take.

## 4. The master level is read only

`audio.masterDb` is in the snapshot, and `audio.tracks[]` has the per-source
controls. There is no master command.

What the panel does: shows the master level and draws no fader for it.

## 5. Show files cannot be listed

`show.save` and `show.load` take a `path`. There is no directory listing, so the
panel cannot offer a browser.

What the panel does: takes a path in a text field, pre-filled with
`session.showFile` when the engine reports one, and says so under the field.

## 6. The WebSocket envelope has no discriminator for commands

`x-remux-websocket.clientMessages.command` is `{ commandId, type, params?,
expectedVersion? }` and `resync` is `{ sinceVersion? }`. There is no envelope
field naming the message kind, and the command's own `type` is the command type.

What the panel does: sends commands exactly as the shape reads, so the command
type travels in `type`, and sends `{ "type": "resync", "sinceVersion": n }` for a
resync. Server messages are read by their `type` (`hello`, `snapshot`, `delta`,
`commandResult`, `journal`, `health`, `ping`).

Needed: one line in the contract confirming that reading, or a `kind` field.

## What the panel does not draw, because the contract has no command for it

- A master fader (see 4).
- A scene list that the engine did not send (see 1).
- A program picture the engine cannot produce (see 2).
- Playback transport: `playback.*` exists, but no snapshot field describes a
  player, so the panel would have to invent one. It sends nothing and shows
  nothing.
- Any "safe mode" as engine state. The panel's own guard is a confirmation sheet
  before recording stop, streaming start/stop, session close and show load. It is
  a panel behaviour and is never drawn as if the engine reported it.

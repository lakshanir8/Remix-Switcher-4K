# Remux UltraHD Engine

This project lives in `engine/` in the app repository (lakshanir8/Remux-Switcher-4K), beside `panel/`. All paths below are relative to `engine/`.

The engine behind Remux UltraHD: it owns the show state, supervises OBS Studio,
MediaMTX and CasparCG, journals every operator action, records continuously, and
serves one contract to any panel.

Status: contract published (`contract/openapi.yaml`, v1.0.0). Implementation follows
milestone by milestone on version branches.

## Why this shape

* One writer. Only the engine mutates OBS, MediaMTX or CasparCG. A panel never
  connects to them, so a tablet that sleeps mid-show cannot take the program feed with it.
* State is server-side. A panel is a remote control: close it, reload it, open a
  second one, and the show does not notice.
* Everything is journalled. Each command, result, state change, process event and
  operator action is appended with a timestamp, an actor and a sequence number, so a
  session can be reconstructed and audited after a crash.
* Nothing core is simulated. If the free stack cannot do it for real, it is not in the
  contract. There are no inert commands and no placeholder tiles.
* Failure paths are design. Camera drop, disk full, stream drop, engine crash and power
  loss each have defined behaviour, tests, and something the operator sees.

## Layout

    contract/openapi.yaml   the panel contract: REST, WebSocket, commands, state, errors
    docs/decisions.md       conservative decisions taken while building, and why
    src/                    engine implementation
    test/                   real-process tests: MediaMTX, FFmpeg recordings, restart/resume

## Branches

| branch | contents |
| --- | --- |
| v0.1-contract | this contract, no implementation |
| v0.2-m1 | engine core: state, journal, sessions, supervision, recording, OBS client |
| v0.3-m2 | graphics path and show files (landed); ISO end to end and the second destination still to come |
| v0.4-m3 | hardware profiles, soak and failure drills |

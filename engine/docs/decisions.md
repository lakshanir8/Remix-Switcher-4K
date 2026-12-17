# Decisions

Conservative calls made while building, recorded so they are not rediscovered later.

## D1. Bind to loopback by default
The engine binds 127.0.0.1:8737. Binding beyond loopback requires an explicit flag and a
bearer token, and the engine refuses to start without one.
Why: a switcher on a venue LAN must not be an open control surface.

## D2. Journal is append-only JSON Lines, flushed per entry
One file per session range, one JSON object per line, fsync per entry, plus a full state
checkpoint every 30 seconds.
Why: no native module to build or break, readable by a human at 9pm, and a truncated final
line is recoverable by dropping it. SQLite in WAL mode is the upgrade path if query volume
ever justifies it.

## D3. ISO recording stays inside OBS
Per-input ISO runs as an OBS source recorder rather than a second FFmpeg process on the same
card, on the assumption that a DeckLink input is opened exclusively by one process.
Why: if the assumption holds, a second reader is impossible; if it fails, recording can move
out of OBS later without changing the contract.
Test: milestone one includes a two-process open test on the bench machine.

## D4. No mock commands in the contract
A capability the free stack cannot deliver is absent from openapi.yaml.
Why: the product rule is that nothing core is simulated; an inert command is a lie the panel
would have to render.

## D5. Release gate: real OBS before any release
The Linux build container cannot run OBS Studio (no root, no Qt6, glibc 2.35, no display).
OBS-facing tests run against a protocol-faithful obs-websocket server in CI and must be
re-run against a real OBS 33 instance on Windows as a release gate.
Why: the protocol is our contract with OBS; a faithful server proves the client, and only
real OBS proves the integration.

## D6. Panel transport is one WebSocket, one command vocabulary
Panels use WS /events for snapshot, deltas and commands; POST /commands exists for scripts
and tests. Both carry the same commandId idempotency key.
Why: one code path, and retries stay safe on a flaky tablet network.

## D7. Graphics ship as engine-served browser sources, not CasparCG first
The engine serves one transparent HTML page per graphic key and OBS composites it as a
browser source with alpha; updates travel over Server-Sent Events.
Why: it is a real keyed layer today, it is testable without a GPU, and it removes a third
supervised process from a wedding show. CasparCG remains the upgrade path for 3D text and
fill/key to an SDI card, and the graphics contract (trigger, update, clear, ticker) does not
change when that backend is added.
Cost: a browser source costs GPU and memory per graphic, and a CasparCG layer does not.

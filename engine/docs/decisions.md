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

## D8. CasparCG is a fill-and-key option, not a required graphics process
Graphics are engine-served browser sources inside OBS (D7). CasparCG is used only where a
keyed output has to leave the machine on its own SDI connection, which OBS cannot do from a
browser source. It is not started for a normal show and no contract command depends on it.
Why: a third supervised process is a third thing that can die at 7pm, and the graphics
contract already works without it. Removing it from the critical path removes a failure mode
rather than a feature.
What a panel should expect: with CasparCG absent, every graphics command still works and the
program feed still carries the graphic. Only the separate keyed output is missing.

## D9. Genlock and 16-channel embedded audio are off the feature list
Both were in the capability matrix as "check on the bench". They cannot be delivered on an
OBS program feed, so they are not claimed anywhere in the contract or the plan.
Why, genlock: OBS has no frame-sync or genlock control. It takes a capture card's frames as
they arrive. Blackmagic DeckLink cards can be genlocked to house reference at the driver
level, and OBS can then be configured to use that input, but OBS neither sets nor reports the
lock. A promise of "genlocked output" from an OBS program feed would be a promise about the
card's driver and the venue's reference signal, not about this software.
Why, 16-channel embedded audio: OBS mixes to a single stereo program bus. There is no
16-channel embedder in OBS and no per-channel routing to an SDI output. Eight or sixteen
discrete channels would need a separate embedder downstream of the program output, driven
from something that has discrete channels to send. OBS does not.
What remains true: the engine mixes per-input gain, mute, AFV, delay and a master fan-out
(D7 and the audio section of the contract), and it reports what it did. That is stereo, and
the contract says so.

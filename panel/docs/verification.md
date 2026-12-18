# Verification

Measured on 18 December 2026 against the dev mock engine, on the built panel
(`npm run build && npm run preview`), Chrome headless, device scale factor 1,
at panel 0.8.0.

## What was measured

For every view, at 320, 390, 768 and 1440 wide, in light and dark:

- `overflow`: `documentElement.scrollWidth - clientWidth`. Anything above 0 is a horizontal overflow.
- `min font`: the smallest computed font size on any element that renders its own text. Visually hidden screen-reader text is excluded: it is hidden on purpose.
- `min target`: the smallest width x height among every visible `button`, `a[href]`, `input`, `select`, `textarea`, `[role=button]`, `[role=slider]`, `[role=tab]`, `[role=switch]`.
- `clipped`: elements whose own text is wider than their box while the box hides the overflow.
- `controls`: how many interactive controls that page had.

## Results, 48 cells

| view | width | theme | overflow | min font | min target | clipped | controls |
| --- | --- | --- | --- | --- | --- | --- | --- |
| control | 320 | dark | 0 | 11px | 44x44 | 0 | 43 |
| control | 320 | light | 0 | 11px | 44x44 | 0 | 43 |
| control | 390 | dark | 0 | 11px | 44x44 | 0 | 43 |
| control | 390 | light | 0 | 11px | 44x44 | 0 | 43 |
| control | 768 | dark | 0 | 11px | 44x44 | 0 | 45 |
| control | 768 | light | 0 | 11px | 44x44 | 0 | 45 |
| control | 1440 | dark | 0 | 11px | 44x44 | 0 | 43 |
| control | 1440 | light | 0 | 11px | 44x44 | 0 | 43 |
| multiview | 320 | dark | 0 | 11px | 44x44 | 0 | 26 |
| multiview | 320 | light | 0 | 11px | 44x44 | 0 | 26 |
| multiview | 390 | dark | 0 | 11px | 44x44 | 0 | 26 |
| multiview | 390 | light | 0 | 11px | 44x44 | 0 | 26 |
| multiview | 768 | dark | 0 | 11px | 44x44 | 0 | 26 |
| multiview | 768 | light | 0 | 11px | 44x44 | 0 | 26 |
| multiview | 1440 | dark | 0 | 11px | 44x44 | 0 | 24 |
| multiview | 1440 | light | 0 | 11px | 44x44 | 0 | 24 |
| audio | 320 | dark | 0 | 11px | 44x44 | 0 | 39 |
| audio | 320 | light | 0 | 11px | 44x44 | 0 | 39 |
| audio | 390 | dark | 0 | 11px | 44x44 | 0 | 39 |
| audio | 390 | light | 0 | 11px | 44x44 | 0 | 39 |
| audio | 768 | dark | 0 | 11px | 44x44 | 0 | 39 |
| audio | 768 | light | 0 | 11px | 44x44 | 0 | 39 |
| audio | 1440 | dark | 0 | 11px | 44x44 | 0 | 37 |
| audio | 1440 | light | 0 | 11px | 44x44 | 0 | 37 |
| graphics | 320 | dark | 0 | 11px | 44x44 | 0 | 26 |
| graphics | 320 | light | 0 | 11px | 44x44 | 0 | 26 |
| graphics | 390 | dark | 0 | 11px | 44x44 | 0 | 26 |
| graphics | 390 | light | 0 | 11px | 44x44 | 0 | 26 |
| graphics | 768 | dark | 0 | 11px | 44x44 | 0 | 26 |
| graphics | 768 | light | 0 | 11px | 44x44 | 0 | 26 |
| graphics | 1440 | dark | 0 | 11px | 44x44 | 0 | 24 |
| graphics | 1440 | light | 0 | 11px | 44x44 | 0 | 24 |
| output | 320 | dark | 0 | 11px | 44x44 | 0 | 12 |
| output | 320 | light | 0 | 11px | 44x44 | 0 | 12 |
| output | 390 | dark | 0 | 11px | 44x44 | 0 | 12 |
| output | 390 | light | 0 | 11px | 44x44 | 0 | 12 |
| output | 768 | dark | 0 | 11px | 44x44 | 0 | 12 |
| output | 768 | light | 0 | 11px | 44x44 | 0 | 12 |
| output | 1440 | dark | 0 | 11px | 44x44 | 0 | 10 |
| output | 1440 | light | 0 | 11px | 44x44 | 0 | 10 |
| show | 320 | dark | 0 | 11px | 44x44 | 0 | 23 |
| show | 320 | light | 0 | 11px | 44x44 | 0 | 23 |
| show | 390 | dark | 0 | 11px | 44x44 | 0 | 23 |
| show | 390 | light | 0 | 11px | 44x44 | 0 | 23 |
| show | 768 | dark | 0 | 11px | 44x44 | 0 | 23 |
| show | 768 | light | 0 | 11px | 44x44 | 0 | 23 |
| show | 1440 | dark | 0 | 11px | 44x44 | 0 | 21 |
| show | 1440 | light | 0 | 11px | 44x44 | 0 | 21 |

48 cells measured, 0 with a finding. No cell overflows sideways, no rendered text is under 11px, no control is under 44x44, and no text is cut off.

## Walkthrough

`node scripts/walkthrough.mjs` drives the real UI against the dev mock engine, and says so in its own output before the first check and after the last. Three consecutive runs on this build: 18/18, 18/18, 18/18.

| check | result |
| --- | --- |
| panel connects and takes a snapshot | PASS |
| tapping a scene sets preview | PASS |
| TAKE moves preview to program | PASS |
| CUT switches program immediately | PASS |
| mute is sent and reflected back by the engine | PASS |
| recording starts and the engine clock runs | PASS |
| stop asks for confirmation before it is sent | PASS |
| recording stops after the confirmation | PASS |
| graphics fire and the state comes back from the engine | PASS |
| the appearance control cycles and re-themes | PASS |
| capability gate hides split when OBS cannot split | PASS |
| an unavailable preset is named and not offered | PASS |
| ISO readout shows a size and state per source | PASS |
| the version on screen is the version in package.json | PASS |
| the skip link is the first focusable element and moves focus to the surface | PASS |
| CUT works from the keyboard alone | PASS |
| a dropped link shows the lock banner | PASS |
| every control is locked while the link is down | PASS |

The recording-stop check waits for the engine's answer to reach the screen, up to 6 s, instead of sleeping a fixed time. That fixed sleep is what made an earlier run read 17/18.

## Two panels on one engine

`node scripts/two-panel.mjs`: 2/2, twice, 7 s per run. It proves a second panel follows the first's changes through deltas without being touched, and that a command carrying a version the engine has moved past is refused with STALE_VERSION and resynced. It has a 90 s watchdog that exits non-zero with a named failure rather than hanging.

## Low-end tablet

`node scripts/throttle.mjs`, 390x844, 6x CPU slowdown: frame cadence median 16.7 ms, p95 16.8 ms, tap to visible preview change 88-95 ms. Pass.

Screenshots: `<view>-<width>-<theme>.png` for the 48 cells and `walkthrough/*.png` for the driven steps, in the delivery folder. Each was opened and looked at.

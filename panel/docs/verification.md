# Verification

Measured on 18 December 2026 against the dev mock engine, on the built panel
(`npm run build && npm run preview`), Chrome headless, device scale factor 1,
at commit f33fdbd.

## What was measured

For every view, at 320, 390, 768 and 1440 wide, in light and dark:

- `overflow`: `documentElement.scrollWidth - clientWidth`. Anything above 0 is a horizontal overflow.
- `min font`: the smallest computed font size on any element that renders its own text.
- `min target`: the smallest width x height among every visible `button`, `a[href]`, `input`, `select`, `textarea`, `[role=button]`, `[role=slider]`, `[role=tab]`, `[role=switch]`.
- `clipped`: elements whose own text is wider than their box while the box hides the overflow, i.e. text cut off instead of wrapped.
- `controls`: how many interactive controls that page had.

## Results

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
| multiview | 320 | dark | 0 | 11px | 44x44 | 0 | 25 |
| multiview | 320 | light | 0 | 11px | 44x44 | 0 | 25 |
| multiview | 390 | dark | 0 | 11px | 44x44 | 0 | 25 |
| multiview | 390 | light | 0 | 11px | 44x44 | 0 | 25 |
| multiview | 768 | dark | 0 | 11px | 44x44 | 0 | 25 |
| multiview | 768 | light | 0 | 11px | 44x44 | 0 | 25 |
| multiview | 1440 | dark | 0 | 11px | 44x44 | 0 | 23 |
| multiview | 1440 | light | 0 | 11px | 44x44 | 0 | 23 |
| audio | 320 | dark | 0 | 11px | 44x44 | 0 | 37 |
| audio | 320 | light | 0 | 11px | 44x44 | 0 | 37 |
| audio | 390 | dark | 0 | 11px | 44x44 | 0 | 37 |
| audio | 390 | light | 0 | 11px | 44x44 | 0 | 37 |
| audio | 768 | dark | 0 | 11px | 44x44 | 0 | 37 |
| audio | 768 | light | 0 | 11px | 44x44 | 0 | 37 |
| audio | 1440 | dark | 0 | 11px | 44x44 | 0 | 35 |
| audio | 1440 | light | 0 | 11px | 44x44 | 0 | 35 |
| graphics | 320 | dark | 0 | 11px | 44x44 | 0 | 25 |
| graphics | 320 | light | 0 | 11px | 44x44 | 0 | 25 |
| graphics | 390 | dark | 0 | 11px | 44x44 | 0 | 25 |
| graphics | 390 | light | 0 | 11px | 44x44 | 0 | 25 |
| graphics | 768 | dark | 0 | 11px | 44x44 | 0 | 25 |
| graphics | 768 | light | 0 | 11px | 44x44 | 0 | 25 |
| graphics | 1440 | dark | 0 | 11px | 44x44 | 0 | 23 |
| graphics | 1440 | light | 0 | 11px | 44x44 | 0 | 23 |
| output | 320 | dark | 0 | 11px | 44x44 | 0 | 12 |
| output | 320 | light | 0 | 11px | 44x44 | 0 | 12 |
| output | 390 | dark | 0 | 11px | 44x44 | 0 | 12 |
| output | 390 | light | 0 | 11px | 44x44 | 0 | 12 |
| output | 768 | dark | 0 | 11px | 44x44 | 0 | 12 |
| output | 768 | light | 0 | 11px | 44x44 | 0 | 12 |
| output | 1440 | dark | 0 | 11px | 44x44 | 0 | 10 |
| output | 1440 | light | 0 | 11px | 44x44 | 0 | 10 |
| show | 320 | dark | 0 | 11px | 44x44 | 0 | 16 |
| show | 320 | light | 0 | 11px | 44x44 | 0 | 16 |
| show | 390 | dark | 0 | 11px | 44x44 | 0 | 16 |
| show | 390 | light | 0 | 11px | 44x44 | 0 | 16 |
| show | 768 | dark | 0 | 11px | 44x44 | 0 | 16 |
| show | 768 | light | 0 | 11px | 44x44 | 0 | 16 |
| show | 1440 | dark | 0 | 11px | 44x44 | 0 | 14 |
| show | 1440 | light | 0 | 11px | 44x44 | 0 | 14 |

48 combinations measured, 0 with a failure.

Every control is at least 44 x 44. No rendered text is below 11px. No page scrolls sideways at 320. No text is cut off: long source names, file paths and destination URLs wrap instead of clipping.

## Walkthrough

`node scripts/walkthrough.mjs` drives the real UI against the mock engine and asserts what the screen shows after each action, including the three capability-driven cases: a control the machine cannot support is absent, a preset it cannot perform is named but not offered, and the ISO readout carries a size and a state per source. Latest run on this commit: 18 of 18 checks passed.

| check | result |
| --- | --- |
| panel connects and takes a snapshot | PASS |
| tapping a source sets preview | PASS |
| TAKE moves preview to program | PASS |
| CUT switches program immediately | PASS |
| mute is sent and reflected back by the engine | PASS |
| recording starts and the engine clock runs | PASS |
| stop asks for confirmation before it is sent | PASS |
| recording stops after the confirmation | PASS |
| graphics fire and the state comes back from the engine | PASS |
| the appearance control cycles and re-themes | PASS |
| a dropped link shows the lock banner | PASS |
| every control is locked while the link is down | PASS |
| capability gate hides split when OBS cannot split | PASS |
| an unavailable preset is named and not offered | PASS |
| ISO readout shows a size and state per source | PASS |
| the version on screen is the version in package.json | PASS |
| the skip link is the first focusable element and moves focus to the surface | PASS |
| CUT works from the keyboard alone | PASS |

Under a 6x CPU slowdown at 390x844 (`node scripts/throttle.mjs`): frame cadence median 16.7 ms,
p95 16.8 ms, tap to visible preview change 95 ms. Pass.

`scripts/two-panel.mjs` (two panels on one engine) is written but not yet green: it fails on a
selector step before its two checks run. Do not read it as evidence until it passes.

Screenshots: `<view>-<width>-<theme>.png` for the 48 measurements and `walkthrough/*.png` for the driven steps, in the delivery folder. Each was opened and looked at.

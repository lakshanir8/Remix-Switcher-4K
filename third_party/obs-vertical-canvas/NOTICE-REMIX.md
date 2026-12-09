# Remix notice for this folder

This folder holds the source of **Vertical Canvas for OBS Studio** by Aitum, version 1.6.8
(https://github.com/Aitum/obs-vertical-canvas, tag 1.6.8). It is free software under the
GNU General Public License version 2. The full text is in `LICENSE` in this folder. All
original copyright notices in the source files are kept.

## Changes made by Remix (GPL v2 section 2a: changed files carry notice)
1. `vertical-canvas.cpp`: removed the automatic update check. The original called
   `https://api.aitum.tv/plugin/vertical?version=...&uuid=<OBS install id>` when OBS started.
   Our copy makes no network call by itself. Links the user clicks (help, website) are unchanged.
   The change as a patch: `../obs-vertical-canvas-patches/0001-remove-update-check.patch`.

Nothing else was changed. The rest of the source is as released.

## Source offer
This source is the source for any binary of this plugin that Remix ships. It is in the Remix
repository at `third_party/obs-vertical-canvas/`.

## Status
Compiled: see `docs/VERTICAL-CANVAS-BUILD.md` for what was built and tested.

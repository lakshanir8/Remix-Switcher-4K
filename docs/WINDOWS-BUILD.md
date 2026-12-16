# Building the Windows installer

## On his machine (one command)

Requirements: Windows 10 or 11 x64, Node.js 22 (the repo's CI uses 22), and a clone of this branch.

```
npm ci && npm run dist:win
```

That produces `dist/Remux UltraHD Setup 0.4.0.exe` (NSIS, x64, one-click, per-user, unsigned).

`dist:win` does three things in order:

1. `electron-vite build` builds the main, preload and renderer bundles into `out/`.
2. `node scripts/fetch-obs.mjs win` downloads the official OBS Studio Windows x64 zip, checks its SHA-256 against the value GitHub publishes for that asset, and unpacks it into `build/obs` and `build/obs-seed`. Those are shipped inside the installer.
3. `electron-builder --win nsis --x64` packages `out/` plus the OBS folders into the NSIS installer, using the `build` block in `package.json` (appId `org.remuxultrahd.app`, productName `Remux UltraHD`, `signAndEditExecutable: false`).

The installer is unsigned, so Windows SmartScreen will warn on first run. Signing needs a code-signing certificate; nothing in this repo has one.

## On CI

`.github/workflows/windows-installer.yml` runs the same `npm run dist:win` on a `windows-2022` runner and uploads `dist/*.exe` as the artifact `remux-ultra-hd-setup-x64`. It is dispatch-only, so it never runs on a push and never touches the default branch. Pass `release_tag` to also attach the exe to an existing release; leave it empty for an artifact only.

Actions minutes on a public repository are free, so the paid-minutes block that hits the private repos does not apply here.

## What cannot be built here

A Linux or macOS machine cannot produce this Windows installer as it stands: the NSIS target on a non-Windows host needs Wine, and `scripts/fetch-obs.mjs win` fetches a Windows binary. If a local build is ever needed off Windows, it has to go through the CI workflow or a Windows machine.

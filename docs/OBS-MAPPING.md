# Remux UltraHD to OBS mapping (tested against real OBS 30.2.3, obs-websocket 5.5.2, Linux x64)

Run the real-OBS test: start OBS with the WebSocket on, then `npx tsx tests/real/real-obs.ts ws://127.0.0.1:4455 [password]`.
The test only streams to a loopback RTMP sink (local ffmpeg), never to the internet.

| Remux UltraHD function | OBS request | Real OBS result |
|---|---|---|
| Connect, password | Identify + SHA-256 auth | pass (no/wrong password refused) |
| Preview / Program | SetCurrentPreviewScene / SetCurrentProgramScene | pass |
| MIX / AUTO | TriggerStudioModeTransition | pass (program/preview swap checked) |
| CUT | SetCurrentSceneTransition Cut + Trigger | pass |
| Transition list (7) | SetCurrentSceneTransition(+Duration) | pass, needs the bundled scene collection (Swipe, Slide, Stinger, Luma Wipe, Fade to Color cannot be created over WebSocket) |
| FTB | SetCurrentProgramScene "Black" | pass after setup creates the Black scene |
| Audio mute / gain / AUTO | SetInputMute / SetInputVolume on "<scene> Audio" inputs | pass, readback checked |
| Overlays | GetSceneItemId + SetSceneItemEnabled | pass (Logo, Score, Ticker, Lower third text sources) |
| REC start/stop/pause/resume | Start/Stop/Pause/ResumeRecord | pass, H.264 + AAC, mp4 and mkv files verified with ffprobe. Pause needs record quality other than "Same as stream" (profile sets Small) |
| Stream | SetStreamServiceSettings, Start/StopStream | pass to loopback RTMP: 1080p H.264 + AAC received |
| Video size | SetVideoSettings | pass |
| Picture in tiles | GetSourceScreenshot | pass |
| Pre-Flight | GetVersion, GetStats, GetInputKindList, GetProfileParameter, GetRecordDirectory, GetStreamServiceSettings ... | pass, also runs every 60 s in the background and logs changes to the Blackbox |

Not covered: NDI (needs the free NDI runtime and the DistroAV plugin), SRT/other protocols beyond RTMP, hardware encoders (NVENC, QSV, VideoToolbox), real cameras, Windows/macOS runs.

## Installer (Windows, NSIS, per-user)
`npm run dist:win` builds the app, downloads the official OBS Studio Windows x64 zip, checks its SHA-256 against the value GitHub publishes for the asset, unpacks it to `build/obs`, and packs it into `resources/obs` of the installer. At start the app checks the OBS binary against `MANIFEST.sha256`, seeds a private OBS config (random WebSocket password, Remix scene collection, record profile), starts OBS (`--portable`), and stops it on exit. Status of this build: `dist/win-unpacked` was produced and the bundle checked, the final Setup.exe compile did not finish inside the sandbox time limit, and nothing was run on Windows.

# Remix error codes

Shown on warning and failed rows in the startup check and, live, in the alert bar while streaming or recording. Click a code to open message, cause and fix. Startup rows with a problem open by themselves when the check ends. Source of truth: `src/renderer/errors.ts` (a test keeps this file in step). Raw technical detail goes to the app log, not to the screen.

## Startup check codes
These are matched from Pre-Flight check results, which read real OBS answers. Tested on the mock OBS only, not on Windows or macOS.

| Code | What it means | Likely cause | How to fix |
|---|---|---|---|
| RMX-OBS-001 | OBS program files not found or damaged. | The bundled OBS folder is missing, or it failed its file check. | Reinstall Remix, or point REMIX_OBS_DIR at a good OBS folder. |
| RMX-OBS-002 | This OBS is not the bundled one, so its files were not checked. | You are using your own OBS that was already running. | Fine for most uses. For the checked build, close OBS and press Retry so Remix starts its own. |
| RMX-WS-001 | Remix cannot talk to OBS. | OBS is not running, its WebSocket server is off, the port is busy, or OBS is frozen. | Press Restart OBS. With your own OBS: Tools > WebSocket Server Settings > Enable, port 4455. |
| RMX-GEN-001 | A check could not finish. | OBS answered in a form Remix did not expect, or did not answer. | Press Try again. If it repeats, restart OBS from Pre-Flight. |
| RMX-OBS-003 | OBS is too old. | Remix needs OBS 28 or newer. | Update OBS, or use the bundled one. |
| RMX-SET-001 | Some Remix scenes, inputs or overlays are missing in OBS. | First run, a different scene collection, or OBS refused a change. | Press Fix it. It only adds items and never deletes. |
| RMX-VID-001 | OBS refused the video size. | OBS is recording or streaming, so the size is locked. | Stop recording or streaming, then Retry. |
| RMX-VID-002 | The 9:16 plugin did not answer. | Aitum Vertical is not installed in this OBS, or its version does not fit this OBS. | Choose 16:9 only in the launcher, or install Aitum Vertical for your OBS version. |
| RMX-ENC-001 | The encoder is not confirmed. | OBS refused the setting, or it differs from your launcher choice. A hardware encoder is only proven by a test record. | Pick CPU (x264) in the launcher, or run Test my computer. |
| RMX-OUT-001 | OBS did not report record or stream status. | OBS is busy or the link dropped. | Retry. If it repeats, press Restart OBS. |
| RMX-TRN-001 | Some transitions are missing in OBS. | They come from the Remix scene collection, not the default one. | In OBS pick Scene Collection > Remix, or import assets/obs/Remix.template.json. |
| RMX-SRC-001 | No microphone or camera source type found. | No capture device is connected or the OBS plugin for it is missing. | Connect the device and add it in OBS. Placeholders work until then. |
| RMX-DSK-001 | Low disk space. | Under 10 GB warns, under 2 GB blocks. | Free space or change the OBS record folder. |
| RMX-CPU-001 | The CPU is already busy. | Other programs are using it. | Close other programs before going live. |
| RMX-STR-001 | No stream destination set. | No stream key in OBS. | Add it in OBS > Settings > Stream. Remix never stores it. |
| RMX-REC-001 | Recording pause is not available with this record quality. | Quality is "Same as stream". | Press Fix it (sets Small). |

## Live codes (streaming, recording, encoder, hardware)

| Code | Area | Signal source | What it means | Likely cause | How to fix |
|---|---|---|---|---|---|
| RMX-STR-002 | streaming | Real OBS code (libobs obs-defs.h) | The stream could not start. | OBS stopped the stream within 15 s of start. In OBS this is CONNECT_FAILED or INVALID_STREAM: wrong server URL, wrong or expired stream key, blocked network, or the platform refused the login. OBS WebSocket reports only the stop, so Remix cannot tell which one. | Check the server and stream key in OBS > Settings > Stream. Copy a fresh key from the platform. Test another network. |
| RMX-STR-003 | streaming | Real OBS code (libobs obs-defs.h) | The stream dropped by itself. | The stream stopped without you pressing stop (OBS DISCONNECTED): internet loss, the platform closed the connection, or the encoder failed. | Check the internet, then press Stream to go live again. Turn on auto reconnect in OBS > Settings > Advanced. |
| RMX-STR-004 | streaming | Real OBS WebSocket status/state (protocol.md) | OBS is reconnecting the stream. | OBS lost the connection and is retrying (state RECONNECTING). | Wait. If it does not return in a minute, check the internet. |
| RMX-STR-005 | streaming | OBS stats value, our threshold | The network is congested. | OBS reports output congestion above 0.3 (our threshold). Upload speed is too low for the bitrate. | Lower the bitrate or the resolution, or use a wired connection. |
| RMX-STR-006 | streaming | Remix rule (our threshold) | Frames are being dropped. | More than 1% of frames were skipped or dropped in the last minute (our threshold). | Lower the bitrate or the size. Close other programs. |
| RMX-ENC-002 | encoder | Real OBS code (libobs obs-defs.h) | The encoder is overloaded or failed. | OBS reported frames skipped due to encoding lag, or the encoder stopped (ENCODE_ERROR). | Switch to a hardware encoder in the launcher, or lower the size or fps. |
| RMX-CPU-002 | hardware | Remix rule (our threshold) | The CPU is nearly full while live. | OBS CPU use above 90% (our threshold). | Lower the size, switch to a hardware encoder, or close other programs. |
| RMX-REC-002 | recording | Real OBS code (libobs obs-defs.h) | The recording stopped by itself. | OBS stopped recording without you pressing stop (BAD_PATH, NO_SPACE or ENCODE_ERROR in OBS). | Check the record folder and free disk space, then start again. |
| RMX-REC-003 | recording | Remix rule (our threshold) | Disk space is running low during recording. | Under 5 GB free while recording (our threshold). | Free space now or change the record folder. |
| RMX-VCN-001 | vertical | Aitum plugin reply | The 9:16 canvas stopped answering. | The Aitum Vertical plugin did not answer a request. | Restart OBS from Pre-Flight, or continue with 16:9 only. |
| RMX-HW-001 | hardware | Remix rule (our threshold) | The test record with this encoder failed. | The chosen hardware encoder did not start. Driver missing, no such GPU, or the iGPU is disabled. | Pick CPU (x264) in the launcher. It works on every computer. |
| RMX-WS-002 | app | Real OBS WebSocket status/state (protocol.md) | OBS is not ready yet. | OBS WebSocket status 207 NotReady, right after OBS starts. | Wait a few seconds. Remix retries by itself. |
| RMX-OUT-002 | app | Real OBS WebSocket status/state (protocol.md) | That output is already running or not running. | OBS WebSocket status 500 OutputRunning, 501 OutputNotRunning, 502 OutputPaused, 503 OutputNotPaused. | Check the Record and Stream buttons match what OBS shows. |
| RMX-OUT-003 | app | Real OBS WebSocket status/state (protocol.md) | The output is disabled in OBS. | OBS WebSocket status 504 OutputDisabled. | Enable the output in OBS Settings > Output. |
| RMX-GEN-002 | app | Real OBS WebSocket status/state (protocol.md) | OBS refused a request. | An OBS WebSocket error status (for example 600 not found, 702 failed). Technical detail is in the log. | Retry. If it repeats, restart OBS from Pre-Flight. |

## Grounding
- OBS output result codes (libobs `obs-defs.h`): SUCCESS 0, BAD_PATH -1, CONNECT_FAILED -2, INVALID_STREAM -3, ERROR -4, DISCONNECTED -5, UNSUPPORTED -6, NO_SPACE -7, ENCODE_ERROR -8, HDR_DISABLED -9.
- OBS WebSocket does NOT send these numbers to clients. It sends only the state (STARTING, STARTED, STOPPING, STOPPED, RECONNECTING, RECONNECTED, PAUSED, RESUMED). So Remix infers: a stop within 15 s of start = RMX-STR-002, a stop later without a stop press = RMX-STR-003. It cannot tell a wrong key from a blocked network.
- WebSocket request statuses used: 207, 500 to 504, 600 to 703 (protocol.md RequestStatus).
- Not tested with a real failing stream. Only mapped from the sources above.

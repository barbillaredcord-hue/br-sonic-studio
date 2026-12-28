# DAW-07 — Mixing Console

Technical implementation validated in development; physical device acceptance pending.

## Architecture
- mixer.mjs: immutable channel gain, pan, mute/solo and master gain; timeline history and session validation.
- metering.mjs: offline peak/RMS, clipping and headroom.
- timeline-preview.mjs: per-channel rendering, pre-master meters, Float64 summation, master gain once, stereo PCM16 output.
- mixer-ui.mjs / mixer.css: responsive console, rendered meters, undo/redo through timeline.
- track-export.mjs: local ZIP, aligned WAV tracks and JSON manifest; Mixed honors channel controls, Dry bypasses them but retains clip edits. Master gain excluded. No source separation.
- IndexedDB persistence uses existing session contract.

## Evidence
CI [#18](https://github.com/barbillaredcord-hue/br-sonic-studio/actions/runs/52263865165), commit 1461bcac: 195 Node tests, 6 Chromium/WebKit tests, 4 deterministic benchmarks, zero failures.

| Tracks | Duration | Render ms | Process cumulative peak RSS MiB |
|---:|---:|---:|---:|
| 4 | 15 s | 103.13 | 98.61 |
| 8 | 30 s | 264.02 | 144.20 |
| 16 | 60 s | 719.04 | 203.21 |
| 32 | 60 s | 1117.61 | 280.21 |

Stress: 15 MIDI + 17 audio, 352 aggregate clip seconds. Linux offline rendering, not live audio latency. All scenarios zero clipping and matching SHA-256 across repeated renders.

## Limits and acceptance
32 tracks, 15 MIDI tracks, 128 clips, 60 seconds timeline, 360 aggregate clip seconds; track export 64 MiB PCM cap (not total memory). Meters update on render, not live playback. MIDI/drum synthesis remains provisional. Physical Mac/iPhone acceptance: create session, adjust gain/pan/mute/solo, verify meters and playback, save/reopen, export Mixed/Dry ZIP and inspect files. Preview deployment and physical acceptance not yet verified. No production/main or BR Audio Engine changes.

Next: DAW-06 depends on AE-05; DAW-08 depends on AE-06. Do not implement engine functionality here.

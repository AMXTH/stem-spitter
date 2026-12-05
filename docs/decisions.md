# Decisions made on the owner's behalf

Each line: the call, why, and how to change it.

- App name is "Stem Spitter", matching the repo name the owner chose. One-line change in `index.html`/manifest if "Splitter" is wanted on screen.
- Work happens on `main` because the repo was empty and GitHub Pages deploys from it.
- The GitHub token field lives in the Dev tools panel (gear tab), since the app has no other settings screen.
- Smoke tests run locally (Playwright); the Pages workflow runs unit tests then builds.
- Models are fetched at first use from Hugging Face at pinned revisions and cached on the phone (Cache API), not committed to the repo (keeps the repo small; GitHub caps files at 100 MB). Model downloads aren't user audio, so "nothing leaves the phone" still holds.
- Spike candidates: CAM++ speaker embeddings ("turns"), SepFormer 2-speaker at 8 kHz ("overlap"), Spleeter 2-stem ("voice / instrument"). Full 4-stem music models (HTDemucs, 180 MB) were left out as too heavy for a phone.

## Calibration (Task 8)
- A 2-second "get ready" cue comes before the room silence and before each source, so players have time to switch.
- If a take is too quiet, calibration pauses on that source with a red window. Redo (or tapping its window) re-runs just that one, then carries on.
- Any learned source can be redone by tapping its window once calibration finishes.

## Record, Review, Sessions (Tasks 9–11)
- The live windows match voices every half second, so who lights up lags by about 0.5 s.
- If the phone fills up mid-take, recording stops and keeps what it has, but doesn't split straight away (the stems need space too). Free some space, then tap SPLIT on the Sessions screen.
- Solo and Mute are for listening only. Export always contains every track. Mic presets apply to the tracks, not the mix.
- The zip is stored uncompressed: WAVs barely shrink, and it's faster on a phone.
- The first calibration downloads the voice model (29 MB), with a percentage on screen. The split models (52 MB) download in the background at the same time. After that they're cached.

## Known limits (v1)
- A split loads the whole recording into memory. Very long takes (around 45 minutes or more) may be too much for some phones.
- Overlapping voices (two people talking at once) stay shared between their tracks rather than being pulled apart. That depends on your spike scores.
- Setup: you name sources by typing straight into the next slot (it's outlined in that slot's colour). Tap VOICE/INSTR to switch, then +. A named slot can be renamed in place. (Fixed after the first phone test: the old separate NAME field was easy to miss.)

## First phone notes (#1–#6)
- #3 The lag was in the live windows. Measured with `tests/models/liveLag.test.ts`: the wrong window used to stay lit about 1.3 s per switch, now about 0.45 s. The live check now runs every 0.1 s on the last 0.5 s (on a slower phone the checks just run back to back). The final split measured clean (`spleeterLag`, `turnsLag`), so it's unchanged.
- #1 REC AGAIN keeps the lineup, mic choices and names. The old audio is dropped only when REC is pressed.
- #5 Presets were always per track; the UI now shows that. Added Dynamic: HP 90 Hz, +2 dB at 120 Hz, +5 dB at 5 kHz, −3 dB above 10 kHz, ratio 2.5. To be tuned by ear.
- #6 The deck uses native horizontal scroll with snapping plus a tilt/scale on the cards, so swiping feels like the phone's own scrolling.

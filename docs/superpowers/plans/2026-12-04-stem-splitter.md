# Stem Splitter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An installable phone web app that calibrates up to 4 sources, records them through one mic while live windows show who is playing, then splits the recording on-device into one WAV per source plus the mix, with mic-character presets, kept sessions, and four flippable skins.

**Architecture:** Vite + React + TypeScript PWA on GitHub Pages. Audio is captured by an AudioWorklet at 48 kHz mono and streamed to IndexedDB in 1-second chunks so nothing is lost. Live "who's active" comes from cheap matching of each frame against calibration fingerprints. After stop, a Web Worker runs the `Splitter` interface (local ONNX model now; the server "HQ pass" later implements the same interface). The UI is a tactile-gadget hardware kit driven by skin CSS variables.

**Tech Stack:** Vite 5, React 18, TypeScript 5, Zustand, idb (IndexedDB), onnxruntime-web (WebGPU with WASM fallback), fflate (zip), Vitest + fake-indexeddb, Playwright (smoke), GitHub Actions → Pages.

**Spec:** `docs/brief.md` (a copy of the published brief "Stem Splitter: design brief", https://claude.ai/artifact/VkWaCxQ68mXcJqJ5KMszHF, including the approved shots in `docs/shots/`).

## Global Constraints

- Repo: `AMXTH/stem-splitter`, public, Pages source = GitHub Actions. Hash routing.
- Device: the owner's Android phone (Chrome). Fits 360×640 and 640×360 with no sideways scroll; 44px minimum touch targets.
- Max **4 sources** per session, each tagged `voice` or `instrument`. Once calibrated, the lineup is locked.
- Calibration: **7 s** per source, plus **3 s** of room silence for the gate.
- Audio: **48 kHz, mono**. Exported as **24-bit WAV**. Every stem is the same length as the mix.
- Export zip: `<SessionName>_<YYYY-MM-DD>/00-MIX.wav`, `01-<NAME>.wav` … `04-<NAME>.wav`, shared through `navigator.share({files})`.
- Mic presets: `off | broadcast | condenser | ribbon`. Picked on Review and applied only on export.
- Gate: always on. The dial's centre is AUTO. The offset runs from **−5 to +5 steps of 3 dB** (my call, adjustable).
- Skins (A body on B background; FLIP swaps them): Cream brushed `#E7E2D7` / Black `#2A2D30` on `#1C1D1F`; Red `#CF3A3C` / Green `#2F9A5C`; Blue `#2F63C9` / Orange `#EC7A2C`; Violet `#6A4BC4` / Yellow `#F2C230`. Default skin: Cream/Black, flipped (graphite).
- Source window colours are fixed across skins: amber `#F2B632`, teal `#4FC9BD`, rose `#EF7193`, blue `#8FB1FF`.
- Lighting: one centre light, front-on. Thin dark outline and a halo all round, a hover drop shadow, and the bottom lip kept (see `docs/shots/skins.jpg`).
- Hold-to-confirm for export and delete. One Meter/Wave switch for all four windows.
- Nothing leaves the phone in version 1 (the only network calls are the Dev tools notes going to GitHub Issues).
- The Dev tools notes panel (app-dev-harness) is in from the first build and kept separate from app content.
- Keep `docs/decisions.md` updated with every call made on the owner's behalf.

## Review Focus

1. **Mic permission denied or no mic.** Setup shows a red LED with "Mic blocked: allow in Chrome site settings" and no crash. Tested in Task 4.
2. **The screen locks or the app is backgrounded mid-recording.** The chunks already written survive, and on reopen the session shows as `interrupted` with its audio playable and splittable. Tested in Task 4 / Task 9.
3. **Storage fills up during recording** (`QuotaExceededError`). Recording stops cleanly, keeps everything saved so far, and shows a storage warning. Tested in Task 4.
4. **The app closes while splitting.** On reopen the session is still `splitting`, the raw mix is intact, and it offers "Resume split". Tested in Task 6 / Task 11.
5. **A calibration take that is silent or too quiet** (RMS below −45 dBFS). It is not marked learned, the window flashes red, and the source must redo it. Tested in Task 5 / Task 8.

---

### Task 0: Repo, shell, deploy, Dev tools panel

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `public/manifest.webmanifest`, `public/icons/*`, `src/main.tsx`, `src/App.tsx`, `src/router.ts`, `.github/workflows/deploy.yml`, `docs/brief.md`, `docs/shots/*`, `docs/decisions.md`
- Create (ported from app-dev-harness `assets/devtools/`): `src/devtools/{probe,store,github,ratings,reviews}.ts`, `src/devtools/NotesTab.tsx`, `src/devtools/notes.css`, `src/devtools/reviews.json`
- Test: `tests/unit/devtools.github.test.ts`, `tests/smoke/smoke.spec.ts`

**Interfaces:**
- Produces: `useProbe.getState().set(ctx: {route: string; screen: string; sessionId?: string; phase?: string})`. Routes: `#/` (Sessions), `#/setup`, `#/calibrate/:id`, `#/record/:id`, `#/review/:id`. Set `REPO = 'AMXTH/stem-splitter'`. Rate-tab gadgets: `['Calibrate','Record','Gate dial','Meter/Wave','Review','Export','Skins']`.

- [ ] **Step 1:** The owner creates the public repo `AMXTH/stem-splitter` and adds it to this session (I can't create repos from here). Clone it.
- [ ] **Step 2:** Scaffold Vite React-TS with the PWA manifest (name "Stem Splitter", display `standalone`, theme `#1C1D1F`) and hash router. Add stub screens that render their names.
- [ ] **Step 3: Write failing test** `github.test.ts`: `createIssue` with an injected fetch posts to `/repos/AMXTH/stem-splitter/issues` with labels `['dev-note', tag]`, and adds `'high-priority'` when the note is flagged.
- [ ] **Step 4:** Port the devtools files, retheme the panel as a graphite body with pad tabs, and put the token field in a Settings sheet. Run `npx vitest run tests/unit/devtools.github.test.ts`. Expected: PASS.
- [ ] **Step 5: Write smoke test** `smoke.spec.ts`: for each route at 360×640 and 640×360, there are no page errors and `scrollWidth <= innerWidth`, and the Dev tools tab is visible.
- [ ] **Step 6:** Add `deploy.yml` (build → upload-pages-artifact → deploy-pages). Copy the brief and shots into `docs/`. Run `npx playwright test --trace off`. Expected: PASS.
- [ ] **Step 7:** Commit `chore: app shell, PWA, Pages deploy, dev tools panel` and push. Tell the owner the Pages setting click and the token steps.

### Task 1: Separation spike (go/no-go before the UI)

**Files:**
- Create: `spike/index.html`, `spike/spike.ts`, `spike/README.md`, `public/models/` (downloaded model files, with their licences noted in README)
- Modify: `vite.config.ts` (add the spike as a second entry, served at `/spike/`)

**Interfaces:**
- Produces: the decision recorded in `docs/decisions.md`: which voice model and which instrument model, input frame size, realtime factor on the phone, and the approach for matching each output to an enrolled source.

- [ ] **Step 1:** Build a bare page with these steps: enroll A (7 s), enroll B (7 s), record 30 s, split, then play each output with its ⏱ processing time.
- [ ] **Step 2:** Candidates to benchmark, each exported to ONNX and run in onnxruntime-web:
  - (a) A speaker-embedding model (an ECAPA-class model, under 10 MB) with per-frame assignment and soft masking. This is the turn-taking baseline.
  - (b) A small 2-speaker separation model, with each output assigned to the enrolled speaker of nearest embedding (cosine).
  - (c) For instruments, a light music-source model that runs in under 1× realtime on the phone.
- [ ] **Step 3:** Deploy and have the owner run it on their phone with a 2-voice take and a voice + instrument take. Record realtime factor, peak memory, and the owner's 1–5 score per output.
- [ ] **Step 4:** Write the choice in `docs/decisions.md`. **Stop and report to the owner if no candidate scores at least 3 on turn-taking voices**, because the brief's success line depends on it.
- [ ] **Step 5:** Commit `spike: on-device separation benchmark` and push.

### Task 2: Audio core: levels, WAV encode

**Files:**
- Create: `src/audio/types.ts`, `src/audio/levels.ts`, `src/export/wav.ts`
- Test: `tests/unit/levels.test.ts`, `tests/unit/wav.test.ts`

**Interfaces:**
- Produces:
  - `type SourceKind = 'voice'|'instrument'`
  - `interface Source {id: string; name: string; kind: SourceKind; color: string; profile?: Float32Array; micPreset: Preset; mute: boolean; solo: boolean}`
  - `type Preset = 'off'|'broadcast'|'condenser'|'ribbon'`
  - `const SR = 48000`
  - `rms(x: Float32Array): number`
  - `dbfs(x: Float32Array): number` (returns `-Infinity` for silence)
  - `encodeWav(samples: Float32Array, sr: number, bits: 16|24 = 24): Uint8Array`

- [ ] **Step 1: Failing tests:**
  - `dbfs` of a full-scale sine is about −3.01 (±0.05), and of zeros is `-Infinity`.
  - `encodeWav` of 48,000 samples at 24-bit has byte length 44 + 144,000. The header reads `RIFF`/`WAVE`, format 1, 1 channel, rate 48000, 24 bits. Sample 1.0 encodes as `0x7FFFFF` and −1.0 as `0x800000`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/levels.test.ts tests/unit/wav.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3:** Implement. Clamp samples to [−1, 1] before quantising.
- [ ] **Step 4:** Re-run. Expected: PASS. Commit `feat: levels and 24-bit WAV encoder`.

### Task 3: Session storage

**Files:**
- Create: `src/store/sessions.ts`
- Test: `tests/unit/sessions.test.ts` (uses `fake-indexeddb/auto`)

**Interfaces:**
- Consumes: `Source`, `SR` (Task 2)
- Produces:
  - `type SessionStatus = 'setup'|'calibrated'|'recording'|'interrupted'|'splitting'|'ready'|'error'`
  - `interface Session {id: string; name: string; createdAt: number; durationSec: number; sampleRate: number; sources: Source[]; noiseFloorDb?: number; gateOffset: number; activity: Uint8Array /* 4 bytes per 50 ms frame, 0–255 */; status: SessionStatus; splitProgress?: number}`
  - `createSession(name?: string): Promise<Session>` (default name `Session NN`, counting up)
  - `saveSession(s: Session): Promise<void>`
  - `getSession(id: string): Promise<Session|undefined>`
  - `listSessions(): Promise<Session[]>` (newest first)
  - `deleteSession(id: string): Promise<void>` (removes the session, its chunks and its stems)
  - `appendChunk(id: string, idx: number, pcm: Float32Array): Promise<void>`
  - `readMix(id: string): Promise<Float32Array>` (concatenates the chunks in order)
  - `saveStem(id: string, sourceId: string, pcm: Float32Array): Promise<void>`
  - `readStem(id: string, sourceId: string): Promise<Float32Array|undefined>`
  - `storageEstimate(): Promise<{usedMB: number; quotaMB: number}>`

- [ ] **Step 1: Failing tests:**
  - Create two sessions and they're named "Session 01" and "Session 02", listed newest first.
  - Append chunks 0, 1 and 2, and `readMix` returns their concatenation in that order.
  - `deleteSession` leaves no chunk or stem keys behind.
- [ ] **Step 2:** Run `npx vitest run tests/unit/sessions.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement with `idb`, using stores `sessions`, `chunks` (key `[id, idx]`) and `stems` (key `[id, sourceId]`).
- [ ] **Step 4:** Re-run. Expected: PASS. Commit `feat: IndexedDB session storage`.

### Task 4: Capture (AudioWorklet → chunks), wake lock, failure paths

**Files:**
- Create: `src/audio/capture.ts`, `src/audio/capture-worklet.js`
- Test: `tests/unit/capture.test.ts` (fake `MediaStream` and worklet port)

**Interfaces:**
- Consumes: `appendChunk`, `saveSession` (Task 3)
- Produces:
  - `startCapture(opts: {sessionId: string; onFrame: (frame: Float32Array) => void /* 2400 samples = 50 ms */}): Promise<Capture>`
  - `interface Capture {stop(): Promise<{durationSec: number}>; readonly state: 'running'|'stopped'|'failed'}`
  - `class MicBlockedError`, `class StorageFullError`
  - Mic constraints: `{echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1, sampleRate: 48000}`, so that the gate is ours.

- [ ] **Step 1: Failing tests:**
  - If `getUserMedia` rejects with `NotAllowedError`, the call rejects with `MicBlockedError`.
  - 20 frames of 2400 samples produce exactly 1 chunk write (48,000 samples).
  - If `appendChunk` throws `QuotaExceededError`, capture stops, `state === 'failed'`, a `StorageFullError` is surfaced, and the session status becomes `interrupted` with the chunks before it kept.
  - Firing `visibilitychange` (to hidden) flushes the partial chunk immediately.
- [ ] **Step 2:** Run `npx vitest run tests/unit/capture.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. The worklet posts 128-sample blocks, and the main thread batches them into 50 ms frames and 1 s chunks. Request `navigator.wakeLock.request('screen')` on start and release it on stop.
- [ ] **Step 4:** Re-run. Expected: PASS. Commit `feat: resilient mic capture`.

### Task 5: Fingerprints, live activity, gate

**Files:**
- Create: `src/sep/fingerprint.ts`, `src/sep/activity.ts`, `src/sep/gate.ts`
- Test: `tests/unit/fingerprint.test.ts`, `tests/unit/activity.test.ts`, `tests/unit/gate.test.ts`

**Interfaces:**
- Consumes: `rms`, `dbfs` (Task 2). Embedding model from Task 1's decision, behind `embed(frame: Float32Array): Float32Array`.
- Produces:
  - `learnProfile(take: Float32Array, sr: number): {ok: true; profile: Float32Array} | {ok: false; reason: 'too-quiet'}` (rejects a take whose active-frame RMS is below −45 dBFS)
  - `matchFrame(frame: Float32Array, profiles: Float32Array[], floorDb: number): number[]` (activity 0..1 per source, 0 when the frame is under the gate)
  - `smooth(prev: number[], next: number[], attack = 0.5, release = 0.08): number[]`
  - `measureNoiseFloor(silence: Float32Array): number` (90th-percentile frame dBFS)
  - `gateThresholdDb(floorDb: number, offset: number): number` (`floorDb + 6 + offset*3`, with `offset` clamped to −5..5)
  - `applyGate(x: Float32Array, thresholdDb: number, sr: number): Float32Array` (5 ms attack, 120 ms release, −40 dB range)

- [ ] **Step 1: Failing tests:**
  - A silent take gives `{ok: false, reason: 'too-quiet'}`.
  - With two synthetic "voices" (sines at 140 Hz + harmonics and 230 Hz + harmonics), a frame of voice B scores B > A by at least 0.3 once `embed` is stubbed by a spectral-centroid feature.
  - `gateThresholdDb(-60, 0) === -54` and `gateThresholdDb(-60, 9) === -39` (clamped to 5).
  - Under `smooth`, a single-frame spike only reaches 0.5 (no flicker).
  - `applyGate` attenuates a −70 dBFS hiss by at least 35 dB with the threshold at −54.
- [ ] **Step 2:** Run `npx vitest run tests/unit/fingerprint.test.ts tests/unit/activity.test.ts tests/unit/gate.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. Make `embed` injectable so tests stub it and the app loads the ONNX model.
- [ ] **Step 4:** Re-run. Expected: PASS. Commit `feat: fingerprints, live activity, auto gate`.

### Task 6: Splitter interface + worker

**Files:**
- Create: `src/sep/splitter.ts`, `src/sep/local-splitter.ts`, `src/sep/split.worker.ts`, `src/sep/runSplit.ts`
- Test: `tests/unit/runSplit.test.ts`

**Interfaces:**
- Consumes: `readMix`, `saveStem`, `saveSession` (Task 3); `applyGate`, `gateThresholdDb` (Task 5)
- Produces:
  - `interface Splitter {split(mix: Float32Array, sr: number, sources: {id: string; kind: SourceKind; profile: Float32Array}[], onProgress: (p: number) => void): Promise<Record<string, Float32Array>>}`
  - `LocalSplitter implements Splitter` (the Task 1 models, run in the worker)
  - `runSplit(sessionId: string, splitter: Splitter): Promise<void>`. It sets status to `splitting`, persists `splitProgress` at least every 5%, gates each stem, saves the stems, then sets status to `ready` (or `error` with the mix untouched).

- [ ] **Step 1: Failing tests (with a fake splitter):**
  - Stems are saved for each source, every one equal in length to the mix, and the status ends as `ready`.
  - If the splitter throws, the status is `error` and `readMix` is unchanged.
  - Progress is saved at least every 5%.
  - Calling `runSplit` on a session already in `splitting` restarts it cleanly (the resume path).
- [ ] **Step 2:** Run `npx vitest run tests/unit/runSplit.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. Pad or trim stems to the mix length.
- [ ] **Step 4:** Re-run. Expected: PASS. Commit `feat: splitter seam and background split`.

### Task 7: Hardware kit + skins

**Files:**
- Create: `src/ui/hw/{Body,MeterWindow,Knob,Pad,HoldButton,LatchKey,SlideSwitch,Led,Lcd,SkinPicker}.tsx`, `src/ui/hw/hw.css`, `src/ui/skins.ts`, `src/store/skin.ts`, `src/screens/Gallery.tsx` (route `#/gallery`, dev only)
- Test: `tests/unit/skin.test.ts`, `tests/smoke/gallery.spec.ts`

**Interfaces:**
- Produces:
  - `SKINS: {id: 'cream'|'redgreen'|'blueorange'|'violetyellow'; a: string; b: string; aBrushed?: boolean}[]` (values from Global Constraints)
  - `useSkin(): {skinId; flipped: boolean; setSkin(id); flip()}`, with the flip state remembered per skin and persisted in localStorage
  - `skinVars(skinId, flipped): Record<string,string>` giving `--b` (body), `--tbl` (background, the colour mixed 86% with black), `--bink`, `--bmute`, `--edge`, `--bloom`
  - Components:
    - `<MeterWindow color name mode:'meter'|'wave' level dim/>`
    - `<Knob value min max onChange center?/>` (with a detent at `center`; `role="slider"`, arrow keys)
    - `<HoldButton ms=1200 onConfirm/>`
    - `<LatchKey down onToggle/>`
    - `<SkinPicker/>` (collapsed: current split dot with ▾ plus FLIP; tap opens all four; picking one collapses it)

- [ ] **Step 1: Failing tests:**
  - `skinVars('redgreen', false)['--b'] === '#CF3A3C'`, and when flipped it's `'#2F9A5C'`.
  - Flipping red/green, switching to blue/orange and back still shows red/green flipped.
  - The default is `cream`, flipped.
  - Body ink contrast against `--b` is at least 4.5:1 for every skin and state (computed).
- [ ] **Step 2:** Run `npx vitest run tests/unit/skin.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement. Port the materials from the mockup CSS (`docs/shots`; the source is in the brief's mockup page): centre light, outline plus halo, hover shadow, bottom lip, brushed overlay for cream. Pads act on `pointerdown` and swallow the ghost click.
- [ ] **Step 4:** Smoke test `gallery.spec.ts`: screenshot `#/gallery` for every skin and flip state at 360×640 with no page errors. Compare by eye against `docs/shots/skins.jpg` and send the shots to the owner.
- [ ] **Step 5:** Commit `feat: hardware kit and skins`.

### Task 8: Setup + Calibrate screens

**Files:**
- Create: `src/screens/Setup.tsx`, `src/screens/Calibrate.tsx`, `src/screens/useCalibration.ts`
- Test: `tests/unit/useCalibration.test.ts`

**Interfaces:**
- Consumes: `createSession`, `saveSession`; `startCapture`; `learnProfile`, `measureNoiseFloor`; kit components
- Produces:
  - `useCalibration(session)` returning `{step: 'room'|number /* source index */|'done'; secondsLeft: number; learned: boolean[]; failed: number|null; start(); redo(i)}`
  - "Lock & Rec" is enabled only when `learned.every(Boolean)` and the noise floor is set.

- [ ] **Step 1: Failing tests (fake timers, fake capture):**
  - The sequence is room 3 s, then sources 1..n at 7 s each.
  - A too-quiet take sets `failed = i` and leaves `learned[i] = false`.
  - `redo(i)` re-runs only that source.
  - Setup refuses a 5th source and a blank name.
- [ ] **Step 2:** Run `npx vitest run tests/unit/useCalibration.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the screens to match `docs/shots/calibrate.jpg`: countdown ring, LED strip (learned / listening / next), Redo pad, dim Lock & Rec. A blocked mic shows the red-LED message from Review Focus 1.
- [ ] **Step 4:** Re-run and add both routes to the smoke test. Expected: PASS. Commit `feat: setup and calibration`.

### Task 9: Record screen

**Files:**
- Create: `src/screens/Record.tsx`, `src/screens/useRecorder.ts`
- Test: `tests/unit/useRecorder.test.ts`

**Interfaces:**
- Consumes: `startCapture`; `matchFrame`, `smooth`, `gateThresholdDb`; `saveSession`; `runSplit` + `LocalSplitter`
- Produces: `useRecorder(session)` returning `{running; elapsedSec; sizeMB; activity: number[]; gateOffset; setGateOffset(n); viewMode: 'meter'|'wave'; setViewMode(m); toggle()}`. `viewMode` is persisted globally.

- [ ] **Step 1: Failing tests:**
  - `toggle()` twice gives start then stop. On stop the status is set to `splitting` and `runSplit` is called once.
  - The activity byte array grows by 4 bytes per 50 ms frame.
  - The gate offset is clamped to −5..5 and saved to the session.
  - A `StorageFullError` stops recording and sets the warning flag.
- [ ] **Step 2:** Run `npx vitest run tests/unit/useRecorder.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement to match `docs/shots/record-wave.jpg`:
  - Four windows, 2×2, each dimmed below 0.15 activity.
  - Waveforms scroll from the live frames; the needle view maps level to an angle from −45° to +45°.
  - A Meter/Wave slide switch, a gate knob with its centre detent labelled "AUTO ±n", and a latching REC key.
  - Animation runs only while recording, and respects reduced motion.
- [ ] **Step 4:** Re-run and add the route to the smoke test. Expected: PASS. Commit `feat: record screen`.

### Task 10: Review, presets, export

**Files:**
- Create: `src/screens/Review.tsx`, `src/export/presets.ts`, `src/export/zip.ts`, `src/audio/player.ts`
- Test: `tests/unit/zip.test.ts`, `tests/unit/presets.test.ts`

**Interfaces:**
- Consumes: `readMix`, `readStem`, `encodeWav`, `getSession`, `saveSession`
- Produces:
  - `PRESETS: Record<Preset, {hpHz: number; lowShelf: [hz, db]; presence: [hz, db, q]; highShelf: [hz, db]; compRatio: number; drive: number}>`. Starting values (my call, tune by ear):
    - `broadcast`: HP 80 Hz, +2 dB at 150 Hz, +4 dB at 3.5 kHz, −1 dB at 10 kHz, ratio 3, drive 0.1
    - `condenser`: HP 40 Hz, 0 dB, +2 dB at 5 kHz, +3 dB at 12 kHz, ratio 1.5, drive 0
    - `ribbon`: HP 30 Hz, +3 dB at 200 Hz, −1 dB at 4 kHz, −4 dB at 9 kHz, ratio 1.2, drive 0.2
  - `renderPreset(x: Float32Array, sr: number, p: Preset): Promise<Float32Array>` (an OfflineAudioContext chain; `off` returns the input unchanged)
  - `exportName(session): string` → `"Band-Practice-04_2026-12-04"` (spaces become `-`; strip `/\:*?"<>|`)
  - `buildZip(session, mix, stems: Record<id, Float32Array>): Promise<Blob>`
  - `shareZip(blob, name)` (`navigator.share({files: [new File([blob], name + '.zip')]})`; if `canShare` is false, falls back to an `<a download>`)

- [ ] **Step 1: Failing tests:**
  - The zip entries are exactly `Band-Practice-04_2026-12-04/00-MIX.wav`, `…/01-JAY.wav`, `…/02-MIA.wav`.
  - Every WAV is the same byte length.
  - A source name containing `/` is sanitised.
  - `renderPreset(x, sr, 'off')` returns the input samples unchanged.
- [ ] **Step 2:** Run `npx vitest run tests/unit/zip.test.ts tests/unit/presets.test.ts`. Expected: FAIL (`renderPreset` is tested with a stubbed OfflineAudioContext; its sound is checked by ear in Step 5).
- [ ] **Step 3:** Implement Review to match `docs/shots/review.jpg`: track strips with S/M pads, a shared playhead, a preset row for the selected track previewed live through Web Audio nodes, transport, and a hold-to-export ring.
- [ ] **Step 4:** Re-run and add the route to the smoke test. Expected: PASS.
- [ ] **Step 5:** Deploy. The owner listens to each preset on a real take; note their changes as dev-notes. Commit `feat: review, mic presets, export`.

### Task 11: Sessions home

**Files:**
- Create: `src/screens/Sessions.tsx`
- Test: `tests/unit/sessionsScreen.test.tsx`

**Interfaces:**
- Consumes: `listSessions`, `deleteSession`, `storageEstimate`, `runSplit`, `<SkinPicker/>`, `<HoldButton/>`

- [ ] **Step 1: Failing tests:**
  - Rows show name, date, length, size and source-colour dots.
  - Hold-to-delete removes a row, and a tap alone does not.
  - An `interrupted` or `splitting` session shows "Resume split", which calls `runSplit`.
  - The storage gauge renders `usedMB / quotaMB`.
- [ ] **Step 2:** Run `npx vitest run tests/unit/sessionsScreen.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement. The skin picker sits at the top, and a big "New session" pad leads to Setup.
- [ ] **Step 4:** Re-run, then run the full `npx vitest run` and `npx playwright test --trace off`. Expected: all PASS. Add review entries to `reviews.json`. Commit `feat: sessions home`, push, deploy, and tell the owner what to try first.

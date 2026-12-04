# Decisions made on the owner's behalf

Each line: the call, why, and how to change it.

- App name is "Stem Spitter", matching the repo name the owner chose. One-line change in `index.html`/manifest if "Splitter" is wanted on screen.
- Work happens on `main` because the repo was empty and GitHub Pages deploys from it.
- The GitHub token field lives in the Dev tools panel (gear tab), since the app has no other settings screen.
- Smoke tests run locally (Playwright); the Pages workflow runs unit tests then builds.
- Models are fetched at first use from Hugging Face at pinned revisions and cached on the phone (Cache API), not committed to the repo (keeps the repo small; GitHub caps files at 100 MB). Model downloads aren't user audio, so "nothing leaves the phone" still holds.
- Spike candidates: CAM++ speaker embeddings ("turns"), SepFormer 2-speaker at 8 kHz ("overlap"), Spleeter 2-stem ("voice / instrument"). Full 4-stem music models (HTDemucs, 180 MB) were left out as too heavy for a phone.

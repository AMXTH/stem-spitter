# Decisions made on the owner's behalf

Each line: the call, why, and how to change it.

- App name is "Stem Spitter", matching the repo name the owner chose. One-line change in `index.html`/manifest if "Splitter" is wanted on screen.
- Work happens on `main` because the repo was empty and GitHub Pages deploys from it.
- The GitHub token field lives in the Dev tools panel (gear tab), since the app has no other settings screen.
- Smoke tests run locally (Playwright); the Pages workflow runs unit tests then builds.

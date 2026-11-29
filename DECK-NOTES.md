# Deck build notes (internal)

Purpose: keep the tool-guide deck in sync with the hub.

- Source of truth: `index.html` tool cards (`data-zh` / `data-en`).
- Generator: `scripts/build_deck.py` (python3, needs beautifulsoup4, python-pptx, pillow — venv at `.venv`).
- Outputs:
  - `assets/deck/maths-hub-tools-guide.pptx` (24 slides, downloadable)
  - `assets/deck/slides-data.json` (web viewer data for `deck.html`)
  - `assets/deck/deck-manifest.json` (version hash, build time, counts)
- Screenshots: `assets/screenshots/<slug>.png` captured with Playwright + `/usr/bin/chromium`.
- Detail copy: `DETAIL` dict in the generator, keyed by `host/path` (github.io tools need the path!).
- Auto-update: `.github/workflows/build-deck.yml` runs the generator on push when
  `index.html` / `guide.md` / generator / screenshots change, then commits the rebuilt
  assets back to `main` so GitHub Pages serves the new deck.

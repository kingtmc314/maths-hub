# Deck build notes

Purpose: keep the tool-guide deck, QR codes and guide navigation in sync with the hub.

- Tool source of truth: `index.html` external tool cards (`data-zh` / `data-en`).
- Guide ordering source: the existing `.sidebar-nav` in `guide.html`.
- Build: `.venv/bin/python scripts/build_deck.py`.
- Dependencies: `beautifulsoup4`, `python-pptx`, `pillow`, `qrcode[pil]`, `zxing-cpp`.
- `scripts/sync_guide_navigation.py` generates a complete, sequential static overview from the sidebar. `guide-navigation.js` performs the same sync before bilingual initialisation in the browser, so a manually inserted badge cannot cause a duplicate number.
- `scripts/sync_guide_markdown.py` aligns Markdown tool numbering and stable anchors with the HTML guide. Other-tool details remain linked to the HTML guide.
- `scripts/add_deck_qr.py` modifies the actual saved PPTX in place, adding one clickable QR code per exact tool URL. Non-other tools get codes on their category cards; other tools get four per appended QR directory page. Counts and page totals are calculated from the data, not hard-coded.
- Each QR image and embedded PPTX code is decoded and checked against its exact URL, including deep paths and query strings.
- Outputs:
  - `assets/deck/maths-hub-tools-guide.pptx` (26 slides and 33 tool QR codes as of this update).
  - `assets/deck/slides-data.json` (web viewer data, including each tool's `qr` asset).
  - `assets/deck/deck-manifest.json` (source hash, build time, actual counts).
  - `assets/deck/qr/*.png` (deterministic QR images).
- The web viewer displays the actual slide/tool counts from the manifest and shows a QR code for every tool.
- Screenshots: `assets/screenshots/<slug>.png`, captured from real interfaces.
- Feature copy: `DETAIL` dictionary in the generator, keyed by `host/path` for shared GitHub Pages hosts.
- Regression checks: `python3 scripts/test_guide_and_qr.py` tests desktop/mobile guide numbers, links, bilingual labels, QR image loading and horizontal layout.

## GitHub Actions status

`.github/workflows/build-deck.yml` is prepared locally, including QR dependencies and guide sync. It has not been pushed because the current GitHub credential lacks workflow write permission. It is NOT enabled remotely. Until that permission is available, run the build and push the generated website/deck assets together. Do not describe push-triggered remote rebuilding as already operational.

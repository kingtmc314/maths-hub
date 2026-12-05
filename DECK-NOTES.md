# Deck build notes

Purpose: keep the tool-guide deck, QR codes and guide navigation in sync with the hub.

- Tool source of truth: `index.html` external tool cards (`data-zh` / `data-en`).
- Guide ordering source: the existing `.sidebar-nav` in `guide.html`.
- Build: `.venv/bin/python scripts/build_deck.py`.
- Dependencies: `beautifulsoup4`, `python-pptx`, `pillow`, `qrcode[pil]`, `zxing-cpp`.
- `scripts/sync_guide_navigation.py` generates a complete, sequential static overview from the sidebar and updates tool counts in the homepage/guide deck copy. `guide-navigation.js` performs the same overview sync before bilingual initialisation in the browser.
- `scripts/sync_guide_markdown.py` aligns Markdown tool numbering and stable anchors with the HTML guide. Other-tool details remain linked to the HTML guide.
- Category order: learning resources, Core strands, M2 strands, then other tools. Each resource/Core/M2 tool has one category page containing its complete real screenshot, bilingual features and clickable QR code. There are no separate screenshot-tour pages.
- Screenshots retain their original aspect ratio and content, using contain rather than cropping. Named picture metadata records the exact tool URL and original PNG source. The web viewer uses the same category/subcategory assignments and full screenshots.
- `scripts/add_deck_qr.py` modifies the actual saved PPTX in place. Screenshot cards have explicit QR slots, so augmentation does not resize text or screenshots. Other tools have four codes per directory page immediately after their comparison table. Counts and page totals are calculated from the data, not hard-coded.
- QR augmentation is repeat-safe, including deleting middle directory slides, renumbering internal slide parts, re-creating directory pages and updating footer numbers.
- Each QR image and embedded PPTX code is decoded and checked against its exact URL, including paths and query strings, at 96 and 150 DPI.
- Outputs:
  - `assets/deck/maths-hub-tools-guide.pptx` (actual slide/tool counts are in the manifest).
  - `assets/deck/slides-data.json` (web viewer data, including each tool's `shot`, `qr` and bilingual subcategory fields).
  - `assets/deck/deck-manifest.json` (source/screenshot hash, build time, actual counts, including `shot_count`).
  - `assets/deck/qr/*.png` (deterministic QR images).
- Screenshots: `assets/screenshots/<slug>.png`, captured from real interfaces; source URLs are recorded in `assets/screenshots/index.json`.
- Refresh all referenced screenshots before a visual update with `python3 scripts/capture_screenshots.py --concurrency 3`. It uses new browser contexts, disables network cache, blocks service workers, waits for visible content and preserves the previous file on failure. A failed capture must be resolved before rebuilding.
- New tools can be captured with `--slug <indexed-slug>` before their first deck build. For staged Hub home/guide screenshots, use `--hub-base-url http://127.0.0.1:<preview-port>/ --slug hub-home --slug hub-guide` against a temporary local server; the capture record preserves the actual preview URL rather than claiming it was already published.
- `assets/screenshots/capture-manifest.json` records source URL, capture time and SHA-256. The builder checks each referenced PNG against that record and shows the complete screenshot refresh time in the manifest/web viewer. The capture command does not log in or submit anything.
- Web screenshots and all existing PowerPoint download links include the current manifest version as a query parameter, preventing mobile browsers from displaying cached older assets after deployment.
- MathEagle is listed as 數學飛鷹計劃 / Mathematics Enrichment Scheme. Its public page describes original DSE-style practice and learning records; sign-in is restricted to `@hoyu.edu.hk` school email. The screenshot is of its public home page, not a signed-in account.
- DualCalc 計算機工作室 / DualCalc Calculator Workbench is a learning resource at `https://mathcalc.kingaihome.org/`. Its public workbench, library, studio, manual and export pages were checked on 2026-12-03. It simulates two Casio models, provides keypad demos, program editing and A4 PDF handbooks. This is a non-official simulator, not certified by CASIO/HKEAA; byte usage is estimated and important results/programs must be checked on a real calculator.
- 圓錐曲線視覺化工作室 / Conic Sections Studio is under M2 Algebra after Vectors at `https://kingtmc314.github.io/conic-sections-visualizer/`. Checked and captured from its live public 3D/2D interface on 2026-12-04. Covers conic and degenerate-section presets, Dandelin spheres, locus/optical reflection, live equations, animation and image-card export. Labelled enrichment, not a claim that every proof/optical/orbit topic is compulsory HKDSE M2 content; do not claim PDF export.
- HKDSE 核心題型訓練 / HKDSE Core Topics Training is a learning resource after DualCalc at `https://kingtmc314.github.io/hkdse-training/`, per the user's latest placement instruction. Checked and captured on 2026-12-05: 15 selected Core topics, 45 animated examples, random Foundation/Advanced MC practice, answer feedback and a mixed-topic random quiz. It is not described as complete syllabus coverage, an official timed exam, guaranteed marks or a cloud progress service. Some external practice-solution text can contain raw LaTeX; results and steps should be checked against teaching materials.
- Feature copy: `DETAIL` dictionary in the generator, keyed by `host/path` for shared GitHub Pages hosts.
- Regression checks:
  - `python3 scripts/test_guide_and_qr.py`: desktop/mobile guide numbers, bilingual labels, unique cards, category order, full screenshots, QR image loading and horizontal layout.
  - `.venv/bin/python scripts/test_deck_qr.py`: exact QR coverage and a synthetic future-tool case, with repeat-safe directory pagination.
  - `.venv/bin/python scripts/test_deck_categories.py`: original screenshot bytes, aspect ratio, category/QR association, XML/package integrity and optional PDF QR checks.
  - `.venv/bin/python scripts/test_conic.py`: conic bilingual labels, M2 Algebra placement, guide/Markdown links, capture provenance, category page and manifest counts.
  - `.venv/bin/python scripts/test_hkdse_training.py`: learning-resource placement without a duplicate Core/M2 card, bilingual guide/Markdown data, capture provenance and QR/category counts.

## PDF delivery

Convert the latest PPTX with LibreOffice to produce a matching PDF. The PDF is delivered alongside the PPTX under `/home/ubuntu/maths-hub-exports/`; it is not generated by the web build or published as a website download. Check the PDF page count and decode every QR from newly rendered 96-DPI pages before delivery.

## GitHub Actions status

`.github/workflows/build-deck.yml` is prepared locally, including QR dependencies and guide sync. It has not been pushed because the current GitHub credential lacks workflow write permission. It is NOT enabled remotely. Until that permission is available, run the build and push the generated website/deck assets together. Do not describe push-triggered remote rebuilding as already operational.

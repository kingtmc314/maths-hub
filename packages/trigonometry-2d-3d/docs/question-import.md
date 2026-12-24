# Browser-local question import / 瀏覽器本機題目匯入

`QuestionImportDialog` provides bilingual text/file import, editable conditions and a validated preview. It is a deterministic notation parser, **not** a general AI geometry interpreter. This local mode does not upload or persist question text, image bytes or PDF bytes. A separate solid-image review flow is documented in [solid-image-modeling.md](solid-image-modeling.md); its AI analysis is currently disabled pending a supported vision model. OCR downloads its worker, WASM engine and English/Traditional Chinese language data from public CDNs; a network connection and modern browser are required.

## Supported inputs

Paste one question, upload UTF-8 `.txt`/`.json`, or upload a PNG/JPEG/WEBP crop for OCR. Files are limited to 10 MiB; text is limited to 100,000 characters. Text PDFs use a page selector: the user must explicitly read one page, and remove any other questions in the extracted text. Scanned PDFs with no text layer give a clear instruction to upload a question screenshot for OCR. PDF and OCR libraries are loaded only when used.

Examples:

```text
三角形 ABC，AB=3cm，BC=4cm，CA=5cm，∠ABC=90°。直角柱，高=5cm。
Triangle ABC: AB=3, BC=4, CA=5, angle ABC=90°. Right prism, height=5.
rectangle ABCD AB=6 BC=4 right prism height=5
triangle ABC A(0,0) B(3,0) C(0,4)
triangle ABC AB=3k BC=4k CA=5k k=2
```

Use uppercase single-letter base labels (3–6), ordered in the shape declaration; numeric lengths must use a common unit. Supported base declarations include triangle/三角形/△, rectangle/矩形/長方形, square/正方形, and polygon/多邊形. Base edge equations may be reversed (`BA=3`); polygon diagonals and non-base edges are deliberately rejected. `angle ABC=90` or `∠ABC=90°` uses the middle vertex and must name its two adjacent base vertices; `∠A=30` also works. Heights accept `height=5`, `h=5`, `高=5` and `高度=5`.

The arithmetic parser accepts numbers, `k`, parentheses, `+ - * / ^`, and common implicit multiplication (`3k`, `2(k-1)`). It never evaluates imported JavaScript. Unsupported algebra, roots and expressions are rejected rather than substituted with a number. An unspecified `k` keeps the original expressions and is clearly shown as symbolic, not a solved numeric base.

Triangle reconstruction checks SSS, SAS, ASA/AAS and both SSA candidates. Conflicting duplicate conditions, unknown labels, invalid ranges, triangle inequality, coordinate/condition mismatch, degenerate or self-intersecting coordinates, and rectangle/square constraints prevent application. Ambiguous SSA and missing conditions may be imported **as conditions only**, with no constructed points. General polygons require explicit coordinates; arbitrary polygon reconstruction from partial data is not attempted.

A solid requires a determined base, a positive stated height and a supported orientation: explicitly right prism, explicitly right/centered pyramid, or an explicit same-frame apex for a pyramid. General prism/pyramid height alone does not determine its geometry; such imports are clearly base-only. No default height or apex is silently supplied. OCR is imperfect for handwritten maths, subscripts, angle symbols and point labels. Diagram-only relations and arbitrary geometric prose are not interpreted; always check and edit the extracted conditions.

## Explicit JSON schema

Import one object, never an array of independent questions. Unknown top-level fields are rejected. Optional `version` must be `1`. `shape` is `triangle`, `rectangle`, `square` or `polygon`. `sides` and `angles` are label-to-number/expression objects. `solidType` is `prism`, `pyramid` or `null`; `rightSolid` explicitly states the right/centered solid assumption. `height` and `k` accept a number or a short expression/string. Base points are finite `{label,x,y,z?}` objects in polygon order with a common base z. Optional `apexLabel` is a single uppercase label or primed label, and `apex` is `{x,y,z}` in the same coordinate frame as explicit base points.

```json
{
  "version": 1,
  "labels": ["A", "B", "C", "D"],
  "shape": "rectangle",
  "sides": { "AB": 6, "BC": 4 },
  "angles": { "A": 90 },
  "solidType": "prism",
  "rightSolid": true,
  "height": 5
}
```

## Integration contract

The default dialog export accepts `{open,onOpenChange,onApply}` and gets the language through `useLang`. `parseQuestion(source)` returns an editable `QuestionDraft`; `buildQuestionModel(draft)` revalidates it and returns `{model,issues,status,baseOnly}`. `status` is `numeric`, `incomplete`, `symbolic` or `invalid`; a hard error gives `model: null`. `evaluateQuestionExpression(raw, parameterK?)` returns a finite number or `null`.

`ImportedQuestionModel` retains the requested fields `points`, `sideExpressions`, `angleExpressions`, `parameterK`, `solidType`, `height`, optional `apexLabel`/`apexOverride`, `mode` and `source`, plus optional `vertexLabels` for condition-only label order. `mode: constraints` can be either solved or incomplete, so **check `points.length >= 3`, not the mode alone**. Unsolved conditions use `points: []`; Home must not display internal label placeholders or calculate geometry until a numeric model is established. Symbolic application must preserve expressions and must not represent a base as solved. When `solidType`/`height` are null, keep the user in base-only mode; do not reuse an old or default height.

## Static deployment and open-source libraries

[Tesseract.js](https://github.com/naptha/tesseract.js) supplies image OCR. Its worker URL is pinned to `tesseract.js@7.0.0`, and the core URL to matching `tesseract.js-core@7.0.0`; built-in language assets use pinned `@tesseract.js-data` paths. OCR language caching is disabled by this importer. [PDF.js](https://github.com/mozilla/pdf.js) supplies text extraction via `pdfjs-dist@6.5.438`; the matching worker is emitted by Vite's lazy `?url` import, so it respects the GitHub Pages base path. Neither workflow uses an API secret, backend, hosted LLM or question-data service.

Focused tests: `pnpm exec vitest run client/src/lib/questionImport.test.ts`. Browser verification on 2026-11-24 passed selected-page PDF extraction, scanned/empty-PDF guidance, UTF-8 text import, and real image OCR with the CDN engine/languages. Desktop and 390px mobile dialogs, validated prism/rectangle creation, symbolic k and ambiguous SSA condition-only application also passed. Unspecified height remains blank until supplied; no solid is calculated from an old/default height. OCR quality still depends on the original image and CDN availability.

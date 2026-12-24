# M2 Trigonometry Lab — Implementation Plan

## Product

A bilingual (Traditional Chinese / English) single-page teaching and problem-solving app for
HKDSE Mathematics Extended Part Module 2 trigonometry. Six modules share one shell: a desktop
left rail / mobile scrollable tab bar, a sticky header with a language switch, and a canvas
workbench per module.

## Stack

- React 19 + Vite 7, Tailwind CSS v4 (`@tailwindcss/vite`).
- KaTeX for every formula (no images, no plain-text maths).
- HTML5 Canvas 2D for all plots, DPR-aware, redrawn through `requestAnimationFrame`.
- No backend. Static build (`base: './'`) published to GitHub Pages.

## Structure

```
src/
  App.jsx                     shell, module registry, routing by state
  i18n/LanguageContext.jsx    zh/en provider + t(zh, en)
  lib/exact.js                exact arithmetic in Q(sqrt2, sqrt3), trig table, pi labels
  lib/format.js               number/fraction/radical formatting helpers
  lib/plot.js                 Plot class: grid, axes, curves, asymptotes, labels, areas
  hooks/useCanvas.js          DPR + ResizeObserver + rAF loop
  components/                 Header, ModuleNav, Math, Slider, Panel, Toggle, Readout
  modules/unit-circle/        Module 1
  modules/transformations/    Module 2
  modules/compound-angle/     Module 3
  modules/sum-to-product/     Module 4
  modules/limit/              Module 5
  modules/exam/               Module 6 + four problem workspaces
```

## Mathematical model

- Angles are stored in radians. Exact values are produced for every multiple of 15° (pi/12) by
  exact arithmetic in the ring Z[sqrt2, sqrt3] (numbers `(a + b√2 + c√3 + d√6)/e`), so
  `sin(7π/12)`, `tan(5π/12)`, `csc(π/12)` etc. are exact radical strings, never decimals.
- General angles display the exact symbolic form (e.g. `sin 37°`) beside the decimal.
- Periods, asymptotes and roots are expressed as exact multiples of pi wherever the control
  value is a rational multiple of pi.
- All six functions are derived from one exact sin/cos table; tan/csc/sec/cot are exact
  quotients, with undefined values handled explicitly.

## Module behaviour

1. **Unit circle**: draggable P, slider −2π…2π (1° steps), autoplay, six colour-coded geometric
   segments (sin/cos on the circle, tan/cot on the tangent lines, sec/csc on the ray), six
   toggleable curves with pi-scaled axes, CAST badge, exact + decimal readouts.
2. **Transformations**: A, B, C, D sliders + numeric inputs, sin/cos/tan base, animated morph,
   amplitude/period/max/min/asymptote annotations, exact period in pi.
3. **Compound angles**: rectangle-and-two-triangles construction, four animated steps, exact
   side labels, KaTeX derivation per step.
4. **Sum-to-product**: y1, y2 and their sum, envelope ±2|cos((A−B)x/2)|, beat period/frequency,
   exact identity.
5. **Limit**: inscribed triangle / sector / outer triangle at true scale, normalised area bars
   (÷½θ) plus raw areas, squeeze inequality, 9-dp sinθ/θ readout.
6. **Exam studio**: four DSE problem types, each with step reveal, live graph, and a pitfalls
   panel; general solution roots highlighted; identity verified numerically with domain holes;
   auxiliary-angle R and α exact; tangent/secant animation and exact definite integral.

## Design

**Design movement** — Swiss pedagogical modernism on graph paper: measured, typographic,
instrument-like, with the warmth of a mathematics notebook.

**Core principles** — (1) The graph is the argument: every algebraic step has a visual
counterpart. (2) Exact before approximate: radical/pi forms lead, decimals follow. (3) Quiet
chrome, loud data: neutral paper surfaces, saturated curves. (4) One screen, one idea: each
module is a single workbench, never a wall of cards.

**Colour philosophy** — Warm paper (#F7F6F2) and ink navy (#0F2027) evoke printed textbooks;
hairline rules (#DDE3E6) keep the page calm. Six fixed curve colours form a legend students can
learn (blue sin, coral cos, violet tan, teal csc, amber sec, magenta cot). The signature colour
is a deep sea-teal (#0E7C7B) used for the brand mark, active nav and key results.

**Layout paradigm** — A persistent numbered rail on the left (like a lab manual index) and a
wide workbench to its right. Panels are asymmetric: canvas 60–65%, controls 35–40%, with the
canvas always first in reading order. On mobile the rail becomes a horizontally scrolling strip
of numbered tabs.

**Signature elements** — Numbered module eyebrows in mono (`01 / UNIT CIRCLE`); corner ticks and
a faint dotted grid on every canvas frame; hairline "leader line" labels on graphs.

**Interaction philosophy** — Direct manipulation first: drag the point, drag the slider, press
next. Every control has a numeric echo so the interface teaches its own state. Motion is used
only to show change (morphing curves, growing constructions), never as decoration.

**Animation** — 180–420 ms eased transitions; curves morph by interpolating parameters at 60 fps;
construction steps fade and slide in over 380 ms; no bouncing, no parallax.

**Typography** — Display: Fraunces / Noto Serif TC for module titles. UI: Inter / Noto Sans TC.
Numerals and readouts: IBM Plex Mono with tabular figures. Maths: KaTeX.

**Brand essence** — A precision instrument for M2 trigonometry: exact, visual, exam-aware.
Personality: precise, calm, encouraging.

**Brand voice** — Direct and teacherly, never chatty. Examples: 「先看圖，再寫步驟。」 /
"See the shape first, then write the step." and 「答案要精確，近似值只是旁證。」

**Wordmark & logo** — A unit-circle mark: a thin circle, a radius at 35°, and a small square
projecting to the cosine axis, drawn in sea-teal; the wordmark sets "M2" in serif with a
mono "TRIG LAB" lockup.

**Signature brand colour** — Sea-teal `#0E7C7B`.

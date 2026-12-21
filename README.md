# 數學學習資源中心 — Unified Maths Learning Hub

> **Live Site:** https://kingtmc314.github.io/maths-hub/  
> **GitHub Repo:** https://github.com/kingtmc314/maths-hub

A **single-page unified mathematics atlas & textbook-grade interactive studio** inspired by [`rossant/awesome-math`](https://github.com/rossant/awesome-math). All **26 bundled interactive mathematics labs** (with **25 upgraded to strict 1-page `100dvh` iPad/Desktop textbook studios** and **Locus Lab (`locus-lab`) preserved as exempt**), **3 preserved original-URL practice portals**, **8 guided third-party math software tools**, **356 curated Awesome Math international resources**, full **bilingual usage guides**, **KaTeX formulas**, **screenshots**, **QR codes**, **software comparison table**, **FAQ**, and **PowerPoint deck** are unified into one single webpage.

## Highlights

- **Clear M0 (Core) vs M2 (Extended) Track Separation**: One-click `全部範圍 | M0 必修 | M2 延伸 | 國際進階 (Awesome Math)` switching and distinct syllabus badges in both the Atlas and Live Workbench sidebar.
- **25 Upgraded Textbook-Grade, Strongly Visual, Strict 1-Page iPad (`1024×768`) & Desktop (`1440×900`) Interactive Labs** (`locus-lab` exempted and preserved untouched):
  - **DualCalc Casio fx-50FH II & fx-3650P II Studio**: Zero-misalignment precision CSS Grid hardware faceplates, authentic Casio keystroke sequences (`MODE`/`SETUP`/`STO`/`RCL`/`a b/c`/`d/c`/`SD`/`REG`/`CMPLX`/`FMLA`/`Prog`), **31 mathematically verified categorized Progs** (WebCal & HKDSE exam classics including Four Centres and 3-in-1), and publication-grade **A4 PDF Handbook Export**.
  - **Algebra & Functions (5)**: `percentage-lab`, `quadratic-lab`, `polynomial-lab`, `graph-transformations`, `series-induction` (full deterministic + induction engine & visual partial-sum plot).
  - **Linear Algebra & Optimization (5)**: `linear-algebra-lab` (`#/`, `#/matrix`, `#/system`, `#/vector`, `#/eigen`, `#/matrix-power`, `#/transformation` with exact arbitrary-precision rationals, symbolic `k` parameter analysis, complex eigenpairs, full expression parser) & `linear-programming` (Integer/Lattice mode, unbounded parametric LP, true 1:1 aspect ratio).
  - **Geometry & Trigonometry (6 + Exempt Locus Lab)**: `trigonometry-2d-3d` (dual-branch SSA & generalized polygon solver), `m2-trig-lab` (fixed exact trig sign bug & custom trig equation solver), `circle-geometry` (KaTeX, intersecting chords, tangent-secant, coordinate circle solver), `deductive-geometry` (fixed SSA/reflex/inverse polygon solver), `mensuration-net` (fixed 90° vertical plane slicing & live 3D mensuration calculator), `conic-sections` (fixed degenerate slope & polar sign + direct equation solver).
  - **Calculus & Analysis (3)**: `curve-analyzer` (pole-safe asymptotes/extrema/inflections), `integcalc-lab` (Nerdamer isolation, exact logs/radicals, convergent improper integrals, fixed 3D revolution solid), `integral-calculator` (expanded symbolic integration, clean KaTeX, live integrand & area graph).
  - **Probability, Statistics & Study Analytics (5)**: `pc-probability` (`n ≤ 170` BigInt expressions & HKDSE `{}^{n}P_{r}`/`{}^{n}C_{r}`), `probability-ev` (custom EV/Var/SD + Binomial lab), `statspace` (fractions, simplified surd SD + `≈`, sample & combined-group SD), `dse-math-hub` (100% Paper 1 sub-part matching, 790 KaTeX solutions clean, Cutoff Grade Predictor), `mathflow` (parameterized interactive visual proofs).
- **Topic-Matched Awesome Math Integrated Directly Inside Every Tool**: Available both via the Workbench 2-tab side inspector (`📖 說明與公式` | `📚 Awesome Math`) and inside every upgraded standalone tool via `shared/awesome-drawer.js` with category & type filtering.
- **3 Preserved Original-URL Practice Portals**: `HKDSE 核心題型訓練`, `DSE M2 微積分遊戲 (CalcQuest)`, and `數學飛鷹計劃 (MathEagle)` remain linked cleanly at their original URLs.

## Local Preview

```bash
python3 -m http.server 4173
```

Open `http://localhost:4173`.

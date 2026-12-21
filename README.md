# 數學學習資源中心 — Unified Maths Learning Hub

> **Live Site:** https://kingtmc314.github.io/maths-hub/  
> **GitHub Repo:** https://github.com/kingtmc314/maths-hub

A **single-page unified mathematics atlas & interactive workbench** inspired by [`rossant/awesome-math`](https://github.com/rossant/awesome-math). All **26 self-built non-drilling interactive mathematics labs** (built directly from their original standalone GitHub repositories into `apps/`), **8 guided math software tools**, **356 curated international Awesome Math resources**, full **bilingual usage guides**, **KaTeX formulas**, **screenshots**, **QR codes**, **software comparison table**, **FAQ**, and **PowerPoint deck** are unified into one single webpage with clean domain tabs and in-page pagination.

## Key Features

- **No More Split Pages or Silos** — `index.html`, `guide.html`, and `deck.html` are merged into one unified single-page app (`guide.html` and `deck.html` remain as automatic hash-preserving redirects for backward compatibility).
- **Self-Built Interactive Labs Placed Directly Inside Their Math Domains** — No longer segregated into a separate DSE section; every interactive lab sits natively alongside curated international courses, textbooks, notes, and videos across **11 mathematical domains**:
  1. 入門導覽與學習平台 (`Start Here & Learning Hubs`) — DSE Math Past Papers, DualCalc, MathFlow + Platforms & Video Courses
  2. 代數、函數與級數 (`Algebra, Functions & Series`) — Percentage Lab, Quadratic Lab, Polynomial Lab, Graph Transformations, Series & Induction + Abstract/Group/Ring Algebra
  3. 線性代數、矩陣與向量 (`Linear Algebra, Matrices & Vectors`) — Linear Algebra Lab, Systems of Equations, Matrices Lab, Vectors Lab + MIT 18.06 & Classics
  4. 幾何、三角學與拓撲 (`Geometry, Trigonometry & Topology`) — 2D/3D Trig, M2 Trig, Circle Geometry, Deductive Geometry, Locus, Mensuration Net, Conic Sections + Differential/Algebraic Geometry & Topology
  5. 微積分、數學分析與微分方程 (`Calculus, Analysis & Diff. Equations`) — Curve Analyzer, Integration Area & Volume, Indefinite & Definite Integration + Real/Complex/Functional Analysis & ODE/PDE
  6. 概率、組合學與統計 (`Probability, Combinatorics & Statistics`) — P&C & Probability, Probability & EV Simulator, StatSpace + Combinatorics, Graph Theory & Statistics
  7. 最佳化、線性規劃與數值計算 (`Optimization & Numerical Math`) — Linear Programming Lab + Convex Optimization & Numerical Analysis
  8. 數論、數理邏輯與數學基礎 (`Number Theory, Logic & Foundations`)
  9. 跨領域與應用數學 (`Applied & Interdisciplinary Math`)
  10. 數學軟件、繪圖與 AI 工具 (`Math Software, Graphing & AI`) — In-page Desmos & GeoGebra, Wolfram Alpha, Symbolab, MATLAB, Maple, Mathway, gMath + AI & Open-Source Tools
  11. 數學史、教育、期刊與社群 (`History, Journals & Community`)
- **Multi-Tab Live Embedded Workbench** — Launch and operate all **26 locally bundled interactive labs** (`apps/<slug>/`) plus Desmos and GeoGebra directly inside the same page with persistent tabs, side-by-side bilingual Usage Guide & Formulas inspector, fullscreen mode, and standalone links.
- **Infinite-Drilling Tools Excluded** — Per project scope, infinite/random question-drilling apps (`HKDSE 核心題型訓練`, `DSE M2 微積分遊戲 / CalcQuest`, `數學飛鷹計劃 / MathEagle`) are intentionally excluded.
- **Bilingual (繁體中文 / English), Light & Dark Editorial Themes, Instant Global Search (`/` or `⌘K`), Bookmarks, and In-Page Pagination**.

## Structure

```text
maths-hub/
├── index.html          # Unified single-page Atlas + Live Workbench + Guide & Deck
├── style.css           # Archival editorial design system (Light/Dark, responsive)
├── app.js              # SPA controller (domain tabs, pagination, multi-tab workbench, hash router)
├── data/catalog.js     # Unified bilingual catalog (390 resources + full guides + FAQ + comparison table)
├── apps/               # 23 self-contained static bundles serving all 26 interactive labs
├── assets/             # Screenshots, QR codes, and downloadable PowerPoint deck
├── guide.html          # Backward-compatible redirect to index.html#view=guide (preserves tool hashes)
├── deck.html           # Backward-compatible redirect to index.html#view=deck
└── vercel.json         # Static Vercel hosting configuration
```

## Local Preview

```bash
python3 -m http.server 4173
```

Open `http://localhost:4173`.

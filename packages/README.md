# Maths Learning Hub — Full Source Monorepo (`packages/`)

This directory contains the complete, editable, upgraded source code (TypeScript, React, Vite, tests, and data sync scripts) for all 16 compiled interactive labs hosted in `../apps/`.

The remaining 7 standalone HTML/CSS/JS labs already store their full editable source directly inside `../apps/<slug>/`:
- `apps/percentage-lab/`
- `apps/polynomial-lab/`
- `apps/circle-geometry/`
- `apps/mensuration-net/`
- `apps/conic-sections/`
- `apps/curve-analyzer/`
- `apps/locus-lab/` (original version preserved as exempt)

## Source Package Index (`packages/` → `apps/`)

| Package (`packages/`) | Deployed Build (`apps/`) | Former Standalone Repo | Notes |
|---|---|---|---|
| `packages/dse-math-hub/` | `apps/dse-math-hub/` | `kingtmc314/dse-math-hub` | Includes 2026 M0/M2 Google Sheets cutoff sync & tests |
| `packages/dualcalc/` | `apps/dualcalc/` | `kingtmc314/dualcalc` | Authentic Casio fx-50FH II / fx-3650P II + Prog DB + PDF export |
| `packages/graph-transformations/` | `apps/graph-transformations/` | `kingtmc314/dse-function-transformation-studio` | Upgraded 1-page function transformation studio |
| `packages/quadratic-lab/` | `apps/quadratic-lab/` | `kingtmc314/quadlab` | Upgraded 1-page quadratic studio |
| `packages/mathflow/` | `apps/mathflow/` | `kingtmc314/mathflow` | Upgraded 1-page MathFlow animation lab |
| `packages/linear-programming/` | `apps/linear-programming/` | `kingtmc314/dse-linear-lab-vercel` | Upgraded 1-page LP feasible region studio |
| `packages/statspace/` | `apps/statspace/` | `kingtmc314/statspace` | Upgraded 1-page statistics lab |
| `packages/pc-probability/` | `apps/pc-probability/` | `kingtmc314/dse-pc-prob-calculator` | Upgraded 1-page P&C probability calculator |
| `packages/probability-ev/` | `apps/probability-ev/` | `kingtmc314/probability-ev-simulator` | Upgraded HKJC 3D physics Mark Six machine + EV lab |
| `packages/trigonometry-2d-3d/` | `apps/trigonometry-2d-3d/` | `kingtmc314/solid-geometry-calculator` | 60fps-optimised 2D/3D trigonometry studio |
| `packages/deductive-geometry/` | `apps/deductive-geometry/` | `kingtmc314/deductive-geometry` | Upgraded deductive geometry animated proofs |
| `packages/m2-trig-lab/` | `apps/m2-trig-lab/` | `kingtmc314/m2-trig-lab` | Upgraded M2 trigonometry visual lab |
| `packages/series-induction/` | `apps/series-induction/` | `kingtmc314/series-calculator-students` | Upgraded series & induction proof studio (client-side engine) |
| `packages/linear-algebra-lab/` | `apps/linear-algebra-lab/` | `kingtmc314/linear-algebra-lab` | 4-in-1 Linear Algebra / Systems / Matrices / Vectors suite |
| `packages/integcalc-lab/` | `apps/integcalc-lab/` | `kingtmc314/integcalc-lab` | Upgraded M2 area & solids of revolution studio |
| `packages/integral-calculator/` | `apps/integral-calculator/` | `kingtmc314/integral-calculator-students` | Upgraded M2 indefinite/definite integral studio |

## Rebuilding Any Package

Each package is a standard Vite/TypeScript project (`npm install && npm run build` or `pnpm install && pnpm run build`). Build outputs are deployed to `../apps/<slug>/` with relative asset paths (`base: "./"`) and the shared `../../data/topic-resources.js` + `../../shared/awesome-drawer.js` scripts injected into `index.html`.

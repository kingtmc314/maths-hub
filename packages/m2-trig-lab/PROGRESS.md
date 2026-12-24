# Build status (final)

Project: Vite 7 + React 19 + Tailwind v4 + KaTeX 0.16 + Canvas 2D.
Repo: `kingtmc314/m2-trig-lab` · GitHub Pages + Vercel.
Live: https://kingtmc314.github.io/m2-trig-lab/ (source: `gh-pages` branch, root)
and https://m2-trig-lab.vercel.app/ (Vercel production, linked to `main`).

## Delivered
- Six modules wired in `src/modules/registry.jsx`: unit circle, transformations, compound angle,
  superposition, limit, exam studio.
- Bilingual shell (`src/i18n/LanguageContext.jsx`), desktop rail + mobile tabs, prev/next footer.
- Exact-value engine (`src/lib/exact.js`), Plot drawing layer (`src/lib/plot.js`),
  DPR-aware `useCanvas` hook.
- README, TODO, QA sweep script.

## Multiple-angle and sum/product expansion
- Module 3 tabs: compound-angle proof, double angle, triple angle. Each multiple-angle tab has a
  five-step animated derivation, a formula sheet, DSE pitfalls, a sin/cos graph toggle and a live
  LHS/RHS numerical check. `MultipleAngleCanvas.jsx` overlays both sides of the identity.
- Module 4 tabs: wave superposition, sum-to-product, product-to-sum. `FormulaLab.jsx` derives all
  four formulae in each family over five steps, with frequency sliders, live checks, formula sheets
  and pitfalls. `FormulaCanvas.jsx` plots both sides over x ∈ [−2π, 2π].
- Formula-sheet `aligned` block uses `String.raw`; JSX attribute strings treat backslashes literally,
  so LaTeX in JSX attributes must not be double-escaped.

## Identity-proof simulator
- Module 6 now has a dedicated simulator launcher below the four question types.
- `identityProblems.js` composes six core and six advanced DSE-style identities as small proof state
  machines: triple-angle fractions, double-angle fraction, quartic difference, tan + cot,
  cos2/(1+sin2), sum-to-product, sin3θ/cos3θ expansions, cotθ − tanθ, a triple-angle fraction,
  and two compound-angle product identities.
- `IdentitySimulator.jsx` lets students choose each next move, gives targeted feedback for
  distractors, offers hints and a full proof, shows the current LHS, tracks completed steps, and
  includes a live numeric check with domain holes.
- The twelve proofs are 3–5 steps each. Every correct choice is stored with its resulting expression
  and reason; wrong choices explain why the move is unhelpful or invalid at that point.
- The selector groups problems into CORE and ADVANCED sections; advanced problems carry an
  `ADVANCED` badge and use the same LaTeX, hint, completion and numeric-check machinery.
- On the final correct step the complete model proof opens automatically, so the finished state
  doubles as a DSE-style answer template rather than leaving an empty workspace.

## QA evidence
- `tests/sweep.py` at 1280×900: all six modules and four exam sub-tabs, every range slider,
  step navigation, presets, P drag, EN/ZH switch.
- `tests/new_content_sweep.py` at 1280×900 and 390×844: all three Module 3 tabs, all three Module 4
  tabs, sin/cos toggles, sliders, step navigation, live checks, formula sheets and EN labels.
- `tests/identity_simulator.py` at 1280×900 and 390×844: all twelve identities, hints, a distractor,
  every correct step, completion, undefined θ = π/2, defined θ = π/4, advanced EN labels and the
  advanced problem prompt.
- The same identity and full-site sweeps pass against `https://m2-trig-lab.vercel.app/`.
- Results: 0 `.katex-error`, 0 console/page errors, no horizontal overflow.
- 390×844 pass: no horizontal overflow; compact canvas labels on narrow widths.
- `npm run build` succeeds (chunk-size warning only).

## Deployment
- GitHub Pages publishes `dist/` to `gh-pages`.
- Vercel project `m2-trig-lab` (`prj_VBpFEbJD0FfBPNi7dm5rkMhrs5vA`) is linked to
  `kingtmc314/m2-trig-lab` on GitHub; pushes to `main` deploy automatically.
- `vercel.json` pins the Vite build (`npm run build` → `dist/`).

## Notes
- Canvas text must never receive LaTeX; use `piText` / plain Unicode instead.
- Module 1 uses short canvas labels when width < 430 px.
- Module 6 general-solution graph skips the duplicate π/2 root label because the axis already labels it.

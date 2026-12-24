# Build progress

Project: /home/ubuntu/deductivegeo (Manus webdev, static React SPA, no server/db).

## Done
- plan.md, TODO.md, PROGRESS.md
- client/index.html (fonts Fraunces/Manrope/Noto Sans TC/IBM Plex Mono, no platform config script)
- client/public/favicon.svg
- client/src/index.css (full design system: paper/ink/blue/coral/mint/amber, header, plate, player, steps, cards, quiz, reason bank, footer, responsive)
- client/src/lib/geo.ts (vectors, angleSpan, arcPath, ticks, chevrons, rightAngle, regularPolygon, footOfPerp, intersect)
- client/src/lib/scenes.ts (Scene, SceneStep, DEFAULT_VIEWBOX 0 0 760 520)
- client/src/components/geo/StepContext.tsx
- client/src/components/geo/primitives.tsx (Seg, Aux, Poly, Circle, Arc, AngleArc, Sector, RA, Ticks, Par, Point, Label, TurnArrow, Morph)
- client/src/components/ScenePlayer.tsx (work-grid: plate + proof panel, autoplay on view, keyboard, dots, progress)
- client/src/scenes/{angles,parallel,triangle,congruent,similar,centres,parallelogram,quadrilaterals,polygon}.tsx
- client/src/scenes/index.ts (SCENES, TOTAL_SCENES, TOTAL_STEPS)
- client/src/lib/topics.ts (9 TopicMeta with bilingual copy, theorem, mistakes, accents)
- client/src/lib/reasons.ts (REASON_GROUPS, REASON_COUNT)
- client/src/lib/quizzes.tsx (QUIZZES: 2 per topic, each with SVG figure)
- client/src/components/TopicGlyph.tsx (9 mini glyphs)

## Remaining
1. components: QuickCheck.tsx, PolygonLab.tsx, SiteHeader.tsx, SiteFooter.tsx
2. pages: Home.tsx, Topic.tsx, ReasonBank.tsx, About.tsx, NotFound.tsx
3. App.tsx (wouter hash routing: /, /topic/:slug, /reasons, /about, 404), main.tsx (plain React root, remove tRPC)
4. vite.config.ts: base "./" ; client/public/manus-routes.json
5. Fix ScenePlayer header reason -> step title
6. pnpm check / test / build:static
7. Deploy: git push origin main; create public GitHub repo via gh (account kingtmc314); push gh-pages branch with dist/public; enable Pages; verify URL.

## Notes
- Centre topic uses viewBox 0 0 760 620; quadrilateral rhombus 0 0 760 600, kite 0 0 760 560; polygon scenes 0 0 760 560.
- Centre triangle A(380,110) B(160,420) C(620,420); O(390,350.16) R=240.37; I(384.04,304.27) r=115.73; H(380,249.68); G(386.67,316.67).
- Topic slugs: angles, parallel, triangle, congruent, similar, centres, parallelogram, quadrilaterals, polygon.
- Colours: --coral #f4553d, --blue #2f4bf0, --mint #0f9f7f, --amber #e09a2d, --violet #7c3aed.

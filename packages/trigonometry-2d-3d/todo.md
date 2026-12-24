# Current implementation checklist

- [x] Add a polished bilingual formula reference page and a navigation entry that works on GitHub Pages.
- [x] Improve coordinate and vertex-label placement in both 2D and 3D diagrams.
- [x] Restore reliable 2D vertex dragging and let a dragged point take precedence over a solved-coordinate preview.
- [x] Replace the conflicting 3D drag gesture with direct pointer-based vertex editing, with clear structural constraints for prisms and pyramids.
- [x] Add a reset-view control and concise 3D interaction guidance.
- [x] Run final validation, create the required checkpoint, and publish the GitHub Pages build with an SPA fallback.
- [x] Synchronize the dashboard’s sides, angles, areas, and calculation steps immediately after dragging a point.
- [x] Restrict the formula page to DSE M0 content and add triangle/four-centre formulas.
- [x] Add a correct Euler line visualisation, its special-case guidance, and key triangle-centre ratios.
- [x] Add parameter k support for symbolic graph-transformation-style values and clearly distinguish symbolic from numeric results.
- [x] Fix the React render loop caused by live point-drag synchronization.

## Animated derivations & question import
- [x] Correct and test triangle side/opposite-angle mapping and reject impossible/ambiguous constraints.
- [x] Add bilingual animated geometric constructions with play/pause, previous/next, replay and playback speed.
- [x] Keep animation figures and LaTeX steps linked to the current numerical model; explain unavailable states.
- [x] Add question text/JSON import, editable recognised-condition preview and validated model application.
- [x] Support browser-local image OCR / PDF text extraction with clear recognition limitations and no secret API keys.
- [x] Test import success/error, real point dragging, animations, mobile layout and production base paths.
- [x] Save checkpoint and update the correct GitHub Pages site without force-pushing unrelated repositories.
- [x] Bind Wouter to the deployment base path; verify formula navigation and PDF worker under the GitHub Pages subdirectory.

## AI solid diagram reconstruction
- [x] Add secure vision API scaffolding, explicit upload consent and static fallback; AI remains disabled because no supported vision model is currently advertised.
- [x] Reconstruct supported solids from reviewed/manual conditions, preserving diagram labels and rejecting ambiguity.
- [x] Add editable image review, manual annotation, interactive 3D preview, camera/photo inputs and full-model fitting for desktop/mobile.
- [x] Verify real unavailable-model status (no inference), mocked API safeguards, 354 unit tests, new and existing browser/OCR/PDF regressions.
- [x] Verify final static deployment compatibility and prepare the final checkpoint; static image workflow makes no API requests and retains base-path formula routing.

### Explicitly deferred by user (not implemented in this UI-first phase)
Actual AI image extraction and live accuracy tests await an available supported built-in vision model. User selected UI first on 2026-11-24. No scheduled monitoring or automatic background activation was created.

## Optional vector-method plane-angle diagrams
- [x] Recompute validated plane normals from actual vertices and test cross/dot mathematics.
- [x] Add freely selectable vector view, face pairs, normal arrows and angle convention without replacing default geometry view.
- [x] Show synchronized bilingual LaTeX cross/dot derivation and explicit smaller-angle/supplement distinction.
- [x] Verify real desktop/mobile interactions, drag updates, static compatibility and existing regressions.
- [x] Save checkpoint and update GitHub Pages.

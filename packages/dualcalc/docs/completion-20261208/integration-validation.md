# DualCalc — read-only integration validation

Checked 2026-12-08, Hong Kong time, against the current uncommitted source in `/home/ubuntu/dualcalc` and `TODO.md` lines 46–52. This was a scoped integration trace, **not a repeat of the completed full audits**. No project files, Git state/configuration, settings, browser, or deployment were changed. Only this report and narrow probe artifacts were written outside the project.

## Result

**Four material issues are confirmed on the current integration paths.** Normal new saves correctly reject the 533 B date program and 467 B cubic program on 3650, but the physical RUN path has a model-switch capacity bypass. LCD scientific exponents are correct while website output text loses them. Two further DMS state/display boundaries do not yet follow the native module's documented API contract. These are current-source findings, not assertions that every underlying line was first introduced in this continuation.

### 1. High — switching models bypasses the capacity restriction for stored programs

**Files/lines:** `client/src/engine/calculator.ts:1431–1443` (`setModel` preserves shared `programSlots`); `:2166–2195` (`runProgram` prepares syntax but never checks the current model's shared capacity); `:274–293` (persisted slots are loaded without a capacity qualification). The actual save guard at `:2140–2153` is correct.

**Reproduction, without injecting a slot or changing settings files:**

```ts
const p = PROGRAMS.find(p => p.id === 'date-shift')!;
const c = new Calculator('fx-50FHII');
c.saveProgram('P1', p.code, 'COMP'); // succeeds, 533 B
c.setModel('fx-3650PII');
c.press('prog'); c.press('1');      // physical Prog → P1
// starts and completes on 3650 despite programBytesUsed() === 533 > 390
```

For inputs `[2024,1,1,31]`, the physical RUN path completed with `2024,2,1,3,32,1,335`, no error. The same path with `eq-cubic-full` retained 467 B and completed `[1,-6,11,-6]` as `3,3,0,1,0,2,0`. A direct fresh 3650 `saveProgram` correctly refuses both, so this is **a capacity/run-entry defect, not unsupported native syntax or incorrect mathematics**. The website advertises/refuses storage on 3650 while an ordinary model switch lets its photo keypad run the retained oversized slot.

**Fix:** before creating a generator or applying any setup command in `runProgram`, reject when the current model's shared stored total exceeds `MODELS[model].programBytes`; return an explicit capacity-estimate error and `programStatus='failed'`, with no running generator or setup side effects. Keep cross-model source data if desired—do not silently delete it—but mark it non-runnable on the smaller model. Also cover restored/persisted over-capacity slots and cases where each individual slot fits but the shared total does not. Do not mislabel this as Syntax ERROR.

### 2. High — website result text drops scientific exponents although the LCD is correct

**Files/lines:** `client/src/engine/calculator.ts:2067–2069` stores formula output labels as `formatScalar(...).main`; `:2041–2042` copies the incomplete label into the LCD note; `:2215–2217` stores program output text as `formatted.main`. Consumers display those strings verbatim: `client/src/components/calculator/Display.tsx:317–324,405–413` and `client/src/pages/Studio.tsx:371–375,440–447`.

**Reproduction A:** FMLA `06` with `Q=1e-6`, `q=1e-6`, `r=100`. The actual result is `0.000000898755178799791` N. `resultText` and `buildLcdView` correctly carry mantissa `8.987551788` and exponent `−07`, but the formula result button and `LCD NOTE` say **`F=8.987551788 N`**, a factor of ten million wrong.

**Reproduction B:** save the full cubic program on 50, enter `[0,0,1,-1e-20]`, and pause at the second output. The root scalar is `1e-20`, LCD exponent is `−20`, but the Calculator/Studio output list stores **`1`**. Its first output (degree `1`) and its second output (root `1e-20`) therefore look identical in the website list.

**Fix:** centralize full `FormattedNumber` → plain website text serialization including `scientific`, `exponent`, and `suffix`; use it for formula labels/notes and program output history. Keep the split mantissa/exponent representation for LCD rendering. Add regressions that inspect website-facing text, not merely the scalar or `buildLcdView().line2`. This is **a display serialization defect, not a root/probability calculation failure**.

### 3. Medium — DMS formatter errors partially commit memory/Ans/result

**Files/lines:** `client/src/engine/calculator.ts:1277–1302` commits M, Ans, and result before formatting; `:495–521` recall commits Ans/result before formatting and leaves `pendingRecall` set on rejection. `numeric.ts:487–495` now raises a real model-aware `CalcError` on out-of-range conversion, making the ordering observable. The direct DMS toggle at `calculator.ts:383–392` and ordinary `evaluate` at `:1199–1202` already stage formatting before their result commits correctly.

**Reproduction A:** on 3650 evaluate `1`, press DMS, `setExpression('10000000')`, then physical `M+`. The operation displays `Math ERROR`, but changes **M, memory, Ans, and result to 10000000**. The prior `resultText` still says `1°0°0`. This is an error with partially committed state, not a successful decimal-only operation.

**Reproduction B:** on 3650 store decimal `10000000` in A with `SHIFT RCL → A`; evaluate `1`, enable DMS, then `RCL → A`. The conversion raises `Math ERROR`, but Ans/result already become 10000000, the old DMS display remains, and the RCL indicator remains active.

**Fix:** calculate the candidate scalar(s), validate and format the candidate presentation, and only then commit related memory/Ans/result/display changes. If the intended policy is decimal-only recall/M+ with a separate failed display conversion, implement and label that policy explicitly rather than returning an ambiguous failed operation with stale presentation; do not infer exact hardware error recovery. Add physical memory/recall tests with DMS enabled and ensure failed operations have a consistent documented commit policy.

### 4. Medium — automatic DMS presentation applies the conversion ceiling to valid DMS input

**Files/lines:** `client/src/engine/calculator.ts:1191–1199` automatically enables DMS presentation whenever degree/minute/second input tokens appear; `:153–154,181–194` forwards the model into formatting; `client/src/engine/numeric.ts:487–495` consequently applies the smaller conversion ceiling. The separate larger input-component domain at `numeric.ts:510–517` remains correct.

**Reproduction:** on 3650, evaluate `7`; then `setExpression('10000000°0°0°')` and EXE. The shared evaluator accepts the same AST as the legal real scalar **10000000**, but Calculator reports `Math ERROR` and retains Ans=7 because automatic display conversion applies the `9999999°59′59″` ceiling. No explicit decimal→DMS conversion was requested. This contradicts the native module's documented distinction between DMS component input and display conversion (`native-modes.md:17,38`, new regression `regression-native-modes.ts:351`).

**Fix:** distinguish an explicit conversion request from automatic presentation of DMS input. Preserve the independently valid mathematical input when a small-range display conversion cannot be produced; for example, stage a decimal presentation instead of rejecting the calculation, with the exact physical overflow/presentation behavior left unverified. Add a Calculator/LCD-path regression for large legal DMS input; the current direct `dmsToDecimal` test alone cannot catch this integration rejection. Do not remove the smaller ceiling from genuinely requested DMS conversions.

## Confirmed integration with no additional material issue

| Path | Scoped result |
|---|---|
| Shared catalogue → Library/Studio | `shared/programs.ts:1–2,2856–2857` imports the new repair modules; exactly **55 entries and 55 distinct IDs** remain. Both repaired IDs/categories and public input/output metadata are preserved. Library and Studio use this same catalogue, not an old inline replacement. |
| Native programs / capacities | Exact-3650 strict preparation succeeds at **533 B** and **467 B**. Fresh public saves refuse them with `533/390 B` and `467/390 B`, respectively. Each saves on otherwise-empty 50 shared memory. Saving both on 50 rejects `1000/680 B`. These are estimates; syntax, capacity, numerical execution, and physical evidence are distinct. Issue 1 is the separate retained-slot RUN boundary. |
| Seven date outputs / full-root cubic | Shared public samples contain all seven date outputs and cubic degree plus all Re/Im pairs. The narrow physical-path runs returned those samples. Broad mathematical edge coverage was already performed in the dedicated date/cubic reports and was not rerun here. |
| Clipboard → PDF source | For both repaired programs, `programCanonicalCode(program)` exactly equals `handbookProgramCode(program).replace(/\n/g,'')`. Library copy, displayed code, and PDF therefore share the corrected native colon-separated source. `buildProgramHtml` retains the new input/output/usage/notes metadata and separately marks 3650 over-capacity and 50 evidence pending, including notes-off coverage in the existing integration test. |
| FMLA/CONST attribution | `formulas.ts:30–32` and `constants.ts:11–15` explicitly identify PLUS/50F II comparison evidence, not exact FH firmware. The 23-entry corrected catalogue matches the scoped source report's replacement directions/domains. Formula state has dedicated memory, EXE restarts, LOOK guards typed input, and second-root controls are labelled website-only (`Display.tsx:313–328`). No new exact-50 certification was inferred. Issue 2 affects scientific result labels, not attribution. |
| Native positive capability gate | Physical static function insertion uses the shared gate (`calculator.ts:610–617`); expression validation and strict program preparation use it again (`:2092–2110`). Evaluator preflight traverses the AST before child evaluation. Narrow physical 3650 BASE→sin probe rejects with Syntax ERROR and no tokens; supported date/cubic functions remain preparable. |
| Stale lexical errors | `calculator.ts:1039–1051` clears old tokens on lexer failure. Probe `7 EXE → setExpression('@') → EXE` leaves Ans=7, empty tokens, Syntax ERROR, and an error LCD—not execution of the stale expression. |
| Original assets/routes | Home still mounts `/models/fx-3650PII-face.png` and `/models/fx-50FHII-face.png` with transparent keypad and LCD overlay (`Home.tsx:881–907`); both existing image assets are present. `/`, `/library`, `/library/:id`, `/studio`, `/guide`, `/export`, and `/about` remain registered in `App.tsx`. No redraw or route replacement is introduced in the inspected source. Binary identity against the original supplied uploads was not independently re-audited. |

## Probe artifacts and reproducibility

[Read-only probe source](/home/ubuntu/DualCalc-completion-20261208/integration-probes.ts) and [complete probe log](/home/ubuntu/DualCalc-completion-20261208/integration-probes.log).

```bash
cd /home/ubuntu/dualcalc
./node_modules/.bin/tsx --tsconfig /home/ubuntu/dualcalc/tsconfig.json \
  /home/ubuntu/DualCalc-completion-20261208/integration-probes.ts \
  > /home/ubuntu/DualCalc-completion-20261208/integration-probes.log 2>&1
```

The probe command exited 0. Its assertions validate controls/source identities; its named state snapshots intentionally record the four defects rather than suppressing them. No full regression suite was duplicated—the parent is running those suites and updating docs/PDF. No stale README/TODO deployment statements were filed as new permanent defects.

## Residual limitations / completion boundary

The delivered date and full cubic implementations **still do not fit 390 B**. Repairing the RUN bypass does not achieve the original 3650 storage-fit goal; it honestly enforces the known limitation. Their native 3650 grammar support and mathematical execution through prepared statements must not be described as physically storable programs. A different ≤390 B implementation has not been proved impossible.

This validation is source/API/LCD-view evidence only. It does not certify physical-device parity, ROM transcendental/calculus algorithms, exact fx-50FH II catalogue/constants/key sequences, a complete token-byte table, DMS precision/overflow glyph behavior, or numeric underflow policy. Existing scoped reports remain the evidence for mathematical edge coverage and official/comparison attribution.

No browser/layout/PDF rendering, final rebuilt download, Git push, or production SHA verification was performed. The actual PDF exporter uses measured pagination; this check verifies its source and metadata plumbing only, not the parent's still-updating output artifact. Parent should finish the four integration repairs, add corresponding state/text/capacity regressions, rerun its combined suites, regenerate the complete handbook, and then perform the planned same-version deployment check.

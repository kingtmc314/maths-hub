# DualCalc native function/mode completion

Completed 2026-12-08 in `/home/ubuntu/dualcalc`. Edited only `client/src/engine/evaluator.ts`, `numeric.ts`, `tokenizer.ts`, and added `scripts/regression-native-modes.ts`. The assigned `parser.ts` needed no change. No calculator, types, keypad, shared-program/library, UI, PDF, Git, TODO, or existing regression edits were made.

## Evidence and confirmed fixes

Read the official local **fx-3650P II** guide `/home/ubuntu/DualCalc-audit-20261207/sources/fx-3650PII_EN.pdf`, document `RJA527880-001V01`, plus the COMP, complex, BASE, calculus and key-display audits and prior numeric repair report. Function restrictions and inequalities were checked against rendered manual pages, not damaged extracted `<`/`≤` text. All references below are **printed E-pages**.

**Positive native function catalogue.** `NATIVE_3650_FUNCTION_PAGES` now explicitly lists canonical native function IDs and their source pages. It includes the scientific functions (E-8, E-17–24), native complex operations/polar input (E-25–28), exact statistical retrieval IDs (E-31, E-33–36), and BASE Not/Neg (E-42–43). Internal `sci` represents EXP/scientific-number input (E-8–9), not an additional advertised hardware function. Variadic website Mean/Sum/Min/Max, GCD/LCM, Det/Trn, ReP/ImP, Int/Intg and RanInt# are outside this complete native catalogue and cannot execute under explicit `fx-3650PII`. Native `stat.meanX`, `stat.sumX`, `stat.minX`, etc. are not confused with variadic helpers.

**Static/runtime consistency and side-effect safety.** The shared gate is used by program or explicit-mode tokenization, so the parent's existing `prepareProgram` call with `{program:true, model, mode}` rejects unsupported functions for Studio as well as execution. Evaluator preflight traverses the entire AST before evaluating any subtree, including earlier siblings. Unsupported functions therefore cannot consume Ran#, invoke prediction callbacks, set Pol/Rec context, or mutate Ans. Caller-constructed ASTs and physical-key tokens cannot bypass the evaluator gate. Failures are real `CalcError('Syntax ERROR')` objects; the exact physical calculator's response to every unavailable key is not asserted.

**Legal modes preserved.** Real-argument trig, inverse trig, hyperbolic/inverse hyperbolic, logarithms, roots, powers, factorial, nPr/nCr, Ran# and Rnd remain legal in CMPLX where the handbook allows them. E-18 explicitly supports `i×sin(30)` but not `sin(1+i)`; E-19 distinguishes complex-capable postfix square/cube/inverse from general powers/roots. Abs, arg, Conjg and complex polar input remain legal. Pol/Rec are COMP/SD/REG only (E-20); native calculus is COMP only (E-21–22); BASE-only Not/Neg and SD/REG statistical retrieval mode distinctions are enforced. No new ban was inferred for arg/Conjg on real COMP arguments merely from the location of their CMPLX examples. Generic/no-model and explicit unverified 50FH contexts do not inherit this 3650 whitelist.

**Directly documented input domains.** E-54's trig limits are strict (`|x| < 9e9 DEG`, `<157079632.7 RAD`, `<1e10 GRA`), fixing the previously admitted endpoint. Added inclusive native sinh/cosh `230.2585092`, asinh/acosh `4.999999999e99`, and atanh `0.9999999999` limits. Rec checks nonnegative radius and its E-55 radius bound, applies the same angle range as sin, and does not create rectangular context on rejection. Pol checks its documented magnitude before setting polar context. E-55 nPr/nCr require integer `0≤n<1e10`, `0≤r≤n`; native loops now stop on documented factorial-ratio overflow. nCr checks the smaller of `n!/r!` and `n!/(n-r)!`, rather than certifying an out-of-range ratio just because the final combination fits. Generic helper profiles remain unchanged.

**DMS carry/domain.** Seconds are rounded once at the existing six-decimal seconds precision before components are split, so rounded seconds/minutes cannot remain 60. Degree carry, negative sign and rounded zero are normalized. E-55 explicitly allows decimal↔sexagesimal conversion only within inclusive `0≤|x|≤9999999°59′59″`; the new model-aware formatter/gate rejects out-of-range conversion with real Math ERROR. The separate DMS component input rule remains larger: `|a|,b,c<1e100`, `b,c≥0`. No invented `<60` minute/second input ban or conversion-range ban on numeric DMS input was added. The six-place presentation is retained compatibility, not a newly certified LCD precision.

**Agent dependencies preserved.** Fix0/Rnd including nested Rnd arithmetic works, and negative `cbrt` remains native/legal for the new date and cubic work. No program If/For/While changes were made.

## Parent API integration

```ts
import {
  assertNativeFunctionSupported,
  assertDMSConversionRange,
} from './numeric';

assertNativeFunctionSupported(name: string, model?: ModelId, mode?: CalculatorMode): void;
assertDMSConversionRange(value: Decimal, model?: ModelId): Decimal;
formatDMS(value: Decimal, model?: ModelId): string;
formatReal(value: Decimal, options?: FormatOptions): FormattedNumber;
// FormatOptions now has model?: ModelId.
```

For physical/static function tokens, call `assertNativeFunctionSupported(token.id, model, effectiveRunMode)` on canonical function IDs, including `stat.*`. Studio's existing program/mode-aware tokenizer path already calls it. **Model-only, non-program expression lexing intentionally retains its prior token-producing contract**: the calculator's existing `setExpression` keeps old tokens after lexer errors, so blanket model-only lexical rejection caused stale prior-expression execution in three unchanged integration fixtures. Those failures were corrected by preserving that contract, not by changing test expectations. The evaluator and exported physical gate still reject execution.

For decimal↔DMS display conversion, pass `model` to `formatDMS` or `formatReal(value, {...settings, model})`. Call `assertDMSConversionRange` **before committing a converted display/result**. Do not apply the small conversion range to ordinary arithmetic intermediates or to DMS input components. Calculator formatting/commit ordering is parent-owned and was not edited here; without forwarding `model`, formatting intentionally retains generic compatibility. `nPr`, `nCr` and `dmsToDecimal` gained an optional final `model` parameter; their existing calls without it remain compatible.

## Final validation

| Check | Result |
|---|---:|
| New `tsx scripts/regression-native-modes.ts` | **327 passed, 0 failed**, exit 0 |
| Unchanged `tsx scripts/regression-numeric.ts` | **200 passed, 0 failed**, exit 0 |
| Unchanged `tsx scripts/regression-integration.ts` | **18 passed**, exit 0 |
| `tsc --noEmit` | **exit 0**, no diagnostics |

Logs: `/home/ubuntu/DualCalc-completion-20261208/native-modes-tests.log`, `native-existing-numeric.log`, `native-existing-integration.log`, `native-typecheck.log`. The new suite includes manual-paged legal/illegal fixtures, Studio preparation, direct AST/physical-token-equivalent execution, callback/coordinate/Ans safety, generic/50FH compatibility controls, direct input limits, Fix0/Rnd/cbrt dependencies, and DMS carry/domain controls. Existing suites were not edited and no expectations were changed to mask failures.

## Residual evidence limits

No physical hardware, browser or ROM validation was performed; no exact fx-50FH II full guide has been obtained. Unknown 50FH behavior is not certified by compatibility tests. The manual does not supply a complete transcendental last-bit implementation, exact complex-zero coercion policy, DMS seconds precision/LCD overflow presentation, calculus iteration/tolerance algorithm or underflow policy; these remain uncalibrated. Existing native calculus is still an emulator implementation, not Casio ROM code. This completion is a function-capability and specifically evidenced domain/display repair, not a comprehensive recertification of every operator, keypad state, program command, numeric upper-edge case or LCD glyph. The parent's physical gate and model-aware pre-commit DMS conversion integration remain necessary outside the owned files.

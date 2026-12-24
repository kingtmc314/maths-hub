# Full cubic repair — completion report

**Result:** implemented a complete-root replacement, not a bounded single-root solver. **DualCalc estimates 467 shared bytes.** It is **77 B above the fx-3650P II 390 B limit** and **213 B below the 680 B limit**. Actual `Calculator.saveProgram` rejects it on the 3650 model and accepts it on the 50 model. There is no capacity bypass, altered engine function, or oversized slot injection.

**Recommendation:** import `CUBIC_FULL_PROGRAM` and replace the existing `eq-cubic-full` entry, preserving its ID and `equation` category. Keep the explicit 3650 storage refusal and the 50-model runnable full-root version. Do not restore the old single-root contract or imply this implementation fits 390 B. The 390 B target was not reached; this is a limitation of the delivered implementation, not a proof that no different full-root implementation could fit.

## Deliverables and scope

- [Drop-in exported program](/home/ubuntu/dualcalc/shared/program-repairs/cubic-full.ts): `export const CUBIC_FULL_PROGRAM: Program`.
- [Independent regression script](/home/ubuntu/dualcalc/scripts/regression-cubic-full.ts).
- [Final regression output](/home/ubuntu/DualCalc-completion-20261208/cubic-full-tests.txt).
- [Final TypeScript output](/home/ubuntu/DualCalc-completion-20261208/cubic-full-typecheck.txt), empty because the check passed.

Only the two owned new project files were written. This report and its test logs were written outside the project in the requested completion directory. I did not modify `shared/programs.ts`, engine, UI, PDF, TODO, Git configuration, or commits. Other project modifications observed during the work belong to concurrent work. Integration is left to the parent agent.

Reviewed the current bounded entry, `git show 83946aa:shared/programs.ts`, and `docs/audit-20261208/items/eq-cubic-full.md`. Actual workspace HEAD at verification was `2130776d5de4fc550aeb3144e3f61b8bdb8ae2d4`.

## Restored output contract

The program reads exactly four real coefficients `[a,b,c,d]` for `ax³+bx²+cx+d=0`. Its first output is:

| First output | Meaning | Following outputs |
|---|---|---|
| `3` | Cubic, counting multiplicity | Three `(Re,Im)` pairs: six scalars |
| `2` | Quadratic, counting multiplicity | Two `(Re,Im)` pairs: four scalars |
| `1` | Linear | One `(Re,Im)` pair: two scalars |
| `0` | Nonzero constant equation, no solution | None |
| `−1` | Identically zero equation, infinitely many solutions | None |

Real roots have imaginary component zero, up to finite numerical roundoff in the trig branch. Repeated roots are output repeatedly; triple zero is exactly `3,0,0,0,0,0,0`. Complex roots are represented by separate real scalar components in COMP, not by an unverified complex-mode operation. All outputs use native `◢` pauses.

For the sample `x³−6x²+11x−6=0`, the documented/tested ordered output is **`3,3,0,1,0,2,0`**, meaning three roots `(3,0),(1,0),(2,0)`. The former `[3,0,0]` root/half-width/residual contract is honestly replaced, not retained as a supposed full solution. Historical discriminant, extrema and inflection extras are deliberately retired so output count cannot be confused with roots.

## Algorithm and native evidence

For a cubic, use the shift `s=b/(3a)` and depressed equation `t³+3Pt+2Q=0`, where `P=c/(3a)−s²`, `Q=d/(2a)−sc/(2a)+s³`, and `Δ=P³+Q²`.

For `Δ≥0`, choose the dominant cube-root radicand: `u³=−Q−√Δ` when `Q>0`, otherwise `u³=−Q+√Δ`. Compute `v=−P/u` when `u≠0`. The real depressed root is calculated as `t=−2Q/(u²+v²+P)`, rather than subtracting nearly equal `u` and `−v` when `P>0,Q≈0`. At the triple-zero denominator, retain `t=0`. The other two roots use real part `−t/2−s` and imaginary components `±√3|u−v|/2`.

For `Δ<0`, the native inverse-cosine/cosine branch returns all three real roots using `k=0,1,2`. The program starts with **`Deg`**, so initial DEG/RAD/GRA state does not silently change answers. DEG remains set on completion, as documented.

Quadratics normalize their coefficients and use the stable `q` formula, obtaining the other real root from the constant coefficient divided by `q`; `q=0` is guarded. Negative discriminants output the complete conjugate pair. Linear and both constant cases are separately guarded.

Only variables **A/B/C/D/X/Y/M** and native `Abs`, `√`, `∛`, `cos⁻¹`, `cos`, arithmetic, comparisons used as conditions, assignments, prompts, output, Goto/Lbl, For/To/Next and Deg are used. There are no E/F variables, `Int`, `Stop`, `RanInt`, custom calculator functions, boolean-valued arithmetic tricks, or simulator-only mathematical replacements. Regression runs use canonical native `:` separators; converting library newlines to colons leaves estimated capacity unchanged.

The supplied official handbook `/home/ubuntu/DualCalc-audit-20261207/sources/fx-3650PII_EN.pdf` supports the root functions (E-19), shared capacity (E-43), native programming and setup commands (E-46–50), and precision/range (E-54–55). This establishes command support for the 3650, **not storage fit**. A separate small native-function probe actually saves and runs on each model and verifies negative cube root, inverse cosine and DEG cosine. It is explicitly not a truncated cubic substitute.

Exact fx-50FH II handbook compatibility and physical-device behavior remain unverified. The 50-model execution evidence is local DualCalc evidence, not hardware certification.

## Final verification

Commands:

```bash
cd /home/ubuntu/dualcalc
./node_modules/.bin/tsx scripts/regression-cubic-full.ts
./node_modules/.bin/tsc --noEmit
```

Both exit codes were **0**. The regression reports **57 independent mathematical cases, 347 successful checks and 0 failures**. This includes 342 full-program runs (57 cases × DEG/RAD/GRA × clean/dirty memory) on the capacity-fitting 50 model, one additional ordered public sample run, native-function runs on both models, the expected full-program 3650 save refusal, and preservation of the normal `<10¹⁰⁰` 3650 numeric boundary. It also asserts shared-slot capacity enforcement, not a fictional per-slot allowance.

Coverage includes three distinct real roots, negative/mixed/zero roots, multiple double roots, triple zero/positive/negative/fractional roots, real-plus-conjugate-complex roots, pure cubic large/small roots, all quadratic/linear/constant cases, positive/negative common scales from `10⁻⁹⁰` to `10⁹⁰`, quadratic small-root cancellation, Cardano dominant-radicand cancellation, cancellation of `u+v` with tiny real roots, separated real roots, and a resolved near-double case. Initial variables, Ans and M are dirtied; caller mode SD is restored after COMP execution, and DEG retention is checked. Prompt targets must be exactly A,B,C,D; scalar pauses and completion counts are asserted.

Expected roots are chosen first and independently expanded into real polynomial coefficients via complex linear factors. No expected values are copied from calculator output or from its Cardano implementation. Every output root is matched against those known roots; tiny nonzero roots additionally require relative accuracy so zero cannot pass an absolute tolerance. Polynomial residuals and every Viète symmetric coefficient are independently checked.

Final observed maxima:

| Metric | Maximum |
|---|---:|
| Scaled polynomial residual | `3.518758894293577e−13` |
| Scaled Viète error | `4.0000713852190595e−12` |
| Scaled root forward error | `1.1378009645568454e−10` |

Residual scaling evaluates absolute coefficients at `max(1,|x|)`; Viète errors are scaled by the sum of magnitudes of their constituent products. These avoid nonsensical relative division by a zero root and acknowledge cancellation in symmetric sums of large roots. Expected roots and coefficients were not changed to match output. Forward root checks and tiny-root relative checks remain independent.

## Remaining limits

1. **390 B fit is unresolved.** This single complete implementation needs 467 estimated shared bytes. The parent should preserve the storage refusal, not label it a 3650-fit program or silently substitute a one-root version. No new model-specific interface or multi-slot launcher is required for the delivered 680 B implementation.
2. **Near-multiple-root resolution is explicit:** `|Δ|≤10⁻¹³(|P³|+Q²)` is treated as zero. Within that band, very small real-root splitting or complex imaginary components may be merged at working precision. It is not an exact algebraic discriminant test, and no arbitrary near-root forward-error guarantee is claimed.
3. **Normal numeric range remains intact.** Inputs and all nonzero arithmetic intermediates must stay within the supplied handbook range `10⁻⁹⁹` to `<10¹⁰⁰` (or be zero). Leading-coefficient ratios, shifts, powers and coefficient cancellation can exceed the range or destroy root information even when mathematical roots are finite. Common coefficient scaling helps input scale but does not fix extreme relative ratios or ill-conditioned shifts; variable scaling may be necessary. Lower-bound/underflow behavior is not invented for the simulator.
4. **Capacity is an estimate, not a physical byte measurement.** Native-function handbook support, capacity fit, local numerical regression and exact-model physical parity are distinct evidence levels. Hardware testing and the exact FH handbook remain outstanding.

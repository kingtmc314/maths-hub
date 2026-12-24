# date-shift completion

## Result and important capacity limit

Estimated 533 B: the 390 B target was NOT achieved (143 B over). Exact-3650 syntax prepares successfully, but its public save correctly rejects capacity; this is NOT a 3650 stored/executable-program claim. It fits the 680 B estimate with 147 B left in otherwise empty shared memory. No assertion that a <=390 B solution is mathematically impossible is made. All byte numbers are DualCalc estimates, not a verified physical token-byte table. Four program slots share each model's total; the regression also confirms a fitting program is rejected when other slots consume capacity. No save guard was disabled and no slot was injected.

Preserved ID `date-shift`, category `date`, four prompts A/B/C/D, and seven outputs: year, month, day, weekday (0=Monday), day-of-year, leap flag, remaining days including today. Input and result years are 1…9999. All inputs must be integers; invalid Gregorian dates now report native `Math ERROR`, not normalization or a fictional date.

## Actual tests

- 22868 probes / 45948 strict prepared-statement executions on fresh Calculator instances: 45948 passed, 0 failed. Cold and dirty memory/Ans/Sci/engineering/GRA settings exercised.
- 53 capacity-respecting public Calculator save/run/resume executions: 0 failed. Capacity-blocked 3650 public runs are explicitly NOT performed.
- Maximum observed runner steps: 208; every execution bounded below 1,000. Valid dates must complete with exactly seven values, never Simulator Limit.
- Month starts/ends, negative/zero/positive shifts, every century 100…9900, 1900/2000/2100, years 1 and 9999, 400-year shifts, +1,000,000/−500,000 days, full-domain ±3,652,058-day shifts, 240 seeded large shifts, invalid dates, noninteger inputs, and out-of-range results.
- Independent JavaScript UTC oracle uses `setUTCFullYear` (not Date.UTC's 1900 remapping for years 1…99), confirms input components before shifting, and derives weekday/year length from UTC dates. Optional exhaustive January/December endpoints for all years: enabled.

## Algorithm and native grammar

Only A/B/C/D/X/Y/M, arithmetic, Rnd, Fix, Norm, single-digit Lbl/Goto, ⇒, and ◢. Run mode COMP. The official local fx-3650P II manual supports variables/independent M (E-15…E-16), Rnd/display rounding (E-24), assignments/prompts/separators/outputs (E-46…E-47), labels/conditional branches (E-47), and setup/Rnd commands (E-49…E-51). No external research was needed. Official source: `/home/ubuntu/DualCalc-audit-20261207/sources/fx-3650PII_EN.pdf`.

With Fix 0, Rnd is nearest integer. For nonnegative integer n, `Rnd(n/k-.499)` is floor for k=100/400; `Rnd(n/k-.4)` is floor for k=4/5/8. At n=0 the argument is strictly above −.5. Nonzero remainders stay strictly between the relevant half-integer boundaries; no exact tie or negative floor is assumed. Month parity uses positive integer X and `2Rnd(X/2)-X`; weekday uses `Rnd((Y-4)/7)=floor((Y-1)/7)`, valid even for Y=1.

The shared prefix is F(n)=365n+floor(n/4)−floor(n/100)+floor(n/400). March-based input conversion gives ordinal Y; bounds 1…3,652,059 are checked before decoding. F(n)−365.2425n is periodic every 400 years, ranging −1.4775…0.72. Therefore `Rnd(Y/365.2425+.51)` estimates the result year exactly or one too high. Comparing Y with the candidate's preceding-year prefix corrects that one-year overshoot. Then at most 11 month subtractions recover the day. There is no daily traversal and no huge-delta loop. All operations remain small after the ordinal range check; the engine precision policy was not altered.

## Setup and evidence limits

Program sets Fix 0 itself. After the seventh output, EXE completes a Norm 1 reset; controlled invalid-input branches reset Norm 1 before native 1÷0. Previous Fix/Sci/Norm is not saved/restored. Input-evaluation errors, manual cancellation or other early interrupts may retain Fix 0: manually select Norm 1. Angle and statistical frequency remain unchanged. All seven memories and Ans may be overwritten.

Metadata: repaired; fx-3650P II handbook-supported *syntax* independent of capacity; fx-50FH II pending exact-model handbook confirmation. No physical hardware validation or precise hardware capacity assertion. Newlines must be entered as native colon separators.

## Files and API

- Program: `/home/ubuntu/dualcalc/shared/program-repairs/date-shift.ts`; exports `DATE_SHIFT_PROGRAM`, imports Program as type only. Parent replaces the old library entry.
- Regression: `/home/ubuntu/dualcalc/scripts/regression-date-shift.ts`.
- Results: `/home/ubuntu/DualCalc-completion-20261208/date-shift-results.json`.
- Reproduce: `cd /home/ubuntu/dualcalc && ./node_modules/.bin/tsx scripts/regression-date-shift.ts`. Add `DATE_SHIFT_ALL_YEARS=1` for exhaustive year endpoints.
- API: fresh `Calculator(model)`; strict `prepareProgram(code, 'COMP', model)` (no extension opt-out), independent `saveProgram` capacity record; standalone execution of those strict statements through existing runner; public save/run/resume only where save succeeds.

## Source

```text
Fix 0
?→A:?→B:?→C:?→D
A<1⇒Goto 8:A>9999⇒Goto 8
B<1⇒Goto 8:B>12⇒Goto 8:C<1⇒Goto 8
Rnd(A)≠A⇒Goto 8:Rnd(B)≠B⇒Goto 8
Rnd(C)≠C⇒Goto 8:Rnd(D)≠D⇒Goto 8
0→Y
Lbl 0
0→M
4Rnd(A÷4)=A⇒1→M
100Rnd(A÷100)=A⇒0→M
400Rnd(A÷400)=A⇒1→M
Lbl 1
B+Rnd(B÷8-.4)→X
30+2Rnd(X÷2)-X→X
B=2⇒28+M→X
Y=0⇒Goto 2
C>X⇒Goto 3
A◢:B◢:C◢
Y-1-7Rnd((Y-4)÷7)◢
D◢:M◢:366+M-D◢
Goto 9
Lbl 3
C-X→C:B+1→B:Goto 1
Lbl 2
C>X⇒Goto 8
B>2⇒Goto 4
A-1→A:B+12→B
Lbl 4
365A+Rnd(A÷4-.4)-Rnd(A÷100-.499)+Rnd(A÷400-.499)→X
Y>0⇒Goto 5
X+Rnd((153B-457)÷5-.4)+C-306+D→Y
Y<1⇒Goto 8:Y>3652059⇒Goto 8
Rnd(Y÷365.2425+.51)-1→A
Goto 4
Lbl 5
Y≤X⇒Goto 6
A+1→A:Y-X→D:D→C:1→B:Goto 0
Lbl 6
A-1→A:Goto 4
Lbl 8
Norm 1:1÷0
Lbl 9
Norm 1
```

## Failures

None.

## Type checking and scope

`./node_modules/.bin/tsc --noEmit` passed (exit 0), including a final check after the exhaustive run. Log: `/home/ubuntu/DualCalc-completion-20261208/date-shift-typecheck.log`. This subtask wrote only the new `shared/program-repairs/date-shift.ts`, new `scripts/regression-date-shift.ts`, and its completion artifacts; it did not edit programs.ts, calculator/engine/UI/PDF/TODO, or Git. Other concurrent workspace modifications were observed but not touched.

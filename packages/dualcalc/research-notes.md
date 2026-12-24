# Research notes

## Sources
- Reference simulator: https://hanprprpcal.pages.dev/ (CalcX Public Beta 0.2.33; MODE/SETUP, Prog, Program Studio, 680 B cap, teaching/projection modes, keyboard shortcuts Enter/Backspace/Esc/Space/arrows).
- Program library reference: https://webcal.freetzi.com/casio.fx-50FH/fx-50F_Plus.htm (394 programs, categories 方程/代數/矩陣/幾何/座標/數值法/統計/財務/數論/科學/日期/遊戲/其它/內置功能/內置程式).
- Specs: https://webcal.freetzi.com/casio.fx-50FH/50F_Plus_introduction.htm
- Comparison: https://webcal.freetzi.com/casio.fx-50FH/fx-50FHII_info.htm
- Control structures: https://webcal.freetzi.com/casio.fx-50FH/fx-50FH_control_structure.htm
- fx-50F PLUS manual: https://casio.ledudu.com/images/calculs/casio/manuels/fx50FPlus.pdf

## Key facts
- fx-50FH II: 680 B, 4 program areas, 40 constants, 23 built-in formulas, no calculus, HKEAA approved. FMLA key. CONST = SHIFT+7.
- fx-3650P II: 390 B, 4 program areas, no constants/formulas, has ∫dx and d/dx, HKEAA approved. The ∫dx key is where FMLA is on the 50FH.
- Both: 2-line display, 16 characters on the top line, 10+2 digit display, 15 internal digits, COMP/CMPLX/SD/REG/BASE/PROG, 7 memories A/B/C/D/X/Y/M plus Ans.
- Implicit multiplication precedence differs by model (verified against WebCal fx50FH tips and the HK comparison article):
  - fx-50FH II: omitted × has the same priority as ×, evaluated left-to-right. `2÷2(2+2)` = 4; `12÷2A` with A=3 = 18. `2A nCr 2` (A=3) = 6 because nCr binds to the immediately preceding primary.
  - fx-3650P II: omitted × binds more tightly than × / ÷. `2÷2(2+2)` = 0.25; `12÷2A` with A=3 = 2. `2A nCr 2` (A=3) = 15.
  - Sources: https://webcal.freetzi.com/casio.fx-50FH/tech.htm and https://hk.amazingtalker.com/blog/zh-hk/學科/75387/ (Q5).
- NORM1: exponential display when 10^-2 > |x| or |x| > 10^10. NORM2: 10^-9 > |x| or |x| > 10^10. Confirmed by Casio FAQ.
- Program syntax: `?`, `?→A`, `→`, `:`, `◢`, `⇒`, `Lbl`, `Goto`, `If/Then/Else/IfEnd`, `While/WhileEnd`, `For/To/Step/Next`, `Break`, `Stop`, `ClrMemory`, `ClrStat`, `ClrAll`, `Deg/Rad/Gra`, `Fix/Sci/Norm`, `Isz/Dsz`. Variables only A-F/X/Y/M; `N`/`I` are not valid variables.
- Casio tokenization gotchas: `If` must be a program command (not `i`×`F`); uppercase `E` is the variable, lowercase `e` is Euler's constant; `Then` is often preceded by a colon.

## Keypad mapping (from official images)
Rows 1-5 (6-column grid):
1. SHIFT | ALPHA | REPLAY (spans 2) | MODE/SETUP | ON
2. Prog (EXIT) | FMLA (50FH) or ∫dx (3650) | gap | x⁻¹ (x!) | x³ (∛)
3. a b/c (d/c) | √ (x²) | x² (DEC) | x^ (x√/HEX) | log (10^x/BIN) | ln (e^x/OCT)
4. (−) (A) | °'" (B) | hyp (C) | sin (sin⁻¹/D) | cos (cos⁻¹/E) | tan (tan⁻¹/F)
5. RCL (STO) | ENG (←/i) | ( (%) | ) (Abs/X) | , (;/Y) | M+ (M−/M)
Rows 6-9 (5-column grid):
6. 7 (CONST) | 8 | 9 | DEL (CLR) | AC (OFF)
7. 4 | 5 | 6 | × (nPr) | ÷ (nCr)
8. 1 (S-SUM) | 2 (S-VAR) | 3 (P-CMD) | + (Pol/r∠θ) | − (Rec/a+bi)
9. 0 (Rnd) | · (Ran#) | EXP (π) | Ans (DRG▶) | EXE
- `X` = ALPHA + `)`; `Y` = ALPHA + `,`; `M` = ALPHA + `M+`.
- `;` = SHIFT + `,` (stat frequency separator).

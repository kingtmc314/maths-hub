# Exact Casio fx-50FH II evidence for DualCalc

**No complete guide, formula catalogue, or scientific-constant table bearing the exact fx-50FH II label was retrieved in this bounded follow-up.** Eight targeted Chinese and English search variants were completed, and the relevant real URLs were opened. The exact-model formula definitions, constant version, LOOK/re-run instructions, and full Prog command/key reference therefore remain unverified. This is a retrieval result, not a claim that the manual does not exist.

Author: Manus AI. Checked 2026-12-08, Hong Kong time. Only the exact-model source gap was researched. Application files, Git state, and the parent browser were not changed; no hardware was used or tested.

## New, directly verified source findings

The official Hong Kong product page explicitly identifies **fx-50FHII** and confirms 23 built-in formulas, 40 scientific constants, four program areas, and 680 bytes of program memory. It names `:` and `◢` as multi-statement/output commands. Its feature summary says seven variables while its detailed memory specification says nine; neither figure should silently be used to resolve the other. The page supplies no indexed formula list, numeric constant table, complete programming grammar, or operational key sequence. [1]

The Hong Kong page's **Learn More link was successfully opened in this follow-up**. The destination explicitly identifies itself as **“fx-50F PLUS - Products - CASIO WEW Worldwide Education Website.”** It contains a short feature summary, including 23 formulas and 40 constants, not instructions. This resolves the earlier unreadable-link uncertainty: the linked content is actually PLUS-labelled. The link is not a declaration that the PLUS manual applies to fx-50FH II, nor that the two models share formula, constant, precedence, or programming behavior. [1] [2]

The legacy official Hong Kong manual-support page also routes calculator documentation to the Taiwan catalog. The international calculator catalog now returns its model/category search shell instead of the earlier maintenance message. The Taiwan catalog returns search instructions. Neither stateless extraction exposes an exact-model result or PDF. An additional direct HTTP attempt to inspect publicly declared catalog data links received HTTP 403 for both catalogs; no browser or CAPTCHA interaction was used. Thus **the catalogs were reached, but an interactive exact-model search was not completed**. Do not characterize the result as Casio's catalog proving the model absent. [3] [4] [5]

The final search returned an exact-model calculator-museum page. Its navigation includes “Manual,” but the fetched Manual field is blank and contains no downloadable guide or instruction text. The search result's title is not evidence that an actual manual was available. [6]

Two other apparent manual leads do not meet the goal. The WebCal manual index puts PLUS-labelled PDF links under its older `CASIO fx-50FH` entry; it does not provide an exact-labelled fx-50FH II guide. The Scribd result titled `fx-50FHII Instuction Book A` is a 64-page user upload by KC TAI. Its visible content consists of DSE program material, rather than a complete Casio operating guide, and no exact Casio guide publication identifier or complete FMLA/CONST/command reference was established. Neither source upgrades the evidence to exact-model instructions. [7] [8]

## What this means for the 13 formula differences

The current `/home/ubuntu/dualcalc/client/src/data/formulas.ts` was read alongside the existing formula audit. **The 13 previously flagged IDs are still 03, 04, 05, 09, 10, 11, 14, 17, 18, 19, 21, 22, and 23.** That is a current-code observation, not newly established fx-50FH II behavior. This follow-up found no exact-model source that can certify or invalidate their proposed replacements.

The retained comparison-source discrepancies are: 03 makes semiperimeter the principal result rather than area; 04/05 implement different normal-probability definitions; 09 computes capacitor voltage rather than the comparison catalogue's resistor voltage; 10 prioritizes linear gain rather than dB; 11 prioritizes inductive reactance rather than impedance. IDs 14 and 17 omit comparison-catalogue input quantities. ID 18 solves for temperature rather than pressure. ID 19 prompts for angular rather than linear speed. ID 21 solves between two locations rather than returning the comparison catalogue's single-point Bernoulli constant. IDs 22/23 implement Earth-curvature/horizon calculations rather than the comparison catalogue's stadia-surveying formulas.

Those descriptions remain attributed to the existing **fx-50F PLUS / fx-50F II comparison audit**, not to newly obtained exact-model instructions. Existing comparison page references are PLUS E-57–E-62 and fx-50F II CN-78–CN-88; the previously downloaded guides remain in `/home/ubuntu/DualCalc-audit-20261207/sources/`. They must not be relabelled as exact fx-50FH II page citations. [9] [10]

One distinction matters for the current state: ID 18 now obtains R from `CONSTANTS` ID 27. The old internal mismatch between a hard-coded formula R and CONST R is no longer present in the code that was read. That internal consistency change does **not** establish the correct exact-model R, catalogue direction, or prompt sequence. No application test was rerun in this source-only follow-up.

## Constants, LOOK, re-run, and Prog

**Constants:** only the count of 40 is exact-model-confirmed. No retrieved exact-model source establishes their IDs, menu grouping, numeric values, significant digits, or CODATA edition. The current `constants.ts` comment claiming a shared fx-50FH II/fx-50F PLUS table remains stronger than the evidence. The defensible evidence-attribution correction is to describe the table as PLUS-comparison-derived and exact-50FH-unverified until an exact source is available. There is no basis here to replace the values with the fx-50F II edition or modern constants. [1] [9] [10]

**LOOK and formula re-run:** this search did not retrieve exact-model instructions for `SHIFT FMLA`, formula scrolling, EXIT/AC return, EXE re-run, retained formula-variable defaults, or two-root navigation. The earlier recommendations for these behaviors remain comparison-guide-supported only. The official product page's “multi-replay” feature is not sufficient evidence for the specific FMLA re-run workflow. [1]

**Prog:** the exact-model page establishes BASIC-like programming, four areas, 680 bytes, and the presence of `:` and `◢`. It does not establish the complete command set, the key/menu route used to enter each command, command syntax/error semantics, program run-mode rules, or token-byte costs. This lookup cannot certify `If/For/While/Break` or claims about `Int`, `Isz`, `Dsz`, `Prog`, `Return`, `Stop`, or additional variables on fx-50FH II. Matching capacities and PLUS-labelled documentation are insufficient to settle those questions. [1] [2]

**No new exact-model formula, numeric-table, or operational key-mapping correction can honestly be supplied with page citations.** The useful conclusion is to retain those items as explicitly open rather than converting the 13 comparison discrepancies or the LOOK/Prog proposals into certified exact-model fixes. No physical-device parity is claimed.

## Comparison-guide statements usable for the current software fixes

The following is **fx-50F PLUS guide behavior, not exact fx-50FH II certification**. It was checked directly in the already downloaded PLUS text during this follow-up. The existing audit also locates matching catalogue material in fx-50F II CN-78–CN-88; that guide remains a separately labelled comparison source. Source font extraction loses some square-root signs and key glyphs, so the expressions below retain the mathematical interpretation already checked in the earlier audit rather than treating extracted glyphs as a token grammar. [9] [10]

### The 13 catalogue replacements and their printed PLUS domains

1. **03, area:** principal output `S = √[s(s−a)(s−b)(s−c)]`, with `s = (a+b+c)/2`. Require positive sides and all three strict triangle inequalities. The guide's `8,5,5` example returns **S=12**, not semiperimeter 9. PLUS E-57–E-58. [9]
2. **04, normal P:** `P(x) = (1/√(2π)) ∫[−∞,x] exp(−t²/2) dt`. The printed domain is **0 ≤ x < 10⁵⁰**. The guide says it uses a Hastings estimate and warns that proper precision may not be obtainable; it does not supply coefficients here. PLUS E-58. [9]
3. **05, normal Q:** `Q(x) = (1/√(2π)) ∫[0,|x|] exp(−t²/2) dt`. The printed domain is again **0 ≤ x < 10⁵⁰**. The absolute value in the definition is not permission to extend the explicitly printed input domain to negative x. The same Hastings/precision caveat applies. PLUS E-59. [9]
4. **09, resistor terminal voltage:** `VR = V exp[−t/(CR)]`. Require **C,R,t > 0**. Output VR in volts, not capacitor charging voltage. PLUS E-59. [9]
5. **10, voltage gain:** principal output `G = 20 log₁₀(E′/E)` in **dB**. Require **E′/E > 0**; E and E′ are voltage inputs. PLUS E-60. [9]
6. **11, series impedance:** principal output `Z = √[R² + (2πfL − 1/(2πfC))²]` in ohms. Require **R,f,L,C > 0**. Reactances are not substitutes for Z. PLUS E-60. [9]
7. **14, drop distance:** `S = v₁t + ½gt²`. Supply initial velocity v₁ in m/s and time t in seconds; require **t > 0**. The catalogue does not restrict v₁ to zero or state a positive-v₁ guard. PLUS E-60. [9]
8. **17, Doppler:** `f = f₁(v−u)/(v−v₁)`. Inputs include observer velocity **u**, as well as f₁, v, and v₁. Require **v ≠ v₁, f₁ > 0, and (v−u)/(v−v₁) > 0**. Velocity units are m/s; frequencies are Hz. PLUS E-61. [9]
9. **18, ideal gas:** `P = nRT/V`; input **n,T,V** and output pressure, rather than inputting P to solve for T. Require **n,T,V > 0**. Keep R tied to an explicitly selected comparison-data version; this does not establish exact-50FH constants. PLUS E-61. [9]
10. **19, centrifugal force:** `F = mv²/r`; input **linear speed v in m/s**, not angular speed. Require **m,v,r > 0**. Output N. PLUS E-61. [9]
11. **21, Bernoulli:** principal output `C = ½v² + P/ρ + gz`. Use single-point inputs **v,z,ρ,P**; the printed domain is **v,z,ρ,P > 0**. The PLUS page labels ρ as specific weight and gives **ρ: kgf/m³, P: kgf/m², C: m²/s²**. Preserve and disclose this source-unit convention rather than silently presenting the page as an SI density/pressure specification. PLUS E-62. [9]
12. **22, stadia height:** `h = ½Kℓ sin(2θ) + C sinθ`. Inputs are the stadia constants K,C, rod interval ℓ, and angle θ. Require **ℓ > 0 and 0° < θ < 90°**. The page gives no positivity restriction for K or C. Output m; this is not Earth curvature. PLUS E-62. [9]
13. **23, stadia distance:** `S = Kℓ cos²θ + C cosθ`, using the same quantities and printed domain **ℓ > 0, 0° < θ < 90°**. Output m; this is not horizon distance. PLUS E-62. [9]

For completeness, the unaffected catalogue entries still have guards: **01** requires a≠0 and discriminant≥0; **02** requires b,c>0 and 0°<θ≤180°; **06** requires r>0; **07** requires S,ℓ,ρ>0; **08** requires ℓ>0 and 0°≤|θ|≤90°; **12** requires R,f,L,C>0; **13** requires L,C>0; **15** requires ℓ>0; **16** requires m,k>0; **20** requires K,x>0. These are PLUS E-58–E-61 conditions, not newly verified exact-model error semantics. In particular, the catalogue does not specify each invalid-input error code or recovery key sequence. [9]

### Formula selection, memory, re-run, and LOOK

PLUS E-56–E-57 documents **FMLA → two-digit 01–23** selection. Its scrolling example is **FMLA → DOWN×3 → EXE** to select **03 Heron**, followed by **8 EXE → 5 EXE → 5 EXE**, producing S=12. This supports keeping the initial `Formula No.?` state separate from the first browsed formula. Numeric 03 entry should retain its direct meaning. [9]

While a result is displayed, **EXE re-executes the formula from the beginning**. Previously assigned formula variables appear as initial defaults, and EXE without a replacement accepts the displayed value. Formula variables are dedicated to built-in formulas, not ordinary A/B/C memory. Same-named formula variables survive switching to another formula; they are retained until the calculation mode changes, memory is cleared, or all is reset. These are explicit PLUS E-57 statements. The Heron illustration starts a at 0, but it is not a full initialized-default/key-recovery specification for every formula. [9]

PLUS E-58 documents **SHIFT FMLA, labelled LOOK**, while assigning formula-variable values. **RIGHT** reveals the missing part of an overlong formula. The **shifted EXIT-labelled function or AC** clears the displayed formula view. The passage explicitly documents right-scroll; it does not by itself certify left-scroll details, every preservation edge case, or exact-50FH key behavior. The physical location of EXIT should be read from the PDF image, not inferred from its corrupted extracted key glyph. [9]

### Prog workflow and command reference

For PLUS, **MODE → PRGM → 1 EDIT → unused slot 1–4 → run-mode selection → program input** creates a program. Available run modes are COMP, CMPLX, BASE, SD, and REG; the guide says an assigned run mode cannot subsequently be changed. Existing programs are selected from EDIT without reassigning their run mode. AC or the shifted EXIT function leaves editing. **Prog → slot 1–4** runs a program from outside PRGM; **PRGM → 2 RUN → slot** runs inside PRGM. A program error can be taken to the editing location using LEFT or RIGHT. These are PLUS E-62–E-64 instructions, not exact-model certification. [9]

PLUS E-65 says the **shifted P-CMD-labelled key** opens special command-menu page 1, whose selections are **1 `?`, 2 `→`, 3 `:`, 4 `◢`**. LEFT/RIGHT changes command-menu pages; 1–4 selects the displayed command. It also documents direct entry of `:` using the separator key. The ordinary-key glyphs are corrupted in the extracted text, so numeric physical-key locations beyond these visible menu choices should be checked against the PDF page image rather than inferred from extraction characters. [9]

The PLUS E-65–E-71 reference documents `?`, `→`, `:`, `◢`, `Goto`, `Lbl`, `⇒`, comparison operators, `If/Then/Else/IfEnd`, `For/To/Step/Next`, `While/WhileEnd`, and `Break`, along with setup/memory/statistical commands `Deg/Rad/Gra`, `Fix/Sci/Norm`, `FreqOn/FreqOff`, `ClrMemory/ClrStat`, `M+/M−`, `Rnd(`, `Dec/Hex/Bin/Oct`, and `DT`. `:` does not stop execution; `◢` pauses and displays the current result. `Goto`/`Lbl` labels are integers 0–9. This is the documented **PLUS** set; it does not prove the exact-50FH grammar, unsupported-command behavior, byte accounting, or P-CMD pagination for every command. [9]

## Saved provenance and stopping point

The requested directory `/home/ubuntu/DualCalc-completion-20261208/sources/` contains `search-provenance.md` with all eight variants and opened URLs, `opened-source-extracts.md` with the relevant successful fetch extracts, the complete returned Scribd and WebCal extractions, and `http-provenance.json` with raw-response status and final URLs. The raw `.html` files for the product page, catalogs, and education page contain **HTTP 403 responses**, not successful content archives; the legacy Hong Kong HTML response was HTTP 200. Successful fetch extracts are preserved separately and must not be confused with these blocked bodies.

Search stopped after the bounded eight variants and their material source follow-ups. No exact PDF was downloaded because none was located and verified. The earlier exact-cover photograph and its photograph-derived publication codes, RJA528154-001V01 and RJA528155-001V01, remain cover-only evidence; this run did not turn them into verified internal content. The remaining dependency is the actual exact-labelled guide or exact Casio confirmation, not another application-wide audit.

## References

[1]: https://www.casio.com/hk/scientific-calculators/product.FX-50FHII/ "Casio Hong Kong exact fx-50FHII product specifications"
[2]: https://edu.casio.com/products/program/fx50fp/ "Casio official education destination explicitly titled fx-50F PLUS"
[3]: https://www.casio-intl.com/hk/zh/support/manual/ "Casio legacy Hong Kong manual-support links"
[4]: https://www.casio.com/intl/support/calculators/manual/ "Casio international calculator manual search shell"
[5]: https://www.casio.com/tw/support/calculators/manual/ "Casio Taiwan calculator manual search shell linked from Hong Kong"
[6]: https://www.casio-calculator.com/Museum/Pages/FFF/FX-50FH%20II/Casio%20FX-50FH%20II.html "Third-party exact-model museum page with empty Manual field"
[7]: https://webcal.freetzi.com/info/manual.htm "WebCal manual index linking PLUS manuals under older fx-50FH entry"
[8]: https://www.scribd.com/document/471004552/fx-50FHII-instuction-book-a "KC TAI user-uploaded fx-50FHII DSE program booklet candidate"
[9]: https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-50F_PLUS_EN.pdf "Previously downloaded official fx-50F PLUS comparison guide, not exact fx-50FH II"
[10]: https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/2022/mutual/f/fx-50FII_fx-4650FII_CN.pdf "Previously downloaded official fx-50F II and fx-4650F II comparison guide, not exact fx-50FH II"

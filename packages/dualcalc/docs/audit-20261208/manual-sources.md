# Casio manual sources for DualCalc

The **fx-3650P II English User's Guide is verified against an official Casio download**. An official downloadable guide bearing the exact **fx-50FH II** model label has **not been found or verified**. The separately labelled **fx-50F PLUS** and **fx-50F II / fx-4650F II** manuals below are comparison sources, not substitutes for the missing exact-model guide. No application code or Git state was changed.

Author: Manus AI. Sources checked on 2026-12-08, Hong Kong time. Output directory: `/home/ubuntu/DualCalc-audit-20261207/sources/`.

## Verified fx-3650P II guide

The official PDF is at [Casio's fx-3650P II English manual URL](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf). Its cover reads **fx-3650P II**, **User's Guide**, and `RJA527880-001V01`. The final page carries `SA1303-A` and © 2013 CASIO COMPUTER CO., LTD. The PDF has 61 physical pages; printed pages are labelled E-1 onward. Its PDF metadata identifies CASIO COMPUTER CO., LTD. as author and gives December 2016 creation/modification timestamps. Those metadata timestamps do not replace the printed publication identifiers. Casio's product page uses the compact model spelling **fx-3650PII**. [1] [6]

Saved files:

- PDF: `/home/ubuntu/DualCalc-audit-20261207/sources/fx-3650PII_EN.pdf`
- Text extracted with `pdftotext -layout`: `/home/ubuntu/DualCalc-audit-20261207/sources/fx-3650PII_EN.txt`
- Render of printed E-47 for command-symbol verification: `/home/ubuntu/DualCalc-audit-20261207/sources/fx-3650PII-command-glyphs-E47.png`

The downloaded PDF and the supplied `/tmp/fx3650p2.pdf` have the same SHA-256: `1748b9af30811867c6d177ecb675e1d35c9d5fda225e564f6f78d1c44b9ec5d2`. This confirms an official source for the supplied PDF's exact contents. It does not establish which URL was used when the temporary file was originally downloaded.

### Verified programming command list

The following list is verified for **fx-3650P II**, from its printed E-46–E-52 command reference. It lists documented programming and setup commands, not every ordinary scientific function that may appear in a program. The guide permits calculations available in COMP, CMPLX, BASE, SD and REG within a program, subject to its listed exclusions. A program's run mode is assigned when it is created and cannot subsequently be changed. [1]

- Basic operations: `?` input prompt, `→` assignment, `:` statement separator, and `◢` output/pause.
- Jumps and conditions: `Goto`, `Lbl`, `⇒`, and relational operators `=`, `≠`, `>`, `≥`, `<`, `≤`.
- Structured control: `If`, `Then`, optional `Else`, `IfEnd`; `For`, `To`, optional `Step`, `Next`; `While`, `WhileEnd`; `Break`.
- Angle setup: `Deg`, `Rad`, `Gra`.
- Display setup: `Fix`, `Sci`, `Norm`.
- Statistical frequency setup: `FreqOn`, `FreqOff`.
- Clear and memory operations: `ClrMemory`, `ClrStat`, `M+`, `M−`.
- Rounding: `Rnd(`.
- Number-base setup: `Dec`, `Hex`, `Bin`, `Oct`.
- Statistical sample input: `DT`, including the documented comma and semicolon syntax for paired values and frequencies.

The `? → variable` command prompts for a value. `:` does not pause execution, while `◢` displays the current result and pauses. `Goto n` requires a matching `Lbl n` in the same program, with `n` an integer from 0 to 9. A missing label produces Syntax ERROR. `⇒` executes the following statement for a true/nonzero condition and skips that statement for a false/zero condition. Relational operators return 1 or 0 and store that result in Ans. (printed E-46–E-48) [1]

`If` must have `Then`; `Else` may be omitted. The guide recommends including `IfEnd` followed by the next statement because omission can give unexpected execution results, although omission does not itself produce an error. `For` requires `Next`. A `While` body is not entered when its initial condition is false. `Break` exits a For or While loop. Some setup changes remain effective after program execution. (printed E-48–E-50) [1]

`Isz`, `Dsz`, `Prog`, `Return`, `Stop`, `Do` and `LpWhile` do **not** appear in this guide's programming command reference. This is a statement about the verified documented command set, not proof of fx-50FH II behavior or a finding about application implementation.

### Program memory and token length

The fx-3650P II guide specifies **390 bytes total shared by up to four programs**; no additional program can be stored after that memory is full. The illustrative `? → A : A × 2.54` program shows an editor count of `010` and an example remaining-memory value of 380. These are documented examples, not a general token-size table. (printed E-43–E-45) [1]

Separately, the mathematical-expression input area has a **99-byte** capacity. Its cursor changes to a flashing box when **10 bytes or less remain**. This is an expression-input rule, not a 99-byte whole-program limit. (printed E-9) [1]

**A complete program-token byte-length rule is not specified in the inspected guide.** It does not provide a per-token byte table or state a universal rule that every displayed character, every command word, or every key press uses one byte. In particular, lengths for multi-character commands such as `IfEnd`, `WhileEnd`, `ClrMemory` and `FreqOn`, function tokens including their opening parentheses, and any program-area overhead remain unverified from these sources. Do not substitute JavaScript string length, UTF-8 length, or a presumed one-byte-per-token rule for an authoritative calculator memory specification.

### Explicit program exclusions

For fx-3650P II, the guide's “Functions Not Supported in Programs” section excludes calculation-result conversion operations for engineering notation, sexagesimal/decimal conversion and fraction/decimal conversion; real/imaginary result-display switching; full reset; and setup-information clear. These exclusions are verified for this guide's model only. (printed E-52) [1]

## Exact fx-50FH II source gap

Casio's international and Hong Kong product pages explicitly identify **fx-50FHII**. They list BASIC-like programming, **four program areas**, **680 bytes**, **23 built-in formulas**, **40 scientific constants**, and 406 functions. The product-page “Memory” specification says nine variables, while the feature summary says seven variables. That inconsistency should not be silently resolved using a differently labelled guide. The pages explicitly name `:` and `◢` as multi-statement and output commands, but they do not supply the complete programming reference or token byte-length rules. [2] [7]

Saved exact-model product evidence:

- International product-page text: `/home/ubuntu/DualCalc-audit-20261207/sources/casio-fx-50FHII-product-page.md`
- Hong Kong product-page text: `/home/ubuntu/DualCalc-audit-20261207/sources/casio-fx-50FHII-hk-product-page.md`
- Taiwan manual-catalog page text linked by the Hong Kong product page: `/home/ubuntu/DualCalc-audit-20261207/sources/casio-tw-manual-catalog.md`

The international product page links a generic manual catalog, whose retrieved page said the service was temporarily unavailable due to scheduled maintenance. The Hong Kong page's manual link leads to the Taiwan catalog; its extracted page does not expose exact-model results, and browser navigation reported a CAPTCHA. The Hong Kong “Learn More” link points to an old `fx50fp` educational path, which did not yield readable content. A related-model link is not an official declaration of identical firmware or guide applicability. [2] [3] [7] [8]

A third-party Wikimedia photograph was inspected directly. Unlike the comparison PDFs, its two covers really read **fx-50FH II**. The English cover reads **User's Guide**, `RJA528154-001V01`; the Chinese cover reads **用戶說明書**, `RJA528155-001V01`. The photograph is dated 8 January 2017 and credited to Richard923888. It is saved as `/home/ubuntu/DualCalc-audit-20261207/sources/third-party-manual-cover-photo.jpg` under its stated CC BY-SA 3.0 license. It verifies visible cover labels only: it is neither an official hosted download nor the guide's internal contents, so these publication codes are **photograph-derived, not official-PDF-verified**. [9]

Searches using the exact model and those publication codes did not locate an official English or Chinese full guide. Checked exact-model PDF filename variants on Casio's current and legacy hosts returned 404. This is a retrieval blocker, **not proof that no exact-model manual exists**. The fx-50FH II guide revision, complete command list, detailed syntax and error semantics, operator precedence, token-size rules, and program-memory accounting therefore remain unverified. Its 680-byte total and four program areas are product-page-confirmed only. An exact guide or direct confirmation from Casio is still required before asserting those aspects of parity.

## Official comparison manuals, not exact-model substitutes

### fx-50F PLUS English guide

Official URL: [fx-50F PLUS English User's Guide](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-50F_PLUS_EN.pdf). Its cover reads **fx-50F PLUS**, **User's Guide**, `RCA502903-001V01`; the final page carries `SA0603-A`. It has 80 physical pages and PDF metadata timestamps from November/December 2006. [4]

- PDF: `/home/ubuntu/DualCalc-audit-20261207/sources/fx-50F_PLUS_EN.pdf`
- Text: `/home/ubuntu/DualCalc-audit-20261207/sources/fx-50F_PLUS_EN.txt`
- SHA-256: `e7c242774b7a8b12b57f8e59f08aa53bfb52e8174fbd4b6fb0a87365365fcb3b`

The official downloaded PDF is byte-for-byte identical to `/tmp/fx50fplus.pdf`. It is still a **fx-50F PLUS** guide, not fx-50FH II.

Its printed E-65–E-71 command reference documents the same command names listed above for fx-3650P II, including structured If/For/While controls and `Break`, but this observation must not be transferred to fx-50FH II. It specifies 680 bytes shared by four programs at E-63. Its expression input is 99 bytes, with the box-cursor warning at **eight bytes or less**, unlike the fx-3650P II guide's ten-byte warning. It likewise does not supply a complete per-program-token byte-length table. [4]

There is a substantive precedence difference between these two verified manuals: fx-3650P II assigns omitted multiplication its own priority above ordinary multiplication/division, while fx-50F PLUS groups omitted multiplication with ordinary multiplication/division and says these execute left to right. The PLUS guide also documents 23 built-in formulas and 40 scientific constants, while fx-3650P II documents integration and differentiation. These manuals are not interchangeable specifications. None of these observations establishes which detailed rules apply to fx-50FH II. (printed E-17–E-25 and E-53–E-54) [1] (printed E-33 and E-53–E-63 and E-72–E-73) [4]

### fx-50F II / fx-4650F II Chinese guide

Official URL: [fx-50F II and fx-4650F II Chinese User's Guide](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/2022/mutual/f/fx-50FII_fx-4650FII_CN.pdf). The cover reads **fx-50F II**, **fx-4650F II**, **用户说明书**, `RJA527890-001V004`. Its final page states June 2025 edition and `SA2506-C`. It has 119 physical pages. Neither model label is **fx-50FH II**. [5]

- PDF: `/home/ubuntu/DualCalc-audit-20261207/sources/fx-50FII_fx-4650FII_CN.pdf`
- Text: `/home/ubuntu/DualCalc-audit-20261207/sources/fx-50FII_fx-4650FII_CN.txt`
- SHA-256: `9a99abc6495c008a381f7dd437d227f7982277ec822335c33c7565b4146320b2`

This guide explicitly gives **fx-50F II 680 bytes/four programs**, but **fx-4650F II 914 bytes/ten programs**. It also distinguishes numeric labels 0–9 for fx-50F II from numeric or A–Z labels for fx-4650F II. These differences within a single shared guide reinforce the need to retain exact model attribution. They are not verified fx-50FH II rules. (printed CN-89 and CN-96) [5]

## Extraction caveats

All three saved PDFs were extracted using `pdftotext -layout`. PDF font mappings corrupt some calculator glyphs: the output triangle may extract as `^`, the branch arrow as `S`, and ≥/≤ as duplicated >/< signs. The supplied fx-3650P II extraction has those artifacts as well. Printed E-47 was rendered and inspected to verify `◢`, `⇒`, `≥` and `≤`. Consequently, the text files are searchable aids, not a safe literal token grammar; use the PDF page images for key glyphs, superscripts and formulas. The supplied temporary text files were not overwritten.

## References

[1]: https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf "Casio fx-3650P II English User's Guide"
[2]: https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/ "Casio exact fx-50FHII international product page"
[3]: https://www.casio.com/intl/support/calculators/manual/ "Casio international calculator manual catalog"
[4]: https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-50F_PLUS_EN.pdf "Casio fx-50F PLUS English User's Guide"
[5]: https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/2022/mutual/f/fx-50FII_fx-4650FII_CN.pdf "Casio fx-50F II and fx-4650F II Chinese User's Guide"
[6]: https://www.casio.com/intl/scientific-calculators/product.FX-3650PII/ "Casio fx-3650PII official product page"
[7]: https://www.casio.com/hk/scientific-calculators/product.FX-50FHII/ "Casio exact fx-50FHII Hong Kong product page"
[8]: https://www.casio.com/tw/support/calculators/manual/ "Casio Taiwan calculator manual catalog linked by Hong Kong"
[9]: https://commons.wikimedia.org/wiki/File:User%27s_guide_of_Casio_fx-50FH_II.jpg "Richard923888 photograph of exact fx-50FH II English and Chinese manual covers, CC BY-SA 3.0"

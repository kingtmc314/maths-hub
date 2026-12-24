# Source excerpts from stateless fetch

Checked 2026-12-08, Hong Kong time. These are selected extracts from successful fetch-tool responses, not full HTML downloads. No browser was used.

## Official exact-model product page

URL: https://www.casio.com/hk/scientific-calculators/product.FX-50FHII/

Fetch status: success. Returned length: 2313 characters, untruncated.

Title: `fx-50FHII`.

Relevant feature text:

> 程式功能（4 個程式區）
> 23 個內置公式
> 40 個科學常數
> 7 個變量

Relevant specifications:

> 變數：9 (A,B,C.D.E.F.X.Y,M)
> 多敘述指令，輸出指令 (: / ◢)
> BASIC LIKE 程式
> 記憶：680 個位元組

The actual Learn More target is http://edu.casio.com/products/program/fx50fp/ . The manual target is https://www.casio.com/tw/support/calculators/manual/ . No formula catalogue, numeric constant table, complete programming command list, or detailed key workflow is present in the fetched text.

## Official education destination linked by the exact-model page

URL opened: https://edu.casio.com/products/program/fx50fp/

Fetch status: success. Returned length: 497 characters, untruncated.

Retrieved title:

> fx-50F PLUS - Products - CASIO WEW Worldwide Education Website

Relevant text:

> Two way power 2-Line Display / Basic like program functions (680 Bytes & 4 Program Areas) / Multi-Replay Function
> Statistical Calculations with STAT-Data Editor / 23 Built-in Formulas / 40 Scientific Constants

Other text lists a slide-on hard case, Base-n calculations/conversions, combinations and permutations, 7 variable memories, complex-number calculations, and fractions. This is a short PLUS product page, not an exact fx-50FH II guide or a declaration of identical firmware.

## Official legacy Hong Kong support page

URL: https://www.casio-intl.com/hk/zh/support/manual/

Fetch status: success. Returned length: 3230 characters, untruncated.

The calculator manual link is https://www.casio.com/tw/support/calculators/manual/ . No exact-model download is exposed in the fetched text.

## International calculator manual catalog

URL: https://www.casio.com/intl/support/calculators/manual/

Fetch status: success. Returned length: 1311 characters, untruncated.

Relevant text:

> Manuals | Calculators
> View user manuals, operation guides, and other manuals.
> Search by Model Name or Category
> Specify the model name to search for the product you want to find.

The shell lists Category, Series, and Model. It provides a link to https://www.casio.com/intl/support/calculators/inquiry/ if the required guide cannot be found. It no longer reports maintenance in this fetch, unlike the earlier audit. No exact-model result or download appears in the fetched text. No interactive catalog result was obtained, so the catalog cannot be reported as searched successfully.

## Taiwan calculator manual catalog

URL: https://www.casio.com/tw/support/calculators/manual/

Fetch status: success. Returned length: 130 characters, untruncated.

Relevant text:

> 計算機 說明書
> 您可以搜尋產品說明書。
> 請輸入產品名稱 (或部分)。
> 按一下該框，選擇您要搜尋的項目。

This extraction exposes the search shell only. It is not evidence of an exact-model match or of the model's absence.

## Exact-model museum candidate

URL: https://www.casio-calculator.com/Museum/Pages/FFF/FX-50FH%20II/Casio%20FX-50FH%20II.html

Fetch status: success. Returned length: 766 characters, untruncated.

The page labels the model `Casio FX-50FH II`. Its navigation includes `Manual`, but its specifications table has a blank Manual entry and the fetched content has no manual download link or instruction text. A navigation label is not a retrieved manual.

## Raw HTTP provenance caveat

A separate direct stateless HTTP attempt saved the five official-page responses and `http-provenance.json`. The legacy Hong Kong page returned HTTP 200. The exact-model product page, both manual catalogs, and education page returned HTTP 403 to that client. Their `.html` files are blocked-response bodies, not archived copies of the successfully extracted fetch content. No declared catalog data links were accessible through those blocked responses. No CAPTCHA bypass or browser interaction was attempted.

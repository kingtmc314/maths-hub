# `web-circle` 程式獨立審核

## 結論與範圍

**狀態：發現差異（differences-found）。** 圓心及半徑的代數公式、負係數修正、四項輸入及三項輸出均正確；沒有發現本程式使用 fx-3650P II 手冊未支持的程式指令。但是通用數值引擎沒有在中間結果超出機器範圍時拋出 `Math ERROR`，使本程式的大數行為不符合 **fx-3650P II 官方手冊**。不能因此宣稱「兩部真機完全一致」。

本報告只審核 `web-circle`。應用程式：`/home/ubuntu/dualcalc`，開始及測試完成後 HEAD 均為 `83946aa701de7bd3031a82b1e927a9ab019b67b8`。GitHub 目標為私人 `kingtmc314/dualcalc`，Vercel 目標為 <https://dualcalc.vercel.app>；本次沒有改動原始碼、共用設定、Git、其他審核者檔案，沒有提交或部署，沒有改動任何計算機相片。只新增自己命名為 `web-circle*` 的測試／結果及本報告。

**證據層級：** fx-3650P II 的語法與數值範圍判斷是官方手冊支持；兩個 model 設定的測試都是軟體引擎執行。沒有可用的實體計算機，沒有進行物理真機驗證。fx-50FH II 的精確型號內頁手冊仍未取得，相關詳細行為不可用 fx-50F PLUS 手冊代替。

## 程式、公式、輸入及定義域

來源位置：`/home/ubuntu/dualcalc/shared/programs.ts:1047–1065`，快照資料為 `/home/ubuntu/DualCalc-audit-20261207/programs.json` 中唯一 id `web-circle`。

```text
?→A:?→B:?→C:?→D
-B÷(2A)◢
-C÷(2A)◢
√(B²+C²-4AD)÷Abs(2A)
```

網站公式的 `A,D,E,F` 與程式變數不同：程式 `A,B,C,D` 依次是二次項共同係數、x 項係數、y 項係數、常數項。四次提示依次為 `A? B? C? D?`。這個對照已在 `shared/programs.ts:1057,1059,1061` 明確寫出，不能把公式中的 D 誤認為第三或第四項提示。

獨立完成平方：

\[
A\ne0,\quad (x+B/(2A))^2+(y+C/(2A))^2=(B^2+C^2-4AD)/(4A^2).
\]

所以圓心為 `(-B/(2A),-C/(2A))`，半徑為 `sqrt(B²+C²−4AD)/(2|A|)`。`Abs(2A)` 確保負 A 時半徑不會變成負數，修正合理。

- 實圓域：`A≠0` 且判別式非負；若要求非退化圓，還應要求判別式嚴格大於零。
- 判別式等於零時，程式輸出半徑 0，代表點圓／退化圓；本資料沒有宣稱必須排除它，因此不是程式數學錯誤。可加一句說明提高教學清晰度。
- A=0 是直線／空方程等而非所述圓形，資料明確禁止；零除報 `Math ERROR` 正確，不列作 bug。
- 負判別式明確記載應 `Math ERROR`；程式先顯示兩個圓心座標，再於半徑運算報錯，符合逐式執行次序，不列作 bug。
- 實機的有限數值範圍另構成限制；合法實數係數不代表所有中間平方、乘積及分母都在機器範圍內。

## 可重現測試與結果

測試：[web-circle.ts](/home/ubuntu/DualCalc-audit-20261207/tests/web-circle.ts)。獨立預期值：[web-circle.oracle.json](/home/ubuntu/DualCalc-audit-20261207/tests/web-circle.oracle.json)。完整實際結果：[web-circle.results.json](/home/ubuntu/DualCalc-audit-20261207/tests/web-circle.results.json)。終端記錄：[web-circle.log](/home/ubuntu/DualCalc-audit-20261207/tests/web-circle.log)。

```bash
/home/ubuntu/dualcalc/node_modules/.bin/tsx \
  /home/ubuntu/DualCalc-audit-20261207/tests/web-circle.ts
```

預期值以 Python `decimal.Decimal`、90 位精度，按上述完成平方式獨立產生，沒有把 emulator 輸出當作 golden。輸入使用十進位字串，避免 JavaScript 浮點輸入先行溢位或損失精度。一般原始數值比較的相對／絕對縮放容差是 `2e-13×max(1,|expected|)`；錯誤類型及输出數目則完全匹配。輸出亦記錄科學記數的完整 exponent，沒有只拿 mantissa 作比較。

每一個案例跑 12 組設定：兩種 model parser（50FH=`same`，3650=`high`）× Deg/Rad/Gra × 清零／非零舊記憶，共 **24×12=288 次**。結果 **252 通過、36 差異**；36 差異全部來自下列 3 個範圍案例。fx-3650P II 及 fx-50FH II 實作設定各佔 18 次；只有前者可依精確機型手冊判定 parity 不符。

執行器 `runner.ts:26–32` 本身有 200,000 statement 上限；測試另外使用 64 event 上限及 10,000 tick 上限，捕捉例外並關閉 generator。本程式只有七個直線 statements，沒有 loop，沒有執行無界危險案例。

以下表格列 3650/DEG/清零記憶的代表輸出，其餘十一組的同案例結果一致。`ERROR` 表示 `Math ERROR`；座標與半徑按輸出次序排列。

| 案例 | A,B,C,D 輸入 | 獨立預期 | 引擎實際 | 結果 |
|---|---|---|---|---|
| 正 A 例子 | 1,−4,6,−12 | 2;−3;5 | 2;−3;5 | 通過 |
| 庫內負 A 樣本 | −1,4,−6,12 | 2;−3;5 | 2;−3;5 | 通過 |
| 非單位正係數 | 2,8,−12,−24 | −2;3;5 | −2;3;5 | 通過 |
| 非單位負係數 | −2,−8,12,24 | −2;3;5 | −2;3;5 | 通過 |
| 小數係數 | 0.5,−0.75,1.25,−2 | 0.75;−1.25;2.474873734152916… | 0.75;−1.25;2.47487373415292 | 通過；顯示半徑 2.474873734 |
| 圓心原點 | 1,0,0,−9 | 0;0;3 | 0;0;3 | 通過 |
| x 項為零 | 1,0,−6,5 | 0;3;2 | 0;3;2 | 通過 |
| y 項為零 | 1,4,0,−5 | −2;0;3 | −2;0;3 | 通過 |
| 常數為零 | 2,6,8,0 | −1.5;−2;2.5 | −1.5;−2;2.5 | 通過 |
| 非原點退化圓 | 1,−4,6,13 | 2;−3;0 | 2;−3;0 | 通過 |
| 原點退化圓 | −3,0,0,0 | 0;0;0 | 0;0;0 | 通過；負零按零比較 |
| 小正半徑 | 1,0,0,−10⁻¹² | 0;0;10⁻⁶ | 0;0;10⁻⁶ | 通過 |
| 大而仍在範圍內 | 1,0,0,−10⁹⁸ | 0;0;10⁴⁹ | 0;0;10⁴⁹ | 通過 |
| 正比例縮放 | 10²⁰,−4×10²⁰,6×10²⁰,−12×10²⁰ | 2;−3;5 | 2;−3;5 | 通過 |
| 負比例縮放 | −10²⁰,4×10²⁰,−6×10²⁰,12×10²⁰ | 2;−3;5 | 2;−3;5 | 通過 |
| 小比例縮放 | 10⁻⁴⁰,−4×10⁻⁴⁰,6×10⁻⁴⁰,−12×10⁻⁴⁰ | 2;−3;5 | 2;−3;5 | 通過 |
| 接近點圓 | 1,−20000000,0,99999999999999 | 10000000;0;1 | 10000000;0;1 | 通過 |
| 負判別式 | 1,0,0,1 | 0;0;ERROR | 0;0;ERROR | 通過，預期無效輸入 |
| 負 A、負判別式 | −1,0,0,−1 | 0;0;ERROR | 0;0;ERROR | 通過，預期無效輸入 |
| A=0 直線 | 0,2,3,4 | ERROR（無座標輸出） | ERROR | 通過，已記載禁止 |
| A=0 全零 | 0,0,0,0 | ERROR（無座標輸出） | ERROR | 通過，已記載禁止 |
| 平方超出範圍 | 1,10⁵⁰,0,0 | −5×10⁴⁹;0;ERROR | −5×10⁴⁹;0;5×10⁴⁹ | **差異** |
| 大比例同一圓 | 10⁶⁰,−4×10⁶⁰,6×10⁶⁰,−12×10⁶⁰ | 2;−3;ERROR | 2;−3;5 | **差異** |
| 2A 超出範圍 | 6×10⁹⁹,1,0,0 | ERROR（第一座標計算即停） | −8.33333333333333×10⁻¹⁰¹;0;8.33333333333333×10⁻¹⁰¹ | **差異**；顯示字串 Math ERROR;0;Math ERROR，但不是 error event |

204 次合法數學輸入、48 次已記載無效輸入全部通過。所有 288 次都通過四次提示的目標／次序驗證、角度不變驗證及記憶驗證：A–D 被四次輸入完整覆寫；E/F/X/Y/M 保留舊值，不依賴初始清零。程式沒有使用 `Ans`，因此本程式無須以 Ans 清零為先决條件；本次亦不把通用 runner 的內部 Ans 更新策略當成本題另一個獨立審核主題。

## 發現 F1 — High：中間值超範圍未停止，違反 fx-3650P II 手冊

**受影響位置（絕對路徑及行號）：**

- `/home/ubuntu/dualcalc/shared/programs.ts:1054–1056`：兩個分母 `2A` 及判別式平方／乘积。
- `/home/ubuntu/dualcalc/client/src/engine/complex.ts:19–20`：實數乘法只 `round15`，沒有可允許範圍檢查；`complex.ts:29–32` 的實數除法也沒有結果範圍檢查。
- `/home/ubuntu/dualcalc/client/src/engine/evaluator.ts:190–195`：平方直接用 `cMul`；`evaluator.ts:305–317` 的 sqrt 沒有攔截正值輸入超出函数范围。
- `/home/ubuntu/dualcalc/client/src/engine/numeric.ts:43–48`：只限制有效數字，不限制計算範圍；`numeric.ts:160–170` 把最終顯示超範圍轉成文字，不能代替中間運算錯誤。
- `/home/ubuntu/dualcalc/client/src/engine/program/runner.ts:82–87,246–249`：上述值正常流向 print/done；`calculator.ts:2028–2035,2067–2074` 正常接收之。

**重現：** 執行上述測試，找 `overflow-square`、`overflow-scaled-same-circle`、`overflow-twoA`。完整四次輸入均在一般輸入上界內。`A=1,B=10⁵⁰,C=D=0` 的座標與數學半徑均有限，但計算 `B²=10¹⁰⁰` 已超出平方函數域／一般範圍。手冊要求在這一步 `Math ERROR`；引擎却繼續 sqrt 及除法，印出半徑 `5×10⁴⁹` 並完成。

第二例全部係數乘 10⁶⁰，完成平方仍得到圓心 `(2,−3)`、r=5，這是独立数学真值；但平方達 `16×10¹²⁰`，原程式不能在手冊範圍內執行。第三例的 `2A=1.2×10¹⁰⁰` 第一行已超範圍；引擎繼續並印出兩個 `Math ERROR` **顯示字串**及中間的 0，而不是 error event，仍走到正常 done。僅檢查螢幕有沒有字樣會漏掉此差異。

**來源與確定性：** 官方 fx-3650P II Guide 的 E-54「Calculation Ranges, Number of Digits, and Precision」規定 `±1×10⁻⁹⁹` 至 `±9.999999999×10⁹⁹` 或 0、15 位內部計算；E-55 表格的平方域為 `|x|<1×10⁵⁰`、sqrt 域為 `0≤x<1×10¹⁰⁰`；E-56「Math ERROR」明載中間或最終結果超範圍即錯誤。E-55/E-56 PDF 原頁已視覺核對，避免抽取文字的 ≤／< 混淆。網址：<https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf>。

**最小建議修正：** 保留本程式的代數公式及相片不變，在通用實數運算層加入一致的機型範圍／函數域檢查，至少使乘法的中間結果 `≥10¹⁰⁰`、平方參數 `|x|≥10⁵⁰`、sqrt 輸入 `≥10¹⁰⁰` 拋 `CalcError("Math ERROR")`，由現有 runner catch 傳回 error event。不要只在 `formatReal` 顯示字串 Math ERROR，也不要為求輸出數學正確而悄悄重排／正規化原程式；那會改變原碼的實機錯誤行為。若完整實作一般上下界及 underflow，應另按精確機型手冊確認 rounding 邊界，不能從本測試推測未測的 underflow 行為。可在 notes 補充「超大／超小係數可能因中間值範圍出错」，但說明不能取代引擎修正。

## 真機語法、模式及容量核對

### fx-3650P II：手冊支持，非實體驗證

- `?→variable`、`→`、`:`：E-46，與本程式 A–D 完全相符。
- `◢`：E-47，暫停並顯示當前結果；本程式前兩式各有一個，末式直接完成顯示。程式未用未列的 `Stop/Isz/Dsz/Return/Prog` 等，也沒有 If/For/While 結構。
- A/B/C/D 均是正式變數：E-16（A,B,C,D,X,Y）。E-23 支持 `Abs({n})` 的實數絕對值；E-53 支持 `2A`、`4AD` 省略乘號。分母已括號化，兩種乘法優先序下都不會把 `-B÷2A` 解成錯誤的另一式。
- 使用 **COMP run mode** 最清楚：E-43–E-44 說明程式建立時需指定 run mode；E-17 科學函數並非 BASE 模式通用。本程式應補一句「以 COMP 建立／執行」，不應暗示 BASE 的 A–D 字母／sqrt 與 COMP 相同。本次測試全部明確使用 COMP。
- 真機沒有把網站排版換行當作另一種命令的保證。手動輸入時，第一行與第一個圓心式之間用 `:` 分隔；`◢` 本身提供前兩個結果間的執行分隔。可按手冊 E-46–E-47 抄成单行 `?→A:?→B:?→C:?→D:-B÷(2A)◢-C÷(2A)◢√(B²+C²-4AD)÷Abs(2A)`。這是手冊語法轉寫建議，並非已在真機鍵入驗證。
- E-52「Functions Not Supported in Programs」列出的結果转换／復數顯示切換／全 reset／setup clear 均沒有在本程式使用。

上述所有頁次均引用 [fx-3650P II 官方 Guide](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf)。

### 680／390 bytes 是共享總容量，54 B 只屬軟體估計

`bytecode.ts:9–58` 的目前估算為 **54 B**。`shared/programs.ts:16–18,75–85` 因它沒有顯式 models 且估算未超容量，將它標成兩機可用。**容量測試不等於語法／行為完全相容證明。**

官方 fx-3650P II E-43–E-45 確認 **390 bytes 全機共享最多四程式區**。精確 fx-50FH II [官方產品頁](https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/)確認 680 bytes／四區，但沒有完整 token byte 表。`calculator.ts:1932–1943,1958–1970` 是合計 P1–P4，再按總量限制，而不是給每區各 390/680 bytes，與共享容量概念相符。本程式四份的現有估算是 216 B，亦未超出兩機總量。

本次不聲稱實機長度正好 54 B，不採用 JavaScript 字串／UTF-8 長度作實機 byte 真值。已核實的 Guide 沒有完整 per-token bytes 表；`bytecode.ts:4–7` 的「published instruction lengths」完整依據本次無法核實。54 B 只足以描述目前 UI 實作，未有本程式真機編輯器的 byte count 或官方 token 表，實際容量仍有不確定性。

### fx-50FH II：重要未完成證據

[精確型號官方產品頁](https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/)及[香港產品頁](https://www.casio.com/hk/scientific-calculators/product.FX-50FHII/)確認型號、BASIC-like programming、`:／◢`、680 bytes／四區。但是產品頁不能確認完整 `?→`／Abs／變數細則／中間計算範圍或錯誤語義。精確 fx-50FH II 英／中文 Guide 內頁仍未取得。fx-50F PLUS 是不同標籤機型，不能默認移植其優先序或其他細節。

本程式引擎的 50FH 設定全部數學案例通過，且寫法沒有未括號化分母等優先序敏感點；這只是軟體測試，**不是 fx-50FH II 完全相容認證**。需取得精確手冊或實體按鍵／byte count／大數錯誤測試後才能解除此限制。既有來源審核：`/home/ubuntu/DualCalc-audit-20261207/manual-sources.md`。

## 仍有的限制

没有實體機器，也未測 Vercel 瀏覽器 UI 或核對部署 SHA；此次沒有任何 GitHub 或 Vercel 寫入。角度／舊記憶只在原碼涉及的運算與狀態上測試；頻率、日期、隨機數與本程式無關。沒有把極小 underflow、超出 15 位輸入、不可避免的消去誤差外推為另一項已證實 bug。對需要精確實機一致性的交付，F1 應先修正並重跑，fx-50FH II 精確機型手冊及實體驗證仍是實質證據缺口。

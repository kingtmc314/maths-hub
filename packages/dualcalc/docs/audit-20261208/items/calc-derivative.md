# `calc-derivative` 唯讀審計：中央差分求導數

## 結論

**狀態：發現差異（`differences-found`）。** 本程式的中央差分代數式正確，一般正數、負數、零與小數均按其固定步長執行；輸入次數、輸出次數及工作變數亦符合程式文件。但不能據此宣稱「所有輸入皆正確」或「已達兩機型完全一致」。本次發現一項 **high：中間值溢出未產生手冊要求的 Math ERROR**，以及一項 **medium：固定步長未提供可操作的數值工作範圍／退化檢查**。

本報告是**程式執行測試、獨立數學核算與手冊支持的比對**，不是實體計算機測試。fx-3650P II 官方手冊已確認；fx-50FH II 的完整、exact-model 官方手冊仍未取得，不能將 fx-50F PLUS 手冊當成該機型規格。

## 範圍與版本

只審計 `calc-derivative`，資料來自 `/home/ubuntu/DualCalc-audit-20261207/programs.json`，並核對 `/home/ubuntu/dualcalc/shared/programs.ts:854–870` 的同一項內容。相關泛用引擎僅為追蹤這個程式的 tokenizer、parser、runner、算術與容量處理而讀取。

執行前後讀得 HEAD 均為 `83946aa701de7bd3031a82b1e927a9ab019b67b8`。未修改應用程式、共用設定、Git、其他審計者檔案或任何機身圖片。沒有執行 GitHub 推送或 Vercel 部署；本次唯讀審計亦沒有驗證 `https://dualcalc.vercel.app` 是否與本地 HEAD 一致。

```text
?→A:?→X
0.001→A
((X+A)³-(X-A)³)÷(2A)
```

第一個 `A` 輸入會被固定值 `0.001` 覆蓋。它不是可調整步長。使用者實際必須輸入兩次，即使示例只簡寫 `X=2`。

## 獨立數學預期

令 `h=0.001`、`f(x)=x³`，真正導數為 `f′(x)=3x²`。中央差分的**精確實數值**則是：

```text
[(x+h)³ − (x−h)³] / (2h)
= [6x²h + 2h³] / (2h)
= 3x² + h²
= 3x² + 0.000001
```

因此，本程式並不是解析導數程式，`X=2` 的中央差分預期為 `12.000001`，不是恰好 `12`；`X=0` 的中央差分預期為 `0.000001`，不是 `0`。這些是文件所稱「近似」的正常截斷誤差，**不單獨列為缺陷**。原內建測試 `expected=["12"]`、相對容差 `1e-5` 可通過該例，卻不能證明近零精度、極大輸入與真機錯誤處理。

測試腳本呼叫 Python `decimal`，以 400 位精度直接計算差分式並驗證 `3x²+h²`；再以 15 位、`ROUND_HALF_UP` 逐步算術建立**明確假设的精度模型**。後者獨立於應用程式，不是把模擬器結果抄成 expected；但它也不是對實體 Casio 未觀察韌體之捨入流程的斷言。手冊只明言 15 位內部計算及連續運算誤差累積。[1, E-54]

## 可重現測試

- 測試：[calc-derivative.ts](/home/ubuntu/DualCalc-audit-20261207/tests/calc-derivative.ts)
- 完整結果：[calc-derivative-results.json](/home/ubuntu/DualCalc-audit-20261207/tests/calc-derivative-results.json)
- 獨立 Python 預期值：[calc-derivative-oracle.json](/home/ubuntu/DualCalc-audit-20261207/tests/calc-derivative-oracle.json)
- 執行紀錄：[calc-derivative-run.log](/home/ubuntu/DualCalc-audit-20261207/tests/calc-derivative-run.log)

```bash
/home/ubuntu/dualcalc/node_modules/.bin/tsx \
  /home/ubuntu/DualCalc-audit-20261207/tests/calc-derivative.ts
```

**最終 exit code 為 1**，原因是手冊相容性檢查捕捉到 24 組「應 Math ERROR、實際輸出 0」；不是一般數值模型測試失敗。

| 檢查 | 覆蓋及結果 |
|---|---|
| 求導點 | 27 個：正負整數／小數、0、±0.001、±0.000001、1e−99、1e3、1e6、1e10、1e11、±1e12、1e13、1e30、1e33、2e33、3e33、±1e34、1e99 等 |
| 角度／初始記憶 | DEG、RAD、GRA × 全零、非零負值種子，共 162 組 |
| 獨立 15 位模型比較 | 162/162 一致；這包含模擬器未限制範圍的情況，不等於 162 組真機相容性皆通過 |
| 輸入輸出／記憶契約 | 162/162：依序 `A?`、`X?`，一個實數輸出；A 最後為 0.001，X 為輸入值，其餘 B–F、Y、M 不變，角度不變 |
| 預留 A 值 | 0、±1、0.001、−999、±1e99、1e−99，共 8/8 均在 X=2 輸出 12.000001 |
| 連續重跑 | 同一非零記憶、RAD context 依序 X=2、−1、0，3/3 不依賴先前結果 |
| 手冊溢出行為 | 3e33、±1e34、1e99 × 六種 context，共 24/24 發現差異 |
| 有限執行 | 原程式四個 statement，無迴圈；包裝器設 64 事件、10,000 tick 步上限並 catch／關閉 generator；runner 本身另有 200,000 步上限 |

共 173 組主要檢查（162+8+3）；腳本另重跑 27 個點以產生精簡紀錄。不是對兩部實體機器各執行 173 次：兩機型在此應用共用同一 runner。

### 代表性 actual 與 expected

表中的 actual 為 runner 的原始數值；科學記號顯示同時記錄 mantissa 與 exponent，沒有只比較 LCD 的 `main` 欄。

| A 輸入 | X | 精確中央差分 expected | 真導數 | 應用 actual／錯誤 |
|---|---:|---:|---:|---|
| 0 | 2 | 12.000001 | 12 | 12.000001，無錯誤 |
| −999 | 2 | 12.000001 | 12 | 12.000001，無錯誤 |
| 0 | −2 | 12.000001 | 12 | 12.000001，無錯誤 |
| 0 | 0 | 0.000001 | 0 | 0.000001，無錯誤；正常固定 h 偏差 |
| 0 | ±0.001 | 0.000004 | 0.000003 | 0.000004，無錯誤；近零相對誤差增大 |
| 0 | 1.23456789 | 4.5724746250571563 | 4.5724736250571563 | 4.572474625055，15 位連續運算影響 |
| 0 | 1e6 | 3e12 + 1e−6 | 3e12 | 3e12，無錯誤 |
| 0 | ±1e12 | 3e24 + 1e−6 | 3e24 | 1.5e24，無錯誤；非合理精確求導值 |
| 0 | 1e13 | 3e26 + 1e−6 | 3e26 | 0，無錯誤；差分退化 |
| 0 | 2e33 | 1.2e67 + 1e−6 | 1.2e67 | 0，無錯誤；立方 8e99 本身尚在總範圍內，不能錯判此例必須溢出 |
| 0 | 3e33 | 2.7e67 + 1e−6（純數學） | 2.7e67 | 0，無錯誤；**手冊預期 Math ERROR**，立方約 2.7e100 已越界 |
| 0 | ±1e34 | 3e68 + 1e−6（純數學） | 3e68 | 0，無錯誤；**手冊預期 Math ERROR**，立方約 ±1e102 已越界 |
| 0 | 1e99 | 3e198 + 1e−6（純數學） | 3e198 | 0，無錯誤；**手冊預期 Math ERROR** |

## 發現 1 — high：中間值超出真機計算範圍，卻靜默輸出 0

**重現：** 執行上述原程式，輸入 `A=0`、`X=3e33`；或 `X=1e34`、`X=−1e34`、`X=1e99`。所有三種角度、兩組初始記憶都可重現。

**Expected：** 對 fx-3650P II，官方手冊 E-54 的一般計算範圍為 `±1×10⁻⁹⁹` 至 `±9.999999999×10⁹⁹` 或 0。E-56 明言**中間或最後結果**超出範圍會產生 Math ERROR。這裡 `3e33` 是合法輸入，但 `(X±0.001)³` 約為 `2.7e100`，已超出範圍；即使最終數學差分為範圍內的 `2.7e67+1e−6`，中間值越界仍應停止。這不是把「文件所述非法輸入的 Math ERROR」當程式 bug；缺陷正是**應有錯誤沒有發生**。[1, E-54、E-56]

**Actual：** runner 傳回 `print=0`、`error=null`，顯示 0。`X±0.001` 的捨入使兩邊一樣，未受限制的極大立方互減後成為 0，掩蓋溢出。

**精確位置：**

- `/home/ubuntu/dualcalc/shared/programs.ts:860–862`：觸發問題的本程式立方與相減。
- `/home/ubuntu/dualcalc/client/src/engine/complex.ts:19–26`：`cMul` 只 `round15`，未檢查真機範圍；`cAdd`／`cSub`／`cDiv` 亦無統一範圍處理。
- `/home/ubuntu/dualcalc/client/src/engine/complex.ts:59–72`：立方被 tokenizer 正規化為 `^3`，走整數 `cPow` 路徑。
- `/home/ubuntu/dualcalc/client/src/engine/tokenizer.ts:111–116、145`：將 `³` 轉成 `^3`。
- `/home/ubuntu/dualcalc/client/src/engine/numeric.ts:43–48`：`round15` 僅捨入，沒有範圍檢查。
- `/home/ubuntu/dualcalc/client/src/engine/program/runner.ts:76–80、246–255`：接收數值並顯示最終值；只有實際拋出的 CalcError 才成為 error event。

**最小修正建議：** 在泛用算術的真實運算結果加入統一 Casio 範圍檢查，超出有效範圍拋 `CalcError("Math ERROR")`，讓既有 runner catch 正常處理；不能只檢查最終 LCD 數字。實作時須同時修正 `cPow` 在迴圈末尾仍計算不會使用的 `base²`（目前第 68 行）：若直接在每個乘法加限幅，`X=1e30` 的合法立方 1e90 可能因多餘的四次方 1e120 被錯誤拒絕。應避免非必要運算，並回歸測試原程式的 `X=1e30`、`2e33` 與 `3e33`。

此發现的**規範依據只確定適用 fx-3650P II**；fx-50FH II 沒有 exact-model 完整手冊，不能據此聲稱已確定它的所有相同錯誤細節。

## 發現 2 — medium：固定 h 的工作範圍與退化未明示／檢查

**重現：** 原程式輸入 `A=0`、`X=1e12` 或 `X=1e13`。初始記憶、A 預留輸入及角度變化不影響現象。

**Expected：** 依本程式「估算 f(x)=x³ 導數」的目的，精確中央差分應為 `3e24+1e−6` 或 `3e26+1e−6`。程式至少應明確公布其可用數值／精度範圍，或在步長不再能正確改變 X 時識別退化，不應把 50%／完全消失的差分當成未註明限制的可用求導值。

**Actual：** `X=±1e12` 得 `1.5e24`；`X=1e13` 得 0。在宣告的 15 位捨入模型下，前者出現一側步長消失，後者兩側都消失。這些值本身尚在手冊一般數值範圍內，**不能要求真機因大 X 自動報 Math ERROR**。問題是程式的工作範圍／可用性設計，而不是引擎必須輸出解析導數。普通近零 `X=0` 得 1e−6 則是正常截斷誤差，不與此發現混為一談。

**精確位置：** `/home/ubuntu/dualcalc/shared/programs.ts:858–867`。摘要固定 h=0.001；第 860–861 行要求一個無效的預留 A 輸入，再將其覆蓋；備註雖已籠統說明「步長太小會受 15 位精度限制」，但沒有任何 X 工作範圍、誤差目標或退化檢查。使用者也不能藉第一個 A 輸入調整 h。

**來源：** 中央差分精確式由獨立 Python Decimal 核算；fx-3650P II 手冊 E-54 支持 15 位內部精度及連續誤差累積。手冊 E-21–E-22 在內建微分的注意事項中也警告極大、極小求導點與接近零的結果可能精度不良；這是風險說明，不代表本程式與內建 d/dx 演算法、容差或結果相同。[1]

**最小修正建議：** 保留教學中央差分目標，補上 `3X²+1e−6` 的精確差分偏差、已驗證的例子及退化範圍；在運算前檢查 `X+h`／`X−h` 的實際增量是否仍可靠，至少拒絕兩側相同及一側步長消失的情況。若希望可調步長，將第一個輸入真正用作 h，更新輸入說明並拒絕 h=0；若需要解析導數，應另提供 `3X²`，不要悄悄將這個示範程式改成不同任務。不能只調寬原測試容差来掩蓋這些錯誤。

## 真機語法與機型適用性

### fx-3650P II：手冊支持

- `?→A`、`?→X`、`→` 賦值及 `:` 分隔均為 E-46 的正式語法。[1]
- 程式中的換行是應用的可讀格式；真機輸入時用程式编辑的 EXE／分隔碼鍵產生 `:`，不是把電腦換行當独立指令。E-46 明說以對應鍵輸入分隔符；應用 tokenizer 第 176–181 行也將換行轉為 colon。
- 立方 `x³` 為 E-19 的普通數學函數，COMP 可用；E-43 許可在程式內使用相應計算模式的計算。
- `(2A)` 的隱含乘法符合 E-53 的變數前省略乘號規則。分母已明確用括號，沒有不同機型隱含乘法優先序歧義。
- 本程式沒有 `Stop`、`Return`、`Isz`、`Dsz` 或任何 structured If／For／While 指令，故**未發現程式專屬的未支持控制指令**。引擎支持的其他指令是否兼容，不在此單一主題審計範圍。
- 最後一項為計算式，沒有 `◢`；E-43–E-44 的官方換算程式示例 `?→A:A×2.54` 同樣不要求末尾 `◢`。本程式預期一個末尾結果，不需要中途暫停。runner 的自動末尾結果輸出見第 246–249 行。未作實體機器的暫停／結束畫面驗證。
- 使用 COMP 執行即可；多項式不含三角函數，因此不需 Rad／Deg／Gra setup。三種角度測試全部一致。備註「3650P II 可直接用 d/dx」受 E-21 支持，但本程式**沒有使用** d/dx，不需把內建微分的 tol 規則套用到固定 h。[1]

### fx-50FH II：僅部分官方產品頁支持，精確語法仍有限制

Casio exact-model 產品頁確認 BASIC-like programming、四個 program areas、680 bytes，並列出 `:`／`◢`、cube 與 power functions。[2] 這支持本程式所需的基本功能存在，但頁面没有完整 `?→variable` 程式語法、逐 token 長度、執行模式細節、內部精度與錯誤規則。fx-50F PLUS 的相似性不能取代這個缺口。因此本程式的 fx-50FH II exact parity 應標成**未完全驗證**，不是已證實不支持，也不是已證實完全兼容。

## 680／390 bytes 共用容量

fx-3650P II 手冊 E-43 明言 **390 bytes 由最多四個程式共用**；fx-50FH II exact-model 產品頁確認 **680 bytes、四個 program areas**。[1][2] 不是每個 slot 各享 390／680 bytes。

本程式在目前引擎的 `estimateTokenBytes(tokenize(code))` 得 **37 B（應用估算）**，兩機型的 `programFits` 因而都判定 fits。泛用容量儲存檢查讀到 `/home/ubuntu/dualcalc/client/src/engine/calculator.ts:1931–1943、1958–1969`：先加總 P1–P4，再扣掉被覆蓋 slot 並加入新程式；按現有估算規則，這確實是全四區共用容量，未發現本程式的總容量常數錯誤。

但是 **37 B 不是官方驗證的真機 byte 數**。`³` 被 tokenizer 展開為 `^` 與 `3`；`bytecode.ts:19` 又刪除 decimal point 再估數字長度。已核驗手冊只提供總容量與示例編輯計數，沒有完整 token-byte 表。不能用 JavaScript 字元數、UTF-8 長度或自訂 one-byte-per-token 規則補足證據，也不能因這段短程式估算低於 390 就聲稱確切剩餘記憶已驗證。這是材料不確定性，不在未有官方 token 表的情況下武斷宣稱實際長度為另一數字。

## 限制與後續需要

沒有實體 fx-50FH II 或 fx-3650P II 可測。exact fx-50FH II 完整官方手冊缺失；數值捨入 reference 是明示模型而非 ROM 實測。沒有驗證 FIX／SCI／Norm 所有顯示細節，也沒有驗證兩台真機的結束／暫停畫面。此程式不涉及角頻率、統計 frequency 或日期，所以沒有加入不相關測試。没有審計其他程式，亦沒有從本程式結果推導整個程式庫品質。

修正後應重跑本測試，並額外在真機以 `X=2、0、±1e12、1e13、2e33、3e33` 作操作紀錄；對 fx-50FH II，先取得 exact-model 手冊或 Casio 官方細節確認，再決定哪些 error／token／捨入規則可列為已證 parity。

## 來源

[1] Casio **fx-3650P II English User’s Guide**，官方 PDF：<https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf>。印刷頁 E-19（立方／乘方）、E-21–E-22（微分方法／語法／注意事項）、E-43–E-44（程式模式、總容量與無 ◢ 末尾例）、E-46（輸入／賦值／分隔）、E-53–E-54（優先序、15 位內部計算、一般範圍）、E-56（Math ERROR 中間值越界）。本次另外讀取 PDF 實際第 55、57 頁，目視核對 E-54、E-56。

[2] Casio **fx-50FHII exact-model product page**：<https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/>；Features／Program Functions／Applied calculation／Functions Features。來源保存檔：`/home/ubuntu/DualCalc-audit-20261207/sources/casio-fx-50FHII-product-page.md:24、138、158、203–205`。

[3] 來源與 exact-model 缺口備忘：[manual-sources.md](/home/ubuntu/DualCalc-audit-20261207/manual-sources.md)。其中 fx-50F PLUS 官方比較手冊 URL：<https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-50F_PLUS_EN.pdf>。本報告**未用它替代 fx-50FH II 的完整規格**。

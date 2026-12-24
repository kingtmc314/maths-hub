# web-simpson 獨立審核報告

**範圍：只審核 `web-simpson`（辛卜生定積分 ln x），及直接相關的共用程式引擎。** 日期：2026-12-08（香港時間）；受測來源 `/home/ubuntu/dualcalc`，讀取時 HEAD 為 `83946aa`。與提供的 `programs.json` 該單一項目逐欄位相等。沒有修改應用程式、共用設定、Git、其他審核員檔案或任何機身照片；沒有提交 GitHub 或部署 Vercel。

**結論：發現差異，不能宣稱兩型號完全等同實機。** DEG／COMP、正數端點、正偶數 n 下，14 組正常／邊界輸入在兩種應用程式乘法優先序設定各通過一次，權重及數學正確。發現一項高嚴重度手冊支持的 fx-3650P II 溢位相容性差異、一項中嚴重度函數更換指引錯誤，以及一項低嚴重度定義域說明缺漏。**本報告沒有實體計算機驗證；「手冊支持」不等於「已在真機測試」。** fx-50FH II exact-model 完整手冊未核實，相關語法及數值細節仍須保留。

## 1. 可重現測試

執行指令：

```bash
/home/ubuntu/dualcalc/node_modules/.bin/tsx \
  /home/ubuntu/DualCalc-audit-20261207/tests/web-simpson.ts
```

測試腳本：`/home/ubuntu/DualCalc-audit-20261207/tests/web-simpson.ts`。完整結果：`tests/web-simpson-results.json`；執行紀錄：`tests/web-simpson-run.log`；額外 Python Decimal 70 位精度基準：`tests/web-simpson-python-reference.txt`（以上皆相對本報告根目錄 `/home/ubuntu/DualCalc-audit-20261207`）。

**結果：退出成功，最終 `FINAL PASS 133 assertions; 42 report rows`。** 42 行是報告案例行，不等同每一次引擎呼叫；部分案例包含修正版本／清潔記憶對照。測試故意斷言現有差異存在，故 PASS **不是全相容證明**。正常數值相對容差為 `3e-12`；零期望值測試必須真正為零。

獨立期望值沒有來自模擬器：測試以 `Math.log`、整數奇偶及明確端點權重重新計算 composite Simpson；不用程式的 cos 權重、比較端點技巧或 evaluator。Python 標準函式庫 Decimal 的 `ln()` 以 70 位精度交叉核對例題、大數、負 integrand、近奇點案例。解析積分 `b ln b-b-(a ln a-a)` 另列為**近似誤差診斷**，不是辛卜生近似輸出的期望值。

測試透過 `runProgram` generator 執行。程式引擎本身有 200,000 statement-step 上限（`runner.ts:26–32`）；審核於 tick 到 30,000 時主動停止，另設 10,000 events 上限、catch 及 finally 關閉 generator。`n=1,000,000` 只用來核對安全截斷，沒有無上限跑完。

## 2. 數學、輸入輸出及初始狀態

受測程式位置：`/home/ubuntu/dualcalc/shared/programs.ts:1110–1131`。

```text
ClrMemory:?→A:?→B:?→C
(B-A)÷C→D
For 0→X To C
ln(A+XD)→Y
M+Y(3-cos(180X))-Y(X²=XC)→M
Next
DM÷3
```

其中 `D=h=(b-a)/n`；**X 是整數迴圈索引，不是積分座標**；實際取樣點是 `A+XD`。當 n 為正偶數，DEG 下 `cos(180X)=(-1)^X`；`X²=XC` 等同 `X(X-C)=0`，只在兩端 X=0、C 為真。因此端點權重是 `2-1=1`，內部奇數權重 4、偶數權重 2，與所列公式一致。沒有發現端點重複計算。

程式依序要求 **A、B、C 三次輸入**，正常完成時 **一個數值輸出**；測試逐項檢查，沒有額外輸入／輸出。末行没有 `◢`，引擎會於程式结束顯示末次計算（`runner.ts:246–249`）。手冊 E-44 也以沒有 `◢` 的 `?→A:A×2.54` 作一般程式範例，因此沒有因末行未加 `◢` 判定不相容；結束與暫停顯示的實際 UI 細節仍未真機測試。

`ClrMemory` 清掉變數／M，避免沿用舊總和。所有記憶與 Ans 的 dirty seed=999 和 seed=0 執行結果相同；E、F 在結果皆為 0。這符合 fx-3650P II E-51 清除所有變數的描述。此程式是 **COMP 類型**，不使用統計樣本、頻率、日期、隨機數；頻率／日期不適用，無需硬塞無關測試。

### 正常及邊界數值（DEG，fx-3650P II 高優先序設定）

| a, b, n | 獨立 Simpson 期望值 | 引擎原始值 | 判定 |
|---|---:|---:|---|
| 1, 2, 10 | 0.3862934038048057137（70 位基準） | 0.386293403804807 | 通過；顯示 0.386293403，与例題一致 |
| 1, 2, 2 | 0.3858346021654338 | 0.385834602165437 | 最小合法 n 通過 |
| 1, 2, 4 | 0.38625956281456697 | 0.386259562814567 | 通過 |
| 1, 2, 100 | 0.38629436102268366 | 0.386294361022687 | 通過 |
| 0.1, 0.9, 20 | -0.6645897500210113441（70 位基準） | -0.664589750021013 | ln 為負，通過 |
| 0.2, 5, 20 | 3.5670169967752896 | 3.5670169967753 | 跨越 ln 的零點，通過 |
| 2, 1, 10 | -0.38629340380480565 | -0.386293403804807 | 反向積分通過 |
| 0.9, 0.1, 20 | 0.6645897500210115 | 0.664589750021013 | 反向且 ln 負，通過 |
| 3, 3, 2 | 0 | 0 | 零寬區間通過 |
| 1, 1, 10 | 0 | 0 | ln(1)=0 通過 |
| 1e-50, 2e-50, 2 | -1.1474342004753684e-48 | -1.14743420047537e-48 | 小正數通過 |
| 1e50, 2e50, 10 | 1.155155480535071e52 | 1.15515548053507e52 | 可表示大數通過 |
| 1e-6, 2, 100 | -0.6628506458799002348（70 位基準） | -0.662850645879903 | 近奇點之 Simpson 值通過 |
| 1, 2, 2000 | 0.38629436111989 | 0.3862943611199 | 較大偶數 n 通過 |

14 組亦各以 app 的 `implicitMultiplication="same"` 測試，均通過。這只是兩套**應用程式**優先序的測試，不是證明 fx-50FH II 實際優先序。

`a=1e-6,b=2,n=100` 的解析積分約 `-0.6136908233695514`，與 Simpson 差距約 0.04916，是端點附近 ln 變化急劇造成的數值近似誤差；不是模擬器權重 bug，也不能把解析值直接當本程式輸出應該符合的數值。

## 3. 發現與最小修正

### F1 — high：大數中間結果越界未觸發手冊規定的 Math ERROR

**重現：** COMP、DEG，輸入 `a=1e97,b=4e97,n=2`，使用原始程式（測試 `intermediate-overflow-hardware-parity`）。

**獨立數學：** Simpson 值為 `6.72577990705575549489e99`，最終值仍可表示；但原程式先算 `DM`，其值為 `2.01773397211672664847e100`，超過手冊最大 `9.999999999e99`。fx-3650P II E-56 明確把**中間或最終**結果超界列為 Math ERROR，故手冊支持的原程式期望是 **Math ERROR**，不是因 ln 或 n 本身非法。這個硬體期望仍然沒有在真機確認。

**實際：** 引擎不報錯，原始值 `6.72577990705577e99`，顯示 mantissa `6.725779907`、exponent `99`。`cMul` 只做 round15，未檢查指數範圍；後續除以 3 把超界中間值救回可表示範圍，末次格式化也因此看不到先前溢位。

**檔案與行：** `/home/ubuntu/dualcalc/shared/programs.ts:1122`（`DM÷3`）；`/home/ubuntu/dualcalc/client/src/engine/evaluator.ts:171–182`（乘除派送）；`/home/ubuntu/dualcalc/client/src/engine/complex.ts:19–32`（實數乘除只捨入）；`/home/ubuntu/dualcalc/client/src/engine/numeric.ts:44–47,165–170`（round15 無範圍限制，只有最終格式化檢查 exponent）。

**最小修正：** 若目標是**原程式與硬體錯誤行為一致**，在實數基本運算的每個計算節點加入已核實模型的範圍檢查，越界立即丟 `CalcError("Math ERROR")`，不能只檢查最終顯示。若同時希望這組数学合法輸入可在實機求值，將本程式末行改為 `D÷3×M`，可避免此案例的中間溢位；測試的 in-memory 修正版得 `6.72577990705577e99`。**重排此單一公式不等同修好通用 parity**。fx-50FH II 範圍規則須 exact-model 手冊補證，不能偷套 3650 的規則。

**來源：** [1] E-53（優先序）、E-54（範圍及 15 位內部計算）、E-56（Math ERROR 中間／最終越界）。

### F2 — medium：更換函數的「變數用 X」指引會產生錯誤積分

**位置：** `/home/ubuntu/dualcalc/shared/programs.ts:1127` 第一項 note；直接相關程式 `:1118–1119`。目前指引：「如要計算其他函數，把 ln(A+XD) 改寫成所需函數（變數用 X）。」

**重現：** 按指引把 `ln(A+XD)→Y` 改成 `X²→Y`，其餘不變，DEG 輸入 a=1,b=2,n=10。

**期望：** 要積分 `f(x)=x²` 時，Simpson 對二次多項式精確，`∫₁²x²dx=(8-1)/3=2.333333333333333...`。

**實際：** `33.3333333333333`。原因 X 由 0 到 10，是索引；此修改計算的是 `(b-a)n²/3`，不是積分座標的平方。

**最小修正：** 將 note 改為：「如要計算其他函數，必須以 `A+XD` 為取樣點；例如 f(x)=x²，把本行改成 `(A+XD)²→Y`。`X` 只是 0…n 的迴圈索引。」本審核 in-memory 正確替換版本輸出 `2.33333333333333`，已驗算，不修改實際原始碼。

**來源：** 程式自身 `For 0→X To C` 與 `D=(B-A)/C`，及独立 `∫x²dx=x³/3`／Simpson 二次多項式精確性；[1] E-48 For 逐次增加 1 的語義。這是具體說明錯誤，**原本固定 ln x 程式的正常數學未因此判為錯誤**。

### F3 — low：上限 b 的 ln 定義域未列明

**位置：** `/home/ubuntu/dualcalc/shared/programs.ts:1123–1125`。目前 A 標明 a>0，B 只寫上限 b；usage 亦只再說 n 正偶數，漏掉 **b>0**。

**重現：** 按目前顯示的輸入限制，a=1,b=0,n=10 滿足已寫出的 a 與 n 限制，最後取樣點 ln(0) 觸發 Math ERROR；b=-1 亦然。

**期望：** 說明應清楚限制 a>0 且 b>0（所有線性取樣點均為正），n 是正偶數整數，及 COMP／DEG。正數端點的 b<a 與 b=a 並不必排除。

**實際：** 程式正確丟 Math ERROR，但說明不足以讓使用者事先理解原因。**Math ERROR 本身不是 bug。** 最小修正是 B 輸入欄位加 `b>0` 並在 usage 明示域；不必為已有明確正偶數限制的 n 強行加新驗證。

**來源：** [1] E-54 `ln x` 要求 x>0，E-56 函數非法輸入為 Math ERROR；本程式取樣公式。

## 4. 已記錄但不當作數學缺陷的情形

### 角度模式前提

本程式 **沒有 `Deg` 命令**；`ClrMemory` 不會清除角度設定。`calculator.ts:1993–1997` 建立執行 context，`buildContext` 使用現有角度（`:886`），`runner.ts:160–166` 的清記憶不改角度。既有 note 已提 DEG，因此本審核不把 RAD／GRA 的數值當「合法 DEG 域內數學失敗」。

同一例題 a=1,b=2,n=10：DEG 得 `0.386293403804807`；RAD 得 `0.41120384509584`；GRA 得 `0.410262497915957`。角度在原程式完成後仍保持原模式。安全改善是 usage 首句明寫「以 COMP、DEG 執行」，或對 fx-3650P II 在開頭加 `Deg:`；測試在 RAD／GRA 初始狀態加此前綴均恢復正確值。E-50 支持 `Deg` 命令，並注意設定可能於執行後保留。fx-50FH II 是否完全相同仍待其 exact-model 指引。

### 非法 n 或非正端點

- a=0、a<0、b=0、b<0、n=0：測試皆 Math ERROR，沒有輸出。ln 非法／除以零是預期錯誤；b 的 metadata 缺漏另列 F3。
- n=3（奇數）：得到 `0.472424564335437`；n=-2：0；n=2.5：`0.33619497017188`。皆不屬文件的正偶數域，沒有把這些值當成數學 bug。奇數 n 的末端權重變 3 而非 1，與既有「n 奇數結果不正確」note 相符。
- n=1,000,000：審核於 30,000 steps 返回 `AUDIT_STEP_CAP:30000`，沒有宣稱其收斂或真的完成。應用程式自身 200,000 steps 限制是安全機制，不是手冊記憶 byte 限制；usage 可補註大 n 執行成本，避免混為真機存儲容量。

## 5. 真機語法及模型相容性證據層級

| 項目 | fx-3650P II | fx-50FH II |
|---|---|---|
| `?→A/B/C`、`→`、`:` | [1] E-46 支持 | 官方產品頁不足以核實全語法 |
| `For 0→X To C … Next` | [1] E-48 支持；沒有用未列出的 Isz／Dsz／Stop 等 | 完整 exact-model 命令參考缺失，不能移植其他型號結論 |
| `ClrMemory` | [1] E-51 支持，COMP 可用 | 未核實完整命令表 |
| ln、cos、平方、XD／DM 隱含乘法 | [1] E-8、E-18–19、E-53–55 支持普通函數及省略乘號 | 完整 exact-model 優先序及範圍未核實 |
| `=` 比較返回 1／0 | [1] E-47–48 支持 | 完整 exact-model 比較語義未核實 |
| `Y(X²=XC)` 算術內嵌比較 | 引擎解析／數學通過；手冊有比較返回 1／0 及括號乘法，但未見這個特定嵌套形式的明確示例；不能當物理設備已驗證 | 同樣未真機驗證，加上 exact-model 手冊缺失 |
| 本項 app 相容標記 | `programModels` 回傳支持 | `programModels` 回傳支持，但不構成手冊證據 |

沒有找出 fx-3650P II 手冊**明確不支援**而本程式又使用的結構命令。不要把 For 當不支援。也不要由手冊未示範內嵌比較推斷必然 Syntax ERROR。如要採最保守的 E-47 明示分支寫法，可將累加行分成 `M+Y(3-cos(180X))→M` 與 `X²=XC⇒M-Y→M`；這只是降低特定嵌套語法的不確定性，仍需真機及精確 bytes 驗證，不是本次已確認的必要修正。

提供的 WebCal 來源 URL 是來源 metadata，本審核沒有重新核實該網頁內容或作者真機結果。因此不以它作 fx-50FH II 相容證明；不同標籤的 fx-50F PLUS 指引也沒有被冒充 fx-50FH II 指引。

## 6. 680／390 bytes 容量

app 對此單一程式的 `estimateTokenBytes` 結果 **78 B**，`countPrompts=3`，`programModels` 回傳兩型號。容量判定實作位於 `shared/programs.ts:75–85`；共用四槽加總在 `calculator.ts:1932–1943,1967–1970`，確實不是每槽各有 390／680 bytes。

- **fx-3650P II：390 bytes 總共由最多四個程式共享**，[1] E-43–45 明確支持。
- **fx-50FH II：680 bytes／四個程式區域**，由 exact-model 官方產品頁 [2][3] 支持；完整 token 規則未核實。
- **78 B 不是真機已量測或官方精確 byte 值。** `bytecode.ts:9–59` 是推估器；其 `:4–7` 說依「published instruction lengths」的說明，在已檢視官方指南沒有完整逐 token 表可佐證。不可用字串長度、UTF-8 或一 token 一 byte 作替代。也不能從兩台 cap 數字推導真正可放幾個本程式副本。
- 本次僅確認模型總容量聲稱有來源與 app 的共用加總邏輯，不簽署逐 token 容量完全相同；極短程式估計遠低容量不等同可宣稱 78 B exact。

## 7. 未解決事項與審核界線

沒有實體 fx-3650P II／fx-50FH II、沒有精確 fx-50FH II 完整手冊，故不能認證其特定內嵌比較、累積捨入、末次結果 UI、token bytes 或 ROM 行為。普通浮點／Decimal 公式測試不是真機量測。正常測試覆蓋有代表性的確定性變體而非全域／所有 n 證明。Vercel 網站與私人 GitHub 版本沒有在此單項唯讀審核中作重新部署或遠端 parity 檢測。機身照片沒有操作。

## 來源（以印刷 E-頁碼引用，非 PDF 物理頁碼）

[1] Casio **fx-3650P II User's Guide**，官方已核實 PDF：
https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf
本地 `/home/ubuntu/DualCalc-audit-20261207/sources/fx-3650PII_EN.pdf`。E-8 省略乘法；E-18–19 函數；E-43–45 程式與總記憶；E-46–48 prompt／比較／For；E-50 Deg；E-51 ClrMemory；E-53–56 優先序、範圍與錯誤。E-54、E-56 原頁圖已直接查看，避免文字抽取把 ≤ 等符號弄錯。

[2] Casio fx-50FHII exact-model 國際產品頁（容量／程式區域，不是完整命令指南）：
https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/

[3] Casio fx-50FHII 香港產品頁：
https://www.casio.com/hk/scientific-calculators/product.FX-50FHII/

[4] 已核實來源與限制紀錄：`/home/ubuntu/DualCalc-audit-20261207/manual-sources.md`。fx-50F PLUS 比較用官方 PDF（**非 exact fx-50FH II**）：https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-50F_PLUS_EN.pdf

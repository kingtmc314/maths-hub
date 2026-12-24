# geo-distance：兩點距離與中點獨立審核

## 1. 結論與範圍

**狀態：發現差異（differences-found）。** `geo-distance` 的距離與中點公式正確，正常、負數、零、重合、水平／垂直、交換端點、小數、非常大但仍合法及非常小但仍合法的座標測試均通過。沒有發現此程式使用 fx-3650P II 不支援的程式指令。

但存在 **1 項中等嚴重度（medium）問題**：相關通用算術引擎容許超出 Casio 計算範圍的中間平方、加法及減法繼續執行，導致本程式顯示數學上可求得的結果，而不是 fx-3650P II 手冊要求的 `Math ERROR`。最終值可顯示，不代表中間值可以超界。

本審核只處理 `geo-distance`，使用 `/home/ubuntu/DualCalc-audit-20261207/programs.json` 的該筆資料及相關通用引擎。對應原始碼為 `/home/ubuntu/dualcalc/shared/programs.ts:493–510`。審核當下唯讀 `git rev-parse --short HEAD` 結果為 **83946aa**。已知遠端為私人 `kingtmc314/dualcalc`，部署 URL 為 `https://dualcalc.vercel.app`；本項沒有連線驗證遠端提交或部署，也沒有推送、部署或修改應用程式。

**驗證等級：fx-3650P II 指令與範圍結論有官方手冊支持；沒有實體機器可用，未做任何實機操作驗證。fx-50FH II 精確型號手冊尚未取得，不能宣稱完整真機相容。** 其他標籤的 fx-50F PLUS 手冊沒有被當成 fx-50FH II 的等同規格。

## 2. 程式、輸入／輸出與數學核對

目前程式：

```text
?→A:?→B:?→C:?→D
√((C-A)²+(D-B)²)◢
(A+C)÷2◢
(B+D)÷2
```

令第一點為 `(A,B)`、第二點為 `(C,D)`，則：

- 距離 `d = √((C−A)²+(D−B)²)`。
- 中點 `Mx = (A+C)/2`、`My = (B+D)/2`。

平方處理了負差值；平方根主值非負；兩點相同時距離為零且中點等於原點。兩端點交換不改變距離或中點。上述數學均正確。

### 資料契約

| 核對項目 | 結果 |
|---|---|
| 實際輸入 | **4 個數值**，提示順序 `A? → B? → C? → D?`。資料中的 `inputs` 有兩個說明項目，各代表一對座標，不是兩個提示。 |
| 實際輸出 | **3 個數值**，順序為距離、中點 x、中點 y。剖析為四個 `prompt`、兩個 `print`、一個末尾 `expr`；runner 為末尾普通式產生最後結果。 |
| 角度單位 | 沒有三角函數，不需要 `Deg`／`Rad`／`Gra`；DEG、RAD、GRA 結果相同且設定沒有被改動。 |
| 初始記憶體 | A、B、C、D 在任何計算前全部由輸入覆寫，不依賴舊值或 Ans，不需要 `ClrMemory`。 |
| 記憶體副作用 | A、B、C、D 會保留輸入座標；其他模擬器變數未被此程式改動。測試中的 E、F 僅是引擎隔離檢查，不表示 fx-3650P II 真機具有這些變數。 |
| 執行模式 | 應以 **COMP** 建立／載入，輸入實數直角座標。BASE 不適合平方根；複數點不屬本程式宣告的歐氏平面用途。 |
| 頻數、日期、隨機 | 此程式完全不讀取這些資料，無需相關設定；沒有以無關案例擴大審核範圍。 |

### 手冊支援的語法與機型判斷

fx-3650P II 官方手冊 E-16 的變數說明包含 A、B、C、D、X、Y；此程式只用 A–D，沒有額外變數需求。E-19 的冪與開方函數包含平方與平方根。E-43–E-44 要求建立程式時選擇執行模式，模式選定後不可修改；本程式應選 COMP。E-46 明定 `?→變數`、`→` 和 `:`；E-47 明定 `◢` 為輸出／暫停命令。[1]

換行是文字編輯表示法；`tokenizer.ts:176–181` 會把換行轉為 `:`，正規化後為：

```text
?→A:?→B:?→C:?→D:√((C-A)^2+(D-B)^2)◢:(A+C)÷2◢:(B+D)÷2
```

手工輸入真機時，第四個輸入與平方根式之間必須使用 `:` 分隔；不能把紙面換行當作真機獨立指令。本引擎確實有處理該分隔，沒有據此報告語法錯誤。`²` 被文字預處理轉為 `^2`，兩者在本程式的實數輸入上數學等價，但這不構成兩者真機 byte 成本相同的證據。

此程式**沒有** If／For／While 等結構控制，也沒有 Stop、Rtn、Isz、Dsz、Prog、Return 等可疑指令；沒有結果換算、Re⇔Im、完整重置或設定清除等 E-52 明確禁止的程式操作。[1] 因此沒有本程式特有的「不支援結構指令」問題。

fx-50FH II 官方產品頁支持 BASIC-like 程式、`:／◢`、四個程式區及 680 bytes，但不是完整程式語法或數值範圍手冊。[2] 因缺乏精確手冊，本報告只確認該型號的模擬器回歸測試一致，**不把 fx-3650P II 的詳細規則直接移植為 fx-50FH II 的已證實真機行為**。

## 3. 有效定義域與容量

程式資料目前只寫「依次輸入兩點的 x、y 座標」及「距離必為非負數」（`shared/programs.ts:505–507`），沒有說明執行模式或中間值限制。數學上的定義域是任意實數平面座標；真機的有效輸入域較小，還要滿足每一步的函數與計算範圍。

fx-3650P II 手冊 E-54 給一般輸入／輸出範圍 `0` 或 `±1×10^-99` 至 `±9.999999999×10^99`、15 位內部計算及一般單次計算第十位 ±1 的精度。E-55 的原 PDF 視覺核對確認：平方需 `|x| < 1×10^50`，平方根需 `0 ≤ x < 1×10^100`（文字擷取會遺失 ≤ 等符號）。E-56 說明中間或最終結果超出範圍、輸入不符函數範圍時出現 `Math ERROR`。[1]

因此本程式至少需考慮：`C-A`、`D-B` 不能超界；兩個差值的平方須合法，兩平方相加不能超界；`A+C` 與 `B+D` 也不能先超界再除以二。例如相同點 `(6×10^99,0)` 的中點仍是原點，但原程式 `A+C` 先形成 `1.2×10^100`，依手冊不能直接繼續除以二。

本次沒有為低於 `1×10^-99` 的中間結果武斷指定下溢錯誤或歸零規則。小值測試選用平方仍可表示的輸入；最小量级重合點只產生零與 `1×10^-99`，避免未證实下溢語義。

### 680／390 bytes

- fx-3650P II：E-43 確認 **390 bytes 是全機最多四個程式共用的總量**，不是每個程式區各 390 bytes。[1]
- fx-50FH II：官方產品頁確認 **680 bytes、四個程式區**，但精確 token 成本未取得。[2]
- 本程式的 `estimateTokenBytes` 結果是 **52 B（模擬器估算）**，靜態提示數 4。不能把此數字稱為實機量測。
- `calculator.ts:1932–1943` 加總 P1–P4；`:1967–1969` 以其他程式的用量加上待存程式檢查 680／390 容量，沒有把每區當成獨立完整容量。`shared/programs.ts:79–81` 的 library 相容判斷只核對單一程式大小／指定型號，不能取代真正載入時的共用剩餘容量檢查。
- 現有官方來源沒有完整 token-byte 表。`bytecode.ts:4–7` 所說「follow the published … instruction lengths」沒有在本次已驗證來源中得到完整證實；本項不藉此捏造另一個精確 byte 值或判定本短程式必然裝不下。精確 byte parity 保留為材料不確定性。

## 4. 測試方法与執行結果

測試檔：[geo-distance.ts](/home/ubuntu/DualCalc-audit-20261207/tests/geo-distance.ts)。所有應用程式 imports 都使用絕對路徑；讀取 library 時只選取 `id === "geo-distance"`。

獨立預期值由測試內啟動的 **Python 標準函式庫 Decimal、110 位精度**，直接套用三個數學公式生成，並非把模擬器輸出寫回為 expected。原始結果以相對誤差 `1×10^-12` 核對，10 位格式化輸出以 `1×10^-9` 核對，預期為零則要求確實為零。科學記號同時保存尾數及 exponent，沒有沿用既有 sample 測試只讀 `.main`、可能漏 exponent 的做法。

每一案例覆蓋兩個模擬型號解析選項、DEG／RAD／GRA，以及零／非零污染初始記憶體，共 12 次。共 **26 個座標案例、312 次執行**：

| 測試群組 | 結果 |
|---|---|
| 19 組有效案例 × 12 | **228／228 通過**。四個提示、三個輸出、原始／顯示数值、輸入存儲、未用變數及角度保留均通過。 |
| 7 組超界案例 × fx-3650P II × 3 角度 × 2 初始記憶體 | **42／42 與手冊不同**：全部沒有產生 `error` event。 |
| 同 7 組 × fx-50FH II 模擬器 × 6 | 42 次執行記錄已保存；因精確型號手冊缺口，**不計為已證實的該型號真機差異**。 |
| 安全性 | runner 內部已有 200,000 statement 上限；測試另設最多 100 個事件、tick 超過 10,000 步停止、catch／generator.return。Python 參照 subprocess timeout 10 秒。無無限迴圈或未終止作業。 |

重現指令（應從專案目錄執行）：

```bash
cd /home/ubuntu/dualcalc
/home/ubuntu/dualcalc/node_modules/.bin/tsx \
  /home/ubuntu/DualCalc-audit-20261207/tests/geo-distance.ts
```

目前預期退出碼 **1**，表示忠實揭露差異，不是測試腳本故障。詳細結果會寫到 [geo-distance-results.json](/home/ubuntu/DualCalc-audit-20261207/tests/geo-distance-results.json)，本次終端摘要在 [geo-distance.log](/home/ubuntu/DualCalc-audit-20261207/tests/geo-distance.log)。

### 有效案例：獨立預期 vs 實際顯示

表中實際結果為 fx-3650P II／DEG／零初始記憶體；其餘 11 組設定同樣通過。`eN` 代表 `×10^N`。

| 案例 | 輸入 `(A,B; C,D)` | 獨立預期 `(d,Mx,My)` | 實際顯示 |
|---|---|---|---|
| 既有範例 | `(0,0; 3,4)` | `(5,1.5,2)` | 相同 |
| 交換端點 | `(3,4; 0,0)` | `(5,1.5,2)` | 相同 |
| 原點重合 | `(0,0; 0,0)` | `(0,0,0)` | 相同 |
| 非零重合 | `(-2.5,7.75; -2.5,7.75)` | `(0,-2.5,7.75)` | 相同 |
| 負象限 | `(-3,-4; -6,-8)` | `(5,-4.5,-6)` | 相同 |
| 跨原點 | `(-3,-4; 3,4)` | `(10,0,0)` | 相同 |
| 水平 | `(-8,2; 5,2)` | `(13,-1.5,2)` | 相同 |
| 垂直 | `(2,-8; 2,5)` | `(13,2,-1.5)` | 相同 |
| 混合小數 | `(-1.25,2.5; 2.75,-0.5)` | `(5,0.75,1)` | 相同 |
| 小數／零中點 | `(0.001,-0.002; 0.004,0.002)` | `(0.005,0.0025,0)` | `(5e-03,2.5e-03,0)` |
| 無理距離 | `(0,0; 1,1)` | `(√2,0.5,0.5)` | `(1.414213562,0.5,0.5)` |
| 帶符號無理距離 | `(-2,3; 5,-4)` | `(7√2,1.5,-0.5)` | `(9.899494937,1.5,-0.5)` |
| 大平移 | `(1000000,-1000000; 1000003,-999996)` | `(5,1000001.5,-999998)` | 相同 |
| 合法大 3:4:5 | `(0,0; 3e49,4e49)` | `(5e49,1.5e49,2e49)` | 相同 |
| 接近平方上限 | `(0,0; 9e49,0)` | `(9e49,4.5e49,0)` | 相同 |
| 合法極小 3:4:5 | `(0,0; 3e-40,4e-40)` | `(5e-40,1.5e-40,2e-40)` | 相同 |
| 合法極小平方 | `(0,0; 1e-49,0)` | `(1e-49,5e-50,0)` | 相同 |
| 最小範圍重合 | `(1e-99,0; 1e-99,0)` | `(0,1e-99,0)` | 相同 |
| 合法大中點 | `(4e99,-4e99; 4e99,-4e99)` | `(0,4e99,-4e99)` | 相同 |

## 5. 發現：中間值超界未觸發 Math ERROR

**編號 GD-01；嚴重度 medium。** 一般數值正確，不影響通常課堂座標；但破壞使用者要求的精確 Casio 錯誤行為，並可在顯示 `Math ERROR` 字樣後仍繼續產生後續結果。

### 具體重現

以下输入本身均在一般機器可表示範圍；超出的是程式途中计算。表中「数学結果」只是獨立公式值，不是聲稱真機應輸出它。

| 測試名稱／輸入 `(A,B,C,D)` | 獨立數學結果 | fx-3650P II 手冊應有行為 | 模擬器實際 |
|---|---|---|---|
| square-at-boundary `(0,0,1e50,0)` | `(1e50,5e49,0)` | `1e50` 平方不合 E-55，第一次輸出前 `Math ERROR` | 三個數值皆輸出，無 error event |
| square-negative-boundary `(0,0,-1e50,0)` | `(1e50,-5e49,0)` | 同上，負差值亦超出平方域 | 三個數值皆輸出，無 error event |
| square-large `(0,0,1e99,0)` | `(1e99,5e98,0)` | 中間平方 `1e198` 超界；第一次輸出前 `Math ERROR` | 三個數值皆輸出，無 error event |
| sum-of-squares-overflow `(0,0,9e49,9e49)` | `(≈1.2727922061357855e50,4.5e49,4.5e49)` | 兩個 `8.1e99` 的總和 `1.62e100` 超界；第一次輸出前 `Math ERROR` | `(1.272792206e50,4.5e49,4.5e49)`，無 error event |
| midpoint-x-intermediate-overflow `(6e99,0,6e99,0)` | `(0,6e99,0)` | 已输出距離 `0`，再因 `A+C=1.2e100` 出現 `Math ERROR`，不輸出中點 | `(0,6e99,0)`，無 error event |
| midpoint-y-intermediate-overflow `(0,-6e99,0,-6e99)` | `(0,0,-6e99)` | 已輸出兩個 `0`，再因 `B+D=-1.2e100` 出現 `Math ERROR` | `(0,0,-6e99)`，無 error event |
| difference-intermediate-overflow `(-6e99,0,6e99,0)` | `(1.2e100,0,0)` | `C-A=1.2e100` 已超界；第一次輸出前 `Math ERROR` 並停止 | runner 仍輸出原始 `1.2e100`；formatter 把首項轉成 `Math ERROR` 字串，之後仍輸出 `0,0`，error event 仍為 null |

這些案例**沒有把真機合法的 Math ERROR 當作程式數學缺陷**。發現的問題正好相反：手冊要求報錯／停止，但模擬器沒有報錯／停止。

### 精確位置與根因

- `/home/ubuntu/dualcalc/shared/programs.ts:499–502`：觸發差異的原程式，距離含減法、平方、平方和；中點含先加再除。
- `/home/ubuntu/dualcalc/client/src/engine/complex.ts:5–20`：實數 `cAdd`／`cSub`／`cMul` 直接回傳 round15 的 Decimal，沒有 Casio 範圍檢查。
- `/home/ubuntu/dualcalc/client/src/engine/evaluator.ts:193–194`：平方分支交给乘法；`:305–317` 平方根只處理負數，沒有檢查 `x < 1e100`。目前 `²` 正規化為冪的路徑亦經 `complex.ts:59–72` 的 `cMul`，仍無範圍檢查。
- `/home/ubuntu/dualcalc/client/src/engine/numeric.ts:44–47`：round15 只有精度捨入，沒有合法範圍驗證；`:165–169` 只在最終顯示指數超出 ±99 時回傳 `Math ERROR` 字串，不會阻止前面的運算。
- `/home/ubuntu/dualcalc/client/src/engine/program/runner.ts:82–87,246–254`：引擎未拋出 CalcError，所以 runner 只正常 yield print／done，不會 yield error。
- `/home/ubuntu/dualcalc/client/src/engine/calculator.ts:2028–2035,2062–2065`：`print` 路徑把格式化字串當結果顯示；只有真正 `error` event 才進入錯誤停止路徑。這亦說明最後一例的錯誤字樣不是正確錯誤控制。

### 最小修正建議

不要改正確的平面距離／中點公式來掩蓋引擎差異。最小修正方向是對實數運算回傳值加入可重用的、**機型有來源支持的範圍檢查**：至少在加／減／乘及平方根的每一步就拒絕本表的 `≥1e100` 中間值，並在平方／開方函数入口遵守手冊函數域，以 `CalcError("Math ERROR")` 回傳；不能只在 `formatReal` 最後顯示時判定。fx-3650P II 範圍上限與 15 位內部規則以 E-54–E-56 為依據；fx-50FH II 規則需取得精確手冊後分型號確認。下溢與上限附近 rounding 行為仍應另核對，避免用單一猜測規則取代官方／硬體證據。

補充文件可於 `shared/programs.ts:505–507` 加上「COMP、實數座標；中間差值、平方和及座標和須在機器可計算範圍內」，避免使用者誤解為任何可輸入座標都保證輸出三個數值。這是說明改進建議，不另外重複列為獨立缺陷。

修正後先重跑本測試：有效案例仍應 228／228 通過；fx-3650P II 的 42 次超界測試應輸出正確數量的先前有效結果，隨後 `Math ERROR` 並停止。不要把 `Math.hypot` 或拆半加法直接替代原程式而宣稱原程序與真機相同；避開超界會改变被審核原程序的實機行為。

## 6. 材料不確定性與未做事項

1. **沒有實機**，所有 actual 是本機引擎輸出；「手冊應有」依官方 fx-3650P II 文件推定，沒有宣稱硬體測量。
2. fx-50FH II exact-model guide 未取得。其 680 bytes／四區是產品頁證實；完整指令、算術精度、错误／下溢／容量 token 規則仍未驗證。fx-50F PLUS／fx-50F II 不等同於此型號。
3. 精確程式 bytes 未經真機 editor 計數或官方 token 表驗證，52 B 只是 app estimate。不能由短程式測試通過推導完整 680／390 byte parity。
4. 沒有測試所有浮點值、臨界 rounding、低於一般最小範圍的下溢、複數或 BASE；也沒有測試最後結果面板的真機按鍵時序／LCD 像素。這些沒有被包裝成已驗證。
5. 本項沒有修改原始碼、共享設定、其他審核者檔案、Git 或照片；只寫自己的 `tests/geo-distance*` 及本報告。手冊 E-55 的自有頁面渲染用來核對符號，不是改動任何機器照片。
6. 沒有驗證或變更 GitHub、Vercel；最終修正、合併、部署與發布由主代理另行處理。

## 7. 來源

[1] **Casio fx-3650P II User’s Guide（官方下載）**：E-16「Using Variables」；E-19「Power Functions and Power Root Functions」；E-43–E-44「Program Mode／Program Memory／Creating a New Program」；E-46–E-47「Basic Operation Commands」；E-52「Functions Not Supported in Programs」；E-54–E-56「Calculation Ranges, Number of Digits, and Precision／Function Calculation Input Ranges and Precision／Math ERROR」。頁碼是手冊印刷頁碼，PDF 實體頁碼通常 +1。URL：<https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf>。本地副本 `/home/ubuntu/DualCalc-audit-20261207/sources/fx-3650PII_EN.pdf`；E-55 另以 [本項頁面渲染](/home/ubuntu/DualCalc-audit-20261207/tests/geo-distance-manual-E55.png) 核對，避免 OCR 把 ≥／≤／平方根或上標解讀錯誤。

[2] **Casio exact fx-50FHII 官方產品頁**：BASIC-like programming、`:／◢`、680 bytes／四程式區。URL：<https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/>；香港頁 <https://www.casio.com/hk/scientific-calculators/product.FX-50FHII/>。這兩頁不是完整數值／程式手冊。

[3] [既有官方手冊來源鑑別報告](/home/ubuntu/DualCalc-audit-20261207/manual-sources.md)：精確 fx-50FH II 文件缺口、官方下載 SHA-256、比較型號界線與文字擷取限制。本項未重新進行網頁研究；使用已驗證官方文件與產品頁副本。

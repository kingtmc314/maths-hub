# SD／REG 統計流程唯讀審核

## 結論與證據等級

**狀態：differences-found。不能宣告精確 Casio parity。** 數值核心確實實作七種回歸；一般有效資料的加權統計、回歸係數和部分預測公式通過。但原生 SD／REG 資料檢視、編輯、CL 刪除、S-VAR 選單、TYPE 切換保留資料、CLR 確認，以及直接輸入預測參數等關鍵操作不相符。無效資料還會被當成成功的 0 或 NaN 結果，污染 Ans。

本審核只處理 **SD／REG 統計流程**，測試本地 `/home/ubuntu/dualcalc`，開始及最終執行時 HEAD 均為 `83946aa701de7bd3031a82b1e927a9ab019b67b8`。**未修改應用程式原始碼、共同設定、Git、其他審核員檔案或機器照片；未部署或更動 GitHub／Vercel。** GitHub／Vercel 的最終發佈屬主代理工作，不能由這份唯讀結果推論已完成。

規格主要來自 Casio 官方 **fx-3650P II** 英文手冊，印刷 E-14、E-29–E-40、E-51、E-56–E-57。已直接檢視 PDF 印刷 E-30–E-34、E-39–E-40 的頁面，確認 SHIFT、方向鍵、CL 與小數顯示，不把提取文字中丟失的小數點或變形 glyph 當成字面規格。

**手冊支持 vs 實機：** 以下「預期」對 fx-3650P II 是官方手冊支持或由其公式／Math ERROR 條文推導；**沒有實體計算機，沒有實機驗證**。同一組測試亦在應用程式 `fx-50FHII` 模式執行，觀察相同差異；但精確標示 **fx-50FH II** 的官方完整手冊尚未核實，不能把 fx-3650P II 或 fx-50F PLUS 的細節無聲套用成 fx-50FH II 的已證實韌體規則。fx-50F PLUS 的官方手冊 E-38 起有相似統計流程，只作相關型號旁證。

## 測試檔、執行方式及結果

- 可執行測試：`/home/ubuntu/DualCalc-audit-20261207/tests/statistics.ts`
- 完整 stdout：`/home/ubuntu/DualCalc-audit-20261207/tests/statistics-output.txt`
- 結構化每項預期／實際：`/home/ubuntu/DualCalc-audit-20261207/tests/statistics-results.json`

```bash
cd /home/ubuntu/dualcalc
./node_modules/.bin/tsx \
  --tsconfig /home/ubuntu/dualcalc/tsconfig.json \
  /home/ubuntu/DualCalc-audit-20261207/tests/statistics.ts
```

最終執行 **exit code 1**，是測試斷言發現差異，不是測試啟動、模組載入或未預期例外失敗。

| 應用程式型號 | 檢查數 | 通過 | 失敗 |
|---|---:|---:|---:|
| fx-3650PII | 135 | 91 | 44 |
| fx-50FHII | 135 | 91 | 44 |
| 合計 | 270 | 182 | 88 |

兩個型號各有一项「負頻率接受情形」只記錄觀察，算在通過欄，但**不是 parity 斷言**。重複跑兩個型號會重複計算同一個共享引擎缺陷，88 次失敗不代表 88 個獨立問題。

測試用公開 `Calculator` API、絕對路徑 imports，不修改 engine。`press()` 做原生逐鍵重現；`setExpression()` 僅作測試輸入；部分數值測試用公開 `selectMenu()` 選出現存 action，刻意把「公式錯誤」與「原生選單錯誤」分開。透過 `selectMenu()` 繞過錯選單而通過的測試，不代表原生鍵序可用。另用 `computeStats()` 核查不在選單中的二次係數 c。

## 已通過範圍

1. **SD 官方資料** `(24.5,4)、(25.5,6)、(26.5,2)` 的 DT 輸入、加權 n／Σx／Σx²、平均、母體及樣本標準差通過。
2. **容量四種組合**全部通過：SD FreqOn 40 列、FreqOff 80 列；REG FreqOn 26 列、FreqOff 40 列。到上限可輸入，下一列產生 `Data Full`，原列數不變。這是「列數」而非頻率總和 n 限制，與 fx-3650P II E-29 一致。
3. **REG S-SUM 全部九項實際鍵序**通過：初頁 Σx²／Σx／n；RIGHT 頁 Σy²／Σy／Σxy；LEFT 頁 Σx²y／Σx³／Σx⁴。
4. 七種回歸選擇的兩頁內容與 E-32 一致：Lin、Log、Exp、Pwr；RIGHT 後 Inv、Quad、AB-Exp。加權數值測試確認：
   - Lin：`y=2+3x`；Log：`y=2+3ln(x)`；Exp：`y=2e^(0.5x)`；Pwr：`y=2x³`；Inv：`y=2+6/x`；Quad：`y=1+2x+3x²`；AB-Exp：`y=2×3^x`。
   - a／b／c 的有效係數及六種非二次 r 通過；LOG／EXP／ABEXP／PWR／INV 使用對應 ln 或倒數轉換求 fit。
   - S-SUM 仍是**原始輸入值**的和，不是轉換後資料的和，與此手冊 E-33–E-34 的定義一致。不能套用其他 Casio 舊型號可能不同的 transformed sum 規則。
   - 預先 EXE 把參數放入 Ans、再單獨選 ŷ／x̂ 的隔離公式測試通過；這不等於手冊要求的「數值緊接預測命令」流程。
5. **官方新生兒例題** E-39–E-40 的 Lin／Log a、b、r 數值通過（見下表），但官方 TYPE 切換及 350 ŷ 操作不通過。
6. AC 保留統計資料、切換 FreqOn→FreqOff 清空資料通過。空資料平均、水平直線的逆向預測、二次負判別式，以及 Log 在 x=0 的 ŷ 會真正產生 `state.error='Math ERROR'`，這些無效情形有通過。

| 官方例題 | 手冊預期，10 位顯示 | 數值隔離測試 |
|---|---:|---|
| Lin a | 4446.575758 | 通過 |
| Lin b | 18.87575758 | 通過 |
| Lin r | 0.904793561 | 通過 |
| Log a | −4209.356544 | 通過 |
| Log b | 2425.756228 | 通過 |
| Log r | 0.991493123 | 通過 |
| Log x=350 的 ŷ | 10000.56129 | **直接輸入流程失敗** |

## 發現與最小修正

### STAT-01 — high：SD／REG 缺少資料瀏覽、原位編輯、CL；SHIFT M+ 誤走 M−

**來源：** fx-3650P II E-30–E-31、E-33，及 E-15「SD／REG 不使用 independent memory」。

**重現：** `MODE 4`；依次 `24.5 SHIFT , 4 M+`、`25.5 SHIFT , 6 M+`、`26.5 SHIFT , 2 M+`。接著：

- `AC DOWN`：預期 `x1=24.5`；實際無資料瀏覽，tokens 空、resultText null、result 仍 0。
- `AC UP 3 EXE`：手冊例題應在最後 `Freq3` 原位把 2 改成 3；實際只把普通表達式 3 算出來，資料列 Freq3 仍 2。
- `AC DOWN DOWN DOWN SHIFT M+`：應刪除 x2 及同列頻率、資料上移，剩兩列；實際三列完全不變。
- 先在 SD `5 EXE` 設定非零 Ans，再輸入上述三列，執行 CL 鍵序：實際 `M=-5`。這證明不是「沒有任何作用」，而是錯誤進行獨立記憶減法；空／零 Ans 的測試會掩蓋副作用。

**精確位置：**

- `/home/ubuntu/dualcalc/client/src/data/keypad.ts:61`：SHIFT M+ 固定映射 `mminus`，沒有 CL 分支。
- `/home/ubuntu/dualcalc/client/src/engine/calculator.ts:545–551`：M+ 在 SD／REG 轉 DT，但 M− 無條件 `memoryAdd(true)`。
- `calculator.ts:651–664`：UP／DOWN 只選單移動或移動表達式游標。
- `calculator.ts:995–1018`：EXE 無樣本欄位提交分支。
- `calculator.ts:109`：資料陣列存在，卻沒有統計瀏覽列／欄狀態。

**最小修正：** 新增 SD／REG 的 `statReview` 列／欄游標；FreqOn 依序 x、Freq 或 x、y、Freq，FreqOff 不顯示 Freq。UP／DOWN 在樣本檢視時移動，EXE 提交原欄位；SHIFT M+ 在這兩模式執行 CL，整列 splice 刪除並顯示 Line=，不得改 M。不必改機器照片。

### STAT-02 — high：S-VAR 的原生選單階層與數字捷徑不一致

**來源：** fx-3650P II E-31–E-35、E-39。

**重現與实际：**

| 流程 | 預期 | 實際 |
|---|---|---|
| SD 資料如上，`AC SHIFT 2 RIGHT 1 EXE` | minX=24.5 | 25.3333333333333（平均） |
| SD `AC SHIFT 2 RIGHT 2 EXE` | maxX=26.5 | 0.687184270936277（母體標準差） |
| REG 官方 11 列例題，`AC SHIFT 2 1` | 進入 VAR 子選單，未插入統計 token | menu 消失，插入 x̄ |
| REG 例題，`AC SHIFT 2 1 RIGHT RIGHT 1 EXE` | a=4446.575758 | 170（x 平均） |
| REG `AC SHIFT 2 3` | TYPE 選單 | 插入 sx token |

SD 應有初頁 `1:x̄ 2:σx 3:sx`，RIGHT 頁 `1:minX 2:maxX`；實際是一頁五項，minX／maxX 改成 4／5。REG 應先選 `1:VAR 2:MINMAX 3:TYPE`，再進入子選單；實際直接呈現 x 統計、y 統計、a/b/r/預測三頁。

**注意假陽性：** `SHIFT 2 1 1 EXE` 在 REG 可以碰巧算對 x̄，因為實際算成 `x̄×1`，不是正確進入 VAR 子選單。測試同時檢查子選單狀態，不能只看這一個數值通過就宣告鍵序一致。

**精確位置：** `calculator.ts:1620–1649`，`calculator.ts:1842–1849`；數字鍵按頁匹配在 `calculator.ts:372–390`。

**最小修正：** 將 SD S-VAR 切成手冊兩頁；REG S-VAR 改成三項入口與 VAR／MINMAX 子選單，保留每頁的 1／2／3，預測頁需對 Quad 切換。現有通用 menu pages、RIGHT／LEFT 與 shortcut 可重用。

### STAT-03 — high：Quad 的 c、第二 x̂ 解及 REG minY／maxY 沒有可用按鍵路徑

**來源：** fx-3650P II E-35–E-37。

**重現：** `MODE 5 RIGHT 2` 選 Quad，輸入 `(0,1)、(1,6)、(2,17)、(3,34)`，每列頻率 2；開 S-VAR 檢查全部 actions。

**預期：** a、b、c；x̂1、x̂2、ŷ。對此曲線 `y=1+2x+3x²`、y=57，公式提供兩解；手冊指定正根與負根兩個命令。REG MINMAX 應可取 minX／maxX／minY／maxY。

**實際：** 選單仍是 a、b、**r**、單一 x̂、ŷ，没有 `stat:c` 或 x̂2 action；minY／maxY 雖在資料計算與 evaluator 存在，S-VAR 沒有入口。`computeStats()` 可正確得到 c=3；預先 EXE 57 後单一 x̂ 可得 4，但沒有第二根。

**精確位置：**

- `calculator.ts:1620–1649`：選單沒有 c、minY、maxY 或第二根。
- `calculator.ts:1251–1257`：只寫入正號解 `stats.xHat`。
- `/home/ubuntu/dualcalc/client/src/engine/types.ts:196–201`：只有單一 xHat。
- `/home/ubuntu/dualcalc/client/src/engine/evaluator.ts:595–632`：也只有 xHat 映射。

**最小修正：** Quad 專用係數頁把 r 改 c；增加 xHat1／xHat2 型別、標籤、命令映射，分別實作 ±√Δ。REG MINMAX 增補 y 極值。不要只修改指南文案，把功能缺口掩蓋成已完成。

### STAT-04 — high：直接輸入 x／y 再選 ŷ／x̂ 被當成隱乘，讀取舊 Ans

**來源：** fx-3650P II E-35 明文「Taking the value input immediately before this command」及 E-40 官方 `350 ŷ EXE`。

**確定性重現：** 在全新 REG Lin，DT 輸入 `(1,5)、(2,8)、(3,11)`，每列頻率 2，fit 為 `y=2+3x`；未先算其他結果，輸入 `4`，透過現有 S-VAR 選 ŷ，EXE。應得 **14**，實際 **8**。

為避免 STAT-02 的鍵序錯誤遮住此數值錯誤，測試 `stat(c,'yHat','4')` 用公開選單 action 直接選 ŷ；沒有修改 token 或 Ans。

**根因：** `computeStats()` 以舊 Ans=0 先算 ŷ=2，再把表達式 `4 ŷ` 解析為 `4×2`。若前一次 Ans 不同，錯誤結果也不同。七種回歸的直接 ŷ 流程全部失败；六種非二次直接 x̂ 同樣失败。預先 `4 EXE` 再單獨 ŷ 的隔離公式測試才會通過。

官方新生兒 Log 例題在測試先讀 a／b／r 後，輸入 `350` 再直接選 ŷ：預期 **10000.56129**，實際 **−1480528.14934633**。這個實際值取决于前一次 r 作為 Ans，不是新擬合係數錯誤。

**精確位置：** `calculator.ts:1246–1275`；`calculator.ts:1848` 統計命令一律建立無參數 func；`parser.ts:96–139` 隱乘及 `parser.ts:316–318` 統計全部無參數；`evaluator.ts:493–494,595–632` 直接取預算統計值。

**最小修正：** 把 x̂／x̂1／x̂2／ŷ 當成帶左操作數的統計預測命令，而不是零參數常數。AST 保留緊接命令前的表達式，eval 時依當前 fit 計算，不以整份預算 StatsValues 中的舊 Ans 取代。普通 Σx／x̄ 仍可保留零參數 token；加入前綴算式、括號及連續預測的回歸測試，避免修正只涵蓋單一數字。

### STAT-05 — high：REG TYPE 切換無條件抹掉所有資料

**來源：** fx-3650P II E-32 TYPE 說明、E-39–E-40 官方例題在輸入一次後直接 Lin→Log 重新分析同一批資料。

**重現：** 輸入官方 11 列 newborn 資料；開 S-VAR，透過目前存在但非手冊位置的 TYPE action 進入類型選單，選 Log。公開 API：`press('shift'); press('2'); selectMenu(TYPE index); selectMenu(reg:LOG index)`。

**預期：** 同一 REG 模式切換 fit，保留 11 列，重新計算係數，手冊切換後顯示 x1=20。

**實際：** `statsData.length` 從 11 變 0，無需確認。因而無法照官方例題完成；測試為數值驗證只能另建新 REG LOG 重新輸入整批資料。

**精確位置：** `calculator.ts:1704–1710`，尤其 1707 無條件 `statsData=[]`。

**最小修正：** 進入不同計算模式時由 `setMode()` 處理清空；REG 的 TYPE action 只更新 `regType`、游標與重算結果，不刪資料。返回同 REG 選類型也不能混同真正模式變更。修正後加官方 Lin→Log 同批資料的端到端測試。

### STAT-06 — high：CLR 統計清除鍵、選項編號與 EXE 確認／AC 取消錯誤

**來源：** fx-3650P II E-31，頁面已核實 `SHIFT 9(CLR) 1(Stat) EXE`，EXE 前可以 AC 取消。

**重現一：** SD 三列資料，`SHIFT 9 1 EXE`。應清空樣本；實際仍三列，因 9 沒有 CLR shiftAction，後續 1 只是普通輸入。

**重現二：** 用應用程式另設的 `SHIFT DEL` 開 CLR，再按 `2:Stat`，**尚未 EXE**，實際已從三列清成零。隨後 AC 也不能取消／恢复。預期清除要在确认 EXE 後才發生。

**精確位置：** `keypad.ts:65–66`（9 無 CLR、DEL 帶 CLR）；`calculator.ts:561–571`（1Memory、2Stat、3All，而統計模式手冊为 1Stat）；`calculator.ts:1808–1819`（選項立即執行清除）。

**最小修正：** 原生 SHIFT9 加 CLR；SD／REG 顯示手冊支持的 1:Stat。選 1 後進入待確認狀態，EXE 才清除，AC 無修改退出。資料清除不能順便改 Ans／變數，除非所選原生 CLR 操作明文要求。保留額外 SHIFT DEL 快捷鍵與否屬產品選擇，但不能取代原生入口或取消確認語意。

### STAT-07 — medium：DT 未更新 Ans

**來源：** fx-3650P II E-14「input statistical data in SD or REG」會取代 Ans，錯誤則不得改 Ans。

**重現：** 新 SD，`123 EXE`，再 `7 M+(DT)`，讀 Ans。

**預期：** SD 單值 DT 更新 Ans 為該輸入值 7；至少不能保留先前無關 123。

**實際：** Ans 仍 **123**。這亦加劇 STAT-04 的舊 Ans 預測錯誤。

**精確位置：** `calculator.ts:1059–1091` 只 push、清輸入、顯示 Line=，從未更新 `state.ans`。

**最小修正：** 成功 SD DT 後更新 Ans；失敗 DT 保留 Ans。REG 多值輸入哪一個值寫入 Ans，現有查閱頁只說「會更新」，未精確指定，應核實官方完整操作／實機後再指定，不凭相關型號猜測。這份測試只對無歧義的 SD 單值作確定性斷言。

### STAT-08 — high：不足／退化資料以 0 成功；無效域以 NaN 成功並污染 Ans

**來源：** fx-3650P II E-31／E-34 樣本標準差分母 n−1、E-36–E-39 各回歸公式，E-56 非法運算／除零應 Math ERROR，E-14 錯誤不能更新 Ans。

**重現：** 透過現存 statistic action 選要計算的量，避免 STAT-02 遮蔽。

| 資料／請求 | 預期 | 實際 |
|---|---|---|
| SD `5 DT`，sx | n=1，n−1=0 → Math ERROR | 成功結果 0、error=null |
| Lin `(2,3),(2,4)`，b | x 方差為零，係數不可識別 → Math ERROR | b=0、error=null |
| Lin `(1,3),(2,3)`，r | y 方差為零，r 分母零 → Math ERROR | r=0、error=null |
| Quad 僅 `(1,2),(2,3)`，a | 三係數系統退化 → Math ERROR | a=b=c=0、error=null |
| Log `(-1,3),(2,4)`，a | ln(x) 域非法 → Math ERROR，不改先前 Ans=123 | result=NaN、Ans=NaN、error=null |
| Exp `(1,-3),(2,4)`，a | ln(y) 域非法 | result=NaN、Ans=NaN、error=null |
| Pwr `(-1,3),(2,4)`，b | ln(x) 域非法 | result=NaN、Ans=NaN、error=null |
| Inv `(0,3),(2,4)`，b | 1/x 除零 | result=NaN、Ans=NaN、error=null |
| 有效 Exp fit，預先 `-1 EXE`，再 x̂ | y<0 域非法，保留 Ans=−1 | result=NaN、Ans=NaN、error=null |

非有限值確實被 formatter 顯示成 **「Math ERROR」**，但這只是 `resultText.main` 字串：運算被記成成功、`justEvaluated=true`、Ans 已被污染。不能只截取畫面上有 Math ERROR 就當成錯誤語意通過。

**精確位置：**

- `calculator.ts:1128–1144`：n≤1 的 sx 改成 0。
- `calculator.ts:1180–1185`：sxx=0 的 b、sxx／syy=0 的 r 改成 0。
- `calculator.ts:1203–1213`：二次行列式零時全部係數 0。
- `calculator.ts:1214–1238,1258–1269`：轉換及預測域未完整檢驗。
- `evaluator.ts:629–632`：只拒絕 undefined，不拒絕 NaN／Infinity。
- `calculator.ts:929–951,973–981`：未先驗證非有限結果，就更新 Ans／結果／歷史。
- `/home/ubuntu/dualcalc/client/src/engine/numeric.ts:116–120`：非有限值只轉成錯誤顯示字串。

**最小修正：** 按「被請求的統計命令」檢查 n、n−1、各分母、對數／倒數／平方根域及 `isFinite()`，真正拋 `CalcError('Math ERROR')`；只有成功且有限的結果才提交 Ans／歷史。不要在任何 `computeStats()` 都無條件丟整批資料例外：例如單列資料仍應可讀 n、Σx、平均和母體 σx，即使 sx／fit 不可算；無效 fit 也不應破壞合法原始 S-SUM。

### STAT-09 — medium：DT 分隔符忽略括號層級，額外欄位無聲丟失

**來源：** fx-3650P II E-32–E-33 的 paired sample 輸入；E-51 DT 指定 x、y、Freq 都是 expression；E-17 科學函數 argument 可為表達式，Pol 在統計模式可使用。額外欄位的 Syntax ERROR 為依官方語法的推導，未取得實機對各 malformed input 的精確錯誤時機。

**重現一：** REG 輸入 `Pol(3,4),7 DT`。x expression 應得 5、y=7，存一列。實際 `Syntax ERROR`，一列都沒有。作對照，SD `Pol(3,4) DT` 可正常存 x=5。

**根因：** x/y 分隔直接找第一個 comma，錯把 Pol 内部參數逗號當成資料分隔符。

**重現二：** SD `2;3;4 DT`。官方語法只有 x 與一個可選 Freq，不應無声接受第三欄；實際存 `{x:2,freq:3}`、error=null，4 被忽略。測試對此使用「拒絕且 Syntax ERROR」作語法推導斷言；實機是否在按 DT 時顯示此確切名稱仍待核。

**精確位置：** `calculator.ts:1050–1056`、`calculator.ts:1061–1082`，尤其第一個 comma 搜尋 1063、只讀 parts[0]/parts[1]。

**最小修正：** 共用一個追踪括號／函數深度的 top-level 分隔器，只以深度零的 comma／semicolon 分 x/y/Freq；檢查欄位數和空欄位，確保每一段 expression 被完全消耗。不應解析一段前綴就把剩餘資料靜默捨去。

### STAT-10 — medium：離開統計模式未立即清空樣本

**來源：** fx-3650P II E-29「whenever you change to another calculation mode」。

**重現：** SD 三列，`MODE 1` 切 COMP，檢查公開 `state.statsData`。

**預期：** 切換時立即清空。

**實際：** COMP 中仍有三列；回到 SD 才清空。目前 UI 在 COMP 不准開 S-SUM，因此一般純按鍵用戶會在回到 SD 時看到已清除，影響低於 TYPE 毁資料；但 internal context 仍由這份資料建立，不能稱清除時機正確。

**精確位置：** `calculator.ts:1320–1333` 只在「目的模式為 SD／REG」時清除；`calculator.ts:882–890` 每次 evaluation 仍建立 statistics context。

**最小修正：** 真正更換 calculation mode 時，若上一模式為 SD／REG，立即清空；進 SD／REG 的現有清空亦可保留。不要把同一 REG 的 TYPE 切換當成 calculation mode 切換。PROG 是應用程式另設的導航／模式，進入／返回程式時如何清樣本須與程式模式審核協調，不凭此報告一律擴大清空規則。

## 頻率與其他實質不確定性

1. **exact-model fx-50FH II 完整手冊缺口。** 兩個 app 模式使用相同統計引擎，測試觀察相同，但 fx-50FH II 的每個键序／錯誤時間／內存邊界仍不能叫作實機證實。需要精確型號官方手冊或可重複的實體設備記錄。
2. **Freq 的可接受值範圍。** 調查頁面有 FreqOn／Off、預設頻率 1、容量與 weighted formulas，沒有完整列出零、負、小數、超大頻率的接受範圍或錯誤時機。本測試記錄 SD `1;-2 DT` 竟存負頻率、可算平均 1；這是一個應補防護／核實的風險，不假定「一定只能正整數」或冒稱已證實 DT 時應 Math ERROR。零頻率對 min/max 是否參與也未有足夠精確型號證據。
3. **REG DT 的 Ans 寫入對象。** 官方說會更新，但閱讀到的條文沒有指定 x、y 或 Freq；本報告只確定 SD 單值更新缺陷，不擅自規定 REG 多值結果。
4. **不良 DT 語法的 exact error timing。** 第三欄被無聲丟弃是已執行重現；Syntax ERROR 的具體按键时機是語法推導，非實體設備測量。
5. **數值精度不是全面通過。** 浮點參考係數比對用相對容差 1e−9；數學單元 fixtures 是已知曲線的測試案例，不是冒充真實觀測資料。尚未涵蓋極大 offset、接近退化行列式、超大 n 的全部精度／range 邊界；不應由正常案例通過推成 Casio 15 位內部舍入完全相同。
6. **這不是全程式庫審核。** 沒有宣告 `programs.json` 全部程式正確，也沒有驗證 Vercel 线上 bundle 与此 HEAD 完全一致。程式內 DT／FreqOn／FreqOff／ClrStat 的完整執行語法由程式主題審核另行判定，不能因本報告 SD／REG 有七種係數公式，就推論程式環境都可用。

## 建議修正次序與驗收

先修正原生 CLR 確認、CL 誤改 M 和 TYPE 資料丟失，避免破壞資料／記憶。然後補完整統計 review/edit/delete 狀態與 S-VAR 子選單，補 c／x̂2／MINMAX。再修預測 AST 的帶參數語意及 invalid-domain 真正錯誤提交，最後修 DT top-level grammar、成功 DT 的 Ans、模式清空時機。全部可在現有引擎／按鍵定義增補，不須變更照片。

修正後應重跑本檔，使官方 SD 資料與 E-39–E-40 Lin→Log→350 ŷ 的**逐鍵端到端測試**通過；再由主代理檢查 GitHub 提交、Vercel 部署和线上實測。關於 exact-model fx-50FH II 的來源缺口，應明確保留，不以相關 guide 或 CalcX 的行為作最終 parity 證書。

## 官方來源

- [Casio fx-3650P II English User's Guide](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf)，本地 `/home/ubuntu/DualCalc-audit-20261207/sources/fx-3650PII_EN.pdf`；印刷 E-14、E-29–E-40、E-51、E-56–E-57。
- [Casio fx-50F PLUS English User's Guide（相關型號，非 fx-50FH II）](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-50F_PLUS_EN.pdf)，本地 `/home/ubuntu/DualCalc-audit-20261207/sources/fx-50F_PLUS_EN.pdf`。
- 來源核實與型號限制：`/home/ubuntu/DualCalc-audit-20261207/manual-sources.md`。

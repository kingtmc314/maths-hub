# COMP 運算與記憶：唯讀審核報告

**範圍：** `/home/ubuntu/dualcalc`，HEAD `83946aa`；僅 COMP parser/evaluator/numeric/calculator 與必要的 tokenizer/keypad 關聯。不審核其他程式庫項目。**結論：differences-found，不能宣稱與實機完全一致。**

本次以現有 TypeScript 引擎及 `Calculator.press()` 按鍵 API 實際執行，不是只讀程式推斷。未修改應用來源、共用設定、Git、其他審核者的檔案或機身照片；審核前後 `git status --short` 均無輸出，HEAD 保持 `83946aa`。未登入或更動 GitHub/Vercel，亦未把本地測試結果冒稱為 Vercel 或實體計算機驗證。

## 1. 證據等級與重現

**官方手冊支持：** [Casio fx-3650P II User’s Guide](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf)，本地 PDF `/home/ubuntu/DualCalc-audit-20261207/sources/fx-3650PII_EN.pdf`。下文頁碼均為印刷 E-頁碼，不是 PDF 實體頁序。本次另外視覺檢查 E-12–E-19、E-53–E-56 的按鍵、公式及範圍符號，避免文字抽取把 ≤/≥ 或分數排版解錯。

**fx-50FH II 限制：** exact-model 完整官方手冊未取得。官方 fx-50F PLUS E-71–E-72 僅是不同型號的比較資料，**不能證明 fx-50FH II 的優先次序或其他詳細語意**。fx-50FH II 測試使用相同輸入錄下目前應用行為；JSON 的 `authoritativeForModel` 一律為 false。算術符號遺失、錯誤數值污染記憶等仍是共用引擎問題，但其精確實機流程不能因此宣布已驗證。

**沒有實體硬體。**「預期」為手冊直接例題或依手冊規則推導，並非現場按實機所得。兩項只有數學/顯示假設的觀察另列第 5 節，不算正式手冊確認差異。

### 可執行測試與紀錄

- [測試程式](/home/ubuntu/DualCalc-audit-20261207/tests/comp.ts)：使用絕對 import，僅輸出自己的 JSON。
- [完整結果](/home/ubuntu/DualCalc-audit-20261207/tests/comp.results.json)：每項包含 model、證據級別、expected、pass、實際 Scalar/Ans/M/variables/模式/角度/顯示/算式/歷史數。
- [執行日誌](/home/ubuntu/DualCalc-audit-20261207/tests/comp.run.log)。

```bash
cd /home/ubuntu/dualcalc
./node_modules/.bin/tsx --tsconfig /home/ubuntu/dualcalc/tsconfig.json \
  /home/ubuntu/DualCalc-audit-20261207/tests/comp.ts
```

最終共 **157 項檢查，69 通過、88 不符合該測試預期**。其中：

| 證據分類 | 通過 | 差異 | 合計 |
|---|---:|---:|---:|
| fx-3650P II：官方手冊支持 | 35 | 45 | 80 |
| fx-3650P II：數學/顯示假設，未作硬體結論 | 0 | 2 | 2 |
| fx-50FH II：共用實作觀察，非 exact-model 驗證 | 34 | 41 | 75 |

測試 exit 0 **只代表完成紀錄**，不是全部 assertion 通過；應讀 JSON 中的 pass/summary。多項失敗可來自同一根因，不能把 45 項說成 45 個獨立缺陷。

## 2. 正式差異與最小修正

下列 C01–C15 都有 fx-3650P II 官方手冊支持的期望，或直接適用於該算式的官方規則。除明示特定型號項目外，測試也錄下 fx-50FH II 共用實作的同類行為；不把此擴張為該型號實機規格。

### C01 — high：STO/RCL 不接受手冊按鍵，STO 也不計算待輸入算式

**依據：** E-14、E-16。`3 + 5 SHIFT RCL(STO) (−)(A)` 應立即 A=8、Ans=8；STO/RCL 的目標鍵不需要 ALPHA。

**重現/實際：** `sto-official-keys` 使用 `['3','add','5','shift','rcl','neg']`，結果 A=0、Ans=0，算式變成 `3+5-`。`rcl-official-keys` 先在測試記憶設 A=8，再 `RCL (−)`，只輸入 `-`，不顯示 8。加 ALPHA 並非足夠的 workaround：先 `42 EXE AC`，再輸入 `3+5 SHIFT RCL ALPHA (−)`，`sto-alpha-workaround-stale-value` 實際存 A=42，不是 8。

**位置：** `client/src/engine/calculator.ts:303–328,395–416,537–544`；`client/src/data/keypad.ts:49–61`。

**最小修正：** 在一般 main/shift action 解析前處理 pending STO/RCL，按 keyId 對應其變數目標，不要求 ALPHA；STO 對未執行的 tokens 先求值，成功才同步 result/Ans/指定變數，錯誤不得提交。RCL 應立即顯示並更新 Ans。

### C02 — high：M+ 重算已顯示結果，且 M 有兩份不同步的儲存

**依據：** E-15–E-16。結果畫面按 M+ 應加入畫面上的結果；`0 STO M` 應真正清除獨立記憶。

**重現/實際：** `1+1 EXE +2 EXE M+` 在 M+ 前結果是 4，實際加入 **6**：重算 `Ans+2` 時 Ans 已是 4。`m-sto-single-source`：`10 EXE STO M`（加 ALPHA 以繞過 C01）後 `AC 2 M+`，應 M=12，實際 M=2。`m-clear-via-sto`：`5 M+` 後 `0 EXE STO M`，variables.M=0，但 state.memory 仍是 5。

**位置：** `calculator.ts:99–102,395–409,1024–1047`。

**最小修正：** `justEvaluated` 時 memoryAdd 使用當前 result，不再 evaluate 舊 tokens；只保留一個 M 的 canonical store，或每個 STO/RCL/clear/M+/M− 入口都原子同步。加減須使用相同的 15 位精度與範圍檢查，失敗不提交。`105÷3 M+` 與 `3×2 M−` 的手冊基本例題目前通過，但不涵蓋以上狀態問題。

### C03 — high：COMP 負底數冪次偷偷產生複數，且 0^0 被接受

**依據：** E-55：x=0 的 `x^y` 要求 y>0；x<0 支援整數與奇數分母有理冪。根指數允許 `(2n+1)/m`。

**重現/實際：** `(-8)^(1┘3)` 應實數 −2，Scalar 實際 `1+(1.73205080756887)i`，COMP 顯示只露出 **1**；`(-8)^(2┘3)` 應實數 4，實際複數 `-2+(3.46410161513776)i`，畫面只顯示 −2。`(-2)^0.5` 應 Math ERROR，卻產生複數並更新 Ans；`0^0` 應 Math ERROR，實際 1。按鍵 `1.5 SHIFT pow ( (−)8 ) EXE`，手冊根指數規則允許且預期 4，實際 Math ERROR。整數奇根 `3 SHIFT pow ( (−)8 ) EXE` 則通過，為 −2。

**位置：** `engine/complex.ts:59–84`、`evaluator.ts:171–184,324–338`、`calculator.ts:168–181,931–950`。

**最小修正：** real power 必須帶入 COMP mode/域規則；不得走複數 principal branch。拒絕 0^0/0 的負冪；保留分數 AST 的精確分子分母資訊，以奇數分母判斷可接受負底數，不可僅靠浮點逼近猜測任意有理數。根函數同樣採手冊允許的有理指數域。即使未完成全部合法有理冪支援，也先阻止 COMP 靜默返回複數。

### C04 — high：數值範圍僅在格式化部分處理，超界結果會污染 Ans/歷史

**依據：** E-54–E-56：範圍 ±1×10^-99 至 ±9.999999999×10^99 或 0；非法輸入、中間值或最終結果均需 Math ERROR；E-14 指錯誤不得改 Ans，E-56 指錯誤算式不入歷史。

**重現/實際：** 先 `7 EXE`，再 `1e99×10`，畫面 main 為 `Math ERROR`，但 **state.error=null、Ans=1e100、歷史數=2、justEvaluated=true**。`(1e99×10)÷10` 隱藏中間超界，實際返回 1e99，不報錯。`1e100`、`70!`、`sinh(231)` 同樣把非法值存入 Ans。`sin(9000000001)` 超過 DEG 上限仍返回約 0.0174524072495927。

**位置：** `numeric.ts:44–48,116–120,141–158,165–170,335–341`；`evaluator.ts:78–126,236–249,264–280`；`complex.ts:5–40,59–84`；`calculator.ts:928–985`。

**最小修正：** 在 literal/每個運算結果與函數輸入域邊界執行模型 numeric profile 的驗證，拋 CalcError，而非 formatReal 回傳錯誤文字。evaluate 應先完全驗證，後提交 result/Ans/history。不能只檢查最終值，否則仍漏中間溢位。低於最小非零值時的具體 underflow（歸零/錯誤）另需 exact evidence，不在本報告硬猜。

### C05 — high：雙參數 log 的底數與真數顛倒

**依據：** E-18–E-19，`log({m},{n})` 為 log_m(n)，官方例題 log_2(16)=4。

**重現/實際：** `log(2,16)` 實際為 **0.25**，應 4。單參數 log 的正常計算不代表雙參數正確。

**位置：** `evaluator.ts:290–298`。

**最小修正：** 兩參數分支 args[0] 作底數（>0 且 ≠1），args[1] 作真數（>0），回傳 ln(真數)/ln(底數)。保留單參數常用對數行為。

### C06 — high：Rnd 忽略 FIX/SCI，且單獨函數無法套用 Ans

**依據：** E-15：只輸入一個括號函數再 EXE，Ans 自動作引數；E-24：Rnd 依 FIX/SCI 設定實際改變內部值，FIX3 官方流程最終為 399.994。

**重現/實際：** FIX3 `Rnd(200÷7)×14` 實際 Scalar **399.99999998**、畫面 400，應 399.994。SCI3 `Rnd(200÷7)` 應 28.6，實際 28.57142857。手冊按鍵 `200÷7 EXE SHIFT 0(Rnd) EXE ×14 EXE` 直接在 `Rnd()` 報 Syntax ERROR。`9 EXE √ EXE` 也在 `√()` 報 Syntax ERROR，而非 3。

**位置：** `evaluator.ts:373–375`、`numeric.ts:330–332`、`types.ts:156–174`、`calculator.ts:690–709,916–926`、`parser.ts:285–307`。

**最小修正：** EvalContext 帶當前 display/digits；Rnd(FIX) 用指定小數位，Rnd(SCI) 用指定有效位（0=10），NORM 為十位 mantissa。EXE 前針對「只按了一個括號函數」的 documented workflow 插入 Ans，引數明確輸入空括號的 Syntax ERROR 不應被全面取消。與 C09 顯示錯誤須分別修復，不能只改畫面。

### C07 — high：負真分數顯示遺失負號

**依據：** E-11 分數表示與負數算術的符號保存。

**重現/實際：** `-1┘2 EXE` Scalar/Ans 為 −0.5，但 resultText.main 是 **`1┘2`**（正數）。

**位置：** `numeric.ts:274–281,285–298`，尤其 whole=0 分支 292–293。

**最小修正：** ab/c 且 whole=0 時，依 numerator 的符號在 properNumerator 前加負號；不得用已取絕對值的 properNumerator 推斷符號。混分數與 improper 格式都要加正負測試。

### C08 — medium：分數輸出規則與轉換按鍵不符

**依據：** E-11：fraction+decimal 或非整數 fraction 元件輸出 decimal；輸出 fraction 元件含分隔符總長 >10 轉 decimal；a b/c 切 decimal/fraction，SHIFT a b/c 切 mixed/improper。

**重現/實際：** `1┘2+0.25` 應 decimal 0.75，實際 `3┘4`；`0.5┘2` 應 decimal 0.25，實際 `1┘4`；兩個各自合法長度的分數 `501┘997+502┘991`，既約結果 996985/988027 的混分數表示共有13個元素，仍顯示 `1┘8958┘988027`，未依 >10 規則轉 decimal。`0.5 EXE a b/c` 與 `1┘2 EXE a b/c` 都清空結果並輸入孤立 `┘`，不是即時轉換；`1┘1┘2 EXE SHIFT a b/c` 變 1.5，不是 `3┘2`。

**位置：** `calculator.ts:592–608,690–723,935–941`、`numeric.ts:127–131,248–298`、`keypad.ts:42`。

**最小修正：** 分開「fraction 格式偏好」與「此次結果是 fraction/decimal」；保留輸入是否有 decimal/noninteger elements 的資訊。formatFraction 後檢查官方10位元素上限。結果狀態下攔截 a b/c 與 SHIFT a b/c，分別即時轉換；輸入狀態才插入 fraction separator，不能改寫全域偏好來冒充轉換。

### C09 — medium：FIX 去尾零，SCI 把有效位當小數位且 0 不代表10位

**依據：** E-6；E-24 FIX3 的 400.000；SCI5 `1÷7 = 1.4286×10^-1`；SCI0 指10個有效位。

**重現/實際：** FIX3 `200÷7×14` 顯示 400，不是 `400.000`；0 顯示 0，不是 `0.000`。SCI5 `1÷7` 顯示 `1.42857×10^-1`（六個有效位）；SCI0 顯示 `1×10^-1`（一位）。SCI3 `9.999` 不做所需進位，仍 `9.999×10^0`，應 `1.00×10^1`。

**位置：** `numeric.ts:116–120,141–157`，設定值傳遞 `calculator.ts:1776–1779`。

**最小修正：** FIX 保留所設定小數尾零，包括零值；SCI digit=0 映射10，其餘為有效位數，再以 n−1 個小數位格式化 mantissa，保留所需零，進位至10時重新正規化 exponent。避免顯示模式前的零值 early return。

### C10 — high：DMS 轉換變成重新輸入；DRG 把來源單位誤當全域角度設定

**依據：** E-13：結果畫面 DMS 鍵即時切 decimal/sexagesimal；E-18：DEG 下 `(π÷2) DRG Rad EXE` 應 90，DRG 標記輸入來源單位。

**重現/實際：** `2.255 EXE DMS` 或 `2°15°18° EXE DMS` 都清空 resultText 並輸入 `Ans°`；不是即時顯示 `2°15°18`/2.255。`(π÷2) SHIFT Ans(DRG) 2(Rad) EXE` 實際 **1.570796327** 且全域 angle 變 **RAD**，應 90 且維持 DEG。DMS 加法官方例題 `2°20°30°+0°39°30°` 返回 `3°0°0`，目前通過。

**位置：** `calculator.ts:631–640,690–709,943–949,1857–1875`、`keypad.ts:50,84`、`numeric.ts:301–328`。

**最小修正：** DMS 結果轉換只重格式化當前 Scalar，不當作新運算輸入。DRG 選項在算式插入「此值以 Deg/Rad/Gra 輸入」的來源標記，求值轉成當前 setup；不覆写 setup angle 或先換算舊 result。DMS 顯示範圍及秒四捨五入進位另需補充邊界測試。

### C11 — high：SHIFT hyp 的反雙曲流程失效

**依據：** E-18：hyp 後按 sin/cos/tan 為雙曲函數；SHIFT hyp 後按三鍵為反雙曲函數。

**重現/實際：** `SHIFT hyp sin 1 ) EXE` 應 asinh(1)≈0.881373587019543，實際是 **sin(1 DEG)**≈0.0174524064372835。直接輸入 `asinh(1)` 的 evaluator 數值測試通過，問題是按鍵流程沒有送到該函數。

**位置：** `keypad.ts:51`、`calculator.ts:321–332,438–445,534–536`。

**最小修正：** hyp 添加 shiftAction 和正/反雙曲 pending 狀態；後續三角鍵對應 sinh/cosh/tanh 或 asinh/acosh/atanh。避免 SHIFT hyp 無 action 時直接返回。

### C12 — high：fx-3650P II 的 nCr/nPr 與省略乘法優先次序仍有錯

**依據：** E-53：省略乘號 priority6，高於 nPr/nCr priority7，再高於一般乘除 priority8。

**重現/實際：** `10 nCr 2(2+1)` 應 `10 nCr (2×3)=10 nCr6=210`，實際 **135**，因先算 10 nCr2=45，再乘3。手冊基本例題 `1÷2π` 與 `1÷2×π` 的**數值**均通過，不能據此認定整個優先次序表正確。

**位置：** `parser.ts:96–134,175–181`，model selection `calculator.ts:912–914`。

**最小修正：** fx-3650P II 分離 parsePermutation（低於 parseImplicit，高於 parseMul）；nPr/nCr 左右操作數都先完成 omitted multiplication，同級按手冊左到右。不得把 nPr/nCr 放在 parseImplicit 的同一迴圈。

**型號聲稱限制：** `parser.ts:5–8` 宣稱 fx-50FH II 省略乘法等同一般 ×。目前 exact-model 手冊未取得，該註解沒有充分官方支持。可確認的是 fx-3650P II 與 **fx-50F PLUS** 的官方手冊不同，不能換掉型號名稱。fx-50FH II `1÷2π` 現為 π/2 只是實作觀察。

### C13 — medium：內部 π/e 常數不同於手冊值，e 的實體按鍵入口也不對

**依據：** E-17 列出 π=3.14159265358980、e=2.71828182845904；e 以 ALPHA ln 輸入。

**重現/實際：** `π−3.14159265358980` 應 0，實際 −7×10^-15；`e−2.71828182845904` 實際 +5×10^-15。直接對 π/e 使用 JavaScript Math.PI/Math.E，沒有套用手冊定值。fx-3650P II `ALPHA ln EXE` 應在 COMP 輸入 e，實際進入 **BASE/OCT** 且不輸入 e。

**位置：** `evaluator.ts:31,90–92`、`numeric.ts:318–327`、`keypad.ts:47`、`calculator.ts:457–471`。

**最小修正：** exact fx-3650P II numeric profile 使用手冊 decimal 字串，並明確區分數學函數工作精度與記憶定值。按鍵 action 依模型及當前模式提供 e/BASE shortcut。fx-50FH II 定值需 exact source，不可直接照抄上述 profile。

### C14 — medium：fx-3650P II 暴露手冊不存在的 E/F 變數

**依據：** E-16：普通變數只有 A/B/C/D/X/Y，獨立記憶 M 另列。不能套用其他型號的九記憶規則。

**重現/實際：** fx-3650P II 的 `ALPHA cos`/`ALPHA tan` 分別輸入變數 **E/F**；初始化 registry 也提供 E/F，parser/evaluator 允許使用。測試 `unsupported-variable-E/F` 均失敗。

**位置：** `calculator.ts:128–138`、`keypad.ts:53–54`、`tokenizer.ts:288–295`、`evaluator.ts:82–88`。

**最小修正：** 引入 exact-model variable profile，對按鍵/普通算式/記憶存取一致限制。fx-50FH II 變數數目在已取得官方產品頁內有七/九不一致，該型號不能在本審核自行定案；機身照片不得改動。

### C15 — medium：文字輸入的 x√ 把右括號引數吃成單參數函數

**依據：** E-19/E-55 的二元 power-root 語法；數學 3√(−8)=−2。

**重現/實際：** `Calculator.setExpression('3x√(-8)'); evaluate()` 報 Syntax ERROR；相同表示式透過按鍵 `3 SHIFT pow ( (−)8 ) EXE` 卻成功 −2。這是**應用文字 API 與按鍵入口不一致**，不聲稱實機可輸入 JavaScript 字串。

**位置：** `tokenizer.ts:28,157–167`、`parser.ts:166–170,283–321`。

**最小修正：** tokenizer 對 infix root 特例保留其後的 `(` 為右 operand 的 grouping，而不是 root token 的單參數 paren 標記；或在 parser 明確把 infix-root 左 operand 注入完整二元 AST。保留正常 `3 x√ 8` 與負值括號測試。

## 3. 已通過的重要控制組

官方 fx-3650P II 測試通過：E-7 基本優先次序例題、兩個普通/混分數加法例題、E-12 全部八種百分比流程（含 Ans 減20%）、DMS 加法例題、Ans 自動除法接續、M+/M− 基本例題、DEG sin/asin、RAD cos、GRA atan、直接 sinh/asinh、負號低於平方、括號負数平方、負整數指數、按鍵整數奇根、除零/負平方根/asin/acosh/atanh 域錯誤/tan90 保留 Ans 與歷史、NORM1/NORM2 小數閾值例題、3650 省略乘號與明示乘號數值例題。

這些通過僅證明列出的案例，**不代表所有三角/雙曲值、全域精度、全部 parser grammar 或所有程式正確**。例如直接 asinh 通過而 SHIFT hyp 流程仍錯；常見 M+ 通過而 Ans 接續後會重算。

## 4. 建議修復次序與回歸門檻

先修 C04 的錯誤/範圍提交規則、C03 COMP 禁止靜默複數與合法有理負冪、C01/C02 記憶，再修 C05/C06/C12 真正改變數值的語意。其後修分數負號、SCI/FIX、DMS/DRG、反雙曲與模型按鍵/變數 profile。所有修改均由主代理在其授權範圍執行，本審核不實作。

每次修復重跑上述獨立測試；將記錄器的 expected assertion 轉成 CI gate 時，應只啟用有相應模型官方證據的 fixtures，不把 fx-50FH II 觀察或第 5 節假設自動當成硬體標準。最終 GitHub 與 Vercel 上同一 commit 的發佈檢查由主代理負責；本報告不能替代部署驗證。

## 5. 重大未確定事項與額外觀察

1. **fx-50FH II exact-model guide/硬體未有。** 尤其省略乘法優先次序、內部常數、變數 profile、全部鍵序與邊界均不可用 PLUS 手冊默默代替。`parser.ts:5–8` 的確定型號聲稱應暫改成有來源限制的說明。
2. **EXP 與 postfix 的內部不一致（測試為數學假設）。** `2 EXP 3 x² EXE` 當前 parser 返回 **2×10^9**；按數學科學記號應 `(2×10^3)^2=4×10^6`。`parser.ts:153–160` 的 EXP 右端用了 parseUnary，吃進 x²。可考慮只讀取 EXP 的有號整數指數，再讓 postfix 作用於完整 scientific literal，但沒有本次 exact handbook EXP+x² 鍵序例題或實機，因此不把它算成正式手冊驗證缺陷。測試 id：`exp-key-square`。
3. **NORM 十位顯示裁切待確認。** `0.1234567899` 在 Scalar/Ans 保存完整值，但 main 截成 `0.123456789`；`numeric.ts:173–180` 使用 slice(0,11)。官方 E-54 的 1÷2π 例子本身僅列九位小數，故不能只憑「十位」字樣宣稱 LCD 是否計入前置0已確認。已將 `norm-preserve-tenth-digit` 標為假設，不納入正式差異。需要 exact LCD/實機對照後決定是裁切、四捨五入還是需顯示額外位。
4. **精度界限不是每個值絕對逐位相同。** 手冊只承諾一般單次 ±1 第10位、15位內部，連續計算誤差累積。本次沒有硬體逐位浮點指紋，不聲稱 JavaScript Math 函數已完全等效或必然全部錯誤；固定 π/e 是另一個有直接手冊定值的已確認差異。
5. **未完成的邊界：** underflow 歸零規則、最大 exponent 附近四捨五入、全部三角/双曲輸入域與奇點、DMS 秒進位/負值/上限、輸入99-byte與 stack 的完整容量/錯誤游標規則、所有可接受 fraction 元件 grammar、Ans/RCL/AC/ON 的全部狀態組合均仍需追加驗證。程序容量與 per-token bytes 不屬本次 COMP 審核，不推測其規則。
6. **無 CalcX oracle、無實體機、無 browser/Vercel 驗證。** 本地 actual 全部來自目前 HEAD 的引擎/按鍵 API；官方指南是預期來源。已讀 WebDev 相關安全指引，未呼叫親代理專用 WebDev MCP。

## 6. 檔案明細

- 報告：`/home/ubuntu/DualCalc-audit-20261207/items/comp.md`
- 測試：`/home/ubuntu/DualCalc-audit-20261207/tests/comp.ts`
- 結果：`/home/ubuntu/DualCalc-audit-20261207/tests/comp.results.json`
- 日誌：`/home/ubuntu/DualCalc-audit-20261207/tests/comp.run.log`

報告提出最小修正方向但未修改應用，也未變更任何機身圖像。

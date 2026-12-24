# CMPLX 複數模式稽核

**結果：發現差異（differences-found）。** 稽核對象僅為 CMPLX 功能，版本 `/home/ubuntu/dualcalc`、HEAD `83946aa`。本次没有修改應用程式、共用設定、Git、其他稽核檔案或機身照片；僅建立本報告、本項測試及其輸出紀錄。以下是**官方手冊支持的規格與實際執行軟件所得結果**，不是實機驗證。

## 證據範圍與測試方法

主要標準是官方 [fx-3650P II 英文手冊](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf)，本地 `/home/ubuntu/DualCalc-audit-20261207/sources/fx-3650PII_EN.pdf`。頁碼以手冊印刷 **E-n** 為準：E-14–E-15（Ans）、E-17–E-20（函數／模式限制）、E-24（工程顯示）、E-25–E-28（複數輸入、結果及格式）、E-55（函數範圍）、E-52（程式不支援結果 Re⇔Im 操作）。本次另用 PDF 圖像核對 E-19、E-20、E-28、E-55，沒有依賴錯碼的文字抽取來辨識按鍵或不等號。

官方 [fx-50F PLUS 英文手冊](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-50F_PLUS_EN.pdf) E-27–E-30、E-34–E-37 是**不同型號的比較資料**。精確 fx-50FH II 正式完整手冊尚未取得；不得把 PLUS 的細節宣稱為 fx-50FH II 官方規格。本報告對 fx-3650P II 可標記「手冊支持」；對 fx-50FH II 僅確認同一程式在該模型設定下的實際行為，精確機型符合性仍待查證。

測試檔：[complex.ts](/home/ubuntu/DualCalc-audit-20261207/tests/complex.ts)。完整逐項 JSON 輸出：[complex.log](/home/ubuntu/DualCalc-audit-20261207/tests/complex.log)。測試以絕對 imports 呼叫正式 `tokenize → parseExpression → evaluate`、`Calculator.press`、`Calculator.setMode`、`runProgram`；LCD 部分執行正式 `CalculatorScreen` 所引用、不含 hooks 的 `ScreenContent`，取得傳給 `LcdCanvas` 的 view，未模擬 canvas 像素或實體 LCD。Node 環境沒有 localStorage，故不會修改使用者瀏覽器設定。

重跑命令：

```bash
cd /home/ubuntu/dualcalc
/home/ubuntu/dualcalc/node_modules/.bin/tsx \
  --tsconfig /home/ubuntu/dualcalc/tsconfig.json \
  /home/ubuntu/DualCalc-audit-20261207/tests/complex.ts
```

最終執行結果：**84 項，51 通過、33 失敗，exit code 1**。失敗是設計中的手冊符合性斷言，不是測試 harness 崩潰；同一差異有不同運算、模型及執行途徑的重複測試，**33 不代表 33 個獨立缺陷**。首輪曾使用 tokenizer 不接受的 `*`、帶括號的中綴 x√ 測試拼寫，已在本項測試修正為 `×`／正式 `nroot(...)` alias 並重新執行；本報告不把那些首輪輸入問題列為產品缺陷。

| 最終測試分組 | 項數 | 通過 | 失敗 |
|---|---:|---:|---:|
| 複數數值／實數函數正向控制 | 16 | 16 | 0 |
| 複數參數與模式限制 | 23 | 12 | 11 |
| DEG／RAD／GRA 輸入、arg、極座標顯示 | 12 | 12 | 0 |
| fx-3650P II 按鍵／狀態／LCD view | 15 | 5 | 10 |
| fx-50FH II 相同程式路徑（規格未精確確認） | 15 | 5 | 10 |
| CMPLX 程式執行路徑 | 3 | 1 | 2 |

ALPHA+加號的「不應改全域設定」測試是對現有替代入口的單次 override 語義檢查；官方 E-28 指定的是 **SHIFT+加／減號**，不是 ALPHA。不可把本項 ALPHA 測試誤稱為官方 ALPHA 按鍵規格。

## 1. 高：ENG 在 CMPLX 沒有直接輸入 i，反而啟用手冊不支援的工程顯示

**手冊支持：fx-3650P II E-25 輸入 `2+3i` 使用直接 ENG(i)；E-24 明確 CMPLX 不支援 engineering notation。** PLUS E-34 亦示範直接 ENG(i)，但不等同 fx-50FH II 規格。

重現：新建 `Calculator('fx-3650PII')`，`setMode('CMPLX')`，依序 `press('2'), press('add'), press('3'), press('eng'), press('exe')`。這相當於手冊的 `2 + 3 ENG EXE`。

- 預期：expression `2+3i`，結果 re=2、im=3，首先顯示 2，ENG 不切換工程顯示。
- 實際：expression **`2+3`**，結果 **實數 5**，`display.eng=true`，沒有錯誤。
- 現有 ALPHA+ENG 確實可輸入 i，這個替代操作已通過，但它不是手冊的正常按鍵流程。
- 另以 `12345+2i` 計算後按 ENG，實際顯示 `12.345 ×10³`，再次證明 CMPLX 有不應出現的工程轉換。
- 兩模型的上述實際結果相同；精確 fx-50FH II 規格未驗證。

位置：`client/src/data/keypad.ts:57` 把主功能固定為 `eng`，i 只置於 alphaAction；`client/src/engine/calculator.ts:609–616` 無 CMPLX 模式判斷，切換 `display.eng`；`client/src/engine/numeric.ts:137–139` 接續工程格式化。

最小修正建議：保留照片及鍵面圖檔；讓 `eng` 主操作在有效 CMPLX 計算模式輸入 i token，不再切換工程格式。禁止／忽略 CMPLX 的工程格式轉換，並避免之前 COMP 留下的 `display.eng=true` 污染 CMPLX 呈現。對程式編輯應按程式指定的運行模式判斷，而不是僅看畫面 PROG；此項修改須由主代理另行實作。

對應測試：`*:manual-direct-ENG-i`、`*:ENG-is-not-engineering-conversion-in-CMPLX` 失敗；`*:ALPHA-ENG-workaround` 通過。

## 2. 高：一般 ^、平方根與負實數偶次根錯誤擴展為任意複數運算

**手冊支持：E-19 特別區分平方 x²／立方 x³／倒數 x⁻¹ 可接受複數參數；一般 ^、√、∛、x√ 不接受複數參數。E-55 另限制 √ 的實數參數為 0≤x<10¹⁰⁰，負底數冪及負數根只有列明的實數條件。** 數學上能計算複數主值不等於此機型允許。

在 CMPLX 下經正式 tokenizer/parser/evaluator 重現：

| 表達式／途徑 | 手冊預期 | 實際 |
|---|---|---|
| `(1+i)²`（正向控制） | 0+2i | 0+2i，通過 |
| `(1+i)³`（正向控制） | −2+2i | −2+2i，通過 |
| `(1+i)⁻¹`（正向控制） | 0.5−0.5i | 0.5−0.5i，通過 |
| `(1+i)^2` | 拒絕複數參數 | **0+2i**，沒有錯誤 |
| `(1+i)^0.5` | 拒絕複數參數 | **1.09868411346781+0.455089860562227i** |
| `2^i` | 拒絕複數參數 | **0.769238901363972+0.638961276313635i** |
| `sqrt(1+i)` | 拒絕複數參數 | **1.09868411346781+0.455089860562227i** |
| `sqrt(-1)` | Math ERROR（超出實數 √ 定義域） | **i** |
| `(-1)^0.5` | Math ERROR | **6.12323399573677×10⁻¹⁷+i** |
| `nroot(2,-1)`，即偶次 x√ | Math ERROR | **6.12323399573677×10⁻¹⁷+i** |
| `10^i`、`e^i` | 拒絕複數參數 | 分別回傳 **−0.668201510190313+0.743980336957493i**、**0.54030230586814+0.841470984807897i** |

其中對明確超出定義域者以 Math ERROR 作斷言；複數參數不支援本身由 E-19 確定，錯誤名稱並未實機核對。`runProgram` 在 CMPLX 下執行 `(1+i)^2◢` 與 `sqrt(1+i)◢` 亦實際產生 print/done 複數事件而不是拒絕，表示問題會傳入程式，不只影響互動輸入。

位置：`client/src/engine/evaluator.ts:183–184` 直接呼叫一般 `cPow`；`:305–317` 實作複數平方根及 CMPLX 負數 sqrt；`:324–337` 為負數偶次根返回複數；`client/src/engine/complex.ts:59–102` 提供任意複數次方／負底數主值；`client/src/engine/program/runner.ts:40–42`、`:76–87` 共用 evaluator。

最小修正建議：在 evaluator 的**一般 ^** 路徑要求兩參數符合實數規格，不影響 postfix square/cube/inv；sqrt 要求實數且非負，移除自動複數化；root 保留負數合法奇次實根，拒絕不符手冊條件的偶次根。一般負底數冪須按 E-55 的整數／奇分母有理指數規則處理，**不可簡化成「所有負底數非整數冪都錯誤」**。也不可直接把平方鍵改成一般 ^2，兩者在手冊有刻意的支援差別。`cPow` 如需留作數學 utility，可留在內部，禁止超出機型支援的 evaluator 入口即可。

## 3. 高：單次 rectangular/polar 格式後綴按鍵錯誤，替代入口卻永久改變預設

**手冊支持：E-28 指定在式尾按 SHIFT+減號（▶a+bi）或 SHIFT+加號（▶r∠θ），只覆寫該次結果的預設格式；E-7／E-26 的 SETUP 才是預設格式設定。** 已視覺核對原頁：確實是 SHIFT，而非文字抽取難以識別的 ALPHA。

重現 A：CMPLX、預設 a+bi；`setExpression('2+2i')`；`press('shift'); press('add'); press('exe')`。

- 預期：此次先顯示 r=`2.828427125`，Re⇔Im 顯示 θ=45；預設仍是 a+bi。
- 實際：expression **`2+2iPol()`**，**Syntax ERROR**。

重現 B：用 SETUP 選 r∠θ；`setExpression('2sqrt(2)∠45')`；SHIFT+減號、EXE。

- 預期：此次先顯示 re=2，再顯示 im=2；預設仍是 r∠θ。
- 實際：expression **`2√(2)∠45Rec()`**，**Syntax ERROR**。

現有 ALPHA+加號雖能令 `2+2i` 顯示 `2.828427125`，但 expression 沒有格式後綴，`state.display.complex` 被永久改為 r∠θ；這是把「每次結果呈現」與「全域 SETUP」混在一起。ALPHA+減號同理。此 ALPHA 路徑是產品現況，不是官方推薦替代鍵。

位置：`client/src/data/keypad.ts:78–79` 的 shiftAction 固定為 Pol/Rec、alphaAction 指向 toPolar/toRect；`client/src/engine/calculator.ts:437–449` 無 CMPLX 加減 SHIFT 分派；`:643–649` 直接變更全域設定；`:935–950` 結果呈現沒有 per-expression 格式覆寫；`:989–992` Re⇔Im 又只讀全域設定。

最小修正建議：CMPLX 的 SHIFT+加／減號輸入專用**呈現後綴 token**；COMP/SD/REG 保留 Pol/Rec 函數輸入。解析時將格式後綴與數值 AST 分離，計算後保存該結果的 active format，Re⇔Im 沿用它；不要修改 `display.complex`。新計算恢復 SETUP 預設。照片完全不需改動。程式中是否允許此後綴須另依精確模式規格，不把手冊 E-52 禁止的 Re⇔Im 指令塞入程式。

對應測試：`*:manual-SHIFT-plus-polar-suffix`、`*:manual-SHIFT-minus-rect-suffix`、`*:ALPHA-plus-not-global-setting` 失敗。

## 4. 中：切換至虛部後，新計算第一次仍顯示虛部

**手冊支持：E-26 說明複數計算結果首先只顯示實部；極座標 E-27 示例首先 r、再 θ。** 選擇前一個結果的虛部，不應讓下次結果倒過來。

重現：`setMode('CMPLX')`；算 `2+3i`；SHIFT+EXE 顯示 3；**不按 AC**，再按 `4,+,5,ALPHA,ENG,EXE`。

- 預期：新結果 `4+5i` 首先顯示 **4**，`complexPart='re'`。
- 實際：結果內部確是 `4+5i`，但首先顯示 **5**，`complexPart='im'`。
- 續算途徑亦重現：`2+3i` 切到 im 後按 `×2 EXE`，内部 `4+6i`，實際先顯示 **6** 而不是 4。
- 原結果 `2→3→2` 的 Re⇔Im 循環本身通過；問題是跨結果的狀態存留。

位置：`client/src/engine/calculator.ts:625–629` 切換 complexPart；`:690–709` 開始新輸入沒有重置；`:916–950` 新結果繼續讀舊 complexPart。只有 `clearEntry:875` 或進入 CMPLX `:1338` 才重置，故 AC 可暫時掩蓋問題。

最小修正建議：每一次成功產生**新結果**時先把 complexPart 設為 re，再格式化。Re⇔Im 自己不是新計算，不應重置；新結果的極座標也應從 r 開始。不要要求使用者每次先按 AC。

## 5. 高：離開 CMPLX 時 Ans 虛部沒有清除，造成 COMP 的後續數值錯誤

**手冊支持：E-14–E-15 明確 CMPLX 的 Ans 儲存實、虛兩部，但變更到其他 calculation mode 時清除虚部。** 在 CMPLX 內 Ans 保留兩部的測試已通過，不可用「始終丟棄虛部」作修正。

重現：CMPLX 計算 `2+3i`；`setMode('COMP')`；`setExpression('Ans'); evaluate()`。

- 預期：Ans 為實數 **2**，不再有虛部。
- 實際：Ans/result 仍是 **complex(2,3)**，COMP 仍帶著複數運算資料。
- 接著在 COMP 計算 `sqrt(Ans)`：預期 √2=`1.414213562…`；實際 **1.67414922803554+0.895977476129838i**，畫面只先顯示 1.674149228，沒有錯誤。
- 這亦揭露 evaluator 的複數 sqrt 路徑沒有 mode guard；不是只有顯示標誌的小問題。

位置：`client/src/engine/calculator.ts:1320–1349` 切換模式，沒有對 ans 作 real-part 清除；`client/src/engine/evaluator.ts:83` 直接回傳 ctx.ans；`:307–311` 任意模式可走複數 sqrt。

最小修正建議：在離開有效 CMPLX 計算模式時，把複數 Ans 換為 `real(ans.re)`；不要任意清除其他變數或把 Ans 設為 0。配合第 2 項禁止一般 sqrt 複數參數。程式運行／結束造成的有效模式轉換亦應有一致處理，但不能只因進入編輯選單就錯誤清除有效 CMPLX Ans。

對應測試：`*:leave-CMPLX-clears-Ans-imaginary`、`*:leave-CMPLX-Ans-real-function` 失敗；`*:Ans-stores-both-parts`、`*:error-preserves-complex-Ans` 通過。

## 6. 中：Pol／Rec 在 CMPLX 被允許，與 r∠θ 複數字面輸入混淆

**手冊支持：E-20 的 Pol/Rec 說明列出可用模式為 COMP、SD、REG，不包含 CMPLX；E-25–E-28 的 CMPLX 極座標採用 r∠θ 輸入／結果格式。** 前者是返回第一個實數並賦值 X/Y 的座標函數，後者是複數，兩者不可交換。

重現：在 CMPLX 下正式 eval `Pol(1,1)`、`Rec(2,30)`。

- 預期：不提供／拒絕這些 CMPLX 模式不支援的函數。此處**不指定未經實機确认的错误文字**。
- 實際：分別成功返回實數 **1.4142135623731**、**1.73205080756888**。
- evaluator 亦填入 polar/rectangular context；Calculator 正常消費這些欄位并對 X/Y 賦值。不能以其數值正確推定模式符合。
- 合法 `sqrt(2)∠45` 得到 1+i 的 CMPLX 輸入測試通過，拒絕 Pol/Rec 不应破壞它。

位置：`client/src/engine/evaluator.ts:356–371` 沒有允許模式檢查；`client/src/engine/calculator.ts:952–960` 消費 Pol/Rec 結果；`client/src/data/keypad.ts:78–79` 亦把 CMPLX SHIFT+加減錯分派至這些函數（與第 3 項共享部分成因）。

最小修正建議：在 pol/rec evaluator 入口按有效計算模式驗證，只允許手冊列明模式；按鍵 CMPLX 路徑改用第 3 項的格式後綴，不改合法 polarLiteral 的 evaluator。程式路徑使用程序 run mode 而非只看 PROG 畫面。

## 7. 低：極座標 θ 顯示同時亮起 i 與 ∠

**手冊支持：E-26 矩形結果虛部顯示 i；E-27 極座標 θ 顯示 ∠。** PDF E-28 的兩組結果圖亦顯示相應不同符號。θ 是角度，不是虛部係數。

重現：SETUP r∠θ；CMPLX `1+i EXE`；SHIFT+EXE。

- 預期：數值 45，角度指示 **∠**，不標作 i。
- 實際：數值 45 本身正確，但正式 `ScreenContent` 傳給 LcdCanvas 的 indicators 為 **`["DEG","CMPLX","R⇔I","r∠θ","i","∠"]`**。矩形 im 的對照 view 為 `["DEG","CMPLX","R⇔I","i"]`，通過。
- 此結果是執行真實 UI view builder，**未宣稱瀏覽器截圖／canvas 實際像素或實體 LCD 驗證**。

位置：`client/src/components/calculator/Display.tsx:195–198` 無條件先加入 i，再按極座標加入 ∠；`client/src/components/calculator/LcdCanvas.tsx:257–263` 收到這兩個標誌便分別繪圖。

最小修正建議：im 分頁的標誌按該結果 active format 二選一：r∠θ 加 ∠，a+bi 加 i。配合第 3 項應讀結果本身覆寫格式，而不是永遠讀全域 display.complex。

## 已通過及不能据此宣稱的事項

一般複數加減乘除、平方／立方／倒數、Conjg、Abs、arg、`i×sin(30)`，實數平方根／立方根／一般冪／合法負數奇次根／階乘均通過測試。複數 trig、反 trig、hyperbolic、log/ln、階乘、cbrt、root 的受測拒絕，以及複數除零均通過。三種角度單位下 `sqrt(2)∠(45°／π/4 rad／50 gra)` 皆得到 1+i；`arg(1+i)` 與 r/θ 切換所得角度亦通過。這是有正向控制的限制稽核，不是把所有複數能力列為錯誤。

未取代其他程式庫稽核：提供的 programs.json 中名稱涉及「二次方程（複數根）」的項目本身以實數實部／虛部大小分開輸出，並刻意避免依賴 CMPLX；不能用該類程式通過來證明本模式的限制、顯示或按鍵正確。本次只用 3 個特別構造的 CMPLX 程式測試共同 evaluator，不宣稱全部程式已正確。

## 重要不確定性與交付界線

1. **沒有實體 Casio 計算器可用；沒有實機驗證。** 官方文字沒有直接指定的错误訊息、邊界／微小残差、complex zero 參數是否當作實數、顯示有效數字與捨入細節仍需實機或更完整官方規格確認。
2. 精確 fx-50FH II 官方完整手冊未取得。兩模型共用源碼不等於兩台硬體韌體相同。其詳細 CMPLX 次方、按鍵、模式轉換及程式相關規則仍不能以 PLUS 手冊默認。
3. 本次只有本地 HEAD 的測試，未從瀏覽器操作 `https://dualcalc.vercel.app`，也未核對部署 bundle 與該 HEAD 的一致性；不宣稱 Vercel 已修復或 GitHub 已更新。
4. 本次不提交、不部署、不實作建議。最終 GitHub/Vercel 交付需主代理在授權的修正後重新跑本項測試並確認部署。
5. 照片檔於最終測試後逐一與 Git HEAD 的 blob SHA-256 比對，**完全一致**：
   - `client/public/models/fx-50FHII-face.png`：`330ea99394aac32a38209de64fdba8b627cd23d4b70d8a2b6d3d1e08db65a077`
   - `client/public/models/fx-3650PII-face.png`：`a16b34ca13135b8b7280b8ea25418f5673f0c502365832619da7f69ffa66469c`

建議修復順序：ENG/i 與正確 SHIFT 格式後綴 → 一般 power/root 參數／定義域守衛 → 離開模式的 Ans 清除 → 新結果分頁重置 → Pol/Rec 模式守衛 → LCD i/∠ 二選一。每項都應保持照片檔不變。

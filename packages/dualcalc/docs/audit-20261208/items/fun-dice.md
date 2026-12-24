# `fun-dice`（擲骰子 1–6）獨立稽核

## 結論與範圍

**狀態：發現差異（differences-found）。** 在模擬器內，單次執行會產生一個 1–6 的整數，正常數值映射、零／接近 1 的亂數邊界、三種角度及正負／零／大數初始記憶測試通過；但這不能證明實機相容。發現三項相關問題：`RanInt#` 沒有 fx-3650P II 手冊支援卻被標為相容、使用說明所稱「每按 EXE 再擲一次」不成立，以及改用手冊載明的 `Ran#` 時會遭現有引擎錯誤拒絕。

本稽核只針對 `/home/ubuntu/DualCalc-audit-20261207/programs.json` 中 `id=fun-dice`，及其必要的 tokenizer／parser／evaluator／program runner／calculator 程式狀態。核對工作目錄 `/home/ubuntu/dualcalc` 的 HEAD 為 `83946aa701de7bd3031a82b1e927a9ab019b67b8`。程式定義見 `/home/ubuntu/dualcalc/shared/programs.ts:982–996`：

```text
RanInt#(1,6)
```

未改動應用程式、共用設定、Git、其他稽核員的檔案或機身照片。只建立／修改本項的測試與報告。本項沒有執行 GitHub 推送或 Vercel 部署，也沒有把線上站台視為已完成部署驗收。

**沒有實體 fx-50FH II 或 fx-3650P II 可測試。** 下文的「手冊支持」與「實際」分別指官方手冊內容和本機應用程式結果，絕非物理設備驗證。精確 fx-50FH II 官方完整手冊仍有來源缺口，不能用 fx-50F PLUS 手冊冒充。

## 1. 高：`RanInt#` 程式被誤列為 fx-3650P II 相容

**位置：**

- `/home/ubuntu/dualcalc/shared/programs.ts:986–993` 使用及描述 `RanInt#(1,6)`，沒有 `models` 限制。
- `/home/ubuntu/dualcalc/shared/programs.ts:79–85` 只檢查估計容量和可選模型清單，沒有函式／命令能力檢查。
- `/home/ubuntu/dualcalc/client/src/engine/tokenizer.ts:33–34` 同時註冊 `Ran#` 與 `RanInt#`。
- `/home/ubuntu/dualcalc/client/src/engine/evaluator.ts:380–385` 無模型條件地執行 `RanInt#`。

**手冊依據：** fx-3650P II 官方《User's Guide》印刷 **E-23，Other Functions → Random Number (Ran#)**（PDF 第 24 頁）明確列出 `Ran#`，無參數，產生 `0.000` 至 `0.999` 的三位小數偽亂數；同頁函式清單沒有 `RanInt#`。**E-43，Program Mode** 允許在程式內使用 COMP 等計算模式中可進行的計算。整份已取得的官方手冊沒有 `RanInt#` 語法或鍵入方式。因此不能把應用程式自訂的 `RanInt#` 直接當成該型號已核實的可輸入指令。[1]

**重現：**

```ts
const bytes = estimateTokenBytes(tokenize('RanInt#(1,6)', { program: true }));
programFits(funDice, bytes, 'fx-3650PII');
```

| 項目 | 預期 | 實際 |
|---|---|---|
| 型號相容性核實 | 不得把沒有手冊支援的 `RanInt#` 標成已核實相容 | 回傳 `true`；估計容量 6 B |
| fx-3650PII 模擬器存檔 | 即使自訂擴充可執行，也應與實機相容性分開 | `saveProgram('P1', code, 'COMP')` 回傳 `{ok:true}` |
| 單次執行、測試注入 U=0.5 | 應用程式擴充的數學結果為 4；不能當成實機支援證據 | 輸出 4 |

**重要限定：** 這是「手冊未支援卻宣稱相容」的問題。沒有在真機鍵入此文字，也不虛構真機會顯示哪一種錯誤。對精確 fx-50FH II，目前同樣沒有足夠證據核實 `RanInt#`，但其缺少完整手冊，不應由此斷言該型號一定不支援。官方产品頁的 “Random Number Generation” 只確認有亂數功能，不等於確認 `RanInt#` 的名稱、兩個參數或程式 token。[2]

**最小建議：** 先撤下「兩型號均已相容」的聲稱，將本項標為待核實／網頁擴充；再把骰子程式改寫為手冊命令支持的 `Ran#`、比較及條件跳轉版本。不能只把 `RanInt#` 改成 `Int(6Ran#)+1`：本次並未取得這兩個型號 `Int` 指令的支持證據，而且 1000 個三位小數亂數點不能直接均分為 6 等份。若保留 `RanInt#` 作網頁專屬擴充，應與實機移植庫分開標示，並在 capability 檢查加入模型及證據狀態。

## 2. 中：EXE 不會依使用說明再次擲骰

**位置：**

- `/home/ubuntu/dualcalc/shared/programs.ts:991`：「按 EXE 執行，每按一次 EXE 再擲一次。」
- `/home/ubuntu/dualcalc/client/src/engine/program/runner.ts:246–249` 將最後一個非明示输出結果轉成 `print` 事件，之後才 `done`。
- `/home/ubuntu/dualcalc/client/src/engine/calculator.ts:2028–2035` 將這個最後輸出也當成暫停，顯示 `EXE ▶`。
- `/home/ubuntu/dualcalc/client/src/engine/calculator.ts:995–1018, 2083–2110` EXE 先續行並結束；沒有保留重擲入口。
- `/home/ubuntu/dualcalc/client/src/engine/calculator.ts:916–917, 2006–2007` 程式開始清空輸入 tokens，結束後再次 EXE 對空 tokens 不做計算。

**重現：** 在無 localStorage 的 Node 測試程序內建立 `Calculator(model)`，將 `Math.random` 暫時替換成可追蹤序列 `[0,0.5,0.999]`，存入 P1，啟動一次，再連按三次 EXE。測試結束恢復原 `Math.random`，不修改應用程式檔案。

兩型號的結果相同：

| 操作 | 依使用說明預期 | 實際顯示／狀態 | 已抽亂數次數 |
|---|---|---|---|
| `runProgram('P1')` | 第一個骰子 1 | `1`、`EXE ▶`、等待 `print` | 1 |
| EXE 第一次 | 新骰子 4 | 仍為 `1`、`P1 done`、不再執行 | 1 |
| EXE 第二次 | 新骰子 6 | 仍為 `1`、`P1 done` | 1 |
| EXE 第三次 | 再抽一次 | 仍為 `1`、`P1 done` | 1 |
| 再次明確 `runProgram('P1')` | 新骰子 4 | `4` | 2 |

測試斷言「啟動一次＋三次 EXE 應抽四次」在兩型號均得到 **實際 1、預期 4**。

**手冊依據及區分：** fx-3650P II **E-45，Running a Program** 說明從 RUN 程式畫面選擇程式區，或從其他模式呼叫程式；**E-47，◢ Output** 才是顯示結果並暫停的命令。[1] **E-23** 中連按 EXE 重算 `1000Ran#` 的例子是普通運算式，不足以推論「任意程式結束後一按 EXE 自動重新執行」。本項的程式本身沒有 `◢`，引擎卻把結尾結果當成一次 `◢` 暫停。未取得實機，不把此行為寫成已量測的硬體差異。

**最小建議：** 先把使用說明改成「執行一次輸出一個骰子；再次從 RUN 選擇本程式重擲」，不要暗示 EXE 必然重跑。若产品需求是持續按 EXE 擲骰，應另設有明確 `◢` 暫停和跳回標籤的程式，並交代停止方式和記憶影響；但不得為迎合文案而把非手冊行為偷加成所有程式的預設。引擎應區分「程式最終結果」和「明示 ◢ 暫停」。

## 3. 中：手冊支持的 `Ran#` 替代方案被引擎錯誤拒絕

這是修復本骰子程式的相關前置障礙，不代表原始 `RanInt#(1,6)` 在模擬器中也會報錯。

**位置：** `/home/ubuntu/dualcalc/client/src/engine/parser.ts:309–310` 在無括號的 `Ran#` 後塞入一個假參數 `0`；但 `/home/ubuntu/dualcalc/client/src/engine/evaluator.ts:222, 230–234` 定義 `ran` 的參數數目為 `[0,0]`，故在呼叫乱數來源之前拋出 `Syntax ERROR`。真正產生數值的 `case 'ran'` 在同檔 `377–379`。

**手冊依據：** fx-3650P II E-23 明文 “It does not require an argument” 及 “Syntax: Ran#”。[1]

**可重現候選：** 下列只存放於本項測試檔及報告，沒有修改程式庫。

```text
Lbl 0
1000×Ran#→A
A>995⇒Goto 0
1→B
A>165⇒2→B
A>331⇒3→B
A>497⇒4→B
A>663⇒5→B
A>829⇒6→B
B
```

注入 U=0，預期候選方案抽一次並輸出 1；**實際無輸出、`Syntax ERROR`、亂數來源呼叫 0 次**。不以改 AST、改用未核實的 `Ran#()` 或更換 engine 的方式「製造通過」。候選的 tokenizer／parser 能接受明確乘號及上述 `>`／`⇒`，但 evaluator 的 arity 檢查阻擋執行。

**最小修正：** 在 parser 的 `t.id === 'ran'` 分支保留空參數陣列，不要塞入 `0`；增加「裸 `Ran#`、`1000×Ran#`、程式內 `Ran#`」回歸測試。修正後再跑候選完整 996 個接受點、996–999 的拒絕後重抽情況及退化亂數來源的步數上限測試。本項未做這個應用程式修改，因此不宣稱候選在現有引擎已跑通。

### 候選方案的獨立數學證明（不是實機驗收）

若三位小數 `Ran#` 的 1000 個可能值等機率，乘 1000 後為整數 j∈{0,…,999}。拒絕 j=996,…,999，其餘 996 個值分成：0–165、166–331、332–497、498–663、664–829、830–995。每面各有 **166** 個值，因此條件機率 `166/996=1/6`，拒絕率 `4/1000=1/250`，理想平均抽取次数 `1000/996=250/249`。這些數字以獨立 Python 整數枚舉及 `Fraction` 計算，不由模擬器輸出反推。

手冊只給亂數範圍和位數，不保證每個值的機率或獨立性；上述公平性證明有此假設。候選會改動 **A、B**，應補充說明。其 `Lbl`、`Goto`、赋值、比較及 `⇒` 可由 fx-3650P II **E-46–E-48** 支持，但精確 fx-50FH II 的同樣指令仍待核實。候選採明確乘號，避免引入省略乘法優先次序差異。

## 獨立測試結果

執行指令：

```bash
cd /home/ubuntu/dualcalc
/home/ubuntu/dualcalc/node_modules/.bin/tsx \
  --tsconfig /home/ubuntu/dualcalc/tsconfig.json \
  /home/ubuntu/DualCalc-audit-20261207/tests/fun-dice.ts
```

最終結果 **30 個組合斷言，26 通過、4 個預期重現的問題斷言失敗、0 個未解釋失敗**；退出碼 **1** 是刻意保留的回歸失敗碼。四個問題斷言對應本報告三項問題，其中 EXE 各型號一個。結果見 [JSON](/home/ubuntu/DualCalc-audit-20261207/tests/fun-dice.results.json) 及 [完整輸出](/home/ubuntu/DualCalc-audit-20261207/tests/fun-dice.run.log)。

| 測試群組 | 獨立預期 | 實際／判定 |
|---|---|---|
| U=0.5 的既有示例 | floor(6×0.5)+1=4 | 4，通過，但僅是一個固定注入案例 |
| 19 個邊界點 | 包含 0、最小正 binary64、0.5、最接近 1 的合法亂數，以及每個 k/6 的相鄰 binary64 | 全部為 1–6 整數、無 prompt 或錯誤 |
| 6000 個等距區間中點 | Python 以整數／有理數預先計算逐點預期，各面 1000 次 | 逐點全部吻合；[1000,1000,1000,1000,1000,1000] |
| 1000 個三位小數亂數點（診斷） | Python 整數 `(6i)//1000+1`；[167,167,166,167,167,166] | 逐點吻合；說明直接縮放此離散來源不能精確均分六面 |
| DEG／RAD／GRA × 五個初始記憶值 | 固定 U=0.75→5；記憶值 0、±123.5、±1e50 不影響結果 | 全部吻合；九個變數保持原值；一次輸出、零次輸入 |
| 型號／存檔 | 手冊相容性與模擬器擴充分開 | `programFits` 兩型號皆 true；本報告不接受此為實機證明 |
| 程式生命週期 | 依文案每 EXE 重擲 | 兩型號均未重擲，已重現 |
| `Ran#` 候選初始點 | U=0→1，呼叫亂數一次 | Syntax ERROR，零次呼叫，候選被阻擋 |

數值預期資料在 [Python 產生的 oracle JSON](/home/ubuntu/DualCalc-audit-20261207/tests/fun-dice.oracle.json)。邊界 oracle 以 `Fraction.from_float(U)` 計算精確 binary64 所代表的有理數。四個極靠近分界的點，JavaScript 先乘 6 的捨入與「精確有理數乘 6 再 floor」差一面：U=0.16666666666666666（預期 1、實際 2）、0.3333333333333333（2→3）、0.6666666666666666（4→5）、0.8333333333333333（5→6）。**未把它們列為骰子功能錯誤**：U 是內部測試注入接口，不是使用者輸入；所有輸出均在 1–6，產品的離散均勻公式沒有承諾特定內部 U 的精確映射。這是精度診斷，不是實機序列差異。

測試包裝器在解析／執行時 catch 錯誤；事件數上限 100，收到步數超過 10,000 的 tick 時會 `return` 關閉 generator。引擎另有 `/program/runner.ts:26–32` 的 200,000 步上限。原始程式只有一個 expression，沒有迴圈，不需冒險執行無界案例。候選因 arity 錯誤在抽取前即失敗，**尚未進入退化拒絕迴圈測試**。

## 定義域、I/O、設定、容量與其他檢查

程式沒有使用者輸入：`inputs=[]`，上下限固定為合法整數 1、6，輸出一個整數。因此負輸入、日期、頻數、非整數上下限、零寬度區間不屬本程式的公開定義域，沒有改成別的 `RanInt#(a,b)` 程式來充作它的測試。U 的合法範圍是 `[0,1)`；未將 U=1、負 U 或 NaN 這類無效亂數來源視為產品錯誤。沒有把應得的 Math ERROR 當 bug。

角度不影響整數亂數，程式不需要 `Deg`／`Rad`。應以 **COMP** 程式模式儲存；本次測試使用 COMP，未宣稱其他 run mode 均支持。現有原始程式不引用 A–F、X、Y、M，已測試其初始值無關；直接 runner 中變數保持不變，calculator 顯示輸出時會更新 Ans。程式沒有 `If`、`For`、`While`、`Isz`、`Dsz`、`Prog`、`Return` 或 `Stop`，故本項的特殊指令相容性問題是 `RanInt#`，不是結構化控制指令。

容量數字 **390 B／四個程式共用** 有 fx-3650P II **E-43–E-45** 支持；**680 B／四個程式區** 由精確 fx-50FH II 官方產品頁確認。[1][2] 應用程式的 `/client/src/engine/calculator.ts:1932–1943, 1958–1969` 確有加總其他已儲存程式的容量。`programFits` 的单項篩選並非「已有其他程式後一定還有空間」的保證。

本項的引擎估计原始程式 **6 B**、候選 **79 B**，兩者均小於單項上限；**這只是應用程式估算，不是實機 byte 驗證**。`/client/src/engine/program/bytecode.ts:3–7, 30–32` 聲稱依已公布指令長度、統一将 function 加 2 B，但已核實的來源沒有完整每 token 長度表。不能用此數字證明不存在的／未核實的 `RanInt#` token 可以儲存，也不能以 JavaScript 字串長度、一 token 一 byte 或此估計證明精確容量 parity。

## 來源與剩餘不確定性

[1] **Casio fx-3650P II 官方英文手冊**，印刷 E-23（亂數）、E-43–E-45（程式模式、容量、執行）、E-46–E-48（赋值、輸出、跳轉、比較）：<https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf>。本次亦直接查看 PDF 第 24 頁以確認 `Ran#` 與無參數的印刷內容。官方來源核實詳見 [共同來源報告](/home/ubuntu/DualCalc-audit-20261207/manual-sources.md)。

[2] **Casio 精確 fx-50FHII 官方產品頁**：<https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/>、<https://www.casio.com/hk/scientific-calculators/product.FX-50FHII/>。產品頁不能取代完整程式命令語法手冊。

沒有測量真機 PRNG 的 seed、長期分布、獨立性、序列或重複啟動行為；6000 點是確定性數值映射測試，並非長期統計驗證。沒有為精確 fx-50FH II 取得內部手冊、token byte 規格或 `RanInt#` 可輸入證據。兩個不同標籤型號的比較手冊沒有被轉述為精確 fx-50FH II 規則。尚須修復上列引擎及文案問題、核實精確型號指令、重新跑測試並由主任务完成 GitHub／Vercel 交付；本項並未宣称 parity 或最终交付已完成。

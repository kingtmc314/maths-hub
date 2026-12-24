# BASE 進制與邏輯功能唯讀審核

## 結論與證據界線

**判定：differences-found。不能宣稱目前 BASE 已達 Casio fx-3650P II／fx-50FH II 完全一致。** 本次只審核 BASE 一項功能，未修改應用程式、機身照片、共用設定或 Git；未提交 GitHub、未部署 Vercel。GitHub／Vercel 最終交付屬主代理工作。本次檢查起迄 HEAD 均為 `83946aa701de7bd3031a82b1e927a9ab019b67b8`，`git status --short` 為空。

fx-3650P II 的預期行為以已核實的 **Casio 官方英文手冊**為依據，重點為印刷 E-4–5、E-8、E-14、E-16–17、E-40–43、E-51、E-53、E-56。另直接檢視 PDF 實體第 42–44 頁與第 54 頁，確認 BASE 鍵位、≤ 範圍符號與邏輯優先序，而非依賴損壞的文字抽取字型。

**沒有實體計算機，本報告沒有任何實機驗證宣稱。** fx-50FH II exact-model 官方完整手冊未取得；其測試列是同一 app 引擎的重現結果，預期值僅以 fx-3650P II 與另有型號標示的 fx-50F PLUS 官方手冊作比較，不能移植成 fx-50FH II 已核實規格。fx-50F PLUS 的 BASE E-52–56 與本次主要 BASE 規則相符；該相符不等於兩個機型 ROM 相同。

### 產物與執行

- [可執行測試 base.ts](/home/ubuntu/DualCalc-audit-20261207/tests/base.ts)
- [逐項預期／實際／引擎快照 JSON](/home/ubuntu/DualCalc-audit-20261207/tests/base-results.json)
- [原始測試輸出](/home/ubuntu/DualCalc-audit-20261207/tests/base-output.txt)

```bash
cd /home/ubuntu/dualcalc
./node_modules/.bin/tsx --tsconfig /home/ubuntu/dualcalc/tsconfig.json \
  /home/ubuntu/DualCalc-audit-20261207/tests/base.ts
```

測試在不提供 `localStorage` 的 Node 環境建立各自獨立的 `Calculator`，使用絕對路徑 import 現有引擎，執行公開 `press`、`saveProgram`、`runProgram` API。部分變數案例預置 `state.variables.A=real(42)`，這是明示的測試 fixture，不是假稱官方鍵序已能成功儲存變數。主要鍵序用實際按鍵 ID，不把字串貼上等同於逐鍵輸入。新增 BASE 程式也只存於獨立測試物件記憶體，沒有寫入專案或使用者資料。

**執行結果：116 案例，42 通過、74 失敗，程序退出碼 1。** 每機型 58 案例：21 通過、37 失敗。失敗數包括相同根因的多個案例，並非 74 個獨立缺陷。程式庫 `programs.json` 有 55 個項目，沒有 `mode: BASE` 項目；因此沒有把其他 55 個程式的正確性納入本報告，也不能由此宣稱所有程式已驗證。

## 官方工作流程與範圍

以下是 **fx-3650P II 手冊支持**的規則：

| 項目 | 官方規則／鍵序 |
|---|---|
| 進入 BASE | `MODE 3`；MODE 的兩頁均接受 1–6 快捷數字，E-5 |
| 默認進制 | BASE 中直接按 `x²(DEC)`、`x^(HEX)`、`log(BIN)`、`ln(OCT)`，不先按 ALPHA，E-40–41 |
| HEX 字母 | HEX 數值用 `(-)(A)`、`DMS(B)`、`hyp(C)`、`sin(D)`、`cos(E)`、`tan(F)` **直接鍵**，E-41 |
| LOGIC | BASE 中 **x⁻¹ 鍵**直接改為 LOGIC；不是 SHIFT+log，E-42 |
| LOGIC 頁面 | 首頁 and/or/xnor，右頁 xor/Not/Neg，左頁 d/h/b/o；方向鍵切頁；各頁局部快捷數字，E-42–43 的例子及 PLUS E-54 圖 |
| 特定值進制 | `LOGIC ← 1(d)` 等，例 `d5+h5`、預設 BIN → `1010`，E-42 |
| 非整數與科學輸入 | BASE 不支持小數／指數輸入；計算結果的小數部分截除，E-41 |
| 科學函數與常數 | 科學計算章一般排除 BASE，π/e 明確排除 BASE，E-17；分數章的適用範圍亦排除 BASE，E-11 |
| 變數 | 變數可在所有計算模式使用；ALPHA 變數與直接 HEX 字母應有區別，E-4–5、E-16 |
| BASE 程式命令 | `Dec`、`Hex`、`Bin`、`Oct` 指定進制，E-51 |

| 進制 | 字寬 | 有符號數值範圍 | 負數輸入／顯示字碼 |
|---|---:|---|---|
| DEC | 32 | −2147483648…2147483647 | 帶負號十進制 |
| HEX | 32 | −2147483648…2147483647 | 80000000…FFFFFFFF |
| BIN | 10 | −512…511 | 1000000000…1111111111 |
| OCT | 30 | −536870912…536870911 | 4000000000…7777777777 |

範圍含端點，已看 PDF 的 ≤ 印刷符號。非法進制數字（如 BIN 的 2、OCT 的 8）是 Syntax ERROR；範圍外的計算結果是 Math ERROR（E-41）。一般錯誤章亦將範圍外輸入、途中／最終結果列為 Math ERROR（E-56）。不把所有不支持按鍵一律假定為 Syntax ERROR：手冊未明示每個按鍵是忽略或報錯，測試對不支持函數只要求不能成功執行該函數。

## 缺陷 B01 — 官方 BASE 直接鍵未重新分派（high）

**檔案：** `/home/ubuntu/dualcalc/client/src/data/keypad.ts:39,44–54`；`/home/ubuntu/dualcalc/client/src/engine/calculator.ts:321–348,516–519,1315–1316,1348–1349`。機身點擊元件 `/home/ubuntu/dualcalc/client/src/components/calculator/Keypad.tsx:133–135,184` 直接呼叫 `calc.press(id)`，沒有另一套 BASE 修正分派。

| 重現實際鍵序 | 預期（fx-3650P II 官方） | 本版實際 |
|---|---|---|
| `MODE 3, log, 1,+,1,EXE` | `10`，BIN | `0.301029995`，仍 DEC，實際解析成 `log(1+1)` |
| `MODE 3, ln,7,+,1,EXE` | `10`，OCT | `2.079441542`，仍 DEC，解析成 `ln(7+1)` |
| `MODE 3, x^,1,tan(F),+,1,EXE` | HEX `20` | Syntax ERROR |
| `MODE 3, x⁻¹` | LOGIC 選單 | 沒有選單，插入倒數 postfix |
| 已用 app 替代鍵設 HEX，再直接 `tan(F),EXE` | `F` | Syntax ERROR |

**根因：** 靜態 `mainAction` 仍是科學函數；進制只掛在 ALPHA action，LOGIC 掛在 SHIFT+log。mode 提示文字還引導使用這套非官方鍵序。

**最小修正：** 在 `press()` 中增加模式感知鍵分派：BASE 的四個直接進制鍵與 x⁻¹(LOGIC)；HEX 字母應由直接鍵或明確 h 前綴輸入情境辨識，不以 ALPHA 變數代替。保留 COMP 科學鍵行為與 ALPHA 變數語義；同步修改模式提示即可，**無需更動機身照片**。測試：`official-*`。

## 缺陷 B02 — BASE 變數被當 HEX 數字，部分會直接崩潰（high）

**檔案：** `calculator.ts:335–347,395–410,728–758`；`evaluator.ts:82–88`。

預置 A=42 的 fixture 後：

- `MODE 3, ALPHA,(-)(A),EXE`：預期讀變數 42；實際從 `press` 拋出 **`[DecimalError] Invalid argument: A`**，未轉為計算機錯誤狀態。`insertBaseDigit()` 在 DEC 呼叫 `insertDigit('A')`，後者構造 Decimal(A)。
- 預設 HEX，`ALPHA,(-)(A),EXE`：預期 HEX `2A`（42）；實際 `A`（10）。
- BASE 程式 `A◢`，A=42：成功儲存與執行，但預期 42，實際 10。此例沒有按鍵分派干擾，直接證明 evaluator 的所有 BASE A–F 變數被誤換。
- `RCL,(-)(A)` 預期讀 A；實際沒有結果，pending recall 被取消。現版只有 token.var 才處理 RCL，而直接 (-) 是 op。這項鍵序問題不限 BASE，但在本次 BASE 工作流程中確實阻擋合法變數使用。

**依據：** fx-3650P II E-4–5 區別 ALPHA 紅色變數與綠色直接鍵；E-16 明示變數可用於所有計算模式。fx-50FH II 的 exact-model 可用變數集合仍未核實；本次不擴張到變數數目審核。

**最小修正：** 移除 evaluator 的「ctx.mode===BASE 時 var A–F→10–15」規則；把 HEX 數字在直接鍵輸入／tokenization 階段建成數字 token。ALPHA 保留變數；STO/RCL 先依變數鍵識別解決 pending 操作，不應被 HEX 輸入分支截走。防止 Decimal 非法字串例外逸出。測試：`alpha-variable-*`、`rcl-A-direct`、`program-BASE-variable-A`。

## 缺陷 B03 — 二補數負數字面值／前綴未解碼，BASE 程式無前綴字面值仍以十進制解析（high）

**檔案：** `calculator.ts:752–787`；`parser.ts:246–272`；`evaluator.ts:80–81`；`tokenizer.ts:185–228`；`calculator.ts:1990–1996`。

以下以 app 的替代進制鍵（ALPHA+log/ln/pow）隔離 B01：

| 數值輸入及後續轉 DEC | 官方預期 | 本版實際 |
|---|---|---|
| BIN `1111111111 EXE`，再 DEC | BIN 同字碼，DEC −1 | 首先顯示 Math ERROR，轉 DEC 得 1023 |
| OCT `7777777777 EXE`，再 DEC | OCT 同字碼，DEC −1 | Math ERROR，轉 DEC 得 1073741823 |
| HEX `FFFFFFFF EXE`，再 DEC | HEX 同字碼，DEC −1 | Math ERROR，轉 DEC 得 4294967295 |
| DEC 預設，`LOGIC ← 2(h),FFFFFFFF,EXE` | −1 | 4294967295 |
| BASE/BIN 執行程式 `10+1◢` | BIN `11` | BIN `1011`；普通數字字串被 tokenizer 當十進制 10，再加 1 |

鍵盤直接入字元的 `Token.base` 雖有 radix，但 parser 轉 AST 時只有未解碼的正 `value`，沒保留進制／字寬。程式字串 tokenizer 既沒 mode context，也沒處理 d/h/b/o 前綴語法。

**最小修正：** 在 token/AST 保留 literal radix／前綴，按 BIN10、OCT30、HEX32 解讀完整有符號字碼（最高位為 1 時減 2^width），嚴格拒絕不合法字碼。程式數字的無前綴解析應跟隨當時 `ctx.base`，不是通用十進制 tokenizer 的預先 value；不能把顯示時截斷或 JS 32 位轉型當作輸入驗證。fx-3650P II 手冊支持負字碼範圍與預設進制；程式命令亦指定計算進制。測試：`signed-literal-*`、`prefix-hFFFFFFFF-inDEC`、`program-BASE-BIN-literal`。

## 缺陷 B04 — 溢位只部分顯示 Math ERROR，DEC 不檢查且污染 Ans（high）

**檔案：** `numeric.ts:116–125,208–237`；`calculator.ts:457–470,929–950,973–985`；`evaluator.ts:133–145`。

- `MODE 3,2147483647,+,1,EXE` 預期 Math ERROR；實際 **2147483648**。`(-)2147483648−1` 實際 −2147483649，亦未拒絕。
- 替代鍵設 BIN；`1 EXE AC 111111111+1 EXE` 預期 Math ERROR 且原 Ans=1 不變（E-14）；實際下行文字 Math ERROR，**state.error=null、Ans=512**，甚至插入歷史與 `justEvaluated=true`。
- 此時按替代 DEC 鍵，實際「恢復」成 512，並非有效 BASE 計算结果。
- DEC `4294967296 and 1` 預期範圍錯誤；實際 0。邏輯輸入直接轉 JS bitwise 32 位，`4294967296` 被隱式轉成 0，未驗證範圍。

**根因：** `formatReal` 只有非 DEC 才進 `formatBase`；`formatBase` 溢位時回傳文字而不是 throw，`evaluate()` 在格式化前已把無效值寫入 result/Ans。

**最小修正：** 引入模式感知的 BASE 數值驗證，DEC 亦檢查 32 位範圍；在 commit result/Ans/history 前完成驗證，錯誤以 `CalcError('Math ERROR')` 處理。檢查字面值及途中／最終結果；邏輯運算先驗證合法整數／範圍才用位元運算。轉換超出目標進制也不得假裝成功。**不能只把 resultText.main===Math ERROR 當作錯誤**。來源 E-41、E-14、E-56。測試：`DEC-overflow-*`、`DEC-underflow-*`、`BIN-overflow-*`、`logical-invalid-operand-DEC`。

## 缺陷 B05 — BASE 截尾只在非 DEC 顯示層，DEC 與 Ans 保留小數（high）

**檔案：** `evaluator.ts:181–182`；`numeric.ts:122–125,216–218`；`calculator.ts:932–934,962–969`。

`MODE 3,7÷2,EXE`，官方 BASE 結果截去小數部分，應 3；本版 **3.5**。`(-)7÷2` 應 −3，實際 −3.5。替代鍵設 BIN，`11÷10 EXE` 下行顯示 1，但 **Ans=1.5**，內部繼續以實數運算。`baseRemainder` 另算餘數不能修正結果或 Ans。

**最小修正：** 在 BASE 計算結果／語句結果產生時做向零截尾，而非僅格式化，並讓 result、Ans、記憶體／程式結果一致。**手冊明確支持結果截尾；每一個 AST 途中節點是否也截尾，本次沒有實機或精確範例，不能任意假定**，修正時應再核實複雜連算的中間精度。測試：`DEC-div7by2`、`DEC-negative-div7by2`、`BIN-div3by2-Ans-integer`。

## 缺陷 B06 — BASE 接受官方不支持的小數／EXP／科學函數／分數（medium）

**檔案：** `calculator.ts:423–449,790–807,916–950`；`evaluator.ts:90–92,108–127,230–428`；`keypad.ts:42–54,81–84`。

全部先 `MODE 3`（DEC）直接輸入：`1 . 5 EXE`→1.5；`1 EXP 3 EXE`→1000；`sin 30 EXE`→0.5；`√ 9 EXE`→3；`SHIFT EXP(π) EXE`→3.141592654；`1 a b/c 2 EXE`→`1┘2`。這些都成功，state.error=null。

E-41 明確不支持小數／指數輸入，E-17 排除科學函數、π/e，分數章 E-11 的適用範圍排除 BASE。非 DEC 的小數鍵目前會錯誤，但 **DEC 是 BASE，不應例外**。本次未宣稱實機對每個不支持鍵究竟忽略還是錯誤。

**最小修正：** BASE 模式鍵分派建立有依據的允許集合，並在 evaluator／paste／program 入口作同樣驗證，防止通過外部字串繞過限制。允許基本算術、括號、合法記憶體、LOGIC／進制前綴；不沿用完整 COMP 函數目錄。先核實特例，不把本次未驗證的函數自動納入白名單。測試：`DEC-fractional-input-rejected`、`DEC-exponential-input-rejected`、`BASE-*-unavailable`。

## 缺陷 B07 — and 未高於 or/xor/xnor（high）

**檔案：** `/home/ubuntu/dualcalc/client/src/engine/parser.ts:57–68`。

替代鍵設 BIN；用 app 的 `SHIFT log` LOGIC 菜單逐鍵輸入 `1 or 10 and 0`。官方 E-53 優先序：and 第 11，or/xor/xnor 第 12，應 `1 or (10 and 0)=1`；本版 **0**，按 `(1 or 10) and 0` 求值。這不是輸入 radix 的問題，也不是與 CalcX 比較。

**最小修正：** 增加獨立 `parseAnd()`，讓低層的 or/xor/xnor 操作數由 `parseAnd()` 解析；保持三個低層運算左至右與關係運算更高階。fx-50F PLUS E-72 同樣將 and 列為較高階，但仍只作比較。測試：`logical-precedence-Or-And`。

## 缺陷 B08 — DEL 將 HEX／前綴 token 當 Decimal 字串，例外或遺失 radix（high）

**檔案：** `calculator.ts:832–845,752–775`。

以替代 HEX／字母鍵輸入：

- `AF DEL EXE` 預期 A；實際按 DEL 即拋 **`[DecimalError] Invalid argument: A`**。
- `1F DEL` 暫顯 1，接著再輸入 F、EXE，應恢複 1F；實際 **F**。DEL 重新建立十進制 token，丟失 base，後輸入 F 成另一 token，隱式乘 1×15。
- DEC 中透過 LOGIC h 前綴輸入 `h1F DEL`，應 h1；實際 **`[DecimalError] Invalid argument: h1`**。

**最小修正：** 對 BASE 數字 token 使用 radix-aware 刪除與重算，保留 base/prefix，不能 `new Decimal(displayText)`；刪至只剩前綴需保留「待輸入」狀態而非數字零。錯誤不得逸出 `press()`。來源 E-9–10 編輯規則及 E-41–42合法 HEX／前綴。測試：`hex-DEL-single-letter`、`hex-DEL-then-append`、`prefix-DEL-preserves-radix`。

## 缺陷 B09 — 單獨前綴可無數值而計算成零（medium；語法推導）

**檔案：** `calculator.ts:784–787`；`parser.ts:246–272`。

`MODE 3,SHIFT log,←,2(h),EXE`，本版結果 **0**。前綴建立時就給 value=0，而 parser 並未確認有後續數字。手冊 E-42 的語義是「指定特定值的進制」，E-8將 d/h/b/o視為 prefix，故本審核預期缺少值是 Syntax ERROR。**此具體空前綴錯誤文字屬語法推導，沒有手冊逐例或實機驗證；應列入後續實機確認，而非宣稱硬體已實證。**

**最小修正：** 把前綴與數字完整性分開表示，parse 時要求至少一個合法數字，不默認零。測試：`bare-prefix-rejected`。

## 缺陷 B10 — BASE 程式的 Dec／Hex／Bin／Oct 指令未實作（high）

**檔案：** `tokenizer.ts:57–85,230–300`；`program/parser.ts:73–153`；`program/runner.ts:170–202`；`calculator.ts:1958–1965,1990–1996,2030–2033`。

公開 API 重現（slot 只在測試物件內）：

```ts
c.saveProgram('P1', 'Hex:1+1◢', 'BASE');
c.saveProgram('P1', 'Bin:1+1◢', 'BASE');
c.saveProgram('P1', 'Oct:1+1◢', 'BASE');
```

三個均回 `{ok:false,error:'Syntax ERROR'}`，官方 E-51 明確支持全部命令。`Dec:30◢` 反而保存成功，但 `Dec` 被當 D、e、C 相乘的表达式，不是進制命令。先用 app 替代鍵設 BIN、再執行此程式：預期 base=DEC、顯示 30；實際 **base=BIN、顯示 11110**。

**最小修正：** tokenizer program commands 納入 Dec/Hex/Bin/Oct；program AST 增加 base setup，runner 同步 `ctx.base` 與顯示設定，在後續字面值計算與輸出真正生效。需一併處理 B03 的延後 radix 解讀與 B02 的變數識別，單獨添加命令字串不夠。修正僅 BASE 命令，不涉及本次未審核的其他程式語法、容量或 token bytes。

## 已通過的控制案例

這些是**引擎實際測試通过**，不表示已用正確官方鍵序完成：

1. `MODE 3`、MODE 第二頁輸入3。
2. 使用 app 非官方 ALPHA 進制切換後，BIN `1+1=10`、OCT `7+1=10`、HEX `1F+1=20`。
3. DEC 30 的替代鍵 BIN/OCT/HEX 轉換：11110／36／1E。
4. 十進制負值 −1 的替代鍵轉換：BIN 1111111111、OCT 7777777777、HEX FFFFFFFF。
5. 各進制的正／負端點，從 DEC 已建立的數值轉換顯示正確：BIN 511/−512、OCT 536870911/−536870912、HEX 2147483647/−2147483648。
6. 使用替代 LOGIC 入口，手冊六個單操作例：and=1000、or=11011、xor=110、xnor=1111110101、Not=1111110101、Neg=1111010011。**混合優先序失敗，不能由單操作通過推論邏輯全通過。**
7. 替代 LOGIC 的 `d5+h5` 在 BIN 顯示 1010；BIN輸入2與OCT輸入8得到 Syntax ERROR。

## 修正優先順序與未確定事項

建議先修 B01/B02 的模式鍵位與變數分流，避免教學鍵序錯誤／頁面例外；再修 B03/B04/B05 的 BASE 核心 literal、range、result 語義；接著 B07/B08/B10。每輪原樣重跑本次測試；不能為了消除失敗改成符合現版的預期。

未確定事項：

- 未取得 exact fx-50FH II 官方完整 guide，不證明兩機完全相同，不移植其變數數目／特殊按鍵忽略規則。
- 未有實體機，BASE 非整數結果的內部中間精度、空前綴錯誤文字、每個不支持按鍵的忽略／報錯方式需實機或補充官方資料。
- 測試以指定 HEAD 的本地引擎為主；沒有獨立重新核對 live Vercel 的部署 HEAD、瀏覽器端狀態或觸控命中區。機身點擊到 `press()` 的相同來源路徑已只讀核對。
- 沒有審核其他模式、55 個非 BASE 程式、program capacity/token bytes；本次讀到的相關程式來源僅為驗證 BASE 命令／字面值／變數。
- 所有比較為手冊支持／明示推導，不是 CalcX 或內部直覺代替官方依據。

## 來源

1. [Casio fx-3650P II 官方手冊](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf)；[本地 PDF](/home/ubuntu/DualCalc-audit-20261207/sources/fx-3650PII_EN.pdf)，SHA-256 `1748b9af30811867c6d177ecb675e1d35c9d5fda225e564f6f78d1c44b9ec5d2`。
2. [Casio fx-50F PLUS 官方比較手冊](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-50F_PLUS_EN.pdf)；[本地 PDF](/home/ubuntu/DualCalc-audit-20261207/sources/fx-50F_PLUS_EN.pdf)。其不同型號標示不能當 exact fx-50FH II 證據。
3. [既有來源核實與限制報告](/home/ubuntu/DualCalc-audit-20261207/manual-sources.md)。本審核未重新搜索已核實來源。

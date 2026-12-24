# `nth-prime` 程式唯讀審核

## 結論

**狀態：發現差異（differences-found）。** 此 ID 對應的功能是「質數檢查 / Prime test」，並不是「求第 n 個質數」。名稱、摘要、公式和輸入／輸出一致，ID 命名本身不列作數學錯誤。

在已測的整數範圍內，試除法及完全平方數邊界正確；但不能據此宣稱符合真機。發現兩項 **high 手冊相容性問題**：程式依賴 `Stop` 及 `Int(`，兩者都不在已核實的 **fx-3650P II** 程式指令／科學函數參考中。另有一項 **medium 功能問題**：兩個合法十位正整數在兩個模式中均因模擬器的 200,000 步上限而回傳 `Memory ERROR`，沒有規定的 0／1 答案。

**沒有實體計算機，未聲稱實機驗證。** fx-3650P II 的判斷為官方手冊支持的文件比較；fx-50FH II 的精確型號完整手冊未核實，因此不能直接把其他型號的指令表或錯誤語義套用過去。

## 範圍與重現方式

審核基準為 `/home/ubuntu/dualcalc` 的 `83946aa701de7bd3031a82b1e927a9ab019b67b8`，唯讀存取分派 JSON 中的 `nth-prime` 及相關通用引擎。程式內容與 `shared/programs.ts:345–366` 相符。本審核沒有更改應用原始碼、設定、Git、其他審核者檔案或任何計算機照片；沒有推送 GitHub 或部署 Vercel。線上部署與本地基準是否相同，並未在此單項審核驗證。

可重現測試檔：[`nth-prime.ts`](/home/ubuntu/DualCalc-audit-20261207/tests/nth-prime.ts)。完整觀測資料：[`nth-prime-results.json`](/home/ubuntu/DualCalc-audit-20261207/tests/nth-prime-results.json)。

```bash
timeout 90s /home/ubuntu/dualcalc/node_modules/.bin/tsx \
  /home/ubuntu/DualCalc-audit-20261207/tests/nth-prime.ts \
  > /home/ubuntu/DualCalc-audit-20261207/tests/nth-prime-results.json
```

本次執行 exit code 為 **0**。這表示測試重現了指定的四項數值失敗，並沒有其他非預期失敗；**不表示全部功能正確**。腳本內對每個案例建立新的 EvalContext，以程式實際模型解析設定執行：fx-3650P II 為 implicit multiplication `high`，fx-50FH II 為 `same`，對應 `calculator.ts:912–914`。COMP、DEC、`program:true`；所有 generator 都設事件保護並 catch 錯誤，利用原引擎的硬性步數上限，外層還有 90 秒 timeout，未執行無限迴圈。

## 程式、數學與文件域

原程式（`shared/programs.ts:351–358`）：

```text
?→A
If A<2:Then 0◢:Stop:IfEnd
2→B
While B²<A+1
If A-B Int(A÷B)=0:Then 0◢:Stop:IfEnd
B+1→B
WhileEnd
1
```

文件要求 `A = 待檢查的正整數`，輸出一個值：質數 1、非質數 0。備註明確說明 1 輸出 0；沒有最大整數或執行步數限制（`shared/programs.ts:349–363`）。

對正整數 A、B，`B²<A+1` 等價於 `B²≤A`，因此完全平方數不會漏測平方根。若 `Int(A÷B)` 表示截去小數，正數時即為 floor，則 `A-B×floor(A/B)=0` 等價於 B 整除 A。A<2 輸出 0，其餘由 B=2 至 √A 試除，找到因數立即輸出 0，全部無因數才輸出 1。**這是數學上有效的試除法，但 `Int(` 的真機可輸入性另有缺口。**

`B Int(...)` 的隱乘法在此表達式的括號結構下沒有產生兩種解析設定的數值差異。公式需要前提「n 是大於 1 的整數」；輸入說明及程式 guard 已提供相關語境，沒有將公式單獨的省略列作獨立缺陷。

初始記憶毋須清零：輸入覆寫 A；進入試除前 `2→B` 覆寫 B。測試以負數預載所有變數、Ans=777，結果仍正確。程式會保留輸入 A，並改寫 B（A<2 時 B 不會被初始化）；C、D、E、F、X、Y、M 在測試中均未更改。這個程式沒有角度函數，DEG/RAD/GRA 毋須特別設定。日期、統計頻數及隨機數與這個單項功能無關，沒有為湊案例而測試無關功能。

## 獨立預期與測試結果

預期值由測試檔的 **BigInt 精確模數試除**產生，不呼叫模擬器的 Int、表達式求值或把輸出當作預期。另以獨立 Python 埃拉托斯特尼篩法先生成 100,000 以下質數，逐一檢查大輸入因數，覆核下表的大值及 Carmichael／偽質數案例。Python 確認 `99991²=9998200081`，最小質因數為 99991；9999999967 在不超過 √n 的所有質數中沒有因數。

| 測試組 | 次數 | 結果 |
|---|---:|---|
| 0–1000，逐一整數，兩種解析模式 | 2,002 | 全部符合整數質數定義；0 為域外邊界觀察，1 是文件內邊界 |
| 正常、平方數、負數邊界、偽質數、大值，共 28 輸入 × 2 模式 | 56 | 全部符合獨立答案；負數為域外觀察 |
| 1、2、4、49、97、561 × DEG/RAD/GRA × 兩模式，髒記憶 | 36 | 全部正確，無初始記憶依賴 |
| 9999999967、9998200081 × 兩模式，安全步數限制 | 4 | 全部未得答案，`Memory ERROR` |
| **整數／狀態比較合計** | **2,098** | **2,094 符合，4 差異** |
| 小數／極小值域外觀察，7 輸入 × 2 模式 | 14 | 只記錄，不判定程式正確性 |

代表性 actual vs expected（兩模式結果相同）：

| A | 獨立預期 | 實際輸出 | 說明 |
|---:|---:|---|---|
| 1 | 0 | `[0]` | 文件明示 1 非質數 |
| 2、3、5、97 | 1 | 各 `[1]` | 最小質數／例子及變體 |
| 4、9、25、49、121、169 | 0 | 各 `[0]` | 完全平方數，邊界沒有漏測 |
| 221 | 0 | `[0]` | 13×17 |
| 341 | 0 | `[0]` | 11×31，排除簡單偽質數誤判 |
| 561、1105、1729 | 0 | 各 `[0]` | Carmichael 數；各有因數 3、5、7 |
| 65521、99991、999983、1000003 | 1 | 各 `[1]` | 正常大值變化 |
| 1000000007 | 1 | `[1]` | 最後 B=31623，最高 tick=94000 |
| 4294967291 | 1 | `[1]` | 接近步數限制；最後 B=65536，最高 tick=196000 |
| 9999999967 | 1 | `[]`，`Memory ERROR` | 最高 tick=200000，B=66667 |
| 9998200081 | 0 | `[]`，`Memory ERROR` | 99991²；因數尚未試到即中止，B=66667 |

正常完成時動態 prompt count=1、輸出 count=1；靜態 `countPrompts` 也是 1。合數的 `0◢` 暫停點由測試繼續 generator，再到 Stop 結束；沒有重複印第二個值。質數路徑最後單獨的 `1` 由 runner 正常結束時顯示。

域外小數觀察：1.5→0；2.5、3.1、4.5、97.5→1；0.0001、−2.5→0，兩模式相同。由於文件限定整數，**不把小數回傳 1 或未出現 Math ERROR 列作本程式的域內數學錯誤**。若要改善使用安全性，可明示輸入前必須確認整數，或加合法性檢查，但不能以域外案例捏造違反既有契約的缺陷。

## 發現 1 — high：`Stop` 不屬於已核實 fx-3650P II 指令表

**精確位置：**

- `/home/ubuntu/dualcalc/shared/programs.ts:352,355`：兩條提前終止路徑直接使用 `Stop`。
- `/home/ubuntu/dualcalc/client/src/engine/tokenizer.ts:57–85`，尤其 72：把 Stop 當作可輸入程式指令。
- `/home/ubuntu/dualcalc/client/src/engine/program/parser.ts:122–124`、`runner.ts:158–159`：解析並執行停機語義。
- `/home/ubuntu/dualcalc/shared/programs.ts:79–81`：只有容量及選擇性 models 欄位限制；本程式未指定 models，因而兩模式均被判相容。

**重現：** 執行測試的 A=1、4、49；模擬器接受原程式，輸出 0 後成功結束。測試的 `commandsUsed` 確實包括 Stop，`applicationCompatibility.fx-3650PII=true`。

**預期：** 若提供可抄入 fx-3650P II 的程式，應只用官方列出的指令，或提出該精確型號支持 Stop 的權威證據。已核實的指令參考 E-46–E-52 完整列出 `Goto/Lbl`、If/For/While、Break 等，但沒有 Stop。此為**手冊相容性缺陷／未支持的指令**，不是宣稱親眼看見真機特定錯誤文字。

**最小建議：** 以 `Goto 9` 代替兩個 Stop，並在原最後 `1` 之後加入 `Lbl 9` 作結束落點；保留原本 `0◢` 的顯示／暫停。Goto 和標籤 0–9 均有 E-47 的文件支持。修正後仍須驗證所有提前結束路徑與最後標籤的真機顯示，且**仍須另行修正 Int 問題**。引擎／相容性判定應由每型號已核實的指令表檢查，而不是僅看 bytes。fx-50FH II 不應在精確型號證據缺失時自動宣稱同樣支持 Stop。

## 發現 2 — high：核心整除判定依賴未列出的 `Int(` 函數

**精確位置：**

- `/home/ubuntu/dualcalc/shared/programs.ts:355`：`A-B Int(A÷B)=0` 是每次試除的核心。
- `/home/ubuntu/dualcalc/client/src/engine/tokenizer.ts:36`：新增 int alias。
- `/home/ubuntu/dualcalc/client/src/engine/evaluator.ts:387–388`：執行截取整數部分。
- `/home/ubuntu/dualcalc/shared/programs.ts:79–81`：容量相容性判定未檢查函數可用性。

**重現：** A=97（質數）、49（平方合數）、221（13×17）都進入 Int 路徑，模擬器分別輸出 1、0、0。靜態函數清單為 `[int]`，相容性仍顯示 fx-3650P II=true。

**預期：** 此精確型號的可抄錄程式必須提供支持 Int 的官方函數／鍵序證據，或改用其已列出的運算。官方 fx-3650P II 的科學函數 E-17–E-24、完整程式指令 E-46–E-52 及函數輸入範圍 E-54–E-55 均沒有 Int 或 Intg；「Other Functions」列出 `x!, Abs(, Ran#, nPr, nCr, Rnd(`，不能從其他 Casio 系列推定 Int 存在。**不把 Int 改名成 Intg 當作修正，也不把 Rnd 當作 floor；Rnd 受顯示位數控制，語義不同。**

**最小建議：** 重寫這條整除測試，使用已文檔支持的減法和 While：先 `A→C`，循環 `While C≥B : C-B→C : WhileEnd`，然後以 `C=0` 取代原整除條件。C 在 fx-3650P II 變數清單 E-16 有支持。這只是**最小語法／數學替代方向，未部署或宣稱已物理驗證**；反覆減法大幅增加時間及步數，必須另做有上限的測試及明確輸入上界／執行策略，不能直接套用後宣稱保留目前大值能力。亦可重新設計使用已核實功能的算法。若取得精確 fx-50FH II 官方 Int 證據，可另外標示該型號版本，不應倒推 fx-3650P II 相容。

## 發現 3 — medium：合法十位正整數遇隱藏步數上限，無 0／1 輸出

**精確位置：**

- `/home/ubuntu/dualcalc/client/src/engine/program/runner.ts:26–31`：超過 200,000 計數直接產生 `Memory ERROR`。
- `/home/ubuntu/dualcalc/client/src/engine/program/runner.ts:110–118`：While 迴圈的 body 及額外 tick 累計步數。
- `/home/ubuntu/dualcalc/shared/programs.ts:349–363`：對正整數沒有提示這個模擬器限制。

**重現：** A=9999999967 與 A=9998200081；兩模式每個值各執行一次，皆只有一次輸入，零次輸出，`Memory ERROR`，最後 B=66667、最高 tick=200000。

**預期／實際：** 9999999967 的獨立數學答案是 1；9998200081=99991² 的答案是 0。兩者為十位正整數，沒有越過文件的正整數域，也未觸犯此處除零等數學規則；目前實際均為空輸出及模擬器步數錯誤。這不是把合法文件域外的預期 Math ERROR 錯算為缺陷。手冊 E-54 記載 15 位內部計算及足夠的一般數值範圍；**手冊沒有據此保證此算法的實機執行耗時，也沒有驗證真機會在哪一時刻完成**。報告只確定數學結果與本地引擎無法完成的差異。

**最小建議：** 不要無界移除保護。可對這個程式明示經測試的輸入範圍／執行預算，並對超出預算給出「模擬器執行步數限制」而非冒稱真機 Memory ERROR；若要保留完整正整數能力，應採可取消、分批讓出 UI 的執行與可配置上限，或改進算法再做大型邊界驗證。應至少新增本報告的兩個案例為回歸測試，與正常 4294967291 的近上限成功案例一起保存。

## 真機語法、容量與仍不能下的結論

### 手冊支持的構件

官方 fx-3650P II E-46–E-49 支持 `?→A`、賦值、separator `:`、`◢`、關係運算、`If:Then:IfEnd` 和 `While:WhileEnd`；平方見 E-19。原程式以換行在模擬器轉為 separator，真機應以手冊 E-46 的分隔符鍵輸入，不是輸入 JavaScript 換行字元。`If` 及 `While` 的結構型指令本身不是問題，**不能一概誤稱所有結構控制不支持**。原程式的 Then／IfEnd 和 WhileEnd 完整；本報告沒有另外測試其他不相關引擎語法。

### 390／680 bytes 的共享容量

測試的 `estimateTokenBytes` 對原程式計算 **70 B**，`programFits` 因此對兩模式都回傳 true。fx-3650P II 的 **390 bytes、四區共享**有官方手冊 E-43 支持；fx-50FH II 的 **680 bytes、四區**由精確型號產品頁確認。通用 `saveProgram` 在 `calculator.ts:1967–1969` 確實累計其他槽位後檢查容量，而非各槽各自 390／680；此為程式碼檢查，不是額外寫槽測試。

**70 B 只是一個模擬器估算，不是手冊證實的真機大小。** 已閱手冊沒有完整 token-byte 對照表。`bytecode.ts:4–7` 對「published instruction lengths」的來源說法不能由現有文件核實；其函數／指令一律取若干 bytes 的表不能憑此確定正確。這個短程式沒有證據顯示超過總容量，但也不能用未核實的 70 B 作精確容量認證。尤其容量通過不會使 Stop、Int 自動成為可用指令。由於沒有可靠真機 token 長度或本項接近容量邊界的反例，此處作重大不確定性，而非憑空追加一個「實際超限」缺陷。

### 不確定性與限制

1. 沒有實體 fx-3650P II 或 fx-50FH II，不能報告物理鍵入、真機暫停／結束顯示、實際 bytes 或實際運算時間。
2. 沒有已核實的精確 fx-50FH II 完整手冊。fx-50F PLUS 只屬比較指南；它也沒有列出 Stop／Int，但不據此直接斷言 fx-50FH II 的固件相同。
3. 未以無限值或高達 10^99 等危險輸入窮舉精度域；本項不證明所有可表示正整數均能正確分類。文件若保留無上界正整數契約，需要進一步精度／性能界定。
4. 沒有更改／驗證 GitHub、Vercel 或 machine photos；本結果是本地讀取基準的單項審核，不是最終上線驗收。
5. PDF 文字抽取可能損壞 ◢／≥ 等字形；引用采用已提供來源報告的圖形核實說明。Stop／Int 的英文名稱有可搜尋文本支持，但未因此宣稱實機顯示任何特定錯誤。

## 來源

- **[M1] Casio fx-3650P II 官方 English User's Guide**，RJA527880-001V01：E-16 變數、E-17–E-24 科學函數、E-43–E-45 程式共享記憶／建立、E-46–E-52 指令參考、E-54–E-55 數值範圍／精度。URL：<https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf>。本地已核實來源：`/home/ubuntu/DualCalc-audit-20261207/sources/fx-3650PII_EN.pdf`；SHA-256 `1748b9af30811867c6d177ecb675e1d35c9d5fda225e564f6f78d1c44b9ec5d2`。
- **[M2] Casio fx-50FHII 精確型號產品頁**，確認 680 bytes／四區，但不是完整編程語法來源：<https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/>；<https://www.casio.com/hk/scientific-calculators/product.FX-50FHII/>。
- **[M3] Casio fx-50F PLUS 官方比較指南**，E-63、E-65–E-71；不是 fx-50FH II 精確型號手冊：<https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-50F_PLUS_EN.pdf>。
- **[S] 來源核實與限制報告**：[`manual-sources.md`](/home/ubuntu/DualCalc-audit-20261207/manual-sources.md)。本單項沿用其已核實官方下載及精確型號缺口，不另以第三方範例或模擬器 sample 作權威證據。

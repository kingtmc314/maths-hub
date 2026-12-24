# 實機按鍵、LCD 及操作一致性審核

## 結論及範圍

**結果：發現差異，不能簽署「與 fx-50FH II／fx-3650P II 完全一致」。** 審核對象為 `/home/ubuntu/dualcalc`、HEAD `83946aa701de7bd3031a82b1e927a9ab019b67b8`。時間為 2026-12-08 香港時間。只審核這一個獨立主題：實鍵主功能／SHIFT／ALPHA、MODE／SETUP／P-CMD 選單、REPLAY 與錯誤恢復、LCD 數字／符號／游標、實鍵程式編輯與文本編輯，以及型號切換。沒有重審整個程式庫的算法或聲稱所有程式正確。

執行了 **64 項回歸斷言，7 項通過、57 項不符預期**，另逐一執行 **50 鍵 × 3 層 × 6 情境 × 2 型號 = 1,800 次動作**，其中 12 次拋出未捕捉 DecimalError。這不是 57 個互不相干的缺陷；同一問題會在兩個型號或多個斷言中重複。部分 fx-50FH II 斷言明確只重現共享實作，預期是 fx-3650P II 手冊支持的對照，不是 fx-50FH II 韌體認證。

另以**新啟動、獨立 headless Chromium／獨立 BrowserContext**操作 `https://dualcalc.vercel.app/`，沒有連接或操作共享瀏覽器。公開頁面的實際畫布重現了 CLR／INS 錯鍵、字元編輯跳位、結果尾數被截、程式輸出／輸入不可见、關機仍亮 D／FIX，以及 BASE+ALPHA+A 的未捕捉例外。公開資源為 `https://dualcalc.vercel.app/assets/index-BffWQ3jh.js`；不能由這個檔名認證其部署 Git SHA。公開頁面的部分格式化尾數與本機不同，故下文把本機及部署觀察分開記錄。

### 唯讀與照片保全

沒有修改應用程式、共享設定、其他審核者檔案或 Git 狀態；沒有 commit、push、部署。只寫本審核的 report／test／JSON／log／截圖。文本程式在瀏覽器中的儲存只存在本次隔離 context 的 localStorage；context 已關閉。

兩张原機身照片在開始及結束時 SHA-256 相同：

| 原檔 | SHA-256 |
|---|---|
| `client/public/models/fx-3650PII-face.png` | `a16b34ca13135b8b7280b8ea25418f5673f0c502365832619da7f69ffa66469c` |
| `client/public/models/fx-50FHII-face.png` | `330ea99394aac32a38209de64fdba8b627cd23d4b70d8a2b6d3d1e08db65a077` |

**所有建議只改互動／狀態／LCD 層，不改原照片。沒有實體計算機可供驗證。**

## 證據層級

1. **手冊支持：fx-3650P II。** 已核實官方下載 `RJA527880-001V01`，本地 PDF 為 `/home/ubuntu/DualCalc-audit-20261207/sources/fx-3650PII_EN.pdf`。以下 E-頁碼是印刷頁碼，不是 PDF 索引。來源：[Casio 官方 fx-3650P II 手冊](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf)。本審核直接看過 E-1、E-4、E-6、E-25 等頁面渲染，避免抽取字型造成實鍵或指數誤讀。
2. **照片支持：兩個型號的鍵位／印字。** 用戶所提供的原照片可證明 CLR 在 9 上、INS 在 DEL 上，以及機身實際顯示的功能標示。照片不能證明所有內部語義。
3. **fx-50FH II 精確手冊仍缺失。** 官方產品頁確認四個程式區、680 bytes、23 公式、40 常數及 `:`／`◢`，但不能由此推定其全部鍵序／錯誤／游標／程序控制語義。[官方產品頁](https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/)。不同標籤的 fx-50F PLUS 手冊僅為對照，這裡不把其語義冒充 fx-50FH II 規格。完整來源限制見[既有來源報告](/home/ubuntu/DualCalc-audit-20261207/manual-sources.md)。
4. **軟件不变量。** 例如負數不能被畫成正數、LCD 不能默默截去有效數字、關機畫布應空白、切換到不支援公式的型號後不能繼續上一型號的公式。這些是測試所得的應用層缺陷，不是實體測量。

## 可執行測試及成果

主測試：[key-display.ts](/home/ubuntu/DualCalc-audit-20261207/tests/key-display.ts)。使用現有 `Calculator.press`／`setExpression`／`saveProgram`／`runProgram` 等 API，以及真正 `CalculatorScreen` 的 React SSR；應用 imports 均為絕對路徑，不增加應用依賴。

```bash
cd /home/ubuntu/dualcalc
./node_modules/.bin/tsx --tsconfig tsconfig.json \
  /home/ubuntu/DualCalc-audit-20261207/tests/key-display.ts
```

最後輸出：`SUMMARY 7/64 passed; 57 parity failures; 1800 action traces; 12 action exceptions`，退出碼 **1**。此退出碼是故意把正確手冊／不变量預期設為測試標準後產生的紅燈，不是未執行測試或載入失敗。

- [64 項逐項 expected／actual](/home/ubuntu/DualCalc-audit-20261207/tests/key-display-results.json)
- [1,800 次按鍵分層完整 state trace](/home/ubuntu/DualCalc-audit-20261207/tests/key-display-actions.json)
- [主測試原始 log](/home/ubuntu/DualCalc-audit-20261207/tests/key-display-run.log)
- [獨立 Chromium 重現腳本](/home/ubuntu/DualCalc-audit-20261207/tests/key-display-browser.mjs)
- [公開頁面觀察與 hit-area 幾何數據](/home/ubuntu/DualCalc-audit-20261207/tests/key-display-browser-results.json)
- [公開頁面 log](/home/ubuntu/DualCalc-audit-20261207/tests/key-display-browser-run.log)

瀏覽器命令：`node /home/ubuntu/DualCalc-audit-20261207/tests/key-display-browser.mjs`，退出碼 0，表示觀察流程完成，不表示 parity 通過。它需要本環境已有的 `/tmp/pw/node_modules/playwright-core` 與 `/usr/bin/chromium`；未把套件加入 repository。

通過項目是兩個型號的基本算式、重複小數點不拋錯，以及數字／重要符號存在、合成字元佔一 cell、十個數字段碼互異。這些 smoke test **不認證所有科學函數、glyph 像素或實體顯示尺寸相同**。

## 差異清單與最小建議

### K01 — high：照片上的 CLR／INS 實鍵映射錯誤

**重現：** 兩型號按 SHIFT → 9，應開 CLR；目前沒有任何 CLR 選單。SHIFT → DEL 應是 INS 切換插入／覆寫，卻打開 CLR。公開頁面 `SHIFT9` LCD `0 0`；`SHIFTDEL` LCD `MemorStat  All 1  2  3`。

**預期：** fx-3650P II E-1/E-7 的 CLR 是 SHIFT+9；E-9 的 INS 是 SHIFT+DEL。兩张原照片亦清楚如此標示。應有可區分的插入／覆寫狀態、不同游標，並按鍵序進行編輯。

**實際與位置：** `client/src/data/keypad.ts:65-66` 把 9 的 SHIFT 留空、DEL 的 SHIFT 寫成 CLR；`client/src/engine/calculator.ts:84-118,711-855` 沒有 overwrite 狀態。`Keypad.tsx:175-176` 的 tooltip／無障礙名稱也跟錯誤 map，與不變照片相矛盾。

**最小修正：** 把 CLR action 移至 9，DEL SHIFT 改為 `insertModeToggle`，加一個 input-mode 狀態及 cursor type；不要改任何機身圖檔。測試：兩個 `SHIFT9 CLR`／`SHIFTDEL INS` 均失敗。

### K02 — high：模式專用實鍵未覆蓋主功能；BASE 有未捕捉例外

**重現（fx-3650P II）：** MODE → 3 → `^`（照片 HEX）。預期 HEX，實際仍 DEC 並輸入冪運算。先用應用的 ALPHA+`^` 切到 HEX，再直接 `(−)`（綠 A）；预期 A，實際 `-`。CMPLX 模式輸入 `2 + 3 ENG`；手冊 E-25 ENG 本身是 i，實際表達式只有 `2+3`。

**更嚴重重現（兩型號）：** MODE → 3 → ALPHA → `(−)`，或 B–F 對應鍵。DEC 情境拋出 `Error: [DecimalError] Invalid argument: A`（B–F 同樣）；公開 Vercel pageerror 直接確認 A。**不是合法的 calculator error／no-op，而是 JS exception。**

**預期：** fx-3650P II E-4 的綠色框 A–F／LOGIC 在 BASE 模式直接按鍵；E-40/E-41 直接 DEC／HEX／BIN／OCT；E-25 CMPLX 直接 ENG 輸入 i。非法 BASE digit 必須受控，不能把字母交給 Decimal。

**實際與位置：** `data/keypad.ts:44-54,57` 只放 ALPHA base actions；`calculator.ts:321-347` 缺少按 model/mode 的主鍵 action resolver；`calculator.ts:752-761` 在 radix 10 未先驗證字母便轉回 `insertDigit`，其 `D(d)` 拋錯。SHIFT+log 在 BASE 被用作 LOGIC，但照片／E-4 的 LOGIC 是 x⁻¹ 主鍵模式功能（`keypad.ts:39,46`）。

**最小修正：** 保持同一照片座標，按 `model + calculationMode + editorMode + modifier` resolve action；把直接 BASE／CMPLX 特例放在常規主鍵前。所有 radix branch 先驗證有效 digits，再轉 Decimal，並在 press 邊界把輸入錯誤轉成合法 calculator error。精確 fx-50FH II 全部模式特例仍待原手冊確認，但 exception 本身已確定是兩型號的應用缺陷。

### K03 — high：STO／RCL 的後續變數實鍵不被識別；STO 沒有求值

**重現：** `3 + 5 SHIFT RCL (−)`。手冊 E-16 明示末鍵 A 不需再按 ALPHA，A 應為 8；本機 A 仍 0。就算改用額外 ALPHA → `(−)`，A 仍 0，因輸入中的 `3+5` 沒有被求值。RCL → `(−)` 也不能按實機鍵序讀 A。

**實際與位置：** `calculator.ts:395-416` 只接受「當前 action 恰好為 var token」；A 對應主鍵現在是減號。STO 用 `state.result ?? state.ans`，fresh state 的 `result=0`，沒有評估當前 tokens。`keypad.ts:49-61` 是相關變數鍵。

**預期／來源：** fx-3650P II E-15/E-16 的 STO/RCL/M 流程、Ans 更新規則。fx-50FH II 共享實作重現相同失敗，但精確鍵序仍缺手冊。

**最小修正：** pending store/recall 依 physical key ID 找變數，不依正常主 action；STO 先評估輸入表达式，成功後同步 result/Ans／變數；M 需同步 memory 與 variables.M，不能形成兩份互相脫節的 M。

### K04 — high：REPLAY 以「token」而非實際輸入鍵／字元移動，數字內不能編輯

**重現：** `1 2 3 ◀ 4`。insert mode 正確為 `1243`；本機及公開頁面都為 **`4123`**。因 123 合併成一個 token，◀ 從數值後跳到整個 token 前，而非 3 前。`DEL` 可以刪數字最後一位，但不能在數字中定位。

**另一重現：** 手冊 E-14 的 `4×3+2.5 EXE ◀ DEL DEL DEL DEL −7.1 EXE` 应为 4.9；本機為 -7.1。按 ◀ 後 `justEvaluated` 未轉回編輯，下一輸入重新開始／插入 Ans，旧算式被丟棄。LCD `cursor=s.resultText?-1:win.cursor` 也令結果後的 REPLAY 游標永久隱藏。

**位置：** `calculator.ts:690-708,714-718,739-745,832-855`；`Display.tsx:209`。

**最小修正：** 引入可在數字內定位的輸入序列／token+character offset；REPLAY 在結果畫面進入编辑时保留表达式、清除 `justEvaluated` 的「下一次新算式」旗標並顯示游標。INS／overwrite 共用同一編輯器，不要只把游標畫漂亮而仍按 token 編輯。

### K05 — high：歷史 REPLAY 與錯誤位置恢復沒有實作

**重現歷史：** `1+1 EXE 2+2 EXE 3+3 EXE ▲`。E-13 應顯示 `2+2`／4；本機仍 `3+3`／6。▲只跳表达式最前，▼只跳最后。历史侧栏点击不能代替實機 REPLAY 鍵序。

**重現錯誤：** `14÷0×2 EXE ◀`。E-10 應关闭 Math ERROR，將游標放錯誤位置以修成 `14÷10×2`；本機 `error` 仍 `Math ERROR`，LCD 不顯示编辑游標。程式錯誤後 ◀/▶ 亦没有 E-45 所需的「跳入該程式錯誤位置」狀態。

**位置：** `calculator.ts:651-679,853-855,982-985,974-980`；`Display.tsx:260-263`。

**最小修正：** 增加 history index／error source location；按來源與当前状态分派 REPLAY：結果／歷史→讀取、一般編輯→游標、錯誤→定位並退出錯誤畫面、程式錯誤→指定 slot editor。ON／mode change 時按 E-13 清 calculator replay history；額外持久歷史可保留，但要明確作為網站附加功能分開。

### K06 — high：實鍵程式編輯、P-CMD 及 PRGM 選單不是手冊流程；文本儲存會改執行模式

**重現：** MODE → 6。E-44 的初始頁應為 `EDIT RUN DEL / 1 2 3`；本機為 `[P1:---,P2:---,P3:---,P4:---,MEM…]`。Prog 在一般模式選 1 應直接 run P1（E-45），本機另開 Run/Edit/Delete 次選單。

進入 P1 editor，按 `1 + 2 EXE AC`，`programSlots.P1.code` 仍空。实鍵修改的是普通 `state.tokens`，文本 `<textarea>` 是獨立 React state，沒有同步。EXE 應輸入 `:`（E-46），本機 evaluate `1+2`，不會追加 separator；SHIFT RCL 不能輸入 `→`；Prog 不會輸入 `◢`。

P-CMD 第一頁缺少 `?`。目前只有 Lbl/Goto/If… 的一個 20-item 頁，沒有實機分頁、沒有完整數字可達性，普通單位數鍵只能選其中 1–9；`menuGrid` 對 20 項分配的寬度為 0，LCD 標籤不能正常显示。與是否支持某種程式算法無關，即使 parser 可以執行，也不能用實機鍵輸入。

**文本編輯再現：** 先 `saveProgram(P1,'1◢','CMPLX')`，模擬現有文本 editor 的 `saveProgram(P1,'2◢')`，mode 被改成 COMP。E-44 明確原程式 run mode 一旦指定不能再變。

**位置：** `calculator.ts:1393-1405,1499-1525,1652-1680,1852-1855,1958-1971`；`Display.tsx:300-327,343-348`；`Home.tsx:194-199`（textarea focus 時實鍵 shortcuts 被排除）。

**最小修正：** 使用單一 program editor buffer＋游標＋模式，讓實鍵和 textarea（或 Studio）只是同一 buffer 的兩種輸入視圖；editor 專用鍵 resolver 正確支援 `?→A:A×2.54`、EXE→`:`、Prog→`◢`；恢復 EDIT/RUN/DEL、slot、new-program run-mode 選單；按手冊分頁 P-CMD，不能以一頁 20 項代替。文本儲存明確傳入 existing.mode，或令 saveProgram 的「省略 mode」表示保留原 mode。不要更換原照片。

### K07 — high：程式 ◢ 暫停及輸入提示時，LCD 把數值和輸入完全藏掉

**重現：** 儲存 `123◢` 並 run。本機 `state.resultText.main='123'`，但真正 `CalculatorScreen` 及公開頁面 aria-label 都是 **`P1 RUN ◢`**；LCD 下排只有三角。`?→A:A◢` 問 A 時按 4、2，tokens 已有 42，LCD 卻仍 **`P1 RUN A?`**，看不到自己輸入。網站 OUTPUT 外掛列表不是實機 LCD。

**預期：** fx-3650P II E-46：◢ 顯示結果並暫停、EXE 繼續；prompt 輸入值應可看見。fx-50FH II 官方產品頁亦確認 ◢ output，不支持「顯示三角代替數字」。

**位置：** `Display.tsx:250-259` 的 running branch 優先於 `s.resultText`、`s.error`，且無視 win.text；`calculator.ts:2028-2045` 已有正確 state，但未被 view 使用。

**最小修正：** paused-print 用數字 segments 顯示 result，◢ 是狀態符号而非下排全部；prompt 把提示與當前輸入放適當兩排，所有 program errors 優先顯示。程序非數字输出才走 text 模式。

![公開頁面：123◢ 暫停卻只顯示三角](/home/ubuntu/DualCalc-audit-20261207/tests/key-display-program-pause.png)

### K08 — high：FIX／SCI 精度設置錯誤；LCD 默默截去有效結果尾數

**重現 FIX：** SHIFT MODE ▶ 1 4，計算 12.5。E-6 的 Fix=4 應顯示 **12.5000**；本機為 **12.5**，因尾零被剝掉。

**重現 SCI：** SHIFT MODE ▶ 2 5，`1÷7 EXE`。E-6 的精確例子是 **1.4286×10⁻¹**（5 個有效位），本機 **1.42857×10⁻¹**（6 個有效位）。digits 被錯當「小數位數」，Sci0 也不作 10 個有效位處理。

**重現截數：** 設 Fix9，`1234567890+1÷7 EXE`。本機格式化為超過 10 個數字的普通字串；公開页 aria-label 為 `1234567890.14286`，畫布只有 **`1234567890.`**，全部小數尾數不見。這裡沒有認證硬件遇到該例應選何種 exponent／回退形式；但可以確定目前畫布用迴圈裁掉數字，與 aria／結果不一致，也不满足用戶「避免截數」要求。

**位置：** `numeric.ts:141-157`（FIX stripTrailingZeros、SCI toFixed(digits)）；`LcdCanvas.tsx:198-219`（無超長報錯或格式回退，最多畫10cells）；`Display.tsx:264-272`（未驗證長度）。

**最小修正：** Fix 保留指定小數位；Sci以有效位計算、0→10；format layer 建立結構化「sign、digit cells、decimal positions、exponent」結果，只有合法10cell結果才傳畫布。超限須按該型號核實規則合理改 exponential／decimal 回退，不准直接 slice。每個可顯示字元要有 round-trip／pixel／aria 一致性測試。高 precision 真機溢出細節仍待補證。

![公開頁面：aria 有小數尾數，但實際 LCD 截掉](/home/ubuntu/DualCalc-audit-20261207/tests/key-display-fix9-overflow.png)

### K09 — high：負的真分數被顯示為正數

**重現：** `(−) 1 a b/c 2 EXE`。Scalar 是 -1/2，應為帶負號的分數；兩型號 `resultText.main` 都為 **`1┘2`**（正数）。这是符號真實缺陷，不依赖 fx-50FH II 細節。

**位置：** `numeric.ts:285-297`；`f.whole===0` branch 使用已取正的 properNumerator，沒有帶原 numerator 的負號。

**最小修正：** fraction formatter 從 signed numerator 提取 sign，所有 mixed／improper／proper branch 均帶同一 sign，再交給 LCD獨立 sign slot。不要以只測正分數作為 parity 驗收。測試 `negative proper fraction preserves sign` 兩型號均失敗。

### K10 — medium：結果轉換鍵變成新輸入或錯誤的設定切換

**分數重現：** `0.5 EXE a b/c` 应转换成 1/2（E-11）；本機 resultText 變 null，開新式的 frac token。`2 a b/c 1 a b/c 3 EXE SHIFT a b/c` 應混合→假分數 `7┘3`，本機變 **2.333333333** 小數。主鍵與 SHIFT d/c 的任務混淆。

**DMS 重現：** `2.255 EXE °′″` 應 `2°15°18`（E-13）；本機 resultText 變 null，開始 `Ans°` 而非轉換结果。

**ENG 重現：** `123 EXE SHIFT ENG`，E-25 為 `0.123×10³`，再次為 `0.000123×10⁶`。本機仍123。主 ENG 是 boolean toggle，不能逐次±3移动指数，且其設定會不當影響後續新算式。

**DRG 重現：** 預設 DEG，`(π÷2) SHIFT Ans 2 EXE`。E-18 應把當前輸入標作 radians、結果90且預設 DEG不變；本機結果1.570796327、預設變RAD。它轉換 stale result，且把輸入單位 suffix 當永久 angle setup。

**位置：** `keypad.ts:42,50,57,84`；`calculator.ts:592-616,1857-1876`；`numeric.ts:189-205`。

**最小修正：** 按「輸入中／結果显示中／editor」區分功能。主 frac→decimal/fraction toggle，SHIFT frac→mixed/improper；DMS結果→格式toggle；ENG維持結果展示 exponent cursor，不污染 future setup；DRG選擇應插入 angle suffix token，不改 default angle。以上預期為 fx-3650P II 手冊支持；精確 fx-50FH II 仍待原手冊。

### K11 — high：SD／REG 實鍵瀏覽、樣本 CL 及 S-VAR 選單不一致

**重現 SD min：** MODE4，`1 DT 3 DT SHIFT2 ▶1 EXE`。E-31 應讀 minX=1；本機讀平均值2，因 S-VAR 把五項塞同一頁、▶根本不切頁。其 maxX 第5項的 LCD number 也未能按照 `menuGrid` 的最多4項布局畫出。

**樣本重現：** 輸入1、3後 `AC ▼`，E-30 應讀 x1=1；本機無样本浏览状态。`SHIFT M+` 应 CL 刪當前 sample，樣本數2→1；本機仍2，走的是普通 memoryAdd(true)，不是 CL。REG S-VAR 手冊 E-32/E-34 的 `VAR / MINMAX / TYPE` 層級也沒有，TYPE目前錯放後續頁第6項。

**位置：** `calculator.ts:545-550,651-664,1620-1648`；`Display.tsx:144-169`；手冊 E-30/E-31/E-32/E-34。

**最小修正：** 為 SD/REG 加 active sample index及頻數子欄，REPLAY按樣本／Freq次序移動，EXE寫回修改，SHIFT DT刪sample。S-VAR按手冊分頁／層級；LCD grid不能接受多於合法項數而靜默截去。這裡不评判 regression算法，只查實鍵取結果的可達性。

### K12 — high：CLR 的確認、Setup、All 語義不對，不能依實機 reset 流程操作

**重現（以目前錯誤 SHIFT DEL 呼叫 CLR）：** `5 M+ SHIFT DEL 1 AC`。手冊 E-16 應等 EXE确认，AC取消、M仍5；本機選1立即清為0。CLR項目是 `Memory/Stat/All`，沒有 `Setup`；也不按SD/REG情境替換第一項。

儲存 P1=`1◢`、設定RAD/CMPLX，再 `SHIFT DEL 3 EXE`；E-1 All 应清 program data／全部記忆／setup并回COMP/DEG；本機P1仍存在、RAD/CMPLX仍保留。正確實機 SHIFT9 更完全不能打開CLR。

**位置：** `calculator.ts:561-570,1808-1819`；手冊 E-1、E-7、E-16、E-31。

**最小修正：** 在K01改鍵位後建立 CLR confirm狀態；Mem或Stat第一項隨模式、第二項Setup、第三項All。All完整初始化且包括programs；AC取消不得提前清資料。外加網站重置按钮可以存在，但不能代替實鍵流程。

### K13 — high：型號切換留下不支援公式／運行 generator／Ans continuation

**重現：** fx-50FH II `FMLA 0 1`，切fx-3650P II；`formulaRun.formula.id` 仍1，UI继续公式prompt，即使新型號沒有公式功能。執行`?→A:A◢`的等待prompt時切型號，`running.waiting`仍prompt，generator使用旧buildContext，但后续keypress用新model parse options。一般 `2 EXE` 後切型號，再按−，表達式被自动写成`Ans-`，不是新型号的fresh输入。

**位置：** `calculator.ts:1285-1295` 只清少量欄位，沒有 stopRun、formulaRun、justEvaluated、shift/alpha/hyp/pendingStore/pendingRecall；`Home.tsx:962-966` 只清教學徽章；`Display.tsx:243-259` 仍優先 render旧run。

**預期／來源：** 跨型號應用一致性不变量，並非Casio hardware切換規則（實機沒有此網站功能）。

**最小修正：** 把每個型號 state隔離，或明確共用哪些記憶；switch先中止当前run/公式，清全部entry/modifier/pending/edit状态，再載入另一型號合法state。確保舊generator的 scheduled callbacks不可復活。不能僅key重掛LCD元件。

### K14 — medium：輸入容量、scroll提示及合成 glyph 游標不是實機規則

**重現容量：** fx-3650P II 連按100個普通1鍵，全部接受成100字符。E-9的输入區容量是99bytes，剩10bytes应变flashing box；程式中的`insertDigit/insertToken`沒有容量檢查。**此測試只用普通單位數 digit，不推定多字母命令的通用token bytes，也不替程序容量制定一字一byte規則。**

**游標／scroll：** `expressionWindow` 用JS字串長度算offset；`lcdTextCells`卻把`⁻¹`及combining `x̄`合成一cell，二者單位不同，游標可能偏右。window可返回cursor16，但`drawLine1`只畫col0–15，尾端游標不会显示；缺E-8/E-9屏幕左右overflow符號、剩余容量boxcursor。

**位置：** `calculator.ts:711-751,2126-2135`；`lcd-font.ts:193-203`；`LcdCanvas.tsx:51-78`。

**最小修正：** 分別維持語義 token、輸入byte accounting與實際LCDcell索引；同一 cell segmentation用于显示與cursor定位，reserve overflow/cursor显示位置。99byte capacity與warning按精確手冊實作；fx-50FH II warning threshold未核實，不從PLUS的8bytes或3650的10bytes自行套用。

### K15 — low：OFF 不會完全熄滅 LCD，P2–P4 指示符沒有 renderer

**OFF公開頁面重現：** 在D/FIX亮着时 SHIFT AC，数字排清空但D/FIX仍亮；关机canvas还有 **321 nontransparent pixels**（612×222）。關機之後保留setup記憶不等於繼續畫setup indicators。

**P槽靜態定位：** `getIndicators()`可回P2/P3/P4，但 `drawIndicators`右側列表只有P1，故run其他slot不会畫對應indicator。原fx-3650照片清楚有P1/P2/P4狀態區，render不能用P1代替所有slot。

**位置：** `Display.tsx:180-202,214-219`；`LcdCanvas.tsx:264-277,310`；`calculator.ts:2144-2159`。

**最小修正：** off时傳空indicators；renderer加四個獨立program indicators並依slot狀態點亮。測試OFF要檢查真正painted pixels，SSR只有空aria文字不能證明熄屏。本審核已排除那種假陽性測試。

## 全部50鍵 main／SHIFT／ALPHA 實際動作盤點

下表是**HEAD實作**，不是正確實機規格。`—`表示沒有該層action，通常只取消modifier而無輸入；不能把它當成已核實真機no-op。各鍵在COMP／CMPLX／BASE DEC／BASE HEX／PROG／EDITOR六情境都有主、SHIFT、ALPHA trace，详见JSON。所有50個hit-area的數據從公開DOM記錄；照片上兩型號按鍵座標獨立，未发现缺少整个主键hit-area，但未實體量度每個邊緣命中區。

| ID／實鍵 | main實作 | SHIFT實作 | ALPHA實作／重要情境 |
|---|---|---|---|
| shift | toggle SHIFT、清ALPHA | 同一toggle | 同一toggle |
| alpha | toggle ALPHA、清SHIFT | 同一toggle | 同一toggle |
| up ▲ | menu移前；否則cursor到首 | — | —；未讀history/sample |
| down ▼ | menu移後；否則cursor到尾 | — | —；未讀history/sample |
| left ◀ | menu上一頁／contrast減；cursor-1 token | — | — |
| right ▶ | menu下一頁／contrast加；cursor+1 token | — | — |
| mode | MODE两頁 | SETUP六頁 | — |
| on | powered=true，清error/tokens/menu | — | — |
| prog | slot選單 | EXIT，未關programEditor | —；editor沒有◢ |
| fmla | 50FH公式，3650∫( | 3650 d/dx(；50FH Not available | —；50FH無實機黃色d/dx卻有tooltip |
| xinv | ⁻¹ | factorial | —；BASE沒直接LOGIC |
| xcube | ³ | ∛( | — |
| frac | fraction token | fracToggle（任務混淆） | — |
| sqrt | √( | ²（原照片無此SHIFT印字） | — |
| square | ² | — | 強制BASE DEC |
| pow | ^( | x√ token | 強制BASE HEX |
| log | log( | BASE LOGIC；否则10^( | 強制BASE BIN |
| ln | ln( | e^( | 強制BASE OCT；沒有實機e常數專用輸入 |
| neg (−) | '-' op | CMPLX∠；否则Not available | A；BASE字母轉digit可拋錯 |
| dms °′″ | ° postfix | — | B；未作結果DMS转换 |
| hyp | hyp=true | —（缺 inverse hyperbolic） | C |
| sin | sin(；hyp時sinh( | asin( | D |
| cos | cos(；hyp時cosh( | acos( | E（3650手冊變數只有A/B/C/D/X/Y） |
| tan | tan(；hyp時tanh( | atan( | F（3650只有綠HEX digit，不是一般變數） |
| rcl | pendingRecall | pendingStore | —；editor不能→ |
| eng | eng boolean toggle | eng=false | i；CMPLX應直接ENG |
| lparen | '(' | CMPLX arg(，否则% | — |
| rparen | ')' | Abs( | X |
| comma | ',' | CMPLX Conjg(，否则';' | Y |
| mplus | COMP記憶加；SD/REG DT | 記憶減（缺SD/REG CL） | M |
| 7 | digit7 | 50FH常數表；3650Not available | —；3650照片無CONST，應待核no-op處理 |
| 8 | digit8 | — | — |
| 9 | digit9 | —（缺CLR） | — |
| del | backward delete | CLR（應INS） | — |
| ac | clear entry／stop run | OFF | — |
| 4 | digit4 | — | — |
| 5 | digit5 | — | — |
| 6 | digit6 | — | — |
| mul × | × | nPr | — |
| div ÷ | ÷ | nCr | — |
| 1 | digit1 | SD/REG S-SUM；否则Not available | — |
| 2 | digit2 | SD/REG S-VAR；否则Not available | — |
| 3 | digit3 | 只modePROG P-CMD；否则Not available | — |
| add + | '+' | Pol( | display r∠θ |
| sub − | '-' | Rec( | display a+bi |
| 0 | digit0 | Rnd( | — |
| dot | decimal point | Ran# | — |
| exp | ᴇ exponent op | π | — |
| ans | Ans | DRG選單→轉stale result且改angle | — |
| exe | 普通evaluate／menu select／resume run | CMPLX Re⇔Im | —；editor應':'而非evaluate |

### 未使用功能及不確定的 no-op

本機的無action分支在 `calculator.ts:330-333` 會清SHIFT／ALPHA後返回；鍵上未標示的SHIFT／ALPHA是否完全no-op或應fallback主鍵，本次無實體机器，不能全面定論。但能確定幾個**有實機標示卻空缺／放錯**的功能：SHIFT9 CLR、SHIFT DEL INS、SHIFT hyp inverse、BASE直接LOGIC／radix／A–F、CMPLX直接i、程序editor `:`／`◢`／`→`。

`SHIFT7`在3650照片沒有CONST而實作回Not available；`SHIFT sqrt`在兩照片無x²卻輸入²；50FH的FMLA沒有黄色d/dx印字但tooltip一律加d/dx。不能為了迎合應用map改照片；應修正model-specific action／labels。在普通mode打開選單後，目前沒有统一阻止其他非數字token漏進選單背後buffer；只有数字shortcut有专门consume逻辑（`calculator.ts:372-393`）。此類menu-state no-op精確範圍仍需原手冊及實體補測，未把所有觀察强判成高severity。

## LCD 字型與幾何的已驗證／未驗證界線

数字0–9的seven-segment masks互异、基本负号／分數分隔／输出／关系符glyph均存在；原照片仍使用既定mount及overlay，不做重绘。10個合法數字的位置本身在畫布內，本次截图也顯示完整1234567890；核心截數原因是**格式化傳入超過10cell而renderer丟掉其餘cells**，不是需再縮小所有數字以掩蓋。

畫布的 `SEG` A/B/C/D/E/F映射存在，但 `Display.tsx:269` 對非純數字結果一律走text，所以HEX `FF`用小字dot-matrix，而非已有lower7seg masks。`suffix`／exponent／正負zero／分數溢位／DMS進位／100%的shape對齊仍需精確LCD手冊例與真機逐項比對。本審核沒有把CalcX字型註解“measured from real photos”當作驗證證據；`lcd-font.ts:1-4`是來源說明，不等於此應用已通過實體像素比較。

## 修正排序及交付閘門

先修 K07/K08/K09（LCD結果可看且不失真）、K02（未捕捉錯誤）、K03/K04（基本按鍵輸入）。再用同一state machine修K01/K05/K06/K11/K12，避免一堆互相衝突的特例。K13必须在任何公開宣稱「兩型號切換」驗收前完成。

修正後重跑此單主題64項斷言及1,800動作trace，并新增真正painted-pixel及screenreader一致性測試。對fx-3650P II按E頁碼逐條驗收；對fx-50FH II先補精確官方手冊或Casio確認，不能以PLUS／3650代為全數簽署。

**本審核沒有修改或發布任何修正，也沒有授權／執行GitHub＋Vercel最終發佈。** 發佈由父任務完成，而且只有修正與資料來源閘門完成後才能宣稱exact parity。

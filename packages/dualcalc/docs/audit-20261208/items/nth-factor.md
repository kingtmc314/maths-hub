# nth-factor（質因數分解）獨立審計

**結論：發現差異，不能認證兩款指定 Casio 機型完全相同。** 小整數及若干大合數的數學結果正確；但現有程式含未獲 fx-3650P II 手冊支持的命令／函數，合法整數會遇到引擎步數上限，而且 Calculator 完成時顯示額外的非質因數 `1`。

審計日期：2026-12-08（香港時間）。範圍只限 `nth-factor` 及其所需通用解析／執行／容量／顯示路徑。工作副本：`/home/ubuntu/dualcalc`，委派基準 HEAD `83946aa`。本次沒有修改應用程式、共用設定、Git 狀態、其他審計者檔案或任何機身照片；沒有發布 GitHub 或 Vercel。**沒有實體計算機；下文的機型證據是手冊／官方產品頁支持，不是實機驗證。** 網站 https://dualcalc.vercel.app 本次未用瀏覽器驗證，不能把本地結果當作線上已驗收。

## 1. 原程式、契約與數學

來源為 `/home/ubuntu/DualCalc-audit-20261207/programs.json` 中唯一讀取／測試的 `id: nth-factor`，對應 `/home/ubuntu/dualcalc/shared/programs.ts:369–388`：

```text
?→A
2→B
While A>1
If A-B Int(A÷B)=0:Then B◢:A÷B→A:Else B+1→B:IfEnd
WhileEnd
Stop
```

文件要求 **A 為大於 1 的整數**；輸入一次，按由小至大順序輸出每一個質因數，重複因數須重複輸出。輸出數量可變，不是固定一個；`84` 應有四個質因數畫面 `2,2,3,7`，質數應只有自己一次。沒有角度、頻率、日期或隨機數要求；應使用 COMP 執行模式。

在精確正整數算術且 `Int` 為截去小數部分時，`A−B×Int(A÷B)=0` 等價於 `B|A`。由 `B=2` 起：可整除就輸出 B 並除去它，不能整除才增加 B。因此重複因數可重複顯示，且試除不會跳過較小因數，輸出的 B 均為質數。這個論證有**有限精度與執行時間**前提，不能把它擴張成任意大小整數都可完成。

獨立期望值由測試腳本中的 **BigInt 精確整數試除**產生：迴圈僅至 `d² ≤ 剩餘 n`，逐次用整數餘數及除法取得因數，最後追加剩餘質數；沒有把模擬器輸出當作期望值。此期望值算法與被測程式的無上界逐一試除及 Decimal `Int` 路徑不同。

## 2. 可重現測試

腳本：[nth-factor.ts](/home/ubuntu/DualCalc-audit-20261207/tests/nth-factor.ts)。完整逐項結果：[nth-factor-results.json](/home/ubuntu/DualCalc-audit-20261207/tests/nth-factor-results.json)。執行摘要：[nth-factor-run.log](/home/ubuntu/DualCalc-audit-20261207/tests/nth-factor-run.log)。

```bash
cd /home/ubuntu/dualcalc
/home/ubuntu/dualcalc/node_modules/.bin/tsx \
  --tsconfig /home/ubuntu/dualcalc/tsconfig.json \
  /home/ubuntu/DualCalc-audit-20261207/tests/nth-factor.ts
```

必須使用原專案 tsconfig，因完整 Calculator 內部使用 `@/data/...` 路徑別名。所有應用引擎 import 是絕對路徑。Calculator 保存測試只用新建立的記憶體實例，腳本確認環境沒有 `localStorage`，未寫入使用者設定或應用資料。

- `runProgram` 共 **493 次**：476 次合法輸入測試中，470 次完成且因數逐項正確，6 次差異為三個輸入在兩種機型解析設定下各失敗一次；另 16 次域外觀察，以及一次移除 Stop 的測試副本實驗。
- `2..200` 每個整數在兩種解析設定全面測試，**398/398 通過**。
- 25 個正常變化各測兩種解析設定，50/50 通過；另以非零／負值初始記憶體及 DEG/RAD/GRA 交叉測 `84、97、994009`，18/18 通過。
- 兩個完整 Calculator 記憶體實例執行 `84`，均重現最後画面 `1`。四個程式區各存同一 `nth-factor`，皆成功並共用累計 220 B **估算值**。
- runner 本身限 200,000 步（`runner.ts:26–32`），測試另限最多 1,000 個事件、捕捉錯誤並終止 generator；沒有不設上限的危險執行。報告中的 `lastTick` 是最後收到的 tick，不是精確總步數。
- 測試退出碼 0 表示審計腳本順利完成、預期差異成功收集，**不表示全部程式或全部測試無錯**。

兩種機型解析設定的代表結果如下；數值期望完全一致：

| A | 獨立期望 | 實際 print 輸出／錯誤 |
|---:|---|---|
| 2 | 2 | 2 |
| 25 | 5,5 | 5,5 |
| 84 | 2,2,3,7 | 2,2,3,7；Calculator 完成後另顯示 1 |
| 97 | 97 | 97 |
| 121 | 11,11 | 11,11 |
| 360 | 2,2,2,3,3,5 | 相同 |
| 994009 | 997,997 | 相同 |
| 65521 | 65521 | 相同，lastTick=196000 |
| 65536 | 2 重複 16 次 | 相同 |
| 65537 | 65537 | 相同，lastTick=196000 |
| 66667 | 163,409 | 相同；這不是質數，不能用它推斷質數臨界點 |
| 99991 | 99991 | 無因數輸出，Memory ERROR |
| 100003 | 100003 | 無因數輸出，Memory ERROR |
| 199982 | 2,99991 | 只輸出 2，Memory ERROR |
| 100160063 | 10007,10009 | 相同 |
| 9999999999 | 3,3,11,41,271,9091 | 相同 |
| 10¹² | 2 重複 12 次、5 重複 12 次 | 相同 |
| 10¹⁵ | 2 重複 15 次、5 重複 15 次 | 相同 |
| 562949953421312=2⁴⁹ | 2 重複 49 次 | 相同 |

零、1、負數與小數不是文件允許輸入，**沒有列作數學失敗**：`0、1、−1、−84、0.5` 無 print 且正常結束；`1.5、2.5、84.5` 在 200,000 步後 Memory ERROR。這是缺乏域外防護的觀察，不要求正整數分解程式為小數產生質因數，也沒有把文件明示無效輸入的 Math ERROR 誤算作 bug。

## 3. 發現與最小建議修正

### F1 — 高：無手冊支持的 `Int(`／`Stop`，卻標示兩機型相容

**重現：**執行上述腳本；容量摘要給出 55 B 估算值及 `claimedModels=[fx-50FHII,fx-3650PII]`。`saveProgram('P1', code, 'COMP')` 在兩種模型都返回 `{ok:true}`，tokenizer 接受 `int`，parser 接受 `Stop`。

**預期：**要宣稱 fx-3650P II 可照抄，整個程式只能用該型號可輸入的數學功能及程式命令。其官方手冊 E-46–E-52 自述提供每個可用程式命令的詳細資料，列有 `While/WhileEnd、If/Then/Else/IfEnd、Break`，**沒有 Stop**；E-17–E-24 科學功能及 E-53 優先次序沒有 `Int(` 的功能／輸入方法。沒有根據把這兩個桌面模擬器擴充當成該機器的手冊支持語法。缺少精確 fx-50FH II 指令手冊時，亦不應宣稱雙機型完全相容。

**實際：**`shared/programs.ts:378,380` 使用這些構造，`programFits` 只看容量及可選模型名單，未驗證指令。這不是因為結構化 While 或 If 不受 fx-3650P II 支持；這些結构是手冊明確支持的。`B Int(...)` 的省略乘號本身不是問題，問題在 `Int` 函數沒有該型號手冊支持。**未曾觀察實機的 Syntax ERROR，也不把手冊未列當作實物錯誤畫面已證實。**

**精確位置：**`/home/ubuntu/dualcalc/shared/programs.ts:375–380,79–85`；`/home/ubuntu/dualcalc/client/src/engine/tokenizer.ts:35–36,72`；`/home/ubuntu/dualcalc/client/src/engine/program/parser.ts:122–124`；`/home/ubuntu/dualcalc/client/src/engine/evaluator.ts:387–389`。

**最小建議：**先撤回此項的無條件雙機型相容標示／改成待核實。刪除 `Stop`，但須一併處理 F3 的終了輸出，不能單純刪去後算修好。`Int` 判斷可暫改為以 COMP 支持的整數減法與 While 求餘數，例如每次設 `A→C`，在 `While C≥B` 中做 `C−B→C`，再用 `C=0` 判斷；這需一個額外變數 C，而且是未測試的修正方向，可能更慢，不能直接宣稱已修妥。較好的正式修正應採手冊確認的有效率整數算法、驗證數域及回歸測試，再恢復相容標示。精確 fx-50FH II 語法仍需補證。

**依據：**官方 fx-3650P II 手冊「Scientific Function Calculations」E-17–E-24、「Command Reference」E-46–E-52、「Calculation Priority Sequence」E-53，[官方 PDF][1]；精確 fx-50FHII 官方頁只確認 BASIC-like、`:/◢` 及容量，沒有完整指令表，[產品頁][2]。

### F2 — 中：合法五／六位整數無法分解完成，且錯誤稱為 Memory ERROR

**重現：**A=`99991` 或 `100003`；兩種設定均沒有因數 print，在 `lastTick=200000` 後 `Memory ERROR`，最終 A 未變、B=`66668`。A=`199982` 只印 `2`，最終 A=`99991`、B=`66666`，同樣失敗。

**預期：**`99991→99991`、`100003→100003`、`199982→2,99991`。這些是文件允許的普通整數；錯誤不是輸入無效、除零、超出390/680 B或數值過大。`99991` 和 `100003` 的質性由獨立 sqrt 邊界 BigInt 試除確認。

**實際與原因：**`While A>1` 在最後剩餘質數時仍令 B 一個一個增加至 A，成本隨剩餘質數線性上升，觸發通用引擎硬性 200,000 步。對相當小的合法值已發生，因此不是只有抽象極大值的效能疑慮。

**精確位置：**`/home/ubuntu/dualcalc/shared/programs.ts:377–379`；`/home/ubuntu/dualcalc/client/src/engine/program/runner.ts:26–32,104–119`。

**最小建議：**在試除迴圈加入已試過所有較小因數的判斷 `B²>A`：此時 A 即為剩餘質因數，可 `A◢` 後以手冊支持的 `Break` 離開，不再增加 B 至 A；並結合 F1 更換整除測試。保留合理安全上限，避免只提高／刪去上限形成無界計算；超限應明示「計算步數限制」而非暗示程式存儲記憶體不足。文件應說明可驗證整數範圍與時間限制。修正後重跑上表。

**依據：**數學：若合數 A 沒有小於等於 √A 的質因數即矛盾；程式契約 `shared/programs.ts:381–385`；手冊 While/Break 語法 E-49 及數值精度 E-54，[官方 PDF][1]。手冊沒有為此程式規定 200,000 步，這是應用程式自設限制，不是已驗證的 Casio 硬體限制。

### F3 — 中：讀完 `84` 的最後質因數後，完成畫面變成非質因數 `1`

**重現：**完整 Calculator 記憶體實例執行 P1，輸入 `84`，四次暫停畫面為 `2、2、3、7`；在 `7` 畫面再按一次 EXE／`resumeRun()` 完成，`state.running=null`，`resultText.main='1'`、`Ans='1'`。兩型號相同。

**預期：**圖庫承諾只逐個顯示質因數，讀完即完成；應保留最後因數 7 或以非數值完成狀態結束，而非顯示 1，因為 1 不是質因數。此為圖庫數學輸出／介面契約，不把含不支持命令的原碼當成已存在的實機可執行程式來推測螢幕。

**實際與原因：**最後一次印 B 之後仍執行 `A÷B→A`，`lastValue=1`。`Stop` 只抑制 runner 的末尾 print，但 `done` 仍攜帶 `lastValue`；Calculator 在 done 時無條件把它寫到結果及 Ans，因此現有單例函式庫測試只收 print 就漏掉這個額外畫面。只刪 `Stop` 的測試副本更直接產生五個 print `2,2,3,7,1`，所以修正 F1 需注意這條路徑。

**精確位置：**`/home/ubuntu/dualcalc/shared/programs.ts:378,380`；`/home/ubuntu/dualcalc/client/src/engine/program/runner.ts:69–74,228–230,246–249`；`/home/ubuntu/dualcalc/client/src/engine/calculator.ts:2067–2072`。

**最小建議：**對已輸出／暫停過的分解程式，完成事件不要再用未輸出的賦值覆蓋結果畫面；明確區分 `done` 的内部值與用戶可見輸出。若採程式局部修正，需在最終分支避免最後 print 後又有會被顯示的中間賦值，并移除不支持命令；加入本次 Calculator 級回歸測試。不可粗略禁止所有程式的最後結果顯示，因手冊 E-43–E-44 的無 `◢` 單一計算程式仍需顯示正常結果。

**依據：**程式輸出／用途 `shared/programs.ts:373,382–385`；1 不是質數的定義；手冊 E-47 的 `◢` 顯示／暫停語義及 E-43–E-44 普通程式例，[官方 PDF][1]。

## 4. 模型、初始記憶體、容量及材料限制

**角度與初始記憶體：**兩種省略乘法設定都測試；本程式的 `B Int(A÷B)` 不涉及已知不同的除法／省略乘法混合優先順序。輸入會覆寫 A，程式自行設 B=2，因此不需要 `ClrMemory`；非零負值初始 A/B/C/D/E/F/X/Y/M、DEG/RAD/GRA 下的測試正確，C/D/E/F/X/Y/M 保持原值。正常分解完 A=1、B=最後因數，會污染 A/B，這是程式正常工作記憶體，不是未初始化錯誤。Ans 不能宣稱完全一致：Calculator 實际結束寫入 1（F3），而官方手冊 E-48 明述關系比較會把真假值存入 Ans；本次沒有為含未支持命令的程式建立實機 Ans 序列證據。

**390/680 B：**fx-3650P II 手冊 E-43 證實總共390 B、最多四區共用；fx-50FHII 官方頁證實680 B、四區。應用 `programBytesUsed()` 累計 P1–P4，`saveProgram()` 用「其他區用量＋新程式」對比模型上限（`calculator.ts:1932–1943,1958–1969`），所以這條共用容量邏輯没有把容量誤當每區容量。此程式估算55 B，四份共220 B。**55 B 不是實機量得／手冊逐 token 表證明的長度。** `bytecode.ts:4–7` 聲稱成本来自已刊指令長度，但取得的官方手冊沒有完整 token-byte 規則；命令、函數、换行／冒號及區域開銷仍待驗證。不用 JavaScript 字串長度、UTF-8 長度或「每個 token 一 byte」推論相容。單靠估算少於上限，不能抵消 F1 的命令相容問題，也不認證實機精確剩餘容量。

**數值範圍：**fx-3650P II 手冊 E-54 指內部15位有效數字；測試大數只是示例，不證明所有15位整數或所有可輸入科學記數法皆可精確分解。核心得出的合法五位數失敗不受這項不確定性影響。`10¹⁵` 可快速分解，也說明失敗不是簡單按輸入數字大小判定。

**精確 fx-50FH II 手冊缺口：**本次複用已核實來源報告，没有新增網頁研究。fx-50F PLUS 官方指南是不同標籤的比較材料，不可靜默當成 fx-50FH II 手冊；因此只有產品頁明示的容量／區數／`:/◢` 可歸屬精確型號。沒有完全命令表、每 token 長度、真實機器照片操作或硬體測試，故無法聲稱 `Int`、`Stop`、終了輸出或精度的 fx-50FH II 實機規則已驗證。

## 5. 來源

- [1] Casio **fx-3650P II User's Guide**：E-17–E-24 科學功能、E-43–E-45 程式模式與共用容量、E-46–E-52 指令、E-53 優先順序、E-54 精度。已核實官方下載；本地 `/home/ubuntu/DualCalc-audit-20261207/sources/fx-3650PII_EN.pdf` 及 `.txt`。[官方 PDF][1]
- [2] Casio **FX-50FHII** 精確型號產品頁：四程式區、680 B、Multi-statement/Output `:/◢`。[官方頁][2]
- [3] 已完成來源審計與缺口說明：[manual-sources.md](/home/ubuntu/DualCalc-audit-20261207/manual-sources.md)。PDF 提取可能損壞 `◢/⇒/≥/≤`，本報告引用已核實符號，沒有以損壞文字推導語法。

[1]: https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf
[2]: https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/

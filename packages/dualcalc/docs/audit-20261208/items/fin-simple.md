# fin-simple（單利本利和）獨立唯讀審核

## 結論

**狀態：differences-found。** 單利公式本身正確；25 組正常、零值、符號、分數年期及可表示的大數輸入，在兩種乘法優先次序設定 × DEG/RAD/GRA 共 **150 次全部通過**。另有 5 組計算器範圍案例 × 6 種設定共 **30 次差異**：共用引擎未依 fx-3650P II 官方手冊拒絕超範圍輸入／中間結果／最終結果。原始程式碼另有真機抄錄所需的分隔符資訊缺漏。

這不是「已通過所有輸入」或「已做實機驗證」。本次沒有實體計算器；fx-3650P II 結論以已核實官方手冊及本地引擎測試支持。fx-50FH II 完整官方手冊尚未核實，不能把 fx-50F PLUS 的規則直接當成 fx-50FH II 規格。

## 範圍、版本與保護

- 唯一受審核程式：`fin-simple`，來源 `/home/ubuntu/DualCalc-audit-20261207/programs.json` 的該筆紀錄，與 `/home/ubuntu/dualcalc/shared/programs.ts:722–737` 一致。
- 本地版本：`/home/ubuntu/dualcalc`，HEAD `83946aa`；開始及完成測試時 `git status --short` 均為空。
- 僅閱讀此程式、必要的共用解析／執行／數值引擎及官方來源檔；沒有執行其他程式庫項目的測試。
- 沒有修改應用程式、共享設定、Git、其他審核者檔案或任何機器照片。隔離 `Calculator` 測試只使用 Node 行程內狀態，明確拒絕存在 `localStorage` 的環境。
- 沒有提交或部署；私人 GitHub `kingtmc314/dualcalc` 與 `https://dualcalc.vercel.app` 的內容一致性及線上 UI 不在本次已驗證範圍。

## 程式與數學

目前程式：

```text
?→A:?→B:?→C
A(1+B C÷100)
```

輸入次序為 A＝本金 P、B＝年利率 r（百分數）、C＝年數 n；最後一個表達式計算並顯示一個結果。依單利定義，每年利息是 `P×r/100`，n 年累計利息是 `P×r×n/100`，本利和為：

```text
FV = P + P×r×n/100 = P×(1+r×n/100)
```

因此程式公式正確，沒有誤用複利，也沒有月複利次數或日期規則。`C=0.5` 表示半年；若使用者有月份或日數，必須先按自行選定的年期基準換成年數。此程式沒有 ACT/365、ACT/360、閏年或計息頻率輸入，不能自行替它加入這些語義。

### 已核對的輸入／輸出與狀態

| 項目 | 結果 |
|---|---|
| AST | `prompt, prompt, prompt, expr`，四個敘述 |
| 輸入 | 恰好三次提示 `A,B,C`，與文件相符 |
| 輸出 | 正常案例恰好一個實數本利和，與文件相符 |
| 角度 | DEG、RAD、GRA 均相同；無三角函數，不需要加入 Deg/Rad/Gra |
| 初始記憶 | A/B/C 全部先輸入覆寫，無需清零；以所有變數預置非零及 Ans=-777 驗證 |
| 執行後記憶 | A 保留本金、B 保留利率、C 保留年數；D/E/F/X/Y/M 不被改動 |
| Ans | 單獨 runner 的 ctx.ans 不會由此程式直接覆寫；實際 Calculator 層正常結果會更新 Ans，例如 1100 |
| 輸出名稱 | 文件「本利和 A」中的 A 是公式結果符號；程式沒有 `→A` 寫回，不能宣稱變數 A 已變成本利和 |
| 執行模式 | COMP。隔離 Calculator 案例用 COMP 建立程式；未聲稱適用 BASE 等所有模式 |
| 結構化指令 | 沒有 If/For/While/Isz/Dsz/Stop/ClrAll 等指令，沒有這些指令的程式特定相容性問題 |

文件只要求百分數及年數，沒有明列 `P≥0`、`n≥0` 或排除負利率。本次負本金／負年數按公式的代數延伸測試，**不把未限制負數判為 bug**；負年數不是一般正向投資期間，可補充說明但不必為保持代數功能而新增強制拒絕。

## 測試方法與再現

測試腳本：`/home/ubuntu/DualCalc-audit-20261207/tests/fin-simple.ts`。

```bash
cd /home/ubuntu/dualcalc
/home/ubuntu/dualcalc/node_modules/.bin/tsx \
  --tsconfig /home/ubuntu/dualcalc/tsconfig.json \
  /home/ubuntu/DualCalc-audit-20261207/tests/fin-simple.ts
```

本次結束碼為 **1**，代表下面的差異成功被測試捕捉，不是測試啟動失敗。完整紀錄是 `tests/fin-simple.log`，逐例資料與狀態是 `tests/fin-simple-results.json`。

期望值由腳本呼叫 **Python `fractions.Fraction`**，獨立計算 `P + P*r*n/100` 的精確有理數，再用 Python `decimal` 160 位工作精度產生 10 位有效數字的 NORM1 參考顯示；不是把模擬器輸出記成期望。正常 raw-value 比較容許 `5×10^-14×|期望| + 10^-110`，並另比對顯示值。此容差不是宣稱每一步已與晶片的內部捨入逐位相同。

每次 runner 呼叫有 128 次 generator.next 上限及 tick 超過 4000 的審核停止條件；引擎另有 200,000 step 內建上限。所有正常程式實際只產生 5 次事件（3 prompt、1 print、1 done），無迴圈或無界危險輸入。另做 8 次行程內 Calculator 整合案例、1 次清零記憶案例及1次換行轉冒號等價案例。

### 正常／有效範圍內案例（每列在 6 種設定均通過）

以下「期望＝實際」是 NORM1 顯示值；完整 raw 值見 JSON。

| 案例 | P | r（%） | n（年） | 期望＝實際 |
|---|---:|---:|---:|---:|
| 文件例子 | 1000 | 5 | 2 | 1100 |
| 分數利率及年期 | 25000 | 3.75 | 2.5 | 27343.75 |
| 小數本金 | 9876.54 | 4.125 | 0.75 | 10182.09546 |
| 零本金 | 0 | 8 | 30 | 0 |
| 零利率 | 1234.56 | 0 | 30 | 1234.56 |
| 零年期 | 1234.56 | 8 | 0 | 1234.56 |
| 全零 | 0 | 0 | 0 | 0 |
| 負利率 | 1000 | -5 | 2 | 900 |
| 本利和恰好為零 | 1000 | -100 | 1 | 0 |
| 本利和為負 | 1000 | -200 | 1 | -1000 |
| 負本金 | -1000 | 5 | 2 | -1100 |
| 負年期（代數延伸） | 1000 | 5 | -2 | 900 |
| 利率及年期皆負 | 1000 | -5 | -2 | 1100 |
| 三個輸入皆負 | -1000 | -5 | -2 | -1100 |
| 四分之一年 | 1000 | 12 | 0.25 | 1030 |
| 六個月先轉為半年 | 1000 | 12 | 0.5 | 1060 |
| 小額本金 | 0.01 | 5 | 0.25 | 0.010125 |
| 微小利率 | 1000000 | 0.000001 | 100 | 1000001 |
| 大本金 | 1e50 | 5 | 2 | 1.1e50 |
| 大年數 | 1 | 0.0001 | 1e20 | 1e14 |
| 接近指數上限 | 1e99 | 1 | 1 | 1.01e99 |
| 手冊一般範圍上限 | 9.999999999e99 | 0 | 1 | 9.999999999e99 |
| 手冊一般範圍下限 | 1e-99 | 0 | 1 | 1e-99 |
| 精度小數 | 123456789 | 0.123456789 | 0.123456789 | 123475605.8 |
| 大負本金 | -1e50 | 7.25 | 3.5 | -1.25375e50 |

補充 raw 值：小數本金例期望及實際均為 `10182.09545625`；大年數例 raw 均為 `100000000000001`，10 位顯示為 `1e14`；精度例精確期望為 `123475605.76371789154860897069`，引擎 raw 為 `123475605.763718`，合理的有限精度差異，顯示均為 `123475605.8`，**不列為 bug**。

## 發現 F1 — high：超範圍中間值未觸發 Math ERROR，最終溢位也只改顯示字串

### 手冊要求

fx-3650P II 官方手冊「Calculation Ranges, Number of Digits, and Precision」，印刷 **E-54**（PDF 第55頁），一般輸入／輸出範圍為零或 `±1×10^-99` 至 `±9.999999999×10^99`，內部15位。

「Error Message Reference — Math ERROR」，印刷 **E-56**（PDF 第57頁），明列：**中間結果或最終結果超出可用範圍、或輸入超出輸入範圍**，應發出 Math ERROR。已直接檢視原 PDF 頁面，不只依賴文字擷取。

來源：[Casio fx-3650P II User’s Guide](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf)。Ans 在錯誤時不應改變的規則見同手冊 **E-14，Ans Update and Delete Timing**。

### 再現與實際差異

| P,r,n | 獨立數學結果／超界點 | 手冊期望 | runner 實際 | Calculator 整合觀察 |
|---|---|---|---|---|
| `1,1e99,10` | `r*n=1e100` 超界；精確最終 `1+1e98` | Math ERROR | 正常 print `1e98`，沒有 error event | 正常顯示 `1×10^98`、error=null、Ans=`1e98` |
| `1,1e60,1e40` | `r*n=1e100` 超界 | Math ERROR | 正常 print `1e98`，沒有 error event | 此列測 runner，未另測 Calculator |
| `0,1e99,10` | 即使 P=0，括號內仍先算出超界中間值 | Math ERROR | 正常 print `0` | 顯示0、error=null |
| `1e99,900,1` | 最終 `1e100` 超界 | Math ERROR | print raw=`1e100`；格式字串才是 Math ERROR | error=null，Ans 被寫成 `1e100`，按繼續後正常 done |
| `1e100,0,1` | 本金輸入本身超出範圍 | Math ERROR | 接受輸入、print raw=`1e100`；格式字串為 Math ERROR | 此列測 runner，未另測 Calculator |

5 列在2種解析 × 3角度均相同，合計30次。此處 **Math ERROR 是預期的正確計算器行為**；不是把無效輸入應報錯列為「單利公式不正確」。差異在於引擎接受它並正常繼續，尤其前三列甚至給出看似完全正常的答案。

### 精確位置

- `client/src/engine/complex.ts:19–26`，`cMul` 僅做 round15，未驗證乘積範圍；本程式的 `B C` 即走此路徑。
- `client/src/engine/complex.ts:5–9,29–40`，加法／除法也只作有限精度處理及除零檢查。
- `client/src/engine/program/runner.ts:89–98`，prompt 接受 Scalar 並立即寫變數，未驗證輸入範圍。
- `client/src/engine/numeric.ts:160–169`，最後顯示時才把超大指數轉成 `main: "Math ERROR"`，沒有拋出 CalcError。
- `client/src/engine/calculator.ts:2028–2035`，收到 print 即寫 result、Ans；顯示字串 Math ERROR 不會形成真正錯誤狀態。`2060–2070` 的 done 流程仍可正常結束。
- `shared/programs.ts:728–729` 是觸發此共用引擎缺陷的 fin-simple 表達式。

### 最小修正方向

不改單利公式來掩蓋差異。為 fx-3650P II 加入可重用的手冊範圍檢查：在 prompt／輸入求值及各基本運算結果產生時，對已證實超上限的值拋出 `CalcError("Math ERROR")`，在進入下一步或寫入錯誤結果的 Ans 之前中止。保留正常150例並使這5組錯誤例真正發出 error event。低於 `1e-99` 的下溢實機細節尚未測得，不宜順便虛構一律置零或一律報錯的硬體規則；應另依 exact-model 手冊／實機確認。fx-50FH II 的範圍規則也須另補官方證據，不可只用 PLUS 手冊認定。

## 發現 F2 — medium：真機抄錄版缺少明示的第三個 `:`，模擬器自動翻譯了換行

這是**程式表示／抄錄相容性問題**，不是已做真機執行所得的 Syntax ERROR。

`shared/programs.ts:728–729` 在 `?→C` 之後只有換行，原始文字只有2個冒號。模擬器 `client/src/engine/tokenizer.ts:176–181` 卻把換行翻譯成第三個 colon token；`client/src/pages/Library.tsx:127–129` 直接複製 `program.code`，並於 `220–222` 原樣標示為「CASIO 程式碼」。此項 usage 只說百分數，沒有告知換行在真機上必須輸入 `:`。

fx-3650P II 官方手冊 **E-46，Inputting Special Program Commands／Basic Operation Commands** 指定分隔符為 `:`，在程式編輯器按 EXE 輸入；語法是 `{statement}:{statement}`。同手冊 **E-8，Omitting the Multiplication Sign** 支持 A 接括號及 B 接 C 的隱式乘法；本程式沒有造成兩機優先次序歧義的除數相鄰變數情形。fx-50FH II 官方產品頁也明確列出 `:` 作 multi-statement command，但該頁不能替代完整指令手冊。

來源：[fx-3650P II 官方手冊](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf)，E-8、E-46；[fx-50FH II 官方產品頁](https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/)。

**期望：** 提供可以逐符號抄入真機、分隔指令齊全的版本，或明示「每一換行在真機須按 EXE 輸入 `:`」。

**實際：** 原文依靠模擬器特有的換行轉冒號，而不是字面相同的真機程式。無硬體在場，沒有聲稱「真機接受換行」或「已觀察真機 Syntax ERROR」；手冊所支持的是需輸入真正分隔符。

最小程式特定修正是把換行直接換成冒號，保留同一公式：

```text
?→A:?→B:?→C:A(1+B C÷100)
```

本次測試以 `25000,3.75,2.5`、RAD、高優先隱式乘法驗證，原碼及上述標準化版本均輸出 `27343.75`，估算均為23 B，無需新增未被手冊支持的命令。或保留排版換行，另在抄錄／複製版本作明確轉換與說明。

## 真機指令與容量判定

### fx-3650P II：手冊支持到哪裡

A/B/C 均屬手冊 **E-16「Using Variables」** 的六個變數 A/B/C/D/X/Y；`?→變數`、`:` 為 E-46 支持的基本指令；普通四則、括號及相關省略乘號語法支持計算式。**沒有使用 E-52「Functions Not Supported in Programs」所排除的結果格式轉換、Re⇔Im、全清或 Setup clear。** 正規化換行為冒號之後，沒有找到這個程式特定的其他不支援指令。

**E-43「Program Memory」** 明列390 bytes總容量，四個程式共享，不是每格390 B。應用 `programCapacity`／model 設定為390與680，`Calculator.saveProgram` 在 `calculator.ts:1967–1969` 以其他槽已用量加上新碼檢查共享容量；本次只讀該邏輯，沒有新增容量填滿測試。

### fx-50FH II：未核實範圍

[官方 exact-model 產品頁](https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/) 支持680 bytes、四個程式區及冒號／输出命令的存在。完整下載手冊、詳細提示／記憶／優先次序／錯誤規則尚未取得。當前 app 的 same-priority 解析設定在測試中得到正確數學答案，**不等於證明 exact fx-50FH II firmware 的全部規則**。本程式只需 A/B/C 三個變數；產品頁變數數量有七／九不一致，仍不據此作完整規格認定。

### byte 估算

`estimateTokenBytes(tokenize(code,{program:true}))` 為 **23 B**；`programFits` 對兩個型號均回傳 true。此為**應用估算值**，不是 UTF-8 長度，也不是經真機計量的byte值。已檢查手冊沒有完整 per-token byte-length table，`bytecode.ts:4–7` 的「published instruction lengths」說法不能被本次來源獨立證實。

23 B 遠低於兩個標稱總容量，但在嚴格同機要求下，不能把「估算23 B」升格為「已精確證明真機23 B」。沒有發現 fin-simple 明確的容量超限證據；若其他槽佔滿，仍需受共享390／680 B限制。精確token成本、槽位開銷及真機剩餘容量顯示保留未驗證。

## 尚未解決與未聲稱事項

1. 沒有物理 fx-3650P II 或 fx-50FH II，所有「真機期望」都是注明機型的手冊推導，沒有物理驗證。
2. fx-50FH II exact 官方完整手冊來源缺口仍在；未以 fx-50F PLUS／fx-50F II 手冊偷換型號。
3. 未測下溢、所有可輸入15位數字的取消誤差、FIX/SCI/分數顯示、COMPLEX/BASE模式或所有初始設定；普通150例通過不是全域證明。
4. Calculator 最後無顯式 `◢` 的表達式仍被共用 runner 轉成 print，畫面會顯示 `EXE ▶` 並等待一次 resume；整合測試記錄了此行為，但本次沒有足夠實機終止狀態證據，**不另立確認缺陷**。
5. 未驗證精確真機token bytes，也未核對 GitHub／Vercel已部署版本或變更任何照片。

## 主要引用

- [Casio fx-3650P II User’s Guide](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf)：E-8（省略乘號）、E-14（Ans）、E-16（變數）、E-43–E-44（共享容量及無輸出命令範例）、E-46–E-47（基本程式指令）、E-52（程式排除項目）、E-53–E-54（優先次序、範圍和精度）、E-56（Math ERROR）。
- [Casio fx-50FH II 官方產品頁](https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/)：680 bytes、四區、冒號／輸出命令；非完整程式手冊。
- 共用來源辨識及限制紀錄：`/home/ubuntu/DualCalc-audit-20261207/manual-sources.md`。

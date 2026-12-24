# tri-area：兩邊夾角三角形面積單項審核

## 結論與範圍

**狀態：發現差異（differences-found）。** `½AB sin(C)` 的數學公式正確，正常有效三角形、兩邊互換、分數／小數、不同角度單位及有效大小量級的測試通過。這不等於已達到 Casio 兩款機型的完整一致性：以 **fx-3650P II 官方手冊**為依據，可重現中間結果溢位、最終溢位錯誤狀態及正弦函數輸入範圍方面的差異；輸入說明亦把 C 標作「度」，卻不強制 Deg。

本報告只審核 `tri-area`，來源為 `/home/ubuntu/DualCalc-audit-20261207/programs.json` 中該 id，並對照 `/home/ubuntu/dualcalc/shared/programs.ts:553–568`；相關共用引擎僅作只讀檢查。應用版本採用委派時提供的 HEAD `83946aa`，未修改程式來源、共用設定、Git、其他審核者檔案或任何機器照片。本審核沒有部署 GitHub 或 Vercel，亦沒有把本地引擎測試說成線上網站端對端測試。

**證據級別：手冊支持＋軟體重現；沒有實體 fx-3650P II／fx-50FH II 可供驗證。** 精確型號 fx-50FH II 的完整官方手冊尚未找到；不得將 fx-50F PLUS 的規則當作 fx-50FH II 已核實規格。

## 程式合約與數學驗證

目前程式：

```text
?→A:?→B:?→C
AB sin(C)÷2
```

共有 **3 次輸入（A、B、C）及 1 個數值輸出（面積）**。`inputs` 有兩條說明文字，不表示只要求兩個數值。程式沒有迴圈、標籤、條件或結構化命令，也沒有統計頻率、日期或隨機狀態依賴。

獨立推導：取 A 作底，另一邊 B 在垂直於底邊方向的高度為 `B sin(C)`，故面積 `S=A·B sin(C)/2`。對普通非退化三角形，應有 `A>0`、`B>0`，且內角範圍依單位為 `0<C<180`（Deg）、`0<C<π`（Rad）或 `0<C<200`（Gra）。在這個範圍中面積非負，不需要 `Abs`。不能用負邊長或反角得到的負值，反過來宣稱公式有錯；它們是超出幾何定義域的診斷輸入。

程序只把輸入寫入 A、B、C；不讀入它們的舊值，不要求事先清除記憶體。測試將所有 A–F、X、Y、M 及 Ans 設為非零，再驗證 A、B、C 被覆寫，其餘六個變數保留。重複在同一 context 執行不同三角形，亦不受前次 A、B、C 影響。獨立 `runProgram` 不更新 `ctx.ans`，但 Calculator 整合路徑在 print／done 更新 Ans；正常例子整合測試確認最後 Ans 為 3，不能把純 runner 的 Ans 未更新誤報為本程式錯誤。

## 測試方法與可重現命令

測試檔：[`tri-area.ts`](/home/ubuntu/DualCalc-audit-20261207/tests/tri-area.ts)。完整逐例紀錄：[`tri-area.results.json`](/home/ubuntu/DualCalc-audit-20261207/tests/tri-area.results.json)；文字紀錄：[`tri-area.run.log`](/home/ubuntu/DualCalc-audit-20261207/tests/tri-area.run.log)。

```bash
cd /home/ubuntu/dualcalc
/home/ubuntu/dualcalc/node_modules/.bin/tsx \
  /home/ubuntu/DualCalc-audit-20261207/tests/tri-area.ts \
  > /home/ubuntu/DualCalc-audit-20261207/tests/tri-area.run.log 2>&1
```

預期值不是抄錄模擬器：測試以 Python 標準庫 `decimal` 的 **120 位工作精度**，用 Machin 恆等式 `π=16 arctan(1/5)−4 arctan(1/239)`、反正切級數及角度約化後的正弦 Taylor 級數獨立計算。Deg/Gra 的整倍數半周另使用精確數學零。這些是高精度數學參考值，不是假造的 Casio 顯示值。一般數值斷言採 `1e-9·|expected|+1e-12`；極小有效結果設定絕對容差為零，避免把錯誤的零輸出誤判合格。接近正弦零點、精確退化及 underflow 列作觀察，不以高精度 oracle 取代尚未驗證的硬體誤差規則。

共有 **37 組輸入 × 2 個現行 parser 優先序設定 = 74 次 runner 執行**：52 個數值合約通過、7 個 fx-3650P II 手冊錯誤狀態斷言發現差異、15 個觀察項。52 個通過包含幾何域外的「字面有號公式」診斷，並非聲稱所有 52 個都是有效三角形。另有 4 次同 context 重複執行、8 次 Calculator 無持久化整合執行及 2 個四格容量檢查。

測試使用絕對 engine imports。每次 runner 最多接受 100 個 generator event，遇 tick 的 statement 數超過 10,000 即停止；引擎本身還有 200,000 statement cap。所有本例最多只觀察到 5 個 event，沒有無限迴圈。所有錯誤／例外都有 catch 與 generator 終止。Calculator 整合只在 Node 的新物件內存入程式，確認 `localStorage` 不存在，沒有寫入使用者瀏覽器儲存或應用檔案。測試流程完成的 exit code 為 0，**不表示相容性斷言全數通過**，差異明載於 JSON 和文字紀錄。

### 代表性數學結果

以下實際值為目前軟體的 NORM1 顯示；科學記號包含指數，不只比較 mantissa。

| 輸入 A,B,C | SETUP | 獨立預期值 | 實際值 | 判斷 |
|---|---|---:|---:|---|
| 3,4,30 | Deg | 3 | 3 | 通過 |
| 5,12,90 | Deg | 30 | 30 | 通過 |
| 10,8,60 | Deg | 34.6410161513775… | 34.64101615 | 通過 |
| 10,8,120 | Deg | 34.6410161513775… | 34.64101615 | 通過；鈍角 |
| 8,10,60 | Deg | 34.6410161513775… | 34.64101615 | 通過；兩邊互換 |
| 0.5,0.75,30 | Deg | 0.09375 | 0.09375 | 通過 |
| 2.3,7.1,47.5 | Deg | 6.01986945505466… | 6.019869455 | 通過 |
| 10⁴⁹,10⁴⁹,30 | Deg | 2.5×10⁹⁷ | 2.5×10⁹⁷ | 通過；中間值亦在範圍內 |
| 10⁻⁴⁰,10⁻⁴⁰,90 | Deg | 5×10⁻⁸¹ | 5×10⁻⁸¹ | 通過；不是用寬鬆絕對容差放行 |
| 10⁻⁴⁹,10⁴⁹,90 | Deg | 0.5 | 0.5 | 通過；不等量級 |
| 3,4,10⁻¹⁰ | Deg | 1.04719755119660…×10⁻¹¹ | 1.047197551×10⁻¹¹ | 通過 |
| 3,4,π/2 的高精度十進制輸入 | Rad | 約 6 | 6 | 通過 |
| 3,4,π/6 的高精度十進制輸入 | Rad | 約 3 | 3 | 通過 |
| 3,4,100 | Gra | 6 | 6 | 通過 |
| 3,4,33.3333333333333 | Gra | 約 3 | 3 | 通過 |
| 2×10⁻⁹⁹,2,30 | Deg | 10⁻⁹⁹ | 1×10⁻⁹⁹ | 通過；下界有效結果 |

兩個 parser 設定均得以上結果。`same` 與 `high` 分別是目前應用標作 fx-50FH II 和 fx-3650P II 的路徑，**不是對 fx-50FH II 真實優先序的官方確認**。本公式所有隱含乘法都在末尾除以 2 之前，兩種優先序沒有改變該結果。

## 發現與最小修正建議

### F1 — high：中間／最終數值範圍沒有在求值階段產生真正 Math ERROR

**檔案位置：** `/home/ubuntu/dualcalc/shared/programs.ts:559–560`（觸發程式）、`client/src/engine/evaluator.ts:171–182`（乘除委派）、`client/src/engine/complex.ts:19–20,29–32`（實數乘除只 round15）、`client/src/engine/numeric.ts:116–120,149–169`（部分顯示模式才轉錯誤文字）、`client/src/engine/calculator.ts:2028–2034,2067–2073`（把結果寫入 Ans）。以上 client 路徑均在 `/home/ubuntu/dualcalc/` 下。

| 重現 case id；Deg | 獨立數學結果 | 手冊預期 | 實際 |
|---|---:|---|---|
| `intermediate-overflow-final-valid`：10⁵⁰,10⁵⁰,30 | 2.5×10⁹⁹ | `AB=10¹⁰⁰` 已超範圍，應中止並顯示 Math ERROR | 輸出 2.5×10⁹⁹，print→done |
| `intermediate-overflow-tiny-angle`：10⁶⁰,10⁶⁰,10⁻³⁰ | 約 8.72664625997165×10⁸⁷ | `AB=10¹²⁰` 超範圍，應 Math ERROR | 輸出 8.72664626×10⁸⁷，print→done |
| `final-overflow`：10⁶⁰,10⁶⁰,30 | 2.5×10¹¹⁹ | Math ERROR；不得把該失敗結果存入 Ans | NORM1／NORM2 顯示 Math ERROR，但 event 是 print→done，不是 error；SCI 顯示 2.5×10¹¹⁹ |

第三列不是把「正確預期的 Math ERROR」誤判成 bug。**差異是錯誤狀態與記憶體**：Calculator 整合確認最終 `state.error=null`、`Ans=2.5e119`，並正常顯示 `P1 done`。NORM 僅有字串錯誤，切到 SCI 又可顯示不合法指數。手冊 E-56 明確規定中間或最終結果超過範圍都屬 Math ERROR；E-14 規定當次運算產生錯誤不改變 Ans。正常提示／賦值可能在真機更新 Ans，故不主張真機最終一定保持測試的初始 888；可以確定的是 **不得把失敗的 2.5×10¹¹⁹ 寫成新的 Ans**。

**最小修正：** 在已核實的 fx-3650P II 求值路徑對每個數值輸入及中間算術結果作範圍檢查，溢位立即拋 `CalcError('Math ERROR')`，交由 runner error event 中止；不可僅在 formatter 回傳錯誤字串。至少修正本例使用的 `cMul`／`cDiv`，並讓所有顯示模式的錯誤狀態一致、失敗結果不更新 Ans。可把此檢查集中為共用數值 guard；精確型號差異須透過 context 的模型資料區分。不要為了讓測試通過而把 `AB sin(C)÷2` 改寫成能避開原有中間溢位的公式——那是另一個程式，不是原程式的機型一致性修復。

**來源：** 官方 fx-3650P II *Calculation Ranges, Number of Digits, and Precision*，E-54；*Math ERROR*，E-56；*Ans Update and Delete Timing*，E-14。[1]

### F2 — high：正弦函數未檢查手冊的各角度單位上限

**檔案位置：** `/home/ubuntu/dualcalc/client/src/engine/evaluator.ts:38–40,236–238`；`client/src/engine/numeric.ts:318–321`；觸發程式 `shared/programs.ts:559–560`。

手冊 E-54 圖像確認正弦允許 **Deg `0≤|C|<9×10⁹`；Rad `0≤|C|<157079632.7`；Gra `0≤|C|<10¹⁰`**。這些上限是嚴格小於；零為合法函數輸入。E-56 說明變數作函數引數亦須符合此範圍。

| case id | 輸入及單位 | 手冊預期 | 實際 NORM1 |
|---|---|---|---:|
| `DEG-outside-function-range` | 3,4,9×10¹⁰；Deg | Math ERROR | −9.960423874×10⁻⁸ |
| `DEG-negative-outside-range` | 3,4,−9×10¹⁰；Deg | Math ERROR | +9.960423874×10⁻⁸ |
| `RAD-outside-function-range` | 3,4,10⁹；Rad | Math ERROR | 3.275060697 |
| `GRA-outside-function-range` | 3,4,10¹¹；Gra | Math ERROR | −9.960423874×10⁻⁸ |

所有案例都先輸入 A、B、C，然後正常 print→done；Rad 案例的 Calculator 整合亦確認 error 為 null。這些 C 超出三角形內角域，**不是有效三角形的面積誤差**；它們用來驗證原程式在真機應遇到的已記載函數輸入錯誤。實際數值來自無界限的 `Math.sin`，不能把其週期性或近零輸出當作合法輸入證據。

**最小修正：** 在已核實的 fx-3650P II `sin` 分支先依 `ctx.angle` 比較引數絕對值，達到／超過對應上限立即 Math ERROR，再作角度轉換。保留合法零輸入。fx-50FH II 的精確上限尚未核實，不應直接宣稱其規則相同；目前該模型路徑也接受這些值，記為軟體觀察。

**來源：** 官方 fx-3650P II *Function Calculation Input Ranges and Precision*，E-54；*Math ERROR*，E-56。[1] 已目視核對的頁面另存為 [`tri-area-manual-E54.png`](/home/ubuntu/DualCalc-audit-20261207/tests/tri-area-manual-E54.png)。

### F3 — medium：角度標示與程式依賴 SETUP 的行為不一致

**檔案位置：** `/home/ubuntu/dualcalc/shared/programs.ts:561,563–565,568`。

輸入欄標示「C = 夾角（度）」；使用說明只有「輸入兩邊及夾角」，例子 3,4,30° 宣稱輸出 3。然而程式沒有 `Deg` 設定，notes 又寫角度跟隨 SETUP。照標示輸入相同三個裸數值：Deg 得 3；Rad 得 **−5.928189745**；Gra 得 **2.723942998**。獨立公式值分別為 `6sin(30 rad)=−5.92818974455717…`、`6sin(30π/200)=2.72394299843728…`，說明計算本身正確但輸入合約誤導。兩個 parser 路徑均可重現。

**最小修正：** 若保留目前多單位能力，改輸入文字為「C = 夾角（單位依 SETUP）」；usage 明確說「本範例先設定 Deg；若使用 Rad/Gra，C 必須以該單位輸入」，並在範例旁標明 Deg。若產品決定只收度數，才在程式內加入已核實的 `Deg`，並同步移除可跟隨其他單位的說法；這會改變 setup，不能悄悄修改。首选纯說明修正即可，不需改公式。

**來源：** 官方 fx-3650P II *Specifying the Angle Unit*，E-6（90°=π/2 rad=100 grad）；*Trigonometric and Inverse Trigonometric Functions*，E-17（依当前角度單位）。[1] 程式本身的角度資料為本地上述行。

### F4 — low：未記載非退化三角形定義域，容易把字面公式結果誤當有效面積

**檔案位置：** `/home/ubuntu/dualcalc/shared/programs.ts:561,563,565`。

目前未說明 A、B 必須為正、C 必須是內角。診斷測試中 `−3,4,30`（Deg）得 −3；`3,4,270` 得 −6；兩個負邊長則仍得 +3。這些字面有號公式結果算術上沒有錯，亦不應要求 Casio 對負邊長自動 Math ERROR，但它們不是有效非退化三角形。

零邊長、雙零邊長與 C=0 均輸出 0。C=180 的數學面積為零，目前 `3,4,180` 得約 7.347880795×10⁻¹⁶；當兩邊為 10¹⁰ 時殘差放大成 **6123.233996**。由於精確退化輸入的支援合約未記載、硬體 `sin(180°)` 特別處理未實測，**本報告不把此殘差直接定性為已證明的真機一致性失敗**。`3,4,179.99999999` 的高精度值約 1.04719755119660×10⁻⁹，實際 1.047197731×10⁻⁹，同樣保留為接近零點的誤差觀察。

**最小修正：** notes/usage 寫清楚 `A>0、B>0`，C 必須在該單位的內角開區間，並提醒所有中間值須落在機型計算範圍。若要支援退化情況，需另外定義零邊長／0°／180°輸出零的合約並增加測試；在手冊或硬體確認前，不要對所有近零 sin 值作任意截斷，這會把有效小角度面積錯誤歸零。

**來源：** 面積公式的底×高推導、上述獨立測試；官方 fx-3650P II E-54 的計算精度說明、E-55 的累積誤差／特殊點附近誤差提醒。[1] 這是文件合約改善，不是新增「機器應替使用者驗證幾何」的假規格。

## 真機語法與模型相容性核對

| 項目 | 核對結果 |
|---|---|
| `?→A`、`?→B`、`?→C` | fx-3650P II E-46 明確支持輸入提示及賦值；只使用 A/B/C 變量，無變量數量爭議。 |
| 敘述分隔 | fx-3650P II E-46 支持 `:`。應用 tokenizer `:176–181` 把展示用換行轉成冒號。實機輸入應為 `?→A:?→B:?→C:AB sin(C)÷2`；不要把文件換行理解為另有一個實機命令。 |
| `AB sin(C)` | fx-3650P II E-8 允許在變數及有括號科學函數之前省略乘號。括號完整，兩種目前 parser 優先序不影響本式。 |
| `sin(C)` 與 `÷2` | 科學函數括號語法見 E-8，正弦計算見 E-17；本例需要 COMP 程式 run mode，應用整合以 COMP 保存。 |
| 最末輸出 | 源碼無 `◢`；最後一個算式為最終結果，runner `:246–249` 輸出一次。手冊 E-43–E-44 的轉換示例也以末尾算式結尾，不需要為本例增加额外中途輸出命令。軟體的暫停 UI 未作實體按鍵等同性驗證。 |
| 結構化／不支持指令 | 本程式 token 中沒有任何 `cmd`，無 If、For、While、Stop 等；不觸發 fx-3650P II E-52 的程式禁用操作。不存在本例特有的未支持結構化指令問題。 |
| 精確 fx-50FH II | 官方產品頁只足以確認 BASIC-like、四個程式區、680 bytes、`:`/`◢` 等概括能力。完整语法、數值範圍、優先序及錯誤細節仍缺精確型號手冊，不能無条件標為已驗證。 |

## 680／390 bytes 共享容量聲明

官方 fx-3650P II E-43 明確規定 **總共 390 bytes，由最多四個程式共享**；fx-50FH II 官方產品頁確認 680 bytes 與四個程式區。[1][2] 這些不是每格各有 390/680 bytes。

本程式 `estimateTokenBytes` 得 **20 B（應用估計）**；`programFits` 對兩款模型均回傳 true。Calculator 四個槽位各放一份 tri-area，全部成功、應用總估計 80 B；`calculator.ts:1932–1943,1967–1969` 對四格加總再檢查上限，沒有把上限錯當每格独立容量。

**不得把 20 B 当作官方實機量測。** 所供手冊沒有完整逐 token byte 表。`bytecode.ts:3–7` 的「published instruction lengths」來源說法未能由這批手冊核實，函數 token 的 2 bytes、換行／括號計數及潜在區域開銷都是應用估計規則。本例很短，沒有發現容量超限反例，但精確占用及靠近總容量上限的實機載入仍待驗證。此审核沒有為補證而假定一 token 一 byte，也沒有把 99-byte 單算式輸入區誤作全程式容量。

## 不確定性與後續驗收

本報告可支持「tri-area 正常公式通過多组独立數值測試」，不可支持「兩款真機全範围完全一致」。修復 F1/F2 後應重跑相同腳本，確認 fx-3650P II 7 個錯誤状態斷言不再出現 print/done 的成功路徑；正常數值、極小角度及記憶體保留不得退化。F3/F4 的最小文件修正不應改變數學公式。

仍需取得精確 fx-50FH II 官方手冊或 Casio 型號確認；再核對其命令、運算範圍、優先序、byte 規則。沒有實體機器，所有「實機」結论均明確限定為手冊支持，而非物理驗證。精確退化正弦零點、接近 180°的顯示誤差、最終 underflow 到零或錯誤的細节沒有独立硬體證據：測試 `10⁻⁶⁰,10⁻⁶⁰,90` 數學值 5×10⁻¹²¹、NORM 顯示 Math ERROR、runner raw 仍保留 5×10⁻¹²¹，僅作观察，不新增未證實的 underflow 錯誤規則。

## 官方來源

[1] **Casio fx-3650P II User's Guide**（官方已核實下载）：https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf 。主要引用印刷 E-6（角度）、E-8（函數括號、隐含乘法）、E-14（Ans）、E-17–E-18（三角函數）、E-43–E-46（程式模式、共享容量、輸入與分隔符）、E-52（不支持操作）、E-54–E-56（範围、精度、錯誤）。本报告以 PDF 圖像確認 E-54 的 ≤／<；文本抽取會损坏這些字形。

[2] **Casio 精確 fx-50FHII 官方产品页**：https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/ 及 https://www.casio.com/hk/scientific-calculators/product.FX-50FHII/ 。用於 680 bytes／四個程式區等概括規格，不作為完整編程／數值语義手册。

已核實资料及精確型號缺口詳見 [`manual-sources.md`](/home/ubuntu/DualCalc-audit-20261207/manual-sources.md)。本項未新增網路研究，未把 fx-50F PLUS 或 fx-50F II／fx-4650F II 手冊移植成 fx-50FH II 的規格。

# `tri-cosine`（餘弦定理求邊）獨立唯讀稽核

**結論：發現差異（differences-found），不能宣稱兩款實機完全一致。** 程式在 DEG、一般正邊長及夾角下的數學公式正確，輸入三次、輸出一次，現有示例亦通過；但這不足以證明整個輸入範圍或任意既有設定都正確。發現一項高嚴重度使用契約問題、兩項中嚴重度數值／相容性問題及一項低嚴重度文件問題。

稽核日期為 2026-12-08（香港時間）。目標工作目錄 `/home/ubuntu/dualcalc`；開始及完成時只讀 `git rev-parse --short HEAD` 均為 `83946aa`。僅選取 `/home/ubuntu/DualCalc-audit-20261207/programs.json` 內 `id=tri-cosine`，並閱讀相關共用執行引擎與安裝流程。**沒有修改應用原始碼、共用設定、Git、其他稽核員檔案或任何機器照片；沒有推送 GitHub、部署 Vercel，亦沒有物理計算機可供操作。** 本報告是本機該版本的稽核，不是 `https://dualcalc.vercel.app` 已部署版本的端到端證書。

## 1. 目標程式、數學與輸入契約

原始位置：`/home/ubuntu/dualcalc/shared/programs.ts:535–550`。

```text
?→A:?→B:?→C
√(A²+B²-2AB cos(C))
```

文件說明 A、B 是兩邊，C 為夾角（度），輸出第三邊 c。公式由平面向量距離推得：把一邊放在 x 軸，另一邊為 `(b cos C, b sin C)`，則

`c²=(a-b cos C)²+(b sin C)²=a²+b²-2ab cos C`。

對非退化三角形應要求 `A>0、B>0、0<C<180°`。C=0、180° 可解釋為退化幾何的極限，但不是普通三角形；零邊長、負邊長及負角／反角也不是所宣稱的通常三角形輸入。現有 notes 只說角必須是兩已知邊的夾角，沒有列出上述域，也沒有列出 DEG 前置設定。函數能對某些幾何無效輸入回傳實數，不等於該輸入是有效三角形，更不能因此要求計算機必須拋 Math ERROR。

## 2. 手冊支持、型號相容性與容量

### fx-3650P II：基本語法有官方手冊支持

官方英文手冊 [1]：

- **E-43–E-46，Program Mode / Basic Operation Commands**：支援 COMP 程式、`?→{variable}`、變數指派與 `:` 分隔；E-43–E-44 的範例 `?→A:A×2.54` 本身沒有末尾 `◢`，因此不能把本程式沒有 `◢` 判成缺輸出。
- **E-8，Inputting Scientific Functions / Omitting the Multiplication Sign；E-53，Calculation Priority Sequence**：`√(`、`cos(`、平方、變數前與括號科學函數前省略乘號有支持。因此 `2AB cos(C)` 在此運算式沒有除法歧義，應解釋為 `2×A×B×cos(C)`。
- **E-6，Specifying the Angle Unit；E-50，Angle Unit Commands**：Deg / Rad / Gra 是角度設定；程式可用 `Deg` 設定角度。本程式沒有它。
- **E-52，Functions Not Supported in Programs**：本程式未使用所列不支援的結果轉換、Re⇔Im、全清除或 setup clear；也完全没有 If / For / While / Stop 等結構或可疑擴充指令。**本項沒有發現程式特定的結構指令不支援問題。**
- **E-54–E-56，Calculation Ranges / Function Ranges / Math ERROR**：15 位內部計算，一般第 10 位精度，連續運算誤差累积；平方輸入 `|x|<10^50`，DEG 的 sin/cos 輸入 `0≤|x|<9×10^9`，中間結果或輸入超出範圍應 Math ERROR。E-54–E-56 已直接檢視 PDF 圖像；文字抽取把部分 `≤` 誤成 `<`，本報告不採用該錯字。

程式換行在應用 tokenizer 中正規化為 `:`（`client/src/engine/tokenizer.ts:176–181`）。上機抄錄應使用：

```text
?→A:?→B:?→C:√(A²+B²-2AB cos(C))
```

兩款模擬器設定的此冒號版本示例都通過，不把畫面排版換行視為另一個實機鍵。

### fx-50FH II：精確手冊仍有來源缺口

官方精確型號產品頁 [2][3] 支持 **680 bytes、四個程式區**及 `:`、`◢`，但沒有完整程式命令、優先級與數值錯誤規則。已取得的 fx-50F PLUS 手冊 [4] 是**不同標籤的比較來源**，不是 fx-50FH II 的完整韌體規格。故本程式在 fx-50FH II 的基本科學計算支援雖合理，仍不能標成 exact-model 手冊全部查證；也不能將 fx-3650P II 的範圍錯誤斷言默默變成 fx-50FH II 已查證規則。

### 共用容量與 byte 宣稱

fx-3650P II 官方 E-43 指定 **390 bytes 合計由最多四個程式共享**，不是每區 390 B。fx-50FH II 精確產品頁支持合計 680 B／四區。程式安裝器 `client/src/engine/calculator.ts:1958–1974` 實際以其他區的總用量加新程式估值檢查，並非誤作每區独立容量。

此項 `estimateTokenBytes` 得 **30 B**，`programFits` 對兩款都回傳 true，冒號正規版本也得 30 B。這只是應用估算，不是經實機編輯器驗證的精確 bytes；已查證手冊沒有完整 per-token byte 表。`client/src/engine/program/bytecode.ts:3–7` 所稱依 published instruction lengths 的具體依據仍未獲來源證明；UI 已標估值（`client/src/pages/Library.tsx:479`）。**30 B 不可當成實機計數結論，亦沒有證據本短程式超過任一整機容量。** `programFits` 本身只檢查容量與 models 欄位（`shared/programs.ts:79–85`），不構成全面型號相容性驗證。

## 3. 可重現測試方法與總結

測試檔：[tri-cosine.ts](/home/ubuntu/DualCalc-audit-20261207/tests/tri-cosine.ts)。原始結果：[tri-cosine-results.json](/home/ubuntu/DualCalc-audit-20261207/tests/tri-cosine-results.json)；終端記錄：[tri-cosine-output.txt](/home/ubuntu/DualCalc-audit-20261207/tests/tri-cosine-output.txt)。

```bash
/home/ubuntu/dualcalc/node_modules/.bin/tsx /home/ubuntu/DualCalc-audit-20261207/tests/tri-cosine.ts
```

測試使用絕對路徑匯入正式 tokenizer、parser、runner；依應用的兩種型號解析設定（3650=`high`，50FH=`same`）逐一執行。獨立期望值由 Python 標準庫 Decimal 140 位精度、Taylor sin/cos 及座標距離公式產生，未以模擬器輸出建立期望值。數值判斷採相對誤差 `≤1e-8`，零值獨立處理；科學記號保留顯示的 exponent，不只取 mantissa。RAD/GRA 另產生「依既有角度」的 oracle，以確認問題屬文件角度契約而非錯誤解讀 RAD。

每次執行確認 A→B→C 三個 prompt、三輸入及一輸出；預先污染所有變數及 Ans 的案例仍得 5，D/E/F/X/Y/M 不變。A/B/C 本來就會被覆寫，無需清記憶。程式沒有頻率、日期、隨機或迴圈相關輸入，因此不加無關測試。runner 有 `STEP_LIMIT=200000`（`runner.ts:26–31`）；測試另限制 100 events、tick 到 10000 便終止，捕捉异常並 `gen.return()`，也拒绝任何非 prompt/expr/setup 的 AST，避免目標變動後誤跑無界迴圈。

**基礎執行 60 次：42 通過、18 差異；額外 8 次測試專用修正／冒號等價驗證全部通過。測試退出碼 1 是刻意保留失敗 regression，不是測試工具崩潰。**

| 組別 | 兩款合計 | 通過 | 解讀 |
|---|---:|---:|---|
| 一般數學／大小量級／記憶污染 | 22 | 22 | 確認正常輸入公式與輸入輸出數 |
| 0°／180° 退化公式 | 6 | 6 | 驗證公式極限，不宣稱有效非退化三角形 |
| 小夾角穩定性 | 8 | 0 | 對獨立數學 oracle 的偏差 |
| 承襲 RAD / GRA | 4 | 0 | 不符合文件 C 以度輸入的契約 |
| 手冊範圍錯誤哨兵 | 6 | 0 | 預期 Math ERROR，實際回傳數字；只有 3650 有精確手冊支持 |
| 幾何域外觀察 | 14 | 14 | 只斷言執行結構，不是「有效三角形通過」或硬體 error 認證 |

## 4. 實際對期望案例表

下表實際值為兩款模擬器均一致的顯示值；預設 DEG。完整內部值、oracle 140 位數與每型號結果見 JSON。

| A, B, C | 独立數學期望 | 實際顯示／錯誤 | 判定 |
|---|---|---|---|
| 3,4,90；4,3,90 | 5 | 5 | 通過 |
| 7,7,60 | 7 | 7 | 通過 |
| 5,8,30 | 4.44049183055716… | 4.440491831 | 通過 |
| 5,8,120 | 11.3578166916005… | 11.35781669 | 通過 |
| 0.3,0.4,90 | 0.5 | 0.5 | 通過 |
| 1.25,2.75,37.5 | 1.91590599599713… | 1.915905996 | 通過 |
| 10^-20,2×10^-20,60 | 1.73205080756888…×10^-20 | 1.732050808×10^-20 | 通過 |
| 10^49,10^49,60 | 10^49 | 1×10^49 | 通過，平方和仍在上限內 |
| 3,4,90，初始記憶非零 | 5 | 5 | 通過，其他六變數不變 |
| 3,4,0 | 1 | 1 | 退化極限通過 |
| 3,3,0 | 0 | 0 | 退化極限通過 |
| 3,4,180 | 7 | 7 | 退化極限通過 |
| 0,4,60；0,0,60 | 公式為 4；0 | 4；0 | 幾何域外觀察 |
| -3,4,60 | 公式為 √37=6.08276253029822… | 6.08276253 | 幾何域外觀察 |
| -3,-4,60；3,4,-60 | 公式為 √13=3.60555127546399… | 3.605551275 | 幾何域外觀察 |
| 3,4,270；3,4,360 | 公式為 5；1 | 5；1 | 幾何域外觀察 |
| 3,4,179.999999 | 6.9999999999999997… | 7 | 通過，正常顯示捨入 |
| 1,1,0.01 | 1.745329249779089…×10^-4 | 1.745329195×10^-4 | 相對差 3.1208729901×10^-8 |
| 1,1,0.0001 | 1.745329251994108…×10^-6 | 1.74642492×10^-6 | 相對差 0.0006277713285 |
| 1,1,10^-8 | 1.745329251994330…×10^-10 | 0 | 合法非退化三角形錯成零 |
| 10^20,10^20,10^-8 | 1.745329251994330…×10^10 | 0 | 消去誤差隨尺度放大 |
| 3,4,90，既有 RAD | 文件契約 5；RAD oracle 5.979445357815395… | 5.979445358 | 契約差異；符合 RAD oracle |
| 3,4,90，既有 GRA | 文件契約 5；GRA oracle 4.609292010605800… | 4.609292011 | 契約差異；符合 GRA oracle |
| 10^50,10^50,60 | 數學 10^50；3650 手冊應 Math ERROR | 1×10^50，無 error event | 平方輸入超範圍漏錯 |
| 8×10^49,8×10^49,60 | 數學 8×10^49；3650 手冊應 Math ERROR | 8×10^49，無 error event | 平方和 1.28×10^100 超範圍漏錯 |
| 3,4,10^10 | 數學 4.564257194330056…；3650 手冊應 Math ERROR | 4.564257242，無 error event | cos DEG 引數超範圍漏錯；亦非三角形夾角 |

## 5. 發現與最小修正提案

### F1 — 高：輸入描述為「度」，卻沒有 DEG 設定或前置警告

**位置**：`shared/programs.ts:541–547`；安裝 `client/src/pages/Library.tsx:117–124` 只存 COMP 程式，不設定角度；上下文 `client/src/engine/calculator.ts:882–886,1983–1997` 直接繼承 display.angle。

**重現**：測試 `inherited-RAD` / `inherited-GRA`；既有 RAD 或 GRA，照示例輸入 3、4、90。期望依文件「度」為 5，實際各為 5.979445358、4.609292011。這是正常可輸入案例及可存在的全域設定，不是角度域外 error。

**來源**：[1] E-6 角度設定、E-50 `Deg/Rad/Gra`。現有引擎對 RAD/GRA 的計算實際正確，問題是程式與文件沒有滿足固定度數契約。

**最小修正**：程式前加 `Deg:`；另一個更保守、完全不動程式的最小修正，是 usage/notes 明確寫「先選 COMP、角度設定 DEG，C 以度輸入」，不再把未設 DEG 的執行宣稱為同一契約。測試檔以 `Deg:` 版本驗證 RAD/GRA 都回到 5；它會保留 DEG 設定，文件應說明全域設定副作用。精確 fx-50FH II `Deg` 指令仍需取得該型號手冊或硬體確認，不能用比較手冊替代。

### F2 — 中：等邊且夾角很小時有嚴重消去誤差

**位置**：`shared/programs.ts:542`；`client/src/engine/evaluator.ts:240–243` 使用 double 的 Math.cos 後 round15；`client/src/engine/complex.ts:5–20` 每次加減乘捨入；`client/src/engine/numeric.ts:43–47`。

**重現**：DEG、A=B=1、C=10^-8。期望 `c=2 sin(5×10^-9°)=1.745329251994329…×10^-10`，實際 0。C=0.0001 的原始結果為 `1.7464249196573×10^-6`，而非 oracle `1.745329251994108…×10^-6`。不是無效輸入，也不是合理期待的 Math ERROR。

**來源／證據層級**：餘弦定理的獨立代數推導與 Python oracle；[1] E-54–E-55 明示 15 位及誤差累积。**這是本程式對數學目的的穩定性問題，不是已證明的實機 parity 不同。** 原樣餘弦公式在有限精度真機也可能發生同類誤差；不能把高精度 oracle 當成該機應顯示的確定數字。

**最小修正**：使用等價半角形式 `√((A-B)²+4AB sin(C÷2)²)`，並限制正邊長與合法夾角。測試專用版本的四個小角案例均回到 oracle 容差內，包括大尺度案例輸出 `1.745329252×10^10`。也可只新增小角精度警告作最低限度文件修補。若要求原碼真機逐位 parity，先維持真機數值規則，改動「程式演算法」而不是偷偷提高共用引擎精度。半角式不是任意大數完全防溢位解法，仍須適當域／量級说明。

### F3 — 中：fx-3650P II 應有的中間值／函數範圍 Math ERROR 未產生

**位置**：`client/src/engine/evaluator.ts:190–195,240–243`，`client/src/engine/complex.ts:5–20`；本程式觸發位置 `shared/programs.ts:542`。

**重現**：`square-overflow`、`sum-overflow`、`cos-input-out-of-range`。期望是 Math ERROR（不是有限數學值），實際皆一個實數 print，沒有 error event。特別是 `A=B=8×10^49,C=60` 各平方可在範圍內，但 `A²+B²=1.28×10^100` 已超限；最終 c 回到可顯示範圍，不能因此免除中間值錯誤。

**來源**：[1] E-54 DEG 三角引數範圍；E-55 平方範圍；E-56 Math ERROR 明確包含中間結果超界及函數引數超界。這組是刻意測手冊規定的無效運算；**預期出現 Math ERROR 本身不是缺陷，缺陷是模擬器沒有產生它。** 50FH 模式同樣接受這些值，但沒有精確 50FH 手冊，因此該型號只列觀察，不直接判定 hardware mismatch。

**最小修正**：在 fx-3650P II 的平方函數加 `|x|<10^50` guard；在 sin/cos 依 angle 加上界 guard；在實數基本運算後檢查手冊的最大結果範圍，包括中間值。勿僅於最後 formatReal 檢查 exponent，因本案例最終值皆可顯示。下溢到零的確切行為及 fx-50FH II 的各範圍應另行查證，不臆造通用下溢錯誤規則。此提案需要共用引擎改動，本稽核沒有實施。

### F4 — 低：未說明幾何有效域與退化輸入

**位置**：`shared/programs.ts:543–547`。

**重現**：A=-3、B=4、C=60 仍顯示 6.08276253；C=270 顯示 5；A=B=0 顯示 0。現有描述只說「兩邊／夾角」，沒有指出這些不是有效非退化三角形。

**期望**：明確的幾何前置條件或適當的域外提示。**不要求一律 Math ERROR**：Casio 普通公式並不知道「邊長」的應用語義，對這些實數做原算式可以有定義，並非其官方函數域違反。

**最小修正**：notes 補「A>0、B>0、0<C<180°；0°或180°為退化極限，不適用於一般三角形；程式不另檢查域外輸入」。若新增驗證，不能任意使用未查證的 Stop/Return 類擴充指令；先驗證兩個精確型號都支持的拒絕流程。來源為前述向量幾何推導，與 [1] E-55/E-56 函數域／錯誤規則的區別。

## 6. 重要限制與未完成事項

1. **沒有實機驗證**；所有 actual 是 HEAD `83946aa` 正式模組的自動化執行結果。手冊支持與實際硬體觀察分開列示。
2. fx-50FH II 精確完整手冊未取得；官方 680 B／四區有支持，但完整指令、優先級、最後輸出停頓、錯誤與 token byte 規則仍不能認證。fx-50F PLUS／fx-50F II 不作替代。
3. 本次測試只驗此一程式與相關引擎路徑，沒有測其他程式或發佈版 UI、螢幕按鍵輸入、Fix/Sci 顯示細節、真機輸入字元上限與載入 bytes。
4. 小角 oracle 是數學期待值，不是超出手冊誤差規定的實機確定答案。對其修正的是演算法穩定性；不能由這裡宣稱 double、15 位逐步捨入已完全重現 Casio。
5. 30 B 是估值；共用總容量限制核對正確，不代表完整 per-token 計數已驗證。
6. 無 GitHub／Vercel 發佈動作，保持唯讀授權。機器照片完全未更動。

## 來源

[1] Casio, **fx-3650P II User's Guide**, 官方 PDF，E-6、E-8、E-43–E-46、E-50、E-52–E-56：<https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf>。本機已查證檔案 `/home/ubuntu/DualCalc-audit-20261207/sources/fx-3650PII_EN.pdf`，SHA-256 `1748b9af30811867c6d177ecb675e1d35c9d5fda225e564f6f78d1c44b9ec5d2`。

[2] Casio 精確 fx-50FHII 國際產品頁（680 bytes／四程式區等）：<https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/>。

[3] Casio 精確 fx-50FHII 香港產品頁：<https://www.casio.com/hk/scientific-calculators/product.FX-50FHII/>。

[4] Casio, **fx-50F PLUS User's Guide**，只作不同型號比較，不是 fx-50FH II 的精確手冊：<https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-50F_PLUS_EN.pdf>。

來源取得及不確定性詳情：[manual-sources.md](/home/ubuntu/DualCalc-audit-20261207/manual-sources.md)。

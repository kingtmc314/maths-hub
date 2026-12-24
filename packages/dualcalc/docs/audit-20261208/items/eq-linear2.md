# eq-linear2（二元一次聯立方程）獨立審核

## 結論與審核邊界

**狀態：發現差異（differences-found）。數學公式與一般／退化分支通過獨立測試，但不能宣稱兩款實機完全相容。**

審核對象只有 `eq-linear2`，程式定義位於 `/home/ubuntu/dualcalc/shared/programs.ts:119–141`；資料快照位於 `/home/ubuntu/DualCalc-audit-20261207/programs.json:49–92`。本次只讀必要通用引擎，沒有審核其他程式。確認 Git HEAD 為 `83946aa`。日期為 2026-12-08（香港時間）。

**沒有實體 fx-3650P II／fx-50FH II 可操作；以下實機結論均明確分為「官方手冊支持」與「未驗證」，不是物理裝置測試。** 本次沒有修改應用程式碼、Git、共用設定、計算機照片或其他審核員檔案，也沒有執行 GitHub 推送或 Vercel 發佈。私有 GitHub 與線上 Vercel 版本未獨立核對；這是本地指定 HEAD 的唯讀單項審核。

執行指令：

```bash
/home/ubuntu/dualcalc/node_modules/.bin/tsx \
  /home/ubuntu/DualCalc-audit-20261207/tests/eq-linear2.ts \
  > /home/ubuntu/DualCalc-audit-20261207/tests/eq-linear2.log 2>&1
```

測試檔：[eq-linear2.ts](/home/ubuntu/DualCalc-audit-20261207/tests/eq-linear2.ts)。完整結果：[eq-linear2.log](/home/ubuntu/DualCalc-audit-20261207/tests/eq-linear2.log)。

## 1. 數學、輸入／輸出與執行設定

令第一式為 `Ax+By=C`，第二式為 `Dx+Ey=F`，行列式為 `Δ=AE−BD`。本程式以 `M` 暫存行列式。Cramer 法則給出：

```text
x = (CE−BF)/Δ
y = (AF−CD)/Δ
```

原始碼第 126、128、129 行完全符合上述公式。此處的行列式 `Δ` 是說明文字 formula 中的 `D`，**不是輸入變數 D（第二式的 x 係數）**；例如輸入 D=0 仍可能有唯一解，測試已覆蓋此情況，未把這個符號重用當作公式錯誤。

當 `Δ≠0`，程式依序輸出兩個值 `x,y`；當 `Δ=0`，它跳到 `Lbl 1`，只輸出一個 `0`，代表「無唯一解」。這符合程式 notes 的約定，並不代表 x=0，也不區分無解／無限多解。`[0,0]` 是唯一解 x=y=0 的兩個輸出，`[0]` 是無唯一解的單一狀態輸出；測試檢查長度，沒有混淆。

* **輸入數量：** metadata 雖把 inputs 分為兩組，實際為六次 prompt，依序 A,B,C,D,E,F，每次恰好消耗一個數值。正常與全部退化案例都恰好六次。
* **角度：** 無三角函數，不需要 Deg/Rad/Gra 命令；三種角度模式全部結果一致。
* **運行模式：** 測試使用 COMP；計算機層存檔亦明確指定 COMP。沒有宣稱此程式可在 BASE／SD／REG 任意模式運行。
* **初始記憶：** A–F 全部由輸入覆蓋，M 在讀取前重新計算，因此無須先清記憶。零初值與帶舊值初值結果一致。原版 X、Y 不變；M 被改寫為行列式。notes 未提醒 M 副作用，建議補一句，但未把它列為數學錯誤。
* **定義域：** 一般有限實數係數、行列式非零時數學上有唯一解；行列式零有明確狀態輸出。真正 Casio 運行仍受輸入、中間值、最終值範圍及有限精度約束。程式沒有記載任意量級都可計算；不應因手冊預期的 Math ERROR 本身而判公式錯誤。
* **數值穩定性：** Cramer 的乘積相減在接近奇異時可能嚴重損失有效位數，15 位內部精度不能保證任意病態系統的精確結果。本次接近奇異且輸入約 15 位的具体案例通過，不等於所有接近奇異系統都可靠；沒有把有限精度必然誤差列為本程式 bug。

## 2. 發現 F1 — high：fx-3650P II 不支援 E/F，卻被標為相容

### 重現與實際結果

原始程式首行 `?→A:?→B:?→C:?→D:?→E:?→F`，隨後又在 `AE−BD`、`CE−BF`、`AF−CD` 使用 E/F。測試列出的變數為 `A,B,C,D,E,F,M`；`programFits(program,76,"fx-3650PII")` 回傳 `true`，`Calculator("fx-3650PII").saveProgram(...)` 也接受原版，且在應用引擎中範例輸入 `[1,1,3,2,-1,0]` 正常印出 `[1,2]`。

**官方手冊預期：** fx-3650P II 的一般變數只有 **A,B,C,D,X,Y**，另有獨立記憶體 M；不能把 E/F 當作 COMP 模式儲存變數輸入。官方手冊「Calculator Memory Operations → Using Variables」，印刷 **E-16**（PDF 第 17 頁）逐字列出這六個變數；本次亦視覺核對該頁。因此，原版無法照樣錄入 fx-3650P II。本審核沒有聲稱輸入不存在的 E/F 一定會顯示哪一個特定錯誤代碼：問題是機型根本沒有這兩個一般變數。

### 檔案與最小修正

* `/home/ubuntu/dualcalc/shared/programs.ts:125–129,134,138`：本程式變數 E/F 與說明。
* `/home/ubuntu/dualcalc/shared/programs.ts:79–85`：相容性只看估計 bytes／明示 models，沒有變數能力檢查。
* `/home/ubuntu/dualcalc/client/src/engine/tokenizer.ts:274–295`：通用 tokenizer 無機型區分，接受 E/F。
* `/home/ubuntu/dualcalc/client/src/engine/calculator.ts:128–137,1958–1974`：兩款模型都初始化 E/F 並接受儲存。

**最小程式修正建議：** 將本程式所有 E→X、F→Y，並同步 inputs 說明；M 仍為行列式。候選程式如下，僅在測試記憶體字串中試驗，未寫入應用源碼：

```text
?→A:?→B:?→C:?→D:?→X:?→Y
AX-BD→M
M=0⇒Goto 1
(CX-BY)÷M◢
(AY-CD)÷M◢
Goto 2
Lbl 1
0◢
Lbl 2
```

候選版在 **18 個正常／退化案例全部通過**，prompt 變為 A,B,C,D,X,Y。這把原版公式同構地換成 fx-3650P II 手冊支持的變數，沒有增加結構控制命令。共用層建議另外加入按模型驗證變數的能力，而非只依 bytes 判為相容。

**fx-50FH II 限制：** 其確切官方程式手冊尚未取得；官方產品頁 variable 數字本身有七／九不一致。不能由比較型號手冊斷言它也不支援 E/F，也不能因模擬器有 E/F 而斷言實機支援。這一 high finding 直接成立於 **fx-3650P II**；候選修正對 fx-50FH II 的實機兼容仍待確切手冊／硬體確認。

依據：[Casio fx-3650P II 官方英文手冊](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf)，E-15–E-16；[fx-50FH II 官方產品頁](https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/)。

## 3. 發現 F2 — medium：超出手冊範圍的運算未產生真正 Math ERROR／中止

這是 `eq-linear2` 暴露的**通用數值引擎相容性問題**，不是 Cramer 數學公式 bug，也不是把手冊預期的 Math ERROR 當成 bug。本程式原版在 fx-3650P II 先有 F1，因此測試另用上面的合法 X/Y 候選字串隔離數值問題；候選仍重現相同差異。

官方 fx-3650P II 手冊 E-54 的計算輸入／輸出範圍為 **0 或 ±1×10⁻⁹⁹ 至 ±9.999999999×10⁹⁹**，內部計算 15 位；E-56「Math ERROR」明確把**中間或最終結果超出計算範圍**列為原因。下列預期是手冊支持，不是裝置量測；下溢的確切硬體實現也仍未物理觀察。

| 測試名 | 六個輸入（原版順序；候選第五／六項為 X/Y） | 獨立數學值 | 手冊 fx-3650P II 預期 | 應用實際 |
|---|---|---|---|---|
| overflow-intermediate-valid-inputs | 1e50,1e50,3e50,2e50,−1e50,0 | x=1,y=2 | 首個乘積 AE=−1e100 越界，Math ERROR／停止 | 原版及候選輸出 1,2，無 error event，done=true |
| underflow-intermediate-valid-inputs | 1e−50,1e−50,3e−50,2e−50,−1e−50,0 | x=1,y=2 | 首個非零乘積 AE=−1e−100 低於非零範圍，依手冊為 Math ERROR | 原版及候選輸出 1,2，無 error event，done=true |
| overflow-final-valid-inputs | 1e−60,0,1e60,0,1,2 | x=1e120,y=2 | x 越界，Math ERROR／停止，不能繼續 y | runner 印 1e120 再印 2，無 error；顯示器先顯示字串 Math ERROR，再覆蓋為 2，正常 done |

三組輸入值本身都在手冊可輸入範圍內。第一與第三個案例已足以確立超大值差異；第二個補充低量級边界，並保留「未操作硬體」限制。

計算機層測試進一步對 fx-3650PII 和 fx-50FHII 兩個**應用模型**各跑三組候選版，均確認 `state.error=null`、正常結束，最後顯示 `2`。這只證明兩個應用模式目前同樣行為；**沒有把 fx-3650P II 的精確範圍規則無聲移植為 fx-50FH II 的已驗證硬體規則。**

### 檔案與最小修正

* `/home/ubuntu/dualcalc/client/src/engine/complex.ts:5–32`：實數加減乘除只 `round15`，沒有合法範圍檢查。
* `/home/ubuntu/dualcalc/client/src/engine/numeric.ts:43–48`：`round15` 不拒絕越界有限數。
* `/home/ubuntu/dualcalc/client/src/engine/numeric.ts:160–170`：顯示器才把超大指數轉成 `Math ERROR` 文字，並不是拋出 CalcError。
* `/home/ubuntu/dualcalc/client/src/engine/program/runner.ts:69–87,246–255`：沒有接收到真正錯誤時照常印下一個結果／done。
* `/home/ubuntu/dualcalc/client/src/engine/calculator.ts:2028–2036,2062–2074`：print 分支將文字當一般結果，真正 error 分支才會結束。
* `/home/ubuntu/dualcalc/shared/programs.ts:126,128–129`：此程式的中間乘積與最終除法是重現點。

建議在基本實數運算完成後、寫入變數／繼續下一運算前加入**有官方機型依據的範圍檢查**，超限拋 `CalcError("Math ERROR")`，由現有 runner error 分支中止。不能只依最後輸出格式判錯，否則中間越界會消失，或錯誤文字會被下一輸出覆蓋。精確下溢及上限邊界處理應以確切機型文件／硬體再校準。程式 notes 可另外提醒過大／過小係數及接近奇異時的限制；不必為了消除預期 Math ERROR 硬改數學公式。

依據：[Casio fx-3650P II 官方英文手冊](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf)，E-54「Calculation Ranges, Number of Digits, and Precision」、E-56「Error Message Reference → Math ERROR」。

## 4. 一般與退化測試結果

預期值由測試器內獨立 **BigInt 有理數**四則運算計算，對十進位／科學記號輸入轉成精確分數，從 Cramer 公式產生行列式與解，**沒有用模擬器輸出當 oracle**。數值比較容許 `1e−13 × max(1,|expected|)` 的誤差，保留 engine 全部內部有效數字；顯示文字另記錄。退化案例的預期單一 `[0]` 來自此程式明定的狀態契約，不是把無解硬解成 x=0。

每個案例各跑 DEG、RAD、GRA，加上零記憶／舊記憶兩狀態；因此一列代表六次原版執行。表中 actual 是 DEG、零記憶的代表組，其餘角度／記憶組相同。

| 案例 | 六個輸入 | 獨立 expected | 原版 actual（內部數值） |
|---|---|---|---|
| 既有範例 | 1,1,3,2,−1,0 | 1,2 | 1,2 |
| 對角／零係數 | 1,0,7,0,1,−4 | 7,−4 | 7,−4 |
| 反對角／零係數 | 0,2,−6,−4,0,−8 | 2,−3 | 2,−3 |
| 正負混合 | −3,2,−11,5,−4,21 | 1,−4 | 1,−4 |
| 唯一零解 | 2,−3,0,7,1,0 | 0,0 | 0,0（兩個輸出） |
| x=0,y≠0 | 2,3,−6,4,−1,2 | 0,−2 | 0,−2 |
| 非整數解 | 3,0,1,0,7,2 | 1/3,2/7 | 0.333333333333333,0.285714285714286 |
| 十進位係數 | 0.1,0.2,0.5,0.3,−0.4,−0.5 | 1,2 | 1,2 |
| 重合 | 1,2,3,2,4,6 | 單一狀態 0 | 0 |
| 平行不相容 | 1,2,3,2,4,7 | 單一狀態 0 | 0 |
| 全零／無限多解 | 0,0,0,0,0,0 | 單一狀態 0 | 0 |
| 0=1 的不相容零列 | 0,0,1,2,3,4 | 單一狀態 0 | 0 |
| 一列恆等式 | 0,0,0,2,3,4 | 單一狀態 0 | 0 |
| 小數奇異系統 | 0.1,0.2,0.3,0.2,0.4,0.6 | 單一狀態 0 | 0 |
| 接近奇異，Δ=1e−14 | 1,1,3,1,1.00000000000001,3.00000000000002 | 1,2 | 1,2 |
| 大量級，但中間值合範圍 | 1e40,1e40,3e40,2e40,−1e40,0 | 1,2 | 1,2 |
| 小量級，但中間值合範圍 | 1e−40,1e−40,3e−40,2e−40,−1e−40,0 | 1,2 | 1,2 |
| 很大但仍合範圍的解 | 1,0,1e90,0,1,−1e90 | 1e90,−1e90 | 1e90,−1e90 |

完整統計：**18 組正常／退化、3 組範圍邊界；原版共 126 次執行，數學 oracle 126/126 通過。** 其中 18 次（3 邊界×3 角度×2 記憶）與 fx-3650P II 手冊數值錯誤規則不同。候選變數修正版再跑 18 組正常／退化及 3 組邊界；計算機層再跑 6 組邊界。**共 153 次有界執行，以及兩個模型各一個四槽容量檢查；測試程式最終 exit 0。** exit 0 的意思是所有 oracle 與「預期存在的差異」斷言符合，不代表沒有相容性問題。

每個 generator 執行都有 100 個外部事件上限，遇到 tick 立即中止；引擎自身另有 200,000 statement 上限。使用 try/catch/finally 關閉 generator。計算機層也有 100 事件上限。本程式沒有迴圈，只作向前跳轉，未執行任何無界危險測試。

## 5. 指令、容量與其他相容性核對

### 指令

程式只使用 `?`、`→`、分隔、`◢`、`=`、`⇒`、`Goto 1/2`、`Lbl 1/2` 和基本四則運算，**沒有 If/Then/For/While/Stop/Return/Isz/Dsz 等結構化／額外命令**，故這一程式沒有「結構化命令不支援」的發現。fx-3650P II 的 ?、→、: 在 E-46，◢、Goto/Lbl、⇒ 在 E-47、比較結果在 E-47–E-48 有官方記載；標號 1、2 均為允許的 0–9，且同程式有對應 label。來源 PDF 的 ◢／⇒ 字形已看圖確認，沒有把 text extraction 的 `^`／`S` 當字面語法。

本程式資料中的換行由 tokenizer `:176–181` 轉為冒號分隔。報告所示換行是編輯／展示格式；手冊支持的實機 statement 分隔是 `:` 或輸出 `◢`，錄入時須用實機的 separator 操作，不能將文字檔的換行本身當作已證明存在的機器 token。

fx-3650P II E-53–E-54 的省略乘號優先規則不會令這組公式產生歧義：所有分子先括住，分母 M 為單個變數。因此不需依賴比較型號的不同優先序來修正本程式。

### 680／390 bytes 是共享總容量，不是每槽容量

fx-3650P II E-43 明確記载四程式共享 **390 bytes**。fx-50FH II 官方產品頁確認四區與 **680 bytes**，但精確 token byte 規則缺資料。

應用對本程式給出 **76 B（估計）**。兩個應用模型均接受在 P1–P4 各存一份原版，`programBytesUsed()` 正確求得估計總数 **304 B**，對應估計餘量 fx-3650PII **86 B**、fx-50FHII **376 B**。`calculator.ts:1932–1943,1967–1969` 會加總其他槽，並非每槽各得 390／680；此共享總量邏輯未發現錯誤。

**76 B 並未取得真機／完整官方 token 表證實。** `bytecode.ts:3–7` 註解聲稱按 published instruction lengths，但既有官方來源紀錄明確指出未找到完整 byte-length 表。不能憑 JavaScript 字串長度、UTF-8 bytes 或猜測「一 token 一 byte」宣稱精確記憶體一致。本程式遠低於兩個聲稱總容量，不足以用這一項證明或否定容量邊界；它的 fx-3650P II 相容性問題是 E/F，而不是已證明放不下。未改動 byte estimator，也沒有擴大到其他程式的容量審核。

參考：[fx-3650P II 官方手冊](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf) E-43–E-48、E-53–E-54；[fx-50FH II 官方產品頁](https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/)「Programmable」「Memory」；[來源核對報告](/home/ubuntu/DualCalc-audit-20261207/manual-sources.md)。

## 6. 重要不確定性與交付事項

1. **未操作實體裝置。** F1 由 fx-3650P II 明確變數清單支持；F2 由該機型明確範圍／Math ERROR 說明支持。沒有把應用程式當真機參照。
2. **缺 exact fx-50FH II 官方完整手冊。** 只確認產品頁四區／680 B／:／◢，無法宣告本程式全部 token、E/F、記憶體字節與數值範圍完全一致。fx-50F PLUS／fx-50F II 不可替代 exact 型號證據。
3. **沒有完整 per-token byte 表／實機空間量測。** 76 B／304 B 是應用估計結果，不是硬體 bytes 真值。
4. **數值 oracle 不是硬體精度模擬。** 它給出獨立精確數學值；測試容許合理的內部捨入差，不驗證所有顯示布局、病態系統或端點捨入細節。
5. **版本與發佈未改动。** 本項審核不推送 GitHub、不重部署 Vercel、不改機器圖片；最小修正由主審統一處理後須重跑測試及完成發佈核對。

讀取時主要檔案 SHA-256：

```text
shared/programs.ts
  e12c27ce8cb3629ab11eb25aad14ebde0bf5cb33306650247123577f35c23fad
client/src/engine/program/runner.ts
  9d71fcb18eaf806211f4914a18fe45041d4d55c0b608300f862966b31d0db63e
client/src/engine/complex.ts
  25372794a59ef3289b3f260e8da5a921e0a366b18362a39b26a8af059efb9f03
```

**交付：** 專屬報告與測試已建立；本地程式沒有被修改。建議先採納 F1 的局部變數映射，再由主審統一處理 F2 的機型數值範圍與真正 error 流程；兩項完成前不得聲稱 exact parity。

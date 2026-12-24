# `sta-median3` 三數中位數：獨立唯讀審核

審核日期：2026-12-08（香港時間）。對象只限 `sta-median3` 及其必要共用執行路徑。應用程式目錄為 `/home/ubuntu/dualcalc`，版本識別依委派資料為 `83946aa`；本項未操作 Git、GitHub 或 Vercel。**未接觸或修改計算機照片，未修改應用程式、共用設定或其他審核人的檔案。** 測試中的 `Calculator` 實例只存在 Node 記憶體；測試明確檢查 `localStorage` 不存在。

## 結論

**狀態：發現差異（`differences-found`）。** 排序演算法本身正確，1,038 次純數值測試全部通過；但完整計算機輸入流程存在兩項共用引擎問題，會影響本程式：

1. **中等嚴重度：程式提示輸入沒有更新 `Ans`。** 輸入合法的 `Ans` 或 `Ans+1` 時，可以算出錯誤中位數，或留下錯誤的排序後 A、B、C。
2. **中等嚴重度：超範圍數值未在輸入計算時觸發真正的 `Math ERROR`。** 值仍寫入變數並繼續排序，直到最後格式器才顯示錯誤文字，內部錯誤狀態仍為空。

`fx-3650P II` 的使用指令有**精確型號官方手冊依據**；沒有發現這份程式含有該手冊未支援的結構化指令。`fx-50FH II` 的完整精確型號手冊未取得，不能把相關型號的規則轉用並聲稱完全相容。**本項沒有實體計算機驗證，不應標示「真機實測通過」或「兩機完全一致」。**

## 1. 程式與文件核對

資料來源是 `/home/ubuntu/DualCalc-audit-20261207/programs.json` 中唯一的指定項目；與 `/home/ubuntu/dualcalc/shared/programs.ts:679–697` 的該項內容相符。

```text
?→A:?→B:?→C
If A>B:Then A→D:B→A:D→B:IfEnd
If B>C:Then B→D:C→B:D→C:IfEnd
If A>B:Then A→D:B→A:D→B:IfEnd
B
```

- **輸入：** 三次提示，順序為 A、B、C。文件的 `inputs` 一項是合併說明「A,B,C = 三個數」，不是只有一次輸入的宣稱。
- **輸出：** 一個中位數 B。所有有效純數值測試均收到且只收到一個輸出。
- **副作用：** A、B、C 會由小至大排列；D 是交換暫存。D 未被清空，沒有發生交換時保留舊值，符合文件只說「作暫存交換」而沒有承諾重設的內容。
- **設定：** 應以 COMP 作程式執行模式；演算法沒有角度函數，DEG、RAD、GRA 均不影響結果，也不需要修改角度設定。BASE 模式不是此實數排序程式的建議模式。
- **定義域：** 三個可比較的實數；允許負數、零、重複值、分數及小數，沒有「必須不同」或「必須正數」限制。仍需遵守計算機可輸入／計算的數值範圍。頻數、統計樣本資料及日期不是本程式的輸入，不適用。
- **初始記憶：** 三個輸入會覆寫 A、B、C；D 在每次被讀取之前均先在同一交換分支內寫入，因此不需要先清除 D。純數值測試同時使用全零與非零舊記憶；E、F、X、Y、M 未被本程式修改。

### 數學獨立驗證

第一次比較／交換使 A≤B。第二次比較／交換使 C 成為三個輸入的最大值，A、B 是其餘兩值。最後再比較／交換 A、B，使 A≤B≤C。因此 B 是排序後第二個數，亦即三數中位數。嚴格 `>` 在相等時不交換，不損害此證明。

數值預期值由 **Python `decimal.Decimal`** 獨立產生：`sorted(inputs, key=Decimal)[1]`；預期 A、B、C 同樣由 Python 排序產生。沒有把模擬器輸出抄作預期值，沒有以寬鬆相對誤差隱藏錯誤。TypeScript 以數值相等檢查，只忽略十進位／科學記號的文字差異及正負零的數值等價。

## 2. 指令與型號相容性

### `fx-3650P II`：手冊支持

官方英文手冊 [S1]：

| 使用項目 | 手冊依據 | 判定 |
|---|---|---|
| A、B、C、D | E-16「Using Variables」明列 A、B、C、D、X、Y | 四個變數均支持；本程式不使用 E、F |
| `?→變數`、`→`、`:` | E-46「Basic Operation Commands」 | 支持；提示同時把數值指派給變數 |
| `>` | E-47–E-48「Relational Operators」 | 支持，條件值為 1 或 0，並寫入 Ans |
| `If…:Then…:IfEnd:下一句` | E-48「If Statement」 | 支持；Then 必需，Else 可省略 |
| 最後的 `B` | E-43–E-44 示例以最末計算式結束；E-46 分隔符不停止執行 | 最終求值輸出形式有手冊示例依據 |
| 不使用禁止操作 | E-52「Functions Not Supported in Programs」 | 未使用該節列出的結果轉換、完整重設等操作 |

本程式實際的結構化關鍵字只有 `If`、`Then`、`IfEnd`，沒有 `Stop`、`Isz`、`Dsz`、`Do`、`LpWhile`、`Return` 或未驗證的子程式呼叫。不能因其他程式的指令問題而錯誤判定本程式不支援。

原始碼中的換行，在 `/home/ubuntu/dualcalc/client/src/engine/tokenizer.ts` 會轉成 `:` 分隔 token；程式剖析器 `program/parser.ts:81–95` 支援條件後 `:Then`。在手冊所述實機編輯器中，應使用分隔符（編輯時 EXE 鍵；E-46）輸入各行之間的 `:`，而不是假設有通用文字貼上／換行功能。

### `fx-50FH II`：重要未確定事項

Casio 精確型號產品頁 [S2] 核實 680 bytes、四個程式區，並提到 `:` 與 `◢`，但沒有提供本項需要的完整 `If／Then／IfEnd` 指令參考、詳細記憶規則及數值錯誤語義。已有的 `fx-50F PLUS` 手冊是**另一個型號**，不能用來消除此缺口。

測試的 `fx-50FHII` 應用模式確實也出現本報告的 `Ans` 差異；但它與該精確型號實機的預期差異，仍須精確型號手冊或實機資料補證。下列確定的手冊相容性判斷以 `fx-3650P II` 為準。

## 3. 可重現測試與結果

### 執行方式

```bash
cd /home/ubuntu/dualcalc
timeout 60s /home/ubuntu/dualcalc/node_modules/.bin/tsx \
  --tsconfig /home/ubuntu/dualcalc/tsconfig.json \
  /home/ubuntu/DualCalc-audit-20261207/tests/sta-median3.ts
```

需要 `--tsconfig` 解析計算機類別中現有的 `@/data/constants` 別名；未修改共用設定。第一次從家目錄省略此參數時出現 `MODULE_NOT_FOUND`，屬測試啟動路徑問題，不算程式產品缺陷。上述完整命令已實際執行。最終結束碼 **1** 是八個相容性失敗案例造成，不是超時或無限迴圈。

- [測試程式](/home/ubuntu/DualCalc-audit-20261207/tests/sta-median3.ts)
- [Python Decimal 獨立預期資料](/home/ubuntu/DualCalc-audit-20261207/tests/sta-median3-fixtures.json)
- [完整實際結果與每個案例記憶狀態](/home/ubuntu/DualCalc-audit-20261207/tests/sta-median3-results.json)
- [測試 stdout](/home/ubuntu/DualCalc-audit-20261207/tests/sta-median3-output.txt)

直接 `runProgram` 測試上限為 1,000 個事件及 10,000 步 tick 門檻；runner 自身另有 200,000 步限制。已靜態確認本程式沒有迴圈或跳轉，故有效路徑不會在單次 `next()` 中形成無界迴圈。測試包含 catch 與 `generator.return()`，完整計算機續行最多再呼叫十次，外部命令另設 60 秒限時。没有執行無界危險案例。

### 覆蓋與統計

| 測試群組 | 次數 | 通過 | 說明 |
|---|---:|---:|---|
| 純數值排序／輸出／記憶 | 1,038 | 1,038 | 173 組輸入 × 三種角度 × 兩種初始記憶 |
| 完整計算機輸入流程 | 14 | 8 | 每個應用模式七組；三組 Ans 案例於每模式失敗 |
| 除零 invalid-domain 控制 | 2 | 2 | `1÷0` 在兩個應用模式正確產生真正 Math ERROR，不列為缺陷 |
| 超範圍 invalid-domain 檢查 | 2 | 0 | 只對有精確型號手冊依據的 fx-3650PII 檢查 |
| 四槽共享容量（應用估算） | 4 | 4 | 每模式四份同程式，及共享估算容量臨界點 |
| **合計** | **1,060** | **1,052** | 八個失敗案例，歸納成兩項問題 |

173 組包括 `{-2,-1,0,1,2}` 的全部 125 個三元組、正數／負數／混合正負零／小數／大數／小數值／近鄰值七組各六種排列，以及六個重複值或退化案例。測試不是只重跑內建的 `3,1,2` 範例。

| 代表輸入（直接數值） | Python 預期 | 實際輸出 | 預期／實際 A、B、C |
|---|---:|---:|---|
| `1,3,7` | 3 | 3 | `1,3,7` |
| `-1,-3,-7` | -3 | -3 | `-7,-3,-1` |
| `-5,0,6` | 0 | 0 | `-5,0,6` |
| `0,0,0` | 0 | 0 | `0,0,0` |
| `-0.125,0.25,0.125` | 0.125 | 0.125 | `-0.125,0.125,0.25` |
| `-0.5,-0.5,-1` | -0.5 | -0.5 | `-1,-0.5,-0.5` |
| `-9.999999999×10^99,9.999999999×10^99,10^99` | `10^99` | `10^99` | 正確由小至大 |
| `-10^-99,10^-99,0` | 0 | 0 | `-10^-99,0,10^-99` |
| 三個 `9.999999999×10^99` | `9.999999999×10^99` | 相同 | 三個相同值 |
| 三個 `10^-99` | `10^-99` | 相同 | 三個相同值 |
| `1.000000001,1,0.9999999999` | 1 | 1 | `0.9999999999,1,1.000000001` |
| `-0,0,-0` | 0 | 0 | 數值均為 0 |

直接數值組核對的是原始 Scalar 與終態，不把「螢幕僅顯示十位」誤當演算法數值誤差。完整計算機流程另核對了實際顯示及錯誤狀態。

## 4. 發現一：提示輸入未同步 Ans

**嚴重度：中等。分類：有效輸入下結果／記憶錯誤；共用引擎問題，透過本程式重現。**

### 重現

以新的 COMP 程式執行實例、初始 `Ans=0`，依次在 A?、B?、C? 輸入下列文字並 EXE。測試在 `fx-3650PII` 和 `fx-50FHII` 兩個**應用模式**重現：

| 提示輸入文字 | 手冊規則下實際三數 | 預期中位数／排序終態 | 應用實際中位數／排序終態 |
|---|---|---|---|
| `3`、`Ans`、`2` | `3,3,2` | `3`；`2,3,3` | **`2`；`0,2,3`** |
| `3`、`1`、`Ans` | `3,1,1` | `1`；`1,1,3` | `1`；**`0,1,3`** |
| `1+2`、`Ans+1`、`2` | `3,4,2` | `3`；`2,3,4` | **`2`；`1,2,3`** |

第二個案例特別說明：即使中位數碰巧相同，文件承諾的排序後 A、B、C 仍可能錯誤，不能只檢查一個輸出就宣布通過。

[S1] E-14「Using Answer Memory (Ans)」明確說計算結果、變數指派或回讀會替換 Ans；E-46 `?→變數` 會指派輸入值。因此 A 的 `3` 完成後，B 的 `Ans` 應是 3，而不是執行前的 0。

### 檔案／根因

- `/home/ubuntu/dualcalc/client/src/engine/calculator.ts:2093–2105`：`resumeRun()` 計算提示輸入後直接 `advanceRun(value)`，未把成功輸入值同步至 `this.state.ans`。
- `/home/ubuntu/dualcalc/client/src/engine/calculator.ts:882–889`：每次提示計算的 `buildContext()` 讀取 `this.state.ans`，因而使用舊 Ans。
- `/home/ubuntu/dualcalc/client/src/engine/program/runner.ts:89–98`：prompt 接收後只改變 target 變數與 `lastValue`，也未同步 `ctx.ans`。
- 本程式位置：`/home/ubuntu/dualcalc/shared/programs.ts:685–689`；演算法無須因此改寫。

### 最小建議修正

先在 `Calculator.resumeRun()` 成功計算提示輸入、完成必要有效性檢查之後、續行 generator 之前，更新 `this.state.ans = value`。同時在 runner 的 prompt 接收處更新 `ctx.ans = input`，避免兩份 Ans 表示分歧。若要完成共用記憶語義，應一併確保指派、求值及條件比較的 Ans 更新規則；[S1] E-48 明確規定關係比較結果也存入 Ans。這是共用引擎修正，不需修改中位數程式碼或照片。

修復後必須讓上表三組案例在輸出及排序後記憶兩方面都通過；不能只改最終顯示。

## 5. 發現二：超範圍輸入只變成顯示文字，沒有真正阻止執行

**嚴重度：中等。分類：手冊錯誤語義／內部記憶污染，不是演算法在非法定義域內必須給有效數值的要求。**

### 重現與預期

使用 `fx-3650PII` COMP 程式，在 A? 輸入：

```text
9.999999999ᴇ99×2
```

`ᴇ` 是本引擎 EXP 記法，實機操作對應輸入科學記號後乘 2。Python 十進位運算預期算術值為 `1.9999999998×10^100`，已超過 [S1] E-54 的 `±9.999999999×10^99` 上限；E-56「Math ERROR」明列中間結果、最終結果或輸入超出範圍的情況。**正確預期是第一個提示即 Math ERROR，不應寫入非法值並前往 B?。**

實際 A 被存入 `1.9999999998e+100`，`state.error=null`，程式繼續提示 B。再輸入 `9.999999999ᴇ99×3` 及 `0`，終態為：

```text
A=0
B=1.9999999998e+100
C=2.9999999997e+100
result=1.9999999998e+100
Ans=1.9999999998e+100
resultText.main="Math ERROR"
state.error=null
running.waiting="print"
```

負數版本同樣重現：`-9.999999999ᴇ99×2`、`-9.999999999ᴇ99×3`、`0`，最後保留非法中位數 `-1.9999999998e+100`，錯誤狀態仍為空。這兩組不是把應該發生的 Math ERROR 當缺陷，而是確認**應用未真正產生那個應有的錯誤，僅在最後偽裝成顯示文字**。另有 `1÷0` 控制在兩模式均正確產生 `state.error="Math ERROR"`，並且未當作 bug。

### 檔案／根因與最小修正

- `/home/ubuntu/dualcalc/client/src/engine/calculator.ts:2098–2102`：提示值求出後未做計算機數值範圍驗證，直接續行。
- `/home/ubuntu/dualcalc/client/src/engine/complex.ts:19–20`：實數乘法只做 15 位四捨五入，沒有範圍錯誤。
- `/home/ubuntu/dualcalc/client/src/engine/program/runner.ts:89–98`：prompt 不驗證非法 Scalar 即寫入變數。
- `/home/ubuntu/dualcalc/client/src/engine/numeric.ts:165–169`：超指數上限時只是回傳 `main:"Math ERROR"`，不是拋出 CalcError。
- `/home/ubuntu/dualcalc/client/src/engine/calculator.ts:2028–2035`：仍把該非法 Scalar 當正常輸出及 Ans 保存。

最小修正是在提示值寫入任何記憶前，對具有手冊依據的機型加入有效值／範圍檢查，超範圍拋出 `CalcError("Math ERROR")`，讓現有 catch 保留提示錯誤並停止續行。共用算術求值也應檢查中間結果，否則只檢查最終提示值不足以涵蓋手冊規則。不要只改格式器，也不要把非法值夾限成合法上界。小於最小非零值的下溢細節未在本項補充驗證，不應由本報告臆測其四捨五入或歸零語義；精確 `fx-50FH II` 的範圍規則亦仍待其手冊。

## 6. 680／390 bytes 與共享容量

本程式的應用估算為 **82 B**，tokenizer 產生 73 個 token，三次提示。**73 個 token 不等於 73 個實機 bytes；82 B 也不是本報告量測的 Casio 實機占用。**

- `/home/ubuntu/dualcalc/shared/programs.ts:16–18,75–85` 使用 680／390 B 及可選 model 限制判定可裝入。指定程式沒有明確 `models`，因此依估算被視作兩機皆可。
- `/home/ubuntu/dualcalc/client/src/engine/types.ts:23–48` 有兩模式容量設定。
- `/home/ubuntu/dualcalc/client/src/engine/program/bytecode.ts:9–58` 把各類 token 分別累加，結構化指令目前每個估為 2 B；沒有按 JavaScript 字串長度直接宣稱實機長度。
- `/home/ubuntu/dualcalc/client/src/engine/calculator.ts:1932–1943,1958–1969` 實際把 P1–P4 相加，並檢查替換某槽後的**總**估算容量，不是每槽各給完整 680／390 B。

測試四槽各放一份本程式，兩模式均為 328 B。再只在同一中位數程式尾部添加無作用分隔符，檢查應用估算的共享邊界：

| 應用模式 | 合計估算達上限 | 上限再加 1 B | 拒絕後記憶占用 |
|---|---|---|---|
| fx-3650PII | 390 B：接受 | 391 B：拒絕 | 390 B |
| fx-50FHII | 680 B：接受 | 681 B：拒絕 | 680 B |

這四項驗證的是應用程式的估算與共享邏輯自洽。**沒有證明實機每 token 長度或本程式實際 82 B。** [S1] E-43 指定 fx-3650P II **390 bytes 由最多四個程式共用**；[S2] 精確 fx-50FH II 產品頁確認 680 bytes／四區。現有手冊沒有完整逐 token byte 表，精確 fx-50FH II 的分配細節亦未取得。

`bytecode.ts:4–7` 註解稱估值遵循已出版的指令長度，但提供的官方資料未足以驗證這個說法。就本程式而言，沒有證據顯示容量已超標，也沒有證據可把 82 B 當作精確值；列為**重要未確定事項**，不捏造容量失敗或新的 token 規則。

## 7. 限制與交付範圍

本項沒有實體計算機、沒有真機按鍵逐步追蹤，也沒有對 GitHub 私有儲存庫或 Vercel 線上頁進行部署、修改或宣稱部署驗證。指定的版本識別來自委派資料；其他審核人在共享目錄的操作不屬本項可控制範圍。

本項只審核一個程式。純數值組在通用 COMP runner 上執行；兩個應用模式的完整 `Calculator` 路徑亦已測試。純數值組的通過不等於精確型號 ROM、輸入字數、輸出暫停旗號、每 token byte 長度或整體計算機功能全部相符。沒有進行統計頻数／日期測試，因為它們不是這份程式的輸入或計算。

修正建議只寫在本報告，未套用。GitHub＋Vercel 的最終交付仍須主審核者在授權範圍內處理，並保留原有計算機照片。

## 官方來源

**[S1] Casio `fx-3650P II` English User’s Guide**，官方精確型號 PDF：
https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf

本地核實副本：`/home/ubuntu/DualCalc-audit-20261207/sources/fx-3650PII_EN.pdf`；SHA-256 `1748b9af30811867c6d177ecb675e1d35c9d5fda225e564f6f78d1c44b9ec5d2`。以上引用是**印刷頁碼 E-14、E-16、E-43–E-48、E-52、E-54、E-56**，不是 PDF 頁索引。文字抽取可能損坏分支／输出符號，本程式核心 `>`、`If／Then／IfEnd` 與数值範圍没有借助損壞字形臆測語法。

**[S2] Casio 精確 `fx-50FHII` 產品頁**：
https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/
https://www.casio.com/hk/scientific-calculators/product.FX-50FHII/

來源發現與完整限制見 `/home/ubuntu/DualCalc-audit-20261207/manual-sources.md`。本項使用已核實官方資料，沒有為填補精確型號缺口而把第三方照片封面或其他型號手冊內容當作本機內文。

# eq-vertex：拋物線頂點與判別式稽核

**稽核結論：發現相容性差異（differences-found）。** 對 `a≠0`、運算中間量在機器範圍內的已測案例，公式及三個數值輸出正確；但不能宣稱與 Casio fx-3650P II 完全一致。三個中間量溢位案例被模擬器錯誤接受；最後沒有 `◢` 的判別式也被額外當成暫停輸出。另有一項低嚴重度的定義域說明缺漏。fx-50FH II 的完整精確型號手冊尚未取得，不能把 fx-3650P II 或 fx-50F PLUS 的詳細規格當成其實機規格。

稽核日期：2026-12-08（香港時間）。應用程式：`/home/ubuntu/dualcalc`，只讀確認 HEAD 為 `83946aa`。**本報告只核查 `eq-vertex` 及其直接依賴的通用引擎，沒有執行其他程式。沒有實體計算機，未作實機驗證；以下「手冊期望」是官方手冊支援的規格或依該規格的推論，不是實機測量。** 沒有改動應用原碼、共用設定、Git、其他稽核者檔案或任何機器照片；沒有推送 GitHub，也沒有部署或核對 Vercel 的線上版本。

## 1. 原碼及數學核查

來源：`/home/ubuntu/dualcalc/shared/programs.ts:144–161`，與指定 `programs.json` 中這一項的 `code` 完全一致。

```text
?→A:?→B:?→C
-B÷(2A)◢
C-B²÷(4A)◢
B²-4AC
```

由完成平方，對實數 `a≠0`：

```text
ax²+bx+c = a(x+b/(2a))² + c−b²/(4a)
```

所以對稱軸為 `−b/(2a)`，頂點縱座標為 `c−b²/(4a)`，判別式為 `b²−4ac`。原程式三個算式均正確，分母括號 `2A`、`4A` 避免了省略乘號優先序的跨機型歧義。`a>0` 是最小值、`a<0` 是最大值也正確。`Δ<0` 不會令頂點失效；本程式沒有開平方，故不應把負判別式判成錯誤。

## 2. 可重現測試及範圍

測試腳本：[eq-vertex.ts](/home/ubuntu/DualCalc-audit-20261207/tests/eq-vertex.ts)。完整逐次結果：[eq-vertex.results.json](/home/ubuntu/DualCalc-audit-20261207/tests/eq-vertex.results.json)。執行紀錄：[eq-vertex.stdout.txt](/home/ubuntu/DualCalc-audit-20261207/tests/eq-vertex.stdout.txt)。

```bash
cd /home/ubuntu/dualcalc
/home/ubuntu/dualcalc/node_modules/.bin/tsx \
  /home/ubuntu/DualCalc-audit-20261207/tests/eq-vertex.ts
```

腳本使用絕對路徑匯入真正的 tokenizer、parser、`runProgram`、數值格式化及 `Calculator`。它以 Python `Fraction` 作精確有理數運算，再以 Python `Decimal` 90 位精度產生期望值；**沒有把模擬器輸出當作期望值**。正常案例的比較容差為 `5×10⁻¹⁴ × |期望值| + 10⁻¹¹⁰`，而不是會掩蓋極小數錯誤的 `max(1, |期望值|)`。溢位案例的代數數值及中間量亦另以 Python Decimal 驗算。

每組正常係數均測兩种省略乘法優先序（`high`／`same`）、DEG／RAD／GRA，以及全部零／非零初始記憶。非零記憶 A–F、X、Y、M 分別設為 100–108，Ans 設為 987654321。所有正常執行均按 A、B、C 提示順序輸入，確認三個輸出順序與數值，A/B/C 被輸入覆寫，D/E/F/X/Y/M 不受影響。通用 runner 單次事件上限 40，tick 步數上限 10000，另有 catch；引擎自身有 200000 步保護。沒有無界測試。

| 測試類別 | 結果 |
|---|---|
| 20 組正常係數 × 兩種優先序 × 三種角度 × 兩種初始記憶 | 240/240 通過 |
| 三種 `a=0` 退化輸入 × 兩種優先序 | 6/6 符合預期 Math ERROR，沒有首個數值輸出 |
| fx-3650P II 中間量範圍：三組溢位、一組有效對照 | 有效對照通過；三組溢位不符合手冊 |
| 真正 Calculator 接口：兩個模型設定的最後輸出狀態 | 兩組均出現多餘的第三次暫停；手冊結論限 fx-3650P II |
| 同一 eq-vertex 放入 P1–P4 | 兩模型均可儲存；模擬器共享估算用量為 160 B |

合計執行 252 次。腳本最後退出碼 **1**，是刻意回報已有差異，不是測試執行失敗；完整 JSON 已產生。四份程式複本儲存於 Node 測試進程的 Calculator 記憶狀態，Node 沒有 localStorage，沒有改寫應用持久資料。

### 正常案例：獨立期望與實際數值

以下每行順序都是 `(x, y, Δ)`。表列一組 `high + DEG + 零記憶` 的實際內部數值；其餘角度、優先序與初始記憶變化也全部通過。表中科學記號為數值表示，並非聲稱實體 LCD 的逐字字形。

| 案例 | `(a,b,c)` | 獨立期望 | 實際 |
|---|---|---|---|
| example | `(1,−4,3)` | `(2,−1,4)` | `(2,−1,4)` |
| positive-b | `(2,8,3)` | `(−2,−5,40)` | `(−2,−5,40)` |
| negative-a | `(−2,8,3)` | `(2,11,88)` | `(2,11,88)` |
| all-negative | `(−3,−6,−5)` | `(−1,−2,−24)` | `(−1,−2,−24)` |
| zero-b-positive-c | `(5,0,7)` | `(0,7,−140)` | `(0,7,−140)` |
| zero-b-negative-a | `(−5,0,−7)` | `(0,−7,−140)` | `(0,−7,−140)` |
| zero-c | `(3,−9,0)` | `(3/2,−27/4,81)` | `(1.5,−6.75,81)` |
| zero-b-and-c | `(1,0,0)` | `(0,0,0)` | `(0,0,0)` |
| double-root | `(1,2,1)` | `(−1,0,0)` | `(−1,0,0)` |
| double-root-negative-a | `(−1,2,−1)` | `(1,0,0)` | `(1,0,0)` |
| negative-discriminant | `(1,1,2)` | `(−1/2,7/4,−7)` | `(−0.5,1.75,−7)` |
| fractions | `(0.125,−0.75,0.5)` | `(3,−5/8,5/16)` | `(3,−0.625,0.3125)` |
| fraction-negative-a | `(−0.2,0.3,−0.4)` | `(3/4,−23/80,−23/100)` | `(0.75,−0.2875,−0.23)` |
| nonterminating-vertex | `(3,1,2)` | `(−1/6,23/12,−23)` | `(−0.166666666666667,1.91666666666667,−23)` |
| large-valid | `(1e20,−3e20,2e20)` | `(1.5,−2.5e19,1e40)` | 相同 |
| small-valid | `(1e−20,−3e−20,2e−20)` | `(1.5,−2.5e−21,1e−40)` | 相同 |
| large-square-valid | `(1e49,9e49,2e49)` | `(−4.5,−1.825e50,7.3e99)` | 相同 |
| tiny-a-valid | `(1e−99,1e−49,0)` | `(−5e49,−2.5,1e−98)` | 相同 |
| minimum-coefficient-zero-b | `(1e−99,0,0)` | `(0,0,0)` | 相同 |
| negative-large | `(−1e20,3e20,−2e20)` | `(1.5,2.5e19,1e40)` | 相同 |

## 3. 差異及最小修正建議

### F1 — high：中間量溢位被忽略，錯把應報錯的輸入顯示為成功

**手冊支援的期望：** fx-3650P II E-54 給出一般數值範圍 `0` 或 `±1×10⁻⁹⁹` 至 `±9.999999999×10⁹⁹`；E-55 明列平方函數 `|x|<10⁵⁰`；E-56 的 Math ERROR 明確包括**中間或最終結果**超出範圍。這不是「公式數學不正確」，而是引擎沒有執行機器要求的失敗語意。[S1]

| 重現係數 `(a,b,c)` | 手冊期望 | 實際 runProgram |
|---|---|---|
| `(1e50,1e50,2.5e49)` | 先顯示 `x=−0.5`；計算頂點 y 的 `B²=1e100` 時 Math ERROR，不得再輸出 y、Δ | `−0.5, 0, 0`；error=null；正常 done |
| `(6e99,0,0)` | 第一個算式的 `2A=1.2e100` 超範圍；在首個數值輸出前 Math ERROR | `0, 0, 0`；error=null；正常 done |
| `(3e49,9e49,9e49)` | 先顯示 `−1.5, 2.25e49`；判別式的 `4AC=1.08e100` 超範圍，Math ERROR | `−1.5, 2.25e49, −2.7e99`；error=null；正常 done |

三個案例的**最終代數答案**可很小或在顯示範圍內，因此只在 LCD 格式化時查 exponent 不能解決問題。對照 `(3e49,9e49,6.75e49)` 的 `B²=4AC=8.1e99` 在範圍內，期望與實際皆為 `−1.5,0,0`，確認測試並非把大型數一律誤判為失敗。

**精確位置：**

- `/home/ubuntu/dualcalc/shared/programs.ts:150–153`：本程式触發的 `2A`、`B²`、`4AC`。
- `/home/ubuntu/dualcalc/client/src/engine/complex.ts:19–20,29–32`：實數乘／除只作 round15；除法僅查零分母，未即時檢查乘法及中間量範圍。
- `/home/ubuntu/dualcalc/client/src/engine/evaluator.ts:190–194`：平方透過 cMul，沒有 fx-3650P II 平方參數範圍檢查。
- `/home/ubuntu/dualcalc/client/src/engine/numeric.ts:44–47,165–169`：round15 不限制範圍；顯示階段的 exponent 檢查無法攔截已被後續抵消的中間量。

**最小建議：** 在實數基本運算結果及平方函數入口加入**依模型、有來源支持**的範圍檢查，超出允許上界立即 `throw new CalcError("Math ERROR")`，讓 runner 已有的 catch 停止程式；不要僅改 eq-vertex 公式或只檢查最後顯示。下溢／最邊界捨入的詳細語意尚需另外確認，不能憑這三個上溢案例自行猜測。修正測試應保留以上三個失敗及有效對照。

### F2 — medium：沒有 ◢ 的最後判別式仍被當成暫停

**重現：** 使用真正 `Calculator("fx-3650PII")` 儲存 eq-vertex 至 P1，以 `1,−4,3` 輸入。x=2 顯示後按 EXE，y=−1 顯示後再按 EXE。此時 Δ=4 已是最後一行結果。

**期望：** 原碼只有兩個 `◢`，兩次中途輸出暫停，最後普通算式顯示結果並完成；不應憑空加上第三個 `◢` 暫停。此判斷由 E-46 的 `:` 不停止執行及 E-47 的「◢ 暫停」規則、E-43–44 不用 ◢ 的終端算式範例支持；屬手冊語意推論，未拿到實機終端狀態追蹤。[S1]

**實際：** Δ=4 時 `state.running` 仍存在、`waiting="print"`、`auxText="EXE ▶"`；要再按一次 EXE 才變為 `running=false`、`auxText="P1 done"`。fx-50FHII 的**模擬設定**同樣重現，但不据此聲稱其實機規則已驗證。

**精確位置：**

- `/home/ubuntu/dualcalc/shared/programs.ts:153`：末行 `B²-4AC` 沒有 ◢。
- `/home/ubuntu/dualcalc/client/src/engine/program/runner.ts:246–249`：末行一般結果被額外 yield 為 `print`，之後才 yield `done`。
- `/home/ubuntu/dualcalc/client/src/engine/calculator.ts:2028–2036`：所有 print 都進入等待 EXE 的暫停。
- 同檔 `:2067–2074`：done 分支本已會顯示最後值及完成，因此不必用暫停 print 模擬終端顯示。

**最小建議：** 不把末行普通結果轉成暫停 print；直接以帶最後值的 done 完成，或區分「普通最終結果」與「◢ 暫停」事件。不要為了迎合現有引擎在 eq-vertex 原碼末尾加 ◢，那會改變預期的按鍵流程。若 runner 測試收集器目前只讀 print，應同步讓它從 done 讀取終端結果，但不要重複記錄最後一個顯式 ◢。

### F3 — low：a≠0 及退化輸入的預期行為未明示

`inputs`、`usage` 與 `notes` 沒有明寫 `a≠0`。`a=0` 已不是拋物線，對稱軸及頂點公式不存在；`(0,2,3)`、`(0,0,3)`、`(0,0,0)` 全部在讀完三個係數後、首個數值輸出前得到 Math ERROR，符合零除手冊規則與數學預期。[S1] **這個預期 Math ERROR 本身不是程式錯誤。**

**位置：** `/home/ubuntu/dualcalc/shared/programs.ts:154–158`。

**最小建議：** A 的描述寫成 `A = a（a≠0）`，notes 加入「a=0 不是拋物線，會出現 Math ERROR；本程式不處理一次／常數函數」。另提示極端係數即使最終答案可表示，中間運算亦可能超範圍。沒有必要以未有來源支持的 Stop／其他命令新增特殊分支。

## 4. 真機語法、模型與容量檢查

| 項目 | 審查結果與證據等級 |
|---|---|
| `?→A:?→B:?→C` | fx-3650P II E-46 正式支援 `?→variable`、賦值及冒號；提示數量確實是三個。[S1] |
| `◢` | fx-3650P II E-47 的頁面圖像已核對：輸出並暫停，不是文字抽取中的 `^`。[S1] |
| 負號、平方、省略乘號 | E-53–54 支援；B 是变量，其負值平方仍是 B²，不需要把每個輸入負值另添括號。機器輸入一元負號應按 `(−)` 鍵。分母括號正確。[S1] |
| 換行 | 應用 tokenizer `:176–183` 將換行轉成冒號，而非真機換行指令；在實體編輯器需輸入相應 `:`。手冊 E-46 指定 EXE 鍵可輸入冒號。沒有把換行當成不支援的程式指令。[S1] |
| 建議抄入形式 | `?→A:?→B:?→C:-B÷(2A)◢:C-B²÷(4A)◢:B²-4AC`。此為應用現有換行正規化，不是額外數學修正。 |
| structured 指令與禁止功能 | 本程式 command token 為空，只有 prompt、print、expr；沒有 If/For/While、Stop、Isz/Dsz、CLR All、轉換或其他不支援命令。fx-3650P II E-52 禁止操作未被使用。[S1] |
| 執行模式／角度 | Library `:122` 載入 COMP，正確。沒有三角函數；DEG/RAD/GRA 不影響數值，不需加入角度設定。頻數與日期不適用本程式。 |
| 記憶 | 三次提示覆寫 A/B/C，不依賴先前記憶；其餘变量均未使用。這是本程式的已測行為，不是所有通用記憶／Ans 語意已驗證。 |
| 模擬 byte 數 | `estimateTokenBytes` 回傳 **40 B（僅估算，真機 exact byte 未驗證）**；兩模型均 `programFits=true`。四份複本以共享總額估成 160 B。 |
| 390／680 共享容量 | fx-3650P II E-43–45 明定 **390 bytes 共用於最多四程式**，不是各區390。[S1] 精確 fx-50FHII 產品頁確認680 bytes及四區。[S2] `Calculator` `:1932–1943,1967–1969` 的加總儲存限制與「共享」概念一致。 |
| byte 數證據限制 | 官方已取得指南沒有完整每-token byte 表；`bytecode.ts:3–7` 聲稱採 published instruction lengths 不能據現有來源確認。不得以40 B或程式字串長度宣稱真機 exact size，也不把99-byte算式輸入上限混成整個程式容量。這一項未找到超容量實證，故列為未確認，不虛報本程式放不下。 |
| fx-50FH II 完全相容 | 僅產品頁、基本 `:`／`◢` 與680 bytes有精確型號證據。`?`／賦值完整語法、優先序、誤差與錯誤邊界仍欠精確型號手冊。比較手冊不是替代證明。[S2][S3] |

## 5. 未完成／重要不確定性

1. 沒有實體 fx-50FH II 或 fx-3650P II，未作按鍵逐步／LCD／ROM 版本驗證。本報告不以「真機測試通過」描述任何結果。
2. fx-3650P II 的語法與上溢規格有官方手冊支持；最後無 ◢ 的完成狀態是手冊語意推論，仍可用實機確認精細顯示時序。
3. 尚缺精確 fx-50FH II 完整官方手冊；fx-50F PLUS、fx-50F II 或 fx-4650F II 不可冒充該型號依據。模擬器 same 優先序測試成功只證明程式不受這兩种優先序選項影響。
4. 沒有完整 token byte 表；40 B、四份160 B均為應用估算。沒有證明真機 exact byte 數，也沒有把估算誤差判成確實容量故障。
5. 未測超出一般數值下界時的下溢／零化、所有捨入臨界點、FIX/SCI逐字顯示、複數／BASE 模式；本程式應採 COMP。正常測試不能證明所有無限多組係數在15位有限精度下都無誤差。
6. 本子稽核是只讀。GitHub 私有庫與 Vercel 最終發布由父任務處理；這裡沒有將任何修正落地或宣稱線上版本已更新。

## 6. 引用來源

**[S1] Casio 官方 fx-3650P II English User’s Guide**，RJA527880-001V01。使用印刷 E-43–44（Program Memory／建立與終端普通算式）、E-46（?、→、:）、E-47（◢）、E-52（不支援操作）、E-53–54（優先序及數值精度／範圍）、E-55（平方參數）、E-56（Math ERROR）。原頁及 E-47 指令圖像均已讀取核對，沒有把抽取 glyph 當成原碼：

https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf

本地官方一致檔：`/home/ubuntu/DualCalc-audit-20261207/sources/fx-3650PII_EN.pdf`。

**[S2] Casio 精確 fx-50FHII 官方產品頁**，Programming／Memory／Multi-statement／Output Command 規格。此為產品頁，不是完整指令手冊：

https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/

https://www.casio.com/hk/scientific-calculators/product.FX-50FHII/

**[S3] 已完成的官方來源核查與限制**：[manual-sources.md](/home/ubuntu/DualCalc-audit-20261207/manual-sources.md)，尤其精確型號來源缺口與 token-length 限制。本報告沒有額外搜尋，也未修改該來源報告。

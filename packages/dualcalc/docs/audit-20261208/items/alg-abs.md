# alg-abs — 絕對值方程獨立稽核

## 結論與範圍

**狀態：differences-found。** 本次只審核 `alg-abs`，在 `/home/ubuntu/dualcalc` 的 `83946aa` 版本讀取程式及相關通用引擎。未修改應用原始碼、共用設定、Git、機身照片或其他審核者檔案；未部署 GitHub 或 Vercel，亦未宣稱已驗證公開部署與本機版本一致。

`a≠0、c≥0` 且計算過程沒有超出計算機數值範圍時，程式的兩個分支公式正確，72 次正常數學測試全通過。確認 **一項高嚴重度手冊相容性問題**（中間／最終溢位未終止執行）與 **一項中嚴重度程式說明問題**（沒有列出 `a≠0`）。fx-3650P II 的判準由官方手冊支持；**沒有實體計算機可用，所有「預期真機行為」均為手冊推導，不是硬件實測**。精確 fx-50FH II 手冊未獲核實，因此不能把 fx-3650P II 或 fx-50F PLUS 的細節直接宣稱為 fx-50FH II 的規則。

## 1. 被審核的程式

位置：`/home/ubuntu/dualcalc/shared/programs.ts:279–295`；審核快照 `/home/ubuntu/DualCalc-audit-20261207/programs.json` 中只選取 `id=alg-abs`。測試會比對快照的程式碼與目前 `shared/programs.ts` 內該項程式碼一致。

```text
?→A:?→B:?→C
(C-B)÷A◢
(-C-B)÷A
```

輸入為 `A=a、B=b、C=c`，目前文件只要求 `c≥0`。輸出順序是 `(c−b)/a`，再輸出 `(−c−b)/a`。第一式有 `◢` 暫停；末式由引擎在程式完結時輸出（`runner.ts:246–249`）。成功時共三次提示、兩個輸出；`c=0` 時兩次輸出相同，這是文件已明確說明的分支重複，不能誤報為多了一個不同解。

### 獨立數學判準

若 `c<0`，絕對值不可能等於負數，解集是空集。若 `c≥0` 且 `a≠0`，由 `ax+b=c` 或 `ax+b=−c` 得到程式的兩個公式。若 `c=0`，兩式合併成唯一解 `x=−b/a`。若 `a=0`，原方程變成常數等式 `|b|=c`：成立時所有實數皆是解，不成立時無解，不能用除以 `a` 的公式。

獨立數值 oracle 是測試內的 **Python Decimal（80 位工作精度）**，另外模擬每步 15 位有效數字捨入以比對引擎原始值。Python 先計算原方程的解集，再依手冊的數值上限檢查中間值與最終值；沒有把模擬器輸出記錄成預期答案。正常測試還將各解代回原方程檢查殘差。

## 2. 可重現測試與結果

測試檔：[alg-abs.ts](/home/ubuntu/DualCalc-audit-20261207/tests/alg-abs.ts)。詳細紀錄：[alg-abs.results.json](/home/ubuntu/DualCalc-audit-20261207/tests/alg-abs.results.json)；終端紀錄：[alg-abs.run.log](/home/ubuntu/DualCalc-audit-20261207/tests/alg-abs.run.log)。

```bash
cd /home/ubuntu/dualcalc
/home/ubuntu/dualcalc/node_modules/.bin/tsx \
  /home/ubuntu/DualCalc-audit-20261207/tests/alg-abs.ts
```

最終結束碼為 **1**，原因是已確認的 18 次手冊範圍差異，不是測試工具安裝失敗。20 組輸入分別在 DEG、RAD、GRA 及「全部記憶為零／預先填入不同非零記憶」下各跑一次，合共 **120 次**。

| 檢查項目 | 結果 |
|---|---:|
| 正常輸入數學及原方程殘差 | 72/72 通過 |
| 三次輸入、A/B/C 正確覆寫、其餘記憶保留、角度設定不變 | 120/120 通過 |
| 程式算術事件與 fx-3650P II 手冊範圍規則一致 | 102/120 通過 |
| 溢位事件差異 | 18 次（3 組 × 6 種狀態） |
| `a=0` 文件缺漏案例 | 4 組，合共 24 次；除零 ERROR 本身符合手冊 |
| 引擎估算程式大小 | 29 B，僅為估算 |

每次執行限制最多 100 個 generator yields，遇到 2000 步 tick 即中止；引擎本身另有 200,000 步限制（`runner.ts:26–32`）。本程式沒有循環，正常執行為五個語句，沒有執行無界危險案例。測試捕捉例外並關閉 generator。

### 實際對預期的代表性紀錄

以下所有正常結果欄均指原始數值；科學記數法的 mantissa 與 exponent 皆有另外保存，沒有像僅比較 `.main` 的測試般丟掉指數。

| A, B, C | 數學／手冊預期 | 引擎實際 | 判定 |
|---|---|---|---|
| 2, 1, 5 | 2, −3 | 2, −3 | 通過 |
| −2, 1, 5 | −2, 3 | −2, 3 | 通過 |
| 3, −6, 9 | 5, −1 | 5, −1 | 通過 |
| −4, −7, 3 | −2.5, −1 | −2.5, −1 | 通過 |
| 5, 0, 10 | 2, −2 | 2, −2 | 通過 |
| 0.5, −1.25, 2.75 | 8, −3 | 8, −3 | 通過 |
| 3, 1, 1 | 0, −2/3 | 0, −0.666666666666667 | 15 位算術通過；顯示末位見限制 |
| −2, 1, 0 | 唯一解 0.5；分支兩次同值 | 0.5, 0.5 | 文件已說明，通過 |
| 7, 0, 0 | 唯一解 0；分支兩次同值 | 0, 0 | 通過 |
| 10^90, 2×10^90, 5×10^90 | 3, −7 | 3, −7 | 通過 |
| 10^−90, 0, 10^−99 | 10^−9, −10^−9 | 同值，顯示含 −09 指數 | 通過 |
| 1, 0, 9.999999999×10^99 | ±9.999999999×10^99 | 同值，顯示含 99 指數 | 上限正常案例通過 |
| 2, 1, −5 | 原方程無解；文件已警告仍輸出兩數 | −3, 2 | 已文件化的無效輸入，非新增缺陷 |
| 0, 5, 5 | 所有實數；公式執行應除零 ERROR | Math ERROR，無輸出 | 文件缺漏，非除法引擎缺陷 |
| 0, −5, 5 | 所有實數；公式執行應除零 ERROR | Math ERROR，無輸出 | 同上 |
| 0, 1, 5 | 無解；公式執行應除零 ERROR | Math ERROR，無輸出 | 同上 |
| 0, 0, 0 | 所有實數；公式執行應除零 ERROR | Math ERROR，無輸出 | 同上 |
| 10^99, −6×10^99, 6×10^99 | 第一式中間值 1.2×10^100，應 Math ERROR | 正常輸出 12, 0；沒有 error 事件 | 不符手冊 |
| 10^99, 6×10^99, 6×10^99 | 先輸出 0，第二式中間值 −1.2×10^100，應 Math ERROR | 正常輸出 0, −12；沒有 error 事件 | 不符手冊 |
| 10^−99, 0, 10^99 | 第一式結果 10^198，應 Math ERROR 終止 | print 10^198、print −10^198、done；兩個畫面字串是 Math ERROR | 顯示 ERROR 不等於執行 ERROR |

## 3. 發現 F1 — high：超範圍中間／最終值未拋出 Math ERROR

**重現：** 載入原封不動的 `alg-abs`，在 COMP 執行並輸入 `A=10^99、B=−6×10^99、C=6×10^99`。三個輸入均在 fx-3650P II 手冊範圍內，`a≠0、c≥0`，並非文件化無效輸入。

**預期：** `(C−B)` 得到 `1.2×10^100`，超過 `9.999999999×10^99`，在第一個輸出前終止並產生 `Math ERROR`。純數學解雖為 12 和 0，但不能用最終結果正常掩蓋計算機的中間溢位。

**實際：** `cSub` 保留該超範圍值，`cDiv` 其後除以 `10^99`，引擎輸出 `[12,0]` 並正常 `done`。第二分支溢位例及最終溢位例也顯示同一根因。最終溢位時 `formatReal` 的 `.main` 雖顯示 `Math ERROR`，執行器仍然送出兩個 print 和 done，並未送出 error 事件；應用因此可以持有／寫入超範圍結果。

**精確位置：**

- 呼叫點：`/home/ubuntu/dualcalc/shared/programs.ts:285–287`。
- 實數減法沒有範圍檢查：`/home/ubuntu/dualcalc/client/src/engine/complex.ts:12–16`。
- 實數除法只檢查除零：`/home/ubuntu/dualcalc/client/src/engine/complex.ts:29–33`。
- 捨入未檢查最大範圍：`/home/ubuntu/dualcalc/client/src/engine/numeric.ts:43–48`。
- 只有顯示層返回 ERROR 字串：`numeric.ts:160–170`。
- 執行及完成輸出：`runner.ts:76–87,246–255`；UI 將 print 寫成 result/Ans：`calculator.ts:2028–2035`，錯誤／done 區別：`calculator.ts:2062–2073`。

**最小建議修正：** 在相關實數加減除運算產生結果時，加入共用的有限值／上限驗證並拋出 `CalcError("Math ERROR")`，確保運算樹的每個中間結果都驗證，不是只驗最終 print。此範例至少要處理 `cSub` 與 `cDiv`；不要只把格式化字串改成 ERROR，亦不要為了讓最終解通過而代數重寫程式，否則將與原程式的真機步序不同。下限／下溢行為應另取得模型證據，不能由本案例擅自訂成全部 Math ERROR。

**來源：** 官方 fx-3650P II 手冊 E-54「Calculation Ranges, Number of Digits, and Precision」與 E-56「Math ERROR」明言中間或最終結果超出範圍應報錯；[官方 PDF](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf)。此項對 fx-3650P II 為手冊支持的相容性缺陷；fx-50FH II 的精確錯誤邊界仍待其本身手冊／硬件。

## 4. 發現 F2 — medium：a≠0 的必要條件沒有文件化

**重現：** 輸入 `A=0、B=5、C=5`，或 `0,−5,5`、`0,1,5`、`0,0,0`。全部符合目前唯一列出的 `c≥0` 條件。

**預期：** 若名稱及 summary 宣稱通用解 `|ax+b|=c`，應能區分所有實數／無解；若保持現有短程式，至少輸入說明、usage、notes、formula 要明列 `a≠0`，使使用者知道 `a=0` 不在此公式的支援範圍內。

**實際：** 三次輸入後第一式除零得到 `Math ERROR`，沒有任何解集資訊，也沒有文件告知不能輸入 `a=0`。**Math ERROR 本身正確且符合原程式與真機除零規則；問題是支援域／程式用途的說明不完整，不是要求引擎吞掉該 ERROR。**

**精確位置：** `/home/ubuntu/dualcalc/shared/programs.ts:283–292`；尤其 inputs 第 A 項（288）、usage（290）與 notes（292）。程式實際除零點是 286、287；正確拋錯實作是 `complex.ts:31`。

**最小建議修正：** 不改可攜程式碼即可先將 A 說明改為 `A = a（a≠0）`，usage 改為「輸入 a、b、c；a 必須非零，c 必須非負」，notes 補上「a=0 時應另判斷 |b|=c；相等為所有實數，不等為無解，此程式不處理」。若要完整求解，可再加模型支持的退化分支，但不同解集需要有清晰輸出約定，且 fx-50FH II 指令集未核實前，不應直接引入未確認的 structured 命令。

**來源：** 上述逐步代數證明；除零的預期 ERROR 由官方 fx-3650P II 手冊 E-56「Math ERROR」支持，[官方 PDF](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf)。

## 5. 語法、模型、設定與容量

| 項目 | 本次判定及證據 |
|---|---|
| 運算模式 | 應用載入為 COMP（`client/src/pages/Library.tsx:122`；`Studio.tsx:92`）；官方 fx-3650P II 手冊 E-43–E-44 允許建立 COMP run mode。測試亦採 COMP，沒有以 BASE 解讀 A/B/C。 |
| 輸入與存值 | `?→A`、`?→B`、`?→C` 均為 fx-3650P II E-46 明列語法；3 次提示的次序已實測。 |
| 分隔與暫停 | `:`、`◢` 在 E-46–E-47 支持；換行是應用文字表示，tokenizer 將它轉為 `:`（`tokenizer.ts:176–181`）。機上輸入應使用實際 separator／output token，不是 ASCII 換行。`◢` 後應按 EXE 繼續。 |
| 括號與負號 | E-53 支持括號優先與 prefix minus；第二式的 `−C` 在機上應以專用負號鍵 `(-)` 輸入，而非把一元負號當二元減法鍵。此程式沒有隱乘，不受不同手冊的隱乘優先序差異影響。 |
| Structured／不支持指令 | 本項 token 沒有任何 `cmd`，亦未使用 If/For/While、Stop、Isz、Dsz、Prog、Return 或統計命令；沒有發現本程式使用 fx-3650P II 不支持的 construct。E-52 的程序禁用轉換亦未使用。 |
| 角度 | 沒有 trig 或角度 token；DEG、RAD、GRA 結果一致，設定保持原值，不須加入 Deg。 |
| 初始記憶 | A/B/C 必須被三次 prompt 覆寫。測試證明零記憶與非零記憶的正常解一致，其餘 D/E/F/X/Y/M 保持原值，無須 ClrMemory。 |
| fx-3650P II 容量 | 官方 E-43–E-45：**390 bytes 由最多四個程式共用**，不是每槽 390。應用 `calculator.ts:1932–1943,1967–1969` 會合計其他槽容量。 |
| fx-50FH II 容量 | [Casio 精確型號產品頁](https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/) 支持 **680 bytes／四個程式區**，也列出 `:`、`◢`；未提供完整程序 token-byte 表或詳細指令語義。 |
| alg-abs 儲存判定 | 應用估算 29 B（`bytecode.ts:9–58`），`programFits` 對 680／390 均 true（`shared/programs.ts:75–85`）。這個短程式没有超容量證據，但 **29 B 不是真機量測／官方字節數**。實際可否存入亦取決於其他三槽剩餘空間。 |

沒有將「四个程式都可各自用完整容量」當成正確說法；也沒有自行假定所有 token 或顯示字元都是一 byte。`bytecode.ts:4–7` 提到 published instruction lengths，但目前供應的官方資料沒有完整長度表可核實，不能拿此註解作為精確 byte parity 證據。

## 6. 重要限制與尚待核實事項

1. **沒有真機驗證。** 語法／超範圍 ERROR 是官方 fx-3650P II 手冊支持加上本機 engine 測試；末式是否完全同樣的暫停／完成畫面，沒有逐鍵實體操作紀錄。
2. **精確 fx-50FH II 手冊缺口。** 產品頁支持容量與 `:`／`◢`，但不足以驗證 `?→` 的全部細節、程序編輯、prefix minus、錯誤範圍、末式顯示、token-byte 及 run-mode 行為。fx-50F PLUS 是不同型號，沒有用它填補 fx-50FH II 的確定性。來源發現限制詳見 [manual-sources.md](/home/ubuntu/DualCalc-audit-20261207/manual-sources.md)。
3. **顯示末位只保留觀察，不列為已確認缺陷。** `3,1,1` 的第二解原始值為 `−0.666666666666667`，目前 NORM1 `.main` 是 `−0.666666666`（`numeric.ts:173–180` 使用 slice 截字）。若以九位小數捨入，數學理想顯示是 `−0.666666667`；若以十位有效數字，則為 `−0.6666666667`。但官方 E-24 的 Norm mantissa 十位是 Rnd 說明，而 E-54 又有 `0.159154943` 的顯示例，不能單憑「十位」就假設前導零不佔顯示位置。沒有此負循環小數的真機 golden string，所以不把上述理想字串當成已核實硬件答案，亦不將其計為測試失敗。
4. 下溢、極小差值消去及所有捨入 tie 的精確 firmware 行為不在本次證據內。已測試正常範圍的小值與合法最大值，沒有以不明下溢規則報 bug。
5. 只有一個程式的 120 次可重現案例；**不代表所有輸入、所有程式或整機已精確 parity**。GitHub 私有倉庫與 Vercel 網址僅為任務背景，本次沒有網絡部署檢查。

## 7. 官方引文

- **Casio fx-3650P II User's Guide**，E-24（Norm／Rnd 位數）、E-43–E-45（PRGM、COMP run mode、390 B 共用記憶）、E-46–E-47（`?`、`→`、`:`、`◢`）、E-52（程序禁用操作）、E-53（括號／一元負號／優先序）、E-54（數值範圍、15 位內部精度）、E-56（中間／最終值超範圍及除零 Math ERROR）：https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf 。本次另直接核對了 PDF 實體第 25、55 頁（印刷 E-24、E-54）圖像，不把抽取破損符號當字面程序語法。
- **Casio 精確 fx-50FHII 國際產品頁**，680 B、四個程序區、Multi-statement / Output 的產品規格：https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/ 。引用本任務已有官方來源整理，不另假定產品頁等同完整手冊。

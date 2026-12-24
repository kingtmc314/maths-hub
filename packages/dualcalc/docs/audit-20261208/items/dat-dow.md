# dat-dow：數學測試通過，但原程式未符合已核實的實機語法

本項結果為 **differences-found**。目前 `dat-dow` 在 9,648 個有效正年份公曆日期上得到正確星期，另 30 個角度與初始記憶組合亦通過。不過它用了六次 `Int(`；官方 fx-3650P II 使用說明書的科學函數表及程式指令表均未提供此函數。應先移除「兩機可用」保證，或改寫成手冊提供的操作後才重新驗證。另有公式顯示漏寫取整，以及有效日期／年份域未說明兩項文件問題。

作者：Manus AI。稽核時間：2026-12-08，香港時間。唯讀基準為 `/home/ubuntu/dualcalc` 的 `83946aa701de7bd3031a82b1e927a9ab019b67b8`。只對 `dat-dow` 及其依賴的通用程式引擎進行判斷；未更改任何應用原始碼、Git 狀態、部署或機器照片。本報告不是實機驗證：沒有 fx-3650P II 或 fx-50FH II 硬體可供逐鍵輸入測試。fx-3650P II 的判斷有精確型號官方手冊支持；fx-50FH II 仍缺精確型號官方完整手冊。[1] [2]

## 可重現測試

測試檔為 [dat-dow.ts](/home/ubuntu/DualCalc-audit-20261207/tests/dat-dow.ts)，完整輸出為 [dat-dow-output.txt](/home/ubuntu/DualCalc-audit-20261207/tests/dat-dow-output.txt)。執行指令：

```bash
/home/ubuntu/dualcalc/node_modules/.bin/tsx /home/ubuntu/DualCalc-audit-20261207/tests/dat-dow.ts
```

這次執行退出碼為 0。此退出碼代表有效日期數學與角度／記憶斷言通過，**不代表實機相容性通過**；測試另有 `compatibilityStatus: DIFFERENCE`。測試從 snapshot 抽取唯一 `dat-dow`，確認它與 `shared/programs.ts` 中同一 id 的程式碼相同，再以絕對路徑匯入 tokenizer、parser 及 `runProgram`。

獨立預期值來自 Python 標準庫 `datetime.date(...).weekday()`，不是模擬器輸出。Python 使用向前／向後延伸的公曆並以星期一為 0、星期日為 6，因此本程式的映射為 `(weekday+2)%7`。[3] 另用 BigInt 實作不同結構的公曆累計日序公式：

```text
N = 365(y−1) + floor((y−1)/4) − floor((y−1)/100)
    + floor((y−1)/400) + 本月之前的天數 + 日
h = (N+1) mod 7
```

日序公式與 Python 在全部 9,643 個 Python 可表示日期上互相核對一致。再加入 5 個大年份測試，使用 BigInt 精確計算预期值，包括 10,000、999,999、9,999,999,999、10,000,000,000 及 1,234,567,890,123 年的指定有效日期。這些是演算法壓力測試，不是承諾實機可用年份域。

測試涵蓋 1600–1999 完整 400 年周期的每月首日與末日，共 9,600 個日期；另含 24 個特定邊界、2024-01-01 至 01-07 的七種星期、2025 每月 15 日，以及上述大年份。總計 **9,648／9,648 正確**。400 年周期是月首／月末抽樣，不是全部 146,097 天的窮舉，也不是所有年份的實機精度保證。

以下預期值均由 Python 獨立算出，測試逐一比對實際輸出完全相同：2024-01-01 為 2；2024-02-29 為 5；2024-03-01 為 6；1900-02-28 為 4；1900-03-01 為 5；2000-02-29 為 3；2000-03-01 為 4；2100-03-01 為 2；2400-02-29 為 3；0001-01-01 為 2；9999-12-31 為 6。

程式沒有迴圈或 Goto。測試仍捕捉例外、讀取 error event，限制最多 30 個事件，若 tick 到 2,000 steps 則停止。引擎本身另有 200,000 steps 硬上限，見 `client/src/engine/program/runner.ts:26–32`。本次每次正常執行僅 5 個事件，没有觸發保護。

## 高嚴重度：`Int` 造成已記載實機語法不相容，容量標籤卻標示兩機可用

**位置：** `shared/programs.ts:905–908`；`client/src/engine/tokenizer.ts:35–36`；`client/src/engine/evaluator.ts:387–391`；`client/src/engine/numeric.ts:381–387`；`shared/programs.ts:79–85`；`client/src/pages/Library.tsx:40–55`。

**重現：** 以原程式輸入 `2024,1,1`。模擬器接受六個 `Int(` 並輸出 `2`，byte estimator 回報 `108`，`programFits` 對 fx-3650P II 與 fx-50FH II 均回傳 `true`。因此 Library 的 tooltip 會顯示兩機「可用於」。

**預期：** 實機相容標示必須要求所有函數都能以該型號手冊記載的鍵／選單輸入，而不只是估算容量低於上限。官方 fx-3650P II E-17–E-24 的科學函數章、E-46–E-52 的程式指令章及 E-53 的括號函數列表都沒有 `Int` 或 `Intg`。E-24 的 `Rnd` 是依 Fix／Sci／Norm 位數四捨五入，不是可以直接冒充截尾的 Int。[1]

**實際：** 引擎額外登錄 `Int(` 並執行 `Decimal.trunc()`，使數學正確的模擬器程式被當成可抄入實機的程式。就已核實的 fx-3650P II 官方輸入語法，本程式不能按原樣抄入；未用實機嘗試，不能宣稱實機出現哪一種精確錯誤訊息。fx-50FH II 精確手冊缺失，不能將 fx-50F PLUS 的函數表當作其直接規格。第三方 fx-3650p／fx-50FH 整數分離文章，以及 fx-50FH 使用者討論，均指出要用 Fix/Rnd 模擬 Int，僅作旁證；這些資料沒有 II 精確型號保証。[4] [5]

**最小提議修正：** 先對此程式設定 `models: []`，停用兩個可用標籤，並註明它目前只在擴充模擬器執行。真正相容版本應拆開六個截尾運算，以手冊支持的 `Fix 0`、`Rnd(...)`、比較及修正完成非負數取整，例如先保存原值 `T`，令 `U=Rnd(T)`，再以 `U>T⇒U-1→U` 修正。不能只將 `Int(x)` 替換成 `Rnd(x)`；應處理顯示設定副作用、暫存變數及容量重新量測。fx-3650P II E-24、E-50 及 E-51 支持所需的 rounding／setup 操作；任何完整改寫仍須本項日期測試及精確型號實機確認，fx-50FH II 則仍待官方精確手冊。[1]

## 中嚴重度：有效日期及年份域未說明，會接受不存在的日期或輸出表以外的數字

**位置：** `shared/programs.ts:909–913` 的輸入、usage、notes，以及 `903–908` 的未檢查輸入程式。

**重現與實際：** `2023,2,29` 輸出 `4`；`1900,2,29` 輸出 `5`；`2024,4,31` 輸出 `4`。三者均不是有效公曆日期。`2024,13,1` 輸出 `4`；`2024,0,1` 輸出 `6`；`2024,1,0` 輸出 `1`；`2024,1,-1` 輸出 `0`。日或年份帶小數，如 `2024,1,1.5` 或 `2024.5,1,1`，均輸出 `2.5`，無法對照文件限定的 0–6 星期表。

**預期：** 至少文件明確排除無效日期，說明三個輸入必須是整數，月為 1–12，日不超過該公曆年月的日數，並聲明年份採正公元年以及經驗證範圍。若產品要主動驗證，才應拒絕無效日期。這裡不是把「文件已有排除的非法輸入 Math ERROR」列為數學 bug；目前問題是文件沒有這些限制，且輸出仍被呈現成星期。

**年份的不確定性：** 民用公元年本來不應默認包含 0 或負年份。若使用者解讀成天文年份，`0,1,1` 的延伸公曆預期為 `0`，實際為 `1`；`-400,3,1` 的預期為 `4`，實際為 `-3`。原因是向零截尾不是負數的 floor，最後餘數亦未正規化。這些是域未定的觀察，不列為已承諾正年份域中的公式失敗。官方 fx-3650P II E-54 的 15 位內部精度及數值範圍也不能等同保證所有巨大年份的星期正確。[1]

**最小提議修正：** 在 inputs／usage／notes 明定「只輸入有效公曆日期；年、月、日均為整數；正公元年，建議採經重新確認的 1–9999 範圍；程式不检查日期有效性；不支援天文年份 0／負數」。此範圍是建議產品契約，不是 Casio 手冊規定。若要求支援天文年份，需重寫 floor 和非負 modulo 並另測，不應只補一個負號判斷。

## 低嚴重度：顯示的 Zeller 公式漏掉三個取整符號

**位置：** `shared/programs.ts:902`。

目前顯示 `h=(q+13(m+1)/5+K+K/4+J/4+5J) mod 7`，但正確公曆版應是：

```text
h = (q + floor(13(m+1)/5) + K + floor(K/4) + floor(J/4) + 5J) mod 7
```

其中一、二月當作上一年 13、14 月；K 為調整後年份的世紀內年數，J 為其零基世紀，h 為 0=星期六至 6=星期五。Zeller 的定義包含 floor，且本程式碼確實有相應 Int。[6]

**重現：** 2024-01-01 調整後 `q=1,m=13,K=23,J=20`。Python `Fraction` 精確算出的文件原式和為 `3423/20`，模 7 為 `63/20=3.15`，不是星期一的 `2`；程式使用取整後總和 `170`，模 7 得 `2`。JS 測試列印 `3.1500000000000057` 只是二進位浮點顯示誤差，精確差異為 `3.15` 對 `2`。

**最小提議修正：** 在 formula 欄加入三個 floor／⌊⌋，並在 notes 定義 q、m、K、J。這是文件修正，不代表可直接保留實機不支持的 Int。

## 輸入輸出、角度、記憶與容量判定

程式以 COMP 執行，依序三個輸入 `A? B? C?`，結束時只顯示一個星期碼。沒有中途輸出，沒有多餘輸入。手冊 E-43–E-46 支持建立 COMP run mode、`?→變數`、指派及以 EXE 輸入 `:` 分隔；此專案將換行視為 `:`，因此抄寫實機時換行須以分隔碼輸入，不是輸入文字 newline。末尾表達式作為最終結果可與手冊 E-43–E-44 的轉換範例對照。`If B<3:Then ...:IfEnd` 的結構及省略 Else 是 E-48 支持的語法，不能因為它是 structured If 就誤判為不支持。本程式沒有 Stop、Return 或其他額外控制指令。[1]

角度設定不參與整數日期演算。五個日期各跑 Deg／Rad／Gra，再各配零記憶及非零混合正負記憶，共 30 次皆相同且保留原角度。年／月／日、Y、M、D 在使用前已被覆寫，不依賴舊 Ans 或舊 M。2024-01-01 完成後 A=2023、B=13、C=1、Y=23、M=20、D=170，E、F、X 保留原值。建議 notes 註明本程式改寫 A、B、C、D、Y、M，尤其 M 不再是原獨立記憶值。

本程式估算為 **108 B**，只表示目前 `estimateTokenBytes` 的輸出。fx-3650P II 官方手冊 E-43 明確是 **390 bytes 由最多四個程式共用**，不是每個區域各有 390；fx-50FH II 官方商品頁確認 **680 bytes／四個程式區域**。[1] [2] 不應以某個短程式低於 390 的估算證明語法可用，也不能忽略其他三個區域已占用的容量。

`client/src/engine/program/bytecode.ts:3–7` 把估算值描述成遵循已出版 instruction lengths，`30–32` 對每個函數加 2 bytes。但本次核實的官方資料没有完整 token-byte 表，且 `Int` 本身不是 fx-3650P II 的已記載 token。故 **108 B 實機精確占用、剩餘容量與 fx-50FH II 相容性均未確認**，本報告不以字元長度或一 token 一 byte 等假設另算實機容量。

## 尚未解決的限制

精確 fx-50FH II 官方完整手冊仍缺；第三方較早 fx-50FH／fx-3650p 的經驗不等於 II 韌體確認。沒有真實機器可做逐鍵輸入、最後顯示時序及記憶使用量測。數學通過仅针对測試日期，沒有宣稱巨大年份、歷史各地改曆日期或天文年份完全正確。1582-10-04 的 `2` 與 1582-10-15 的 `6` 是延伸公曆的預期／實際值，未模擬各地 Julian→Gregorian 改曆。沒有檢查 live Vercel 的部署版本或 GitHub遠端內容；本項唯一可執行基準是指定本地 HEAD，後續修正及最終 GitHub／Vercel 交付由主稽核流程負責。

## References

[1]: https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf "Casio fx-3650P II English User’s Guide，E-17–E-24、E-43–E-54"
[2]: https://www.casio.com/intl/scientific-calculators/product.FX-50FHII/ "Casio fx-50FHII 官方商品頁，680 bytes／四個程式區域"
[3]: https://docs.python.org/3/library/datetime.html "Python datetime 官方文件，date objects、toordinal、weekday"
[4]: https://edspi31415.blogspot.com/2016/07/casio-fx-3650p-and-fx-50fh-integer.html "Edward Shore，Casio fx-3650p and fx-50FH: Integer Parts and Fractional Parts，2016-07-31，非 II 精確型號旁證"
[5]: https://www.hpmuseum.org/forum/thread-13602.html "HP Museum，Casio fx-50F/fx-50FH programming，第 17–18 則，2020-08，非官方旁證"
[6]: https://en.wikipedia.org/wiki/Zeller%27s_congruence "Zeller’s congruence，Formula、Analysis、Basic modification"

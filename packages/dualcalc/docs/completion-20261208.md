# DualCalc 續修記錄 — 2026-12-08

本次已恢復完整三次方程求根，重寫保留七項輸出的日期位移，修正 23 公式目錄中的 13 項比較差異，並補正 3650 的原生函數／模式和度分秒顯示邊界。最後整合檢查又找到四個跨入口漏洞，已修正並新增 19 項狀態回歸。兩張使用者原機照片、全部頁面及 55 個程式 ID／分類保留。

**仍未達成「兩部真機完全一樣」。** 日期及完整三次本版分別估算 533 B、467 B，均超出 3650P II 的共享 390 B。它們可以各自在有足夠剩餘容量的 50FH II 模擬記憶保存，但不能同時佔用 680 B。沒有刪減輸出、縮成單根版或取消容量檢查，也沒有證明另一種 390 B 解法不可能。容量是 DualCalc 估算，不是實機逐 token 量測。[1] [2]

## 完整日期與三次程式

日期只使用 A/B/C/D/X/Y/M、Fix／Rnd、Lbl／Goto／⇒ 和原生運算。它先要求四個整數輸入，拒絕不存在的日期或公元 1…9999 以外的起終年份。輸出保持新年月日、星期、當年日序、閏年標記及包括當日的剩餘日數。日序直接加減，再還原年份及月份，不會逐日跑完大位移。所有年端點、世紀閏年、正負大位移及非法日期的 45,948 次嚴格 prepared 執行通過；整合後另跑 5,952 次及 53 次可容納容量的公開保存／執行，最多觀察到 208 步。

這些 prepared 執行是語法及演算法證據，**不是 3650 成功儲存證據**。日期會設定 Fix 0；成功七次輸出後再按 EXE 完成，或可控非法日期分支，會重設 Norm 1。手動中止或輸入本身報錯可能保留 Fix 0，不還原原先顯示模式。[詳細日期記錄](completion-20261208/date-shift.md)和[精簡完整年測試摘要](completion-20261208/date-exhaustive-summary.json)已保存。

三次程式保留四個實係數，首先輸出根數 N，再輸出 N 組實部／虛部，根按重數計算。三個實根、重根、共軛複根及二次／一次降階均有分支；非零常數輸出 0，恆等零輸出 −1。例 `x³−6x²+11x−6=0` 輸出 `3,3,0,1,0,2,0`，表示三根 `(3,0),(1,0),(2,0)`，不再冒充舊版單根／殘差輸出。

57 個獨立係數案例共 347 項檢查通過，包含不同初始角度／記憶、共同尺度、相消、複根、重根及降階。程式開頭設定 Deg，完成後保留 DEG。`|Δ|≤10⁻¹³(|P³|+Q²)` 視作零是本版近重根解析度政策，不是精確代數判別；該帶內微小分裂或虛部可能合併。全部中間值仍受有效數值域及有限精度約束，不能保證所有病態係數準確。[詳細三次記錄](completion-20261208/cubic-full.md)已保存。

## FMLA／CONST 與原生函數

依 PLUS／50F II 比較指南，修正公式 03、04、05、09、10、11、14、17、18、19、21、22、23 的定義、輸入、主輸出和有效域。主要修正包括 Heron 回傳面積而非半周長，09 回傳電阻端電壓，10 回傳 dB，18 由 n/T/V 求壓力，以及 22／23 改回視距測量公式。共用 R、g 等常數資料，不擅自換成最新 CODATA。Bernoulli 保留並披露比較來源的 kgf 單位慣例。[3] [4]

公式記憶獨立於一般 A/B/C 記憶，同名物理變數可共用。完成後 EXE 從首個變數重跑，空白 EXE 接受已记值；LOOK 查看與捲動公式後能返回未完成輸入。結果按鈕清楚標為網站附加導航，不拿它當真機多根導航。23 個公式的合法／非法輸入與 LOOK、重跑、記憶流程共 55 項回歸通過。常態機率採收斂級數，不是未取得係數的 Casio Hastings／ROM 實作。

本次 exact 50FH II 搜尋仍未取得完整指南。香港官方產品頁确认 23 公式、40 常數和 680 B，但 Learn More 實際連到 PLUS 頁，不能推定 exact 韌體相同。[2] [5] [來源報告](completion-20261208/exact-50fh.md)是在父代理修正前寫下的歷史快照；其中「13 項仍不同」及常數註解描述已由本次修改取代，不代表現版仍有同一問題。未知 exact 目錄、數值版本和按鍵規則仍留作未完成。

3650 以官方指南建立原生函數正面清單及合法模式門檻，保留指南容許的 COMP／CMPLX／SD／REG 科學功能，不用全面禁用替代修復。程式準備、實鍵插入及整棵 AST 執行前檢查共用門檻，非法函數不能先消耗亂數或改動座標／Ans。另修正指定三角、雙曲、排列組合、Pol／Rec 數值域，以及度分秒進位和轉換範圍。新原生測試 327 項通過。[1] [原生記錄](completion-20261208/native-modes.md)

## 最後找到的四個整合漏洞

唯讀整合檢查發現，先在 50 保存大程式再切到 3650，可經照片 Prog 鍵執行超容量來源。RUN 現在先檢查當前型號四槽共享總量；超限回報 Memory ERROR 並说明容量估算，尚未建立 generator 或套用程式 setup。來源保留，但不能執行。正常重新打開已儲存狀態、兩個各自可放而總量超限的槽，以及切回大容量型號，都有回歸。

第二個漏洞是 LCD 已有科學記號，但公式按鈕、Prog 輸出及歷史只保存尾數，漏掉指數。例如 `1e-20` 看起來像 `1`。現已集中保存完整 `尾數×10^指數` 文字及型號字尾，LCD 仍用原本分開的尾數／指數欄位。公式 06 的小結果及完整三次的小根已加入列表／LCD／歷史檢查。

M+／M−及 RCL 在 DMS 顯示轉換失敗時，原先會先改記憶或 Ans，再留下錯誤及舊畫面。現改為候選值先驗證和格式化，成功才提交；失敗保留先前值及顯示，並清除 pending RCL。

合法的較大度分秒「輸入」不應被較小的「顯示轉換」上限拒絕。現在保留其運算結果，必要時安全地顯示小數，明示真機溢位呈現尚未核實；使用者明確要求超限 decimal→DMS 轉換仍回報 Math ERROR。沒有虛構分鐘必須小於 60 的輸入限制，也沒有開放非原生 `dms()` 源碼語法。

[整合檢查原始報告](completion-20261208/integration-validation.md)記錄的是這四個修正前反例，不是現版未修清單。[19 項最終整合回歸](completion-20261208/final-integration-tests.txt)記錄修正後狀態，不另重做已完成的 63 項全面審核。

## 手冊及實際驗證

[新版完整手冊](DualCalc-Handbook-20261208.pdf)共 **74 頁**，包含全部 55 程式。三次在 69–71 頁，日期在 72–74 頁。所有代碼行及注意事項逐行比對保全，DOM 實際量測未越过頁面底線；長頁亦已目視確認。PDF、copy、程式庫及 Studio 共用相同修正來源，容量和未經實機驗證狀態即使不附注意事項也會保留。最後四個整合修正沒有改动手冊來源、程式代碼或 PDF 排版。

保留原有數學 200、Prog 62、Calculator 49、程式庫 425、整合 18 項測試，全部通過。本次另有原生 327、公式 55、三次 347、最終整合 19 項，日期完整年端點和整合測試如上。55 樣本通過；雙型號公開保存／執行管線為 **108 組樣本及終端驗證通過，2 組正確容量拒絕，0 意外失敗**，不是 110 組全部執行。TypeScript、Vitest 8 項及靜態建置已驗證。測試指令與精簡證據保存在 README 和 `docs/completion-20261208/`。

桌面 1280×900 和手機 393×852 共 22 項實際按鍵／網站結果檢查通過，包括 LOOK 捲動後返回原輸入、Heron 12、EXE 重跑、RC、dB、3650 的 Ans→asin，以及小結果按鈕的科學指數。另經真正 Studio 保存 533 B 日期來源，再切至 3650 按 Prog→P1，確認顯示 Memory ERROR 並保留來源，沒有頁面 JS 錯誤；不是只檢查引擎函式。

兩張原照片 SHA-256 保持不變：3650 為 `a16b34ca13135b8b7280b8ea25418f5673f0c502365832619da7f69ffa66469c`；50FH 為 `330ea99394aac32a38209de64fdba8b627cd23d4b70d8a2b6d3d1e08db65a077`。未更改照片或按鍵熱區幾何，原有七類頁面及教學示範保留。

## GitHub 與部署

修正提交 `ef474b9c04e12fa612a1aab508abc6c72365e796` 已推送私人 [kingtmc314/dualcalc](https://github.com/kingtmc314/dualcalc) 的 main。正式 [dualcalc.vercel.app](https://dualcalc.vercel.app) 的 `/build-info.json` 在香港時間 2026-12-08 06:32:35 核對到相同 SHA；[正式版本證據](completion-20261208/production-version.json)已保存，不是本地建置或舊站 HTTP 200。

此版本正式站的桌面／手機 22 項按鍵及結果檢查全部通過；Studio→換機→Prog 的超容量入口確實回報 Memory ERROR，來源保留。另核對實鍵 AC 保存 CMPLX 模式、Studio 終端結果 3、BASE 結果列表完整字串 `2Bh` 及不支援 Int 的 Syntax ERROR，沒有頁面 JS 錯誤。舊瀏覽器探針原先只匹配 `2B`，因本次完整序列化保留了 `h` 字尾而需更新；並未修改計算值或取消功能驗證。

八個主要／程式詳細路由回傳 200；正式服務的兩張照片 SHA-256 與原圖相同。證據在 [按鍵結果](completion-20261208/browser-completion-production.json)、[容量入口](completion-20261208/browser-capacity-production.json)、[Studio](completion-20261208/browser-integration-production.json)及[頁面／照片](completion-20261208/production-assets.json)。後續文件補證提交不改應用源碼或手冊；交付前再核對最終推送 SHA。

仍需 exact 50FH II 完整指南或實機確認、ROM 逐位／微積分算法比對、完整 token-byte 表及 LCD 字型／溢位／指示符校準。以上未完成項保留在 TODO，不用大量軟件測試代替「完全一樣」。

## References

[1]: https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf "Casio fx-3650P II official User's Guide"
[2]: https://www.casio.com/hk/scientific-calculators/product.FX-50FHII/ "Casio Hong Kong exact fx-50FHII product specifications"
[3]: https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-50F_PLUS_EN.pdf "Casio fx-50F PLUS comparison guide, not exact fx-50FH II"
[4]: https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/2022/mutual/f/fx-50FII_fx-4650FII_CN.pdf "Casio fx-50F II and fx-4650F II comparison guide, not exact fx-50FH II"
[5]: https://edu.casio.com/products/program/fx50fp/ "Casio official education page explicitly labelled fx-50F PLUS"

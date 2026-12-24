# DualCalc Studio

DualCalc 是 Casio **fx-50FH II** 和 **fx-3650P II** 的非官方網頁學習模擬器，包含 55 個分類程式、程式工作室、按鍵教學演示及 A4 PDF 手冊。介面直接使用使用者提供的兩張原機照片，沒有重繪機身；只疊加透明可按熱區和可操作 LCD。

## 實機一致性狀態

目前**不能宣稱與兩部真機完全一樣**。2026-12-08 的全面審核涵蓋 55 程式和 8 功能。[完整審核](docs/audit-20261208/full-audit.md)是修復前版本；[首輪修復](docs/repair-20261208.md)及[本次續修](docs/completion-20261208.md)分開記錄成果與未完成項目，不能把歷史問題當作現版狀態。

fx-3650P II 的變數、指令、函數及模式限制以[官方用戶指南](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-en/f/fx-3650PII_EN.pdf)為依據，包括 If／For／While／Break。一般變數是 A、B、C、D、X、Y，另有 M；Int／Intg、RanInt#、可變參數 Mean 等網站擴充不冒充此型號的原生功能。fx-50FH II 完整 exact 型號手冊仍未取得，不能把 fx-50F PLUS 或 fx-50F II 的手冊當成它的韌體證明。[本次來源研究](docs/completion-20261208/exact-50fh.md)保留研究當時的修復前程式快照；13 項比較公式差異及常數來源註解其後已修正，見續修報告。

**390 B／680 B 是最多四個程式槽共享總容量。** 程式長度仍是 DualCalc 估算，完整 token 成本未經實機認證。容量可容納、文法有手冊支持和實體機親測是不同狀態；所有程式均未經實體設備驗證。本次日期位移估算 **533 B**，完整三次全根估算 **467 B**：兩者可各自在空白的 50FH II 模擬記憶儲存，但都超出 3650P II 的 390 B，且不能同時放進 50FH II 的 680 B 共享容量。本版保留容量拒絕，不縮成少輸出／單根程式，也沒有證明較短解法不可能。

## 現有功能

保留雙型號、COMP、CMPLX、BASE、SD、REG、P1–P4、公式輸入與按鍵次序標示。科學引擎使用 15 位工作結果和 10 位普通顯示，支援 FIX／SCI／NORM、分數、Ans 和記憶。fx-3650P II 有原生積分及微分；本次另補正原生函數清單、模式門檻、指定函數數值域，以及 DMS 進位和顯示轉換範圍。失敗的輸入或顯示轉換不能偷偷提交 Ans 或執行上一條算式。

fx-50FH II 有 23 FMLA／40 CONST 的比較目錄實作。本次修正 13 項 PLUS／50F II 比較差異，主結果包括 Heron 面積、電阻端電壓、dB 增益、理想氣體壓力及視距測量。EXE 可重跑並接受已記公式值；LOOK 能查看及捲動公式後返回尚未完成的輸入。公式記憶獨立於一般 A/B/C 記憶，同名物理變數可共用。這些仍是比較指南支持的模擬規則，不是 exact 50FH II 已認證規則；常態機率亦未重現 Casio 的 Hastings／ROM 算法。

Prog 使用 `?`、`→`、`:`、`◢`、條件及結構式迴圈，保存槽的執行模式。明示 `◢` 暫停，普通終端結果不需要額外 EXE；成功語句更新 Ans，錯誤不當成已完成。200,000 步保護顯示 `Simulator Limit`，這是網站安全預算，不是真機 Memory ERROR。

日期位移保留年月日、星期、日序、閏年及包括當日的剩餘日數；驗證公元 1…9999、整數、非法日期與位移結果。完整三次程式輸出根數 N，再給出 N 組 Re/Im，計重數並支援複根及二次／一次／常數降階。近重根解析度與中間值範圍在程式頁明示，不能由測試通過推定所有病態係數都準確。

程式庫有搜尋、分類、容量估算、文法證據、輸入輸出、範例、注意及來源。複製和 PDF 匯出使用相同修正源碼，冒號是原生語句分隔，換行只作排版。所有原有頁面保留，PDF 由瀏覽器即時生成。[2026-12-08 完整 74 頁手冊](docs/DualCalc-Handbook-20261208.pdf)包含全部 55 程式，已核對全部代碼行及注意事項未裁切。

## 開發及測試

```bash
pnpm install --frozen-lockfile
pnpm dev:static
pnpm check
pnpm test
pnpm test:regression
pnpm test:completion
pnpm exec tsx scripts/library-test.ts
pnpm build:static
# 可選：日期每個年份的年初／年末端點測試
DATE_SHIFT_ALL_YEARS=1 pnpm exec tsx scripts/regression-date-shift.ts
```

新增指令 `test:completion` 包括原生模式、23 公式流程、完整三次、日期及双型號管線。輸出到 `artifacts/` 的回歸檔案不提交；日期詳盡 45,948 次嚴格 prepared 執行的精簡摘要已存入 docs，本次整合另跑 5,952 次及 53 次可容納容量的公開儲存／執行。這些 prepared 執行不是 3650 的成功儲存證據。

本次數學 200、Prog 62、Calculator 49、程式庫 425、整合 18、新原生 327、公式 55、三次 347、最終整合 19 項檢查通過。最後一組專門驗證換機／重開後容量限制、網站結果指數、DMS 記憶提交及合法大組件輸入；它也在 `test:completion` 內。`model-pipeline.ts` 逐一經公開保存入口及執行全部雙型號樣本：**108 組執行及終端驗證通過，2 組正確拒絕容量，0 意外失敗**；不能稱為 110 組全都執行。Vitest 8 項、TypeScript 及靜態建置通過。這是軟件測試，不是 Casio ROM 逐位或硬體驗證證書。

## GitHub 與 Vercel

原始碼在私人儲存庫 [kingtmc314/dualcalc](https://github.com/kingtmc314/dualcalc)，`main` 為正式分支。網站是 [dualcalc.vercel.app](https://dualcalc.vercel.app)，推送 main 觸發 Vercel 自動部署。`vercel.json` 使用 Vite、鎖定的 pnpm 安裝、`dist/public` 輸出及 SPA rewrite。

建置產生 `/build-info.json`，包含建置的 Git commit SHA，核對正式網站確實服務推送版本；此檔不包含秘密，也不提交回來源樹。續修的正式版本核對與按鍵證據隨修復記錄保存。

## 檔案結構

`client/src/engine` 是科学求值、穩定統計、程式解析與執行。`client/src/data` 保存按鍵、常數及公式；`client/src/pages` 保存計算器、程式庫、工作室、教學及匯出。`shared/programs.ts` 是程式庫和匯出共用的入口，兩個較長的新程式在 `shared/program-repairs`；`scripts` 保存回歸測試；`docs` 保存手冊、審核及修復證據。

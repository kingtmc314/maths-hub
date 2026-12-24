# DualCalc Studio — 實作計劃

## 1. 產品定位

一個可切換 **Casio fx-50FH II** 與 **Casio fx-3650P II** 的線上模擬計算器，針對香港 DSE 考生與程式計算機愛好者。重點不是「像計算機的玩具」，而是：

1. 按鍵、模式、顯示、運算次序與實機一致（尤其 fx-50FH II 的隱乘除優先次序）。
2. 可直接輸入公式（實體鍵盤或畫面按鍵），亦可撰寫、儲存、執行 Casio 程式。
3. 內建分類精美的 Prog 程式庫，每支程式都有中文說明、用法、範例、位元數與型號相容性。
4. 一鍵匯出精美 PDF（程式碼、用法、範例、按鍵與語法指南）。

> 免責聲明：本專案為獨立開發的非官方模擬器，未獲 CASIO 或 HKEAA 認證；重要結果請以真機核對。PDF 與程式庫會保留此聲明。

## 2. 範圍

### 必要功能
- 雙型號外觀與鍵盤：fx-50FH II（680 B、FMLA、CONST、40 個常數）／fx-3650P II（390 B、∫dx、d/dx）。
- 2 行 LCD、SHIFT/ALPHA 指示、DEG/RAD/GRA、FIX/SCI/NORM、M、STO/RCL。
- 模式：COMP、CMPLX、SD、REG、BASE、PROG；SETUP 選單。
- 運算：四則、次方、根號、對數、三角／反三角／雙曲、階乘、nPr/nCr、百分比、DMS、ENG、分數、記憶 A–F/X/Y/M/Ans、Pol/Rec、Rnd/Ran#、GCD/LCM。
- 自然公式輸入：畫面按鍵、實體鍵盤、直接貼上／輸入算式；隱乘與除號自動括號規則。
- Prog：P1–P4、容量檢查、編輯器、執行（? 輸入、◢ 輸出、Lbl/Goto、If/Then/Else/IfEnd、While/WhileEnd、For/To/Step/Next、⇒、Break、Stop、ClrMemory 等）。
- 程式庫：至少 40 支經自動測試的程式，10 個分類，搜尋、型號／容量篩選、詳情、注入計算機。
- PDF：封面、目錄、按鍵與語法指南、每支程式的程式碼、位元、用法、範例、注意事項；可選全部／分類／已選程式。

### 非目標（v1）
- 不模擬太陽能電池、對比度硬件、電源管理。
- 不保證 100% 重現所有冷門誤差訊息與真機內部電路行為。
- 不做使用者帳號／雲端同步；程式存於瀏覽器 localStorage，可 JSON 匯入匯出。

## 3. 設計方向

三種候選風格（概率 < 0.10）：
- A. 日系工業實驗室（Dieter Rams × Casio 工程手冊）— 0.07
- B. 香港考場文具美學（pastel paper、highlighter）— 0.04
- C. 復古數位儀器（CRT、phosphor green）— 0.03

**選定 A：日系工業實驗室。**

- **Design Movement**：日本工業設計的「精準、克制、可維修」氣質，結合 Casio 工程手冊的技術排版。
- **Core Principles**：觸感真實；資訊密度高但層級清楚；雙機對等；工程透明（位元、語法、誤差都說清楚）。
- **Color Philosophy**：暖紙白作底，石墨黑作結構，Casio 橙作操作重點，LCD 灰綠作「機器內部」；橙色只用在可操作或需要注意的地方。
- **Layout Paradigm**：不對稱工作台。左側是放在方格紙上的計算機實體；右側是「程式活頁夾」面板，以分類標籤和卡片組成，不用置中網格。
- **Signature Elements**：點陣 LCD 紋理、鍵帽上的橙色 SHIFT 小字、程式卡上的位元計量條。
- **Interaction Philosophy**：每個按鍵都有按壓行程與聲音選項；模式選單在 LCD 內展開；程式注入有明確的容量回饋。
- **Animation**：按鍵 90ms 下沉、LCD 開機 220ms 掃描、面板 160ms 滑入；尊重 prefers-reduced-motion。
- **Typography System**：Space Grotesk（標題／UI）、IBM Plex Mono（程式碼／數字）、Noto Sans HK（中文正文）；LCD 用 DSEG7 + DotGothic16。
- **Brand Essence**：為 DSE 而設的雙機計算實驗室；精準、可讀、可鑽研。
- **Brand Voice**：像工程師對考生說話，短句、具體、不誇張。例：「先選型號，再按 SHIFT。」「680 B，仲有 214 B。」
- **Wordmark & Logo**：`DUAL/CALC` 字標，兩條平行線穿過 `C`，象徵兩部機器與兩行顯示。
- **Signature Brand Color**：Casio Orange `#E85D1F`。

## 4. 技術架構

- **前端**：React 19 + Vite + Tailwind 4 + wouter（現有 web-db-user 範本的靜態模式）。
- **計算引擎**：TypeScript，Decimal.js 作 15 位有效數字內部運算；超越函數用 double 再 round 回 15 位。Tokenizer → Pratt parser → evaluator。
- **顯示**：上行為 token 序列（可游標編輯），下行為結果；`formatNumber` 負責 10 位顯示、科學記號、分數／帶分數、ENG、DMS。
- **狀態**：`useCalculator` reducer，保存 tokens、cursor、Ans、變數、模式、SETUP、統計數據、程式槽。localStorage 持久化設定與程式。
- **程式引擎**：獨立 tokenizer/parser → AST；generator 解譯器，逐步 yield（print/prompt/done/error），UI 以 EXE 驅動，支援暫停、步數上限、Abort。
- **程式庫**：`data/programs.ts` 純資料；`engine/program/tests` 以 Vitest 執行每支程式的範例，確保輸出正確。
- **PDF**：伺服器端 `/api/pdf` 以 Python + ReportLab/WeasyPrint 產生；前端以 fetch POST 取得 blob 下載。PDF 產生器讀取同一份 `programs.json`，避免兩份內容不同步。
- **路由**：`/` 工作台、`/library` 程式庫、`/studio` 程式工作室、`/guide` 說明書、`/about` 關於與免責聲明。

## 5. 檔案結構

```
client/src/
  App.tsx                     路由
  pages/Home.tsx              工作台
  pages/Library.tsx           完整程式庫
  pages/Studio.tsx            程式工作室
  pages/Guide.tsx             說明書
  pages/About.tsx             關於／免責
  components/layout/           Header、MobileNav、Footer
  components/calculator/       Calculator、Keypad、Key、Display、Menu、History
  components/library/          CategoryRail、ProgramCard、ProgramDetail、Filters
  components/studio/           SlotList、CodeEditor、ByteMeter、RunPanel
  components/pdf/              ExportDialog
  engine/                      decimal、tokenizer、parser、evaluator、calculator
  engine/program/              tokenizer、parser、interpreter、bytecode
  data/programs.ts             >40 支程式 + 測試
  data/constants.ts            40 個科學常數
  data/formulas.ts             23 個內置公式
  lib/storage.ts               localStorage
server/
  pdf.ts                       PDF HTML 產生器（讀取共享 JSON）
  pdf_export.py                WeasyPrint 轉 PDF
scripts/
  build-programs-json.ts       由 TS 產生共享 JSON
  generate-manual-pdf.py       離線產生完整手冊
```

## 6. 關鍵實作決策

1. **運算次序**：按型號分開處理。fx-50FH II 的隱乘（`2A`、`2(3)`）與 `×` 同級、由左至右，`2÷2(2+2)=4`、`12÷2A=18`（A=3）；fx-3650P II 的隱乘優先於 `÷`，`2÷2(2+2)=0.25`、`12÷2A=2`。Parser 以 `implicitMultiplication: "same" | "high"` 切換。
2. **精度**：每步運算後 `toSignificantDigits(15, HALF_UP)`；顯示 `toSignificantDigits(10, HALF_UP)`。負零歸零。
3. **分數**：以連分數逼近（分母 ≤ 1e6）並在按 `a b/c` 時切換小數／假分數／帶分數；分數輸入以 `⌐` token 表示。
4. **程式容量**：按 Casio 指令長度表估算位元（數字每位 1 B、函數 2 B、結構指令 2 B、Lbl/Goto 3 B 等），在 UI 標示「估算」；超過 680/390 B 阻止儲存。
5. **程式庫正確性**：每支程式都有 `tests`（輸入序列 → 期望輸出序列），CI 以 Vitest 跑；未通過的不收入程式庫。
6. **PDF 同步**：`scripts/build-programs-json.ts` 由 TS 資料產生 `shared/programs.json`，前端與 PDF 都用它；PDF 產生器不維護第二份內容。
7. **可及性**：所有按鍵有 aria-label、focus ring；鍵盤完整操作；`prefers-reduced-motion` 關閉動畫。

## 7. 驗證

- `pnpm check` 型別檢查；`pnpm test` 引擎與程式庫測試。
- 計算引擎測試：運算次序、精度、角度、分數、複數、BASE、統計。
- 程式庫測試：每支程式至少一個範例，輸出容差 1e-6。
- HTTP：`/`、`/library`、`/studio`、`/guide`、`/api/health`、`/manus-routes.json`、`/api/pdf`。
- PDF：檢查頁數、字型嵌入、目錄、程式碼不截斷。
- 響應式：360 / 768 / 1440 寬度檢查（CSS 與手動檢視）。

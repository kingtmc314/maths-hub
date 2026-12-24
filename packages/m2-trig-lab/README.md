# M2 三角學實驗室 · HKDSE M2 Trigonometry Lab

一個為香港中學文憑試（HKDSE）數學延伸部分單元二（M2）而設的**互動三角學教學與解題 Web App**。以 Desmos / GeoGebra 風格的淺色學術介面，將單位圓、圖像變換、複角公式、和差化積、重要極限與 DSE 題型連成一個完整的視覺化學習流程。

A bilingual (Traditional Chinese / English) interactive trigonometry lab for HKDSE Mathematics Extended Part Module 2, built with React, Tailwind CSS, KaTeX and HTML5 Canvas.

**Live demo:** [GitHub Pages](https://kingtmc314.github.io/m2-trig-lab/) · [Vercel](https://m2-trig-lab.vercel.app/)

![M2 三角學實驗室預覽](docs/preview.png)

---

## 六個教學單元 · Six modules

| # | 單元 | Module | 重點 |
|---|------|--------|------|
| 01 | 單位圓與六大三角函數 | Unit Circle & Six Trig Functions | 拖動點 P、θ 滑桿、自動旋轉、六條有向線段、同步函數圖像、CAST、精確根式值 |
| 02 | 三角函數圖像變換 | Graph Transformations | `y = A f(B(x − C)) + D`、振幅／週期／極值／漸近線、sin/cos/tan 切換 |
| 03 | 複角公式幾何證明 | Compound Angle Formulae | 矩形內接直角三角形四步證明；內頁分頁「複角／二倍角／三倍角」，各設五步動畫推導、左右兩邊重合圖與即時數值核對 |
| 04 | 和差化積與波形疊加 | Sum-to-Product & Superposition | 內頁分頁「波形疊加／和差化積／積化和差」；拍頻與包絡線、四條和差化積與四條積化和差的五步推導、頻率滑桿及圖像核對 |
| 05 | 微積分重要極限 | Limit of sin θ/θ | 三層面積夾逼、對數 θ 滑桿、收斂表、`lim sinθ/θ = 1` |
| 06 | DSE M2 實戰解題工作台 | DSE Exam Studio | 通解、恆等式、輔角、微積分四類題型，另設**恆等式證明模擬器**（12 條：6 基礎 + 6 進階；自選下一步、提示、數值核對、定義域） |

每個單元均設有「DSE 考評局常犯錯誤」面板，針對定義域、角度制／弧度制、兩邊同除 `sin x` 漏解、輔角象限等常見失分位。

## 功能特色 · Features

- **全雙語介面**：一鍵切換繁體中文（香港書面語）／English，數學專有名詞同時顯示中英對照，語言選擇儲存於 `localStorage`。
- **KaTeX 公式**：所有分數、根號、微積分符號、希臘字母與極限均以 KaTeX 渲染；Canvas 內的標籤則使用 Unicode 數學字元，避免出現原始 LaTeX。
- **倍角與積化和差實驗室**：模組 3 加入二倍角、三倍角公式；模組 4 加入和差化積、積化和差公式。每個主題都有逐步動畫推導、公式總表、DSE 常犯錯誤，以及把恆等式左右兩邊同時畫出的 Canvas 圖像。
- **恆等式證明模擬器**：模組 6 新增 12 條 DSE 恆等式（6 基礎 + 6 進階），讓學生自己選擇下一步；每個選擇都有針對性解釋，並提供提示、完整證明、數值核對與定義域（包括分母為 0 的洞）。進階題包括三倍角正弦／餘弦展開、cotθ − tanθ、三倍角分式化簡，以及兩個複角乘積的恆等式。
- **精確值引擎**：以 `Q(√2, √3)` 精確算術處理 15° 倍數的特殊角，顯示分數／根式及小數近似，而非只有浮點數。
- **60 fps Canvas**：`requestAnimationFrame` + devicePixelRatio 自適應 + `ResizeObserver`，拖動滑桿與點 P 時保持流暢。
- **響應式設計**：桌面左側單元導覽；手機頂部橫向分頁、單欄卡片、可捲動控制項，無水平溢出。
- **無後端**：純靜態 SPA，可直接部署到 GitHub Pages。

## 技術棧 · Tech stack

- React 19 + Vite 7
- Tailwind CSS v4（`@tailwindcss/vite`）
- KaTeX 0.16
- HTML5 Canvas 2D（自建 `Plot` 繪圖層）
- 字體：Fraunces / Noto Serif TC（標題）、Inter / Noto Sans TC（介面）、IBM Plex Mono（數值）

## 本機開發 · Getting started

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build → dist/
npm run preview  # preview the production build
```

需求：Node.js 20+。

## 專案結構 · Project structure

```
src/
  App.jsx                    應用外殼、導覽、語言切換
  i18n/LanguageContext.jsx   t(zh, en) 雙語上下文
  lib/
    exact.js                 精確算術、特殊角表、π 分數格式
    format.js                數字／係數／π 文字格式化
    plot.js                  Canvas 繪圖層（grid/axes/curve/area/label…）
  hooks/useCanvas.js         DPR、ResizeObserver、rAF 繪圖 hook
  components/ui/             Tex、Formula、Slider、Panel、StepNav…
  modules/
    unit-circle/             模組 1
    transformations/         模組 2
    compound/                模組 3
    superposition/           模組 4
    limit/                   模組 5
    exam/                    模組 6
```

## 測試 · QA

以 Playwright（Chromium）在 1280×900 及 390×844 兩種視窗完成互動驗收：

- 逐一開啟六個單元、模組 3 的三個內頁分頁、模組 4 的三個內頁分頁，以及模組 6 的四個題型分頁與恆等式證明模擬器。
- 掃描所有 range 滑桿（最小／最大／中間值），測試「下一步／上一步／重設」、預設組合、快速角度、拖動點 P、語言切換。
- 檢查 `.katex-error` 數量為 0、Console／Page error 為 0、桌面與手機均無水平溢出。
- 驗收腳本：`tests/sweep.py`（全站回歸）、`tests/new_content_sweep.py`（倍角／和差化積／積化和差）及 `tests/identity_simulator.py`（12 條恆等式、進階題英文介面、錯誤選項、提示、數值核對、中英文，桌面＋手機）；報告：`tests/sweep-report.txt`、`tests/new-content-report.txt`、`tests/identity-simulator-report.txt`。

## 部署 · Deployment

本專案以相對路徑 `base: './'` 建置，同一份 `dist/` 可同時部署到 GitHub Pages 與 Vercel。
`main` 分支保存原始碼；`gh-pages` 分支保存 GitHub Pages 的建置產物。

### GitHub Pages

GitHub Pages 的來源設為 `gh-pages` 分支的 `/` 根目錄。

```bash
npm run build
cp -r dist /tmp/m2-deploy && cd /tmp/m2-deploy
touch .nojekyll
git init -b gh-pages && git add -A && git commit -m "Deploy"
git remote add origin https://github.com/kingtmc314/m2-trig-lab.git
git push -f origin gh-pages
```

更新網站時，重新執行 `npm run build`，將新的 `dist/` 內容推送到 `gh-pages` 即可。

### Vercel

`vercel.json` 已固定 Vite 設定（`npm run build` → `dist/`）。GitHub repo 已連結 Vercel 專案
`m2-trig-lab`，每次推送 `main` 都會自動建立 production deployment。

- Vercel：<https://m2-trig-lab.vercel.app/>
- GitHub Pages：<https://kingtmc314.github.io/m2-trig-lab/>

## 授權 · License

教學用途專案。題目靈感來自 HKDSE M2 常見題型；所有圖形與數值均由程式即時計算。

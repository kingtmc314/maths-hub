# GeoProof 動幾何

**DSE 演繹幾何的動畫推導網站** — 九個課題、33 段逐步動畫、178 個推理步驟、18 題自測；33 段全部可拖動頂點及調校數值，圖形、角度與推導文字即時更新。

🔗 **GitHub Pages:** https://kingtmc314.github.io/deductive-geometry/

▲ **Vercel:** https://deductive-geometry.vercel.app

**GitHub repo:** https://github.com/kingtmc314/deductive-geometry

## 九個課題

| # | Topic | 中文 | 動畫 |
| --- | --- | --- | --- |
| 01 | Angles at a Point & on a Line | 直線、點與角 | 3 |
| 02 | Parallel Lines | 平行線 | 4 |
| 03 | Triangle | 三角形 | 3 |
| 04 | Congruent Triangles | 全等三角形 | 5 |
| 05 | Similar Triangles | 相似三角形 | 4 |
| 06 | Four Centres of a Triangle | 三角形四心 | 5 |
| 07 | Parallelogram | 平行四邊形 | 3 |
| 08 | Other Quadrilaterals | 其他四邊形 | 3 |
| 09 | Convex Polygon | 凸多邊形 | 3 |

## 特色

- **逐步動畫**：每一步只新增必要的構造；輔助線以粗虛線延伸，配合等長刻度、平行箭號、直角方塊與角弧。
- **全場互動**：33 段動畫都設有數值滑桿與可拖動頂點；拖動或輸入後，圖形、標示與證明文字即時重算，並可一鍵重設。
- **DSE 理由同步**：右欄逐行顯示 `SAS`、`alt. ∠s, AB // CD`、`mid-point theorem` 等標準寫法，圖與理由同步出現。
- **理由銀行**：61 條常用理由，按九組分類，可搜尋中英文並一鍵複製。
- **即時自測**：每課兩題附圖選擇題，作答後顯示解釋，可重試。
- **多邊形實驗室**：拖動 n = 3–12，即時計算內角和、每個內／外角與對角線數目。
- **額外知識標示**：歐拉線（Euler line）等非必修內容以「額外知識 · 非 DSE 必修」標籤及獨立說明標明。

## 技術

React 19 · TypeScript · Vite 7 · 手繪 SVG（`pathLength` 描邊動畫、CSS transform 貼合）· wouter hash routing（可直接部署到 GitHub Pages 子路徑）· Fraunces / Manrope / Noto Sans TC / IBM Plex Mono。

```bash
pnpm install
pnpm dev:static     # http://localhost:3000
pnpm check          # TypeScript
pnpm test           # Vitest：內容完整性 + 幾何工具
pnpm build:static   # dist/public
```

## 部署

`main` 保留原始碼；`gh-pages` 分支存放 `dist/public` 的建置輸出，GitHub Pages 由該分支發佈。Vercel 專案 `deductive-geometry` 連結同一個 GitHub repo 的 `main` 分支，使用 `vercel.json` 的 `build:static` → `dist/public` 設定，每次 push 自動部署。Vite `base` 設為 `./`，所有資產使用相對路徑。

## 課程界線

內容以香港中學文憑試數學必修部分「度量、圖形與空間」為藍本；圓形性質、立體圖形、坐標幾何與變換幾何不在本系列範圍。課程細節以教育局與考評局最新文件為準。

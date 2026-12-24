# 動幾何 GeoProof — DSE 演繹幾何動畫推導

## 1. 產品目標

為香港 DSE 數學（必修部分）建立一個「看得見的證明」學習網站。九個課題各以 3–4 段**逐步動畫推導**呈現，每一步同時給出：

1. 圖形上的新增構造（輔助線、圓弧、刻度、平行箭號）；
2. 一句幾何陳述（statement）；
3. 對應的 DSE 官方理由縮寫（reason），例如 `alt. ∠s, AB // CD`。

使用者可用播放／上一步／下一步／重播控制節奏，亦可用鍵盤 ← → 操作。每個課題附「快速檢查」選擇題與「理由銀行」查詢。

## 2. 課程範圍與標示

九個課題全部對應 DSE 必修部分（初中幾何基礎 + 高中延伸）：

| # | 課題 | 核心內容 |
|---|---|---|
| 1 | Angles related to lines & points 直線、點與角 | ∠s at a pt.、adj. ∠s on st. line、vert. opp. ∠s |
| 2 | Parallel Lines 平行線 | corr. ∠s、alt. ∠s、int. ∠s 及其逆定理 |
| 3 | Triangle 三角形 | ∠ sum of Δ、ext. ∠ of Δ、base ∠s, isos. Δ |
| 4 | Congruent Triangle 全等三角形 | SSS、SAS、ASA、AAS、RHS、corr. sides/∠s |
| 5 | Similar Triangle 相似三角形 | AAA、3 sides prop.、2 sides prop. & inc. ∠、面積比 k² |
| 6 | Four Centres 四心 | 重心 2:1、外心、內心、垂心；Euler line 標示額外知識 |
| 7 | Parallelogram 平行四邊形 | 對邊／對角／對角線性質與判定 |
| 8 | Other Quadrilaterals 其他四邊形 | 矩形、菱形、梯形、箏形 |
| 9 | Convex Polygon 凸多邊形 | 內角和 (n−2)×180°、外角和 360°、正多邊形 |

凡超出必修課程者（Euler line、角平分線定理、Ceva 定理、九點圓）一律加上 `額外知識 EXTRA` 標籤，並在頁尾說明原因；其餘內容不加標籤。

## 3. 設計方向

**Design Movement**：瑞士國際主義排版 × 工程繪圖紙（blueprint sheet）。以溫暖紙張取代純白，讓「構造痕跡」（刻度、圓弧、虛線輔助線）成為品牌語言。

**Core Principles**

1. 每個視覺都是一個構造：格線、刻度、圓弧、虛線都是內容的一部分。
2. 一步一概念：動畫按證明順序推進，不做裝飾性噪音。
3. 編輯式留白：大量白位、髮絲線、克制的色彩；顏色只代表數學角色。
4. 觸感精準：暖紙色、墨黑、細顆粒；字體以光學尺寸收緊。

**Color Philosophy**：`#FAF7F2` 暖紙作為練習簿底色，`#101828` 墨黑書寫。普魯士藍 `#2F4BF0` 代表「已知／定義」，珊瑚紅 `#F4553D` 代表「推得的結果」，薄荷綠 `#0FA37F` 代表「已證實的相等」，琥珀 `#E9A23B` 代表「輔助構造」。四色各司其職，令學生一眼分辨 given / derived / auxiliary。

**Layout Paradigm**：不對稱編輯跨頁。左側為大幅「圖版」（figure plate），右側為窄欄「旁註式證明」（margin proof）。首頁採錯落三欄圖版牆，卡片高度不一，避免置中式卡片矩陣。

**Signature Elements**

1. 藍圖格線（24px 細線 / 120px 粗線）與圖版四角的註冊十字。
2. 構造符號：等邊雙刻度、平行箭號 `»`、直角小方塊；同時用作標題下的裝飾分隔。
3. 襯線斜體步驟數字，置於細圓圈內。

**Interaction Philosophy**：時間軸就是證明軸。拖動、點按、鍵盤都能前後走；每一步只新增必要的東西，讓學生「看見」推理的因果。

**Animation**：線段以 `stroke-dashoffset` 由頭畫到尾（480–900ms，`cubic-bezier(.22,1,.36,1)`）；角弧由一邊掃向另一邊；全等／相似的「幽靈三角形」以平移、旋轉、縮放貼合原圖；元素依次進場，間隔 60ms；無彈跳、無縮放抖動。支援 `prefers-reduced-motion`。

**Typography System**：`Fraunces`（顯示標題、數學斜體，光學尺寸 9–144）、`Manrope`（UI、正文）、`Noto Sans TC`（中文）、`IBM Plex Mono`（理由縮寫）。層級：72/48/32/22/17/15/13，行高 1.05–1.7。

**Brand Essence**：為「需要看見為什麼」的 DSE 學生而設的會動的教科書。精準、清晰、低調好玩。

**Brand Voice**：`Every angle has a reason.` / `拖動時間軸，讓證明自己走出來。` 按鈕用「下一步 · Next」，不用「Get started」。

**Wordmark & Logo**：`∠ GeoProof` — 以角符號 ∠ 作標記，內含一段珊瑚色圓弧，配 Fraunces 字標；favicon 為同款 ∠。

**Signature Brand Color**：Construction Blue `#2F4BF0`。

## 4. 技術架構

- **前端**：React 19 + TypeScript + Vite 7 + Tailwind 4（已安裝）。純靜態 SPA，無伺服器、無資料庫。
- **路由**：`wouter` 的 hash 定位（`useHashLocation`），確保 GitHub Pages 子路徑與 Manus Preview 皆可直接運作，無需 404 fallback。
- **圖形**：手寫 SVG，`viewBox="0 0 760 520"`，響應式縮放；幾何運算集中於 `lib/geo.ts`。
- **動畫**：CSS keyframes + SVG `pathLength=1` 描邊動畫 + SMIL `animateTransform` 作剛體移動（全等／相似貼合）。無額外動畫依賴。
- **狀態**：`ScenePlayer` 本地 state（step、playing），`StepContext` 向圖形廣播當前步驟。
- **部署**：`vite build`（`base: "./"`）輸出 `dist/public`；推送 `main` 至 GitHub 公開 repo，再以 `gh-pages` 分支發佈 GitHub Pages。

### 專案結構

```
client/src/
  lib/geo.ts            向量、角弧、刻度、箭號、直角路徑運算
  lib/topics.ts         九個課題的 metadata（slug、雙語標題、色、圖示）
  lib/reasons.ts        DSE 理由銀行資料
  lib/quizzes.ts        每課題快速檢查題目
  components/geo/        SVG 基本元件（Seg、Arc、Ticks、ParallelMark、RightAngle、Ghost、Plate）
  components/ScenePlayer.tsx  時間軸、播放控制、步驟旁註
  components/QuickCheck.tsx   選擇題與即時解說
  components/SiteHeader.tsx / SiteFooter.tsx
  scenes/*.tsx          九個課題的動畫場景
  pages/Home.tsx, Topic.tsx, ReasonBank.tsx, About.tsx, NotFound.tsx
```

## 5. 內容規格（每課題）

- 標題區：編號、中英標題、一句話重點、DSE 範圍標籤。
- 圖版：動畫 SVG + 播放列（重播、上一步、播放／暫停、下一步、步驟點）。
- 證明欄：逐步 statement + reason chip；已完成步驟淡化但保留，形成完整證明鏈。
- 定理卡：正式敍述（若／則）與常見錯誤。
- 快速檢查：1–2 題選擇題，附圖、即時對錯與解說。
- 相關課題連結。

## 6. 驗收重點

1. 九個課題均有可播放的逐步動畫，且每步都有 DSE 理由。
2. 幾何圖形數值正確（角度、比例、共點），文字與圖一致。
3. 手機（≤640px）、平板、桌面三種寬度下導航與圖形不溢出。
4. 所有題目附圖；平行線題目具刻度／箭號。
5. 額外知識有明確標籤。
6. GitHub Pages 可公開瀏覽，Manus Preview 正常。

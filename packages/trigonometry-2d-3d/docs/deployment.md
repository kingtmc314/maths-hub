# GitHub 與 Vercel 部署

`main` 保存完整 React/TypeScript 前端、Express/tRPC 後端、測試、文件、鎖定依賴及部署設定。`gh-pages` 是現有 GitHub Pages 的編譯檔分支；兩者各自保留，不以原始碼取代 Pages 網頁。

## Vercel 設定

從 GitHub 匯入 `kingtmc314/solid-geometry-calculator`，Production Branch 設為 `main`，Root Directory 保持儲存庫根目錄。根目錄 `vercel.json` 已設定 Vite preset、`pnpm install --frozen-lockfile`、`pnpm build:vercel` 及 `dist/public`。使用 Node.js 22 LTS；不需額外前端 API 金鑰。

前端由 Vercel CDN 提供。`server/vercelApi.ts` 在建置時先經 esbuild 將所有本機相依與 tsconfig 別名編譯為 `dist/vercel-api.js`；`api/index.mjs` 以原生 ESM 載入它，由 Vercel 作為單一 Function 執行。不要只轉譯 TypeScript，否則無副檔名 ESM 匯入會在 Node 啟動時產生 `ERR_MODULE_NOT_FOUND`。Function 不啟動獨立 listener、不載入 Vite dev server、不提供靜態網頁。`/api/*` 在 SPA fallback 之前重寫到此入口。`/formula` 等深層網址可直接開啟及重新整理。API 未知路由回 JSON 404，不會假裝成功返回 HTML。

`GET /api/health` 用於部署健康檢查。`GET /api/trpc/solidVision.status` 目前預設回覆 `available: false, reason: "paused", model: null`；這是產品暫停狀態，不是部署故障。匿名計算、本機 OCR／PDF、動畫和手動圖片重建不需要登入或資料庫。

AI 看圖目前暫停：`solidVision.status` 預設為 `available: false, reason: "paused", model: null`；Gateway adapter、OIDC 與每月 US$1 硬預算保留但 dormant；沒有購買／top-up，也不進行新的登入或推論。模型、隱私、支援範圍及驗證紀錄見 [圖片文件](solid-image-modeling.md)。原 GitHub Pages 仍沒有 AI 後端。

## GitHub Pages

```bash
pnpm install --frozen-lockfile
pnpm build:pages
```

輸出在 `dist/public`，使用 `/solid-geometry-calculator/` base，生成 `404.html` 與 `.nojekyll`，且不含 `__manus__` debug runtime。只把此編譯目錄部署至 `gh-pages`，不要把 `.git`、私密環境設定或來源工作目錄整包複製到 Pages。既有 Pages 網址：<https://kingtmc314.github.io/solid-geometry-calculator/>。

## 完成前的驗證

```bash
pnpm check
pnpm test
pnpm build
pnpm build:vercel
node scripts/check-vercel-bundle.mjs
pnpm build:pages
```

公開 Vercel 網站需實測首頁、公式導航及直接刷新、向量 45°／135°、3D 及 2D 真實拖点同步、390px 手機版、OCR／PDF worker，以及 API 健康。無憑證建置仍需通過停用狀態；應確認 paused 狀態與本機手動流程；不要以 `TEST_EXPECT_VISION=ready` 或上傳題圖作為目前驗證步驟。build 與 mock 成功不代表真實辨識成功。

## 部署狀態

2026-12-07 已在 `kingtmc314s-projects` 建立 `solid-geometry-calculator`，連接同名 GitHub 儲存庫的 `main`；已確認推送修正後自動觸發正式部署。

正式網址：<https://solid-geometry-calculator-ruddy.vercel.app/>。API 修正程式提交為 `b13c0201a2ab9130df70678bc6624049a21123bd`；部署 `dpl_JBNsXU4QMRX9ziLNcfLvWY8dCTEo` 已為 `READY`，target 為 `production`，沒有 aliasError。此後文件更新的提交仍會自動部署。

已通過 424 個單元測試、TypeScript、原有全端正式版與 Pages 建置、乾淨 GitHub 副本的安裝／公開建置及原生 Node bundle HTTP 測試。公開 Vercel 首頁及公式頁刷新正常；健康、匿名 auth、paused 圖片狀態與批次 tRPC 回 200，未知 API 回 JSON 404。向量 45°／135°、0°／90°／180°、真正 2D／3D 拖點同步、390px/英文、七個動畫、文字/JSON、實際 OCR 與選頁 PDF 均已驗證，沒有頁面或 React render-loop 錯誤。

部署顯示 `READY` 只代表部署完成，不代表 AI 辨識可用。首次部署雖為 `READY`，但 API 因無副檔名 ESM 匯入而回 500；已以編譯 server bundle 和原生 `.mjs` 入口修正，沒有以靜態版替代後端。Gateway/OIDC adapter 仍 dormant，沒有搬運 managed 私密金鑰。GitHub Pages `gh-pages` 保留 `4cc8d22687cd9ed823cc27de340cea8f5df90725`，原有自訂網域未改動。

## 依據

[Vercel Vite 部署與 SPA 深層路由](https://vercel.com/docs/frameworks/frontend/vite)、[Express default export 與限制](https://vercel.com/docs/frameworks/backend/express)、[Vercel 官方社群 Express + Vite api/index 模式](https://community.vercel.com/t/express-101-everything-about-deploying-your-express-app-on-vercel/4870)、[Vercel 重寫路由](https://vercel.com/docs/routing/rewrites)。文件查核：2026-12-07。

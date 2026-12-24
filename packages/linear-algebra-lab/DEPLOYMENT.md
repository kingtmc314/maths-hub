# GitHub 與 Vercel 部署

完整源碼保存在 `kingtmc314/linear-algebra-lab` 的 `main` 分支。Vercel 從這個 repository 建置；無需從 Manus 匯出檔案或依賴 Manus 託管服務。

## 四個網站入口

同一個 Vercel 專案提供四個真正獨立編譯的入口：

- `/`：原 Linear Algebra Lab 整合站，保留線性規劃等既有功能。
- `/apps/systems-of-equations/`：Systems of Equations。
- `/apps/matrices/`：Matrices。
- `/apps/vector/`：Vector。

三個獨立 App 各有自己的 HTML、React 入口、導航、有限單元路由、知識庫篩選和語言偏好。共用數學源碼與元件，不會把三個入口合成同一個整合 App。

## Vercel 建置

從 GitHub 匯入 repository，Root Directory 使用 repository 根目錄，Production Branch 使用 `main`。Node.js 使用 `22.x`。

根目錄 `vercel.json` 已指定：

```sh
pnpm install --frozen-lockfile
GITHUB_PAGES=false pnpm build:client
```

輸出目錄為 `dist/public`。建置腳本先產生整合站，再分別產生三個 App，不會清掉其他入口的產物。不要把 Root Directory 設成 `client/` 或某個 `apps/`，也不要只執行 `build:integrated`。

目前正式數學功能全部在前端計算，不需要資料庫、OAuth、Manus API key 或 Express 服務。repository 保留的舊後端模板檔案不是 Vercel 靜態部署的必要執行服務。Analytics 設定是可選項目，與數學功能無關。

Vercel 不可設定 `GITHUB_PAGES=true`。`APP_BASE` 必須完全未設定，不能設為空字串；它只適用於另外部署單一 App。不要將 `NODE_ENV` 強制设為 `development`。

## 深層網址與靜態資源

`vercel.json` 為三個 App 分別指定根路徑及子路徑 rewrite，最後才使用整合站 fallback。Vercel 優先提供已存在的 JS、CSS、字型及 HTML 檔案，故 App 的靜態資源不會被另一入口取代。

例如 `/apps/vector/vector?tab=spatial#normals` 直接刷新仍載入 Vector 的獨立入口；rewrite 保留瀏覽器網址、query 及 hash。未知頁面由所屬 App 的 not-found UI 處理。

## GitHub Pages 保留

現有 `.github/workflows/deploy.yml` 保持原樣。GitHub Pages 在自己的 workflow 使用 `GITHUB_PAGES=true`，而 Vercel 自行從 `main` 使用根目錄 base 建置。不要將帶有 `/linear-algebra-lab/` 前綴的 Pages 預建置產物交給 Vercel。

Vercel Git integration 連接後，推送 `main` 會觸發正式部署；其他分支的部署依專案 Preview 設定處理。交付前應確認 production deployment 為 READY、commit SHA 與 GitHub main 一致，並實測四個入口及深層刷新。

## 官方設定參考

- [Vercel 專案設定](https://vercel.com/docs/project-configuration/vercel-json)
- [Vercel 路由](https://vercel.com/docs/routing)

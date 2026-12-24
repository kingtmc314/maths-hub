# GitHub / Vercel / Supabase 部署

正式網站：[DSE Maths Hub](https://dse-math-hub-iota.vercel.app)，學生文件庫：[Past Paper](https://dse-math-hub-iota.vercel.app/past-papers)。網站程式位於 [kingtmc314/dse-math-hub](https://github.com/kingtmc314/dse-math-hub)。首次 Vercel 部署來自已驗證的遷移分支；部署測試後合併至 `main`，作為日後正式程式來源。

## GitHub 檔案

450 個學生 PDF 密文與加密目錄共 451 個檔案，保存於 [vault-2026-12-07 Release](https://github.com/kingtmc314/dse-math-hub/releases/tag/vault-2026-12-07)。檔名是密文本身的 SHA-256，不暴露試卷名稱。公開儲存庫沒有未加密學生 PDF、入口密碼或金鑰。

六個學生 ZIP、25 份教師參考 PDF 的獨立 ZIP，以及整理目錄／報告共 15 個檔案，保存於 [私人原檔 Release](https://github.com/kingtmc314/dse-math-hub-private/releases/tag/original-pdfs-2026-12-07)。`dse-math-hub-private` 保持私人，不作學生下載來源。三個既有網站图像另保存於 [site-assets Release](https://github.com/kingtmc314/dse-math-hub/releases/tag/site-assets-2026-12-07)。全部 Release 檔案已核對遠端大小及 SHA-256；學生密文另經實際下載／解密校驗。

## Supabase 資料

使用你指定的既有 [Maths Hub](https://supabase.com/dashboard/project/mwhppdxrfekyazcliqcc)，ref `mwhppdxrfekyazcliqcc`，URL `https://mwhppdxrfekyazcliqcc.supabase.co`，region `ap-northeast-2`。已透過管理授權套用 `supabase/migrations/20261207130000_hub_data.sql`，並完成私人 seed 匯入；沒有建立替代專案或覆寫原有應用資料表。

新增五張獨立資料表：`hub_statistics` 保存完整統計快照，`hub_question_performance` 保存 1,776 個真實題目表現列，`hub_resources` 保存 721 項私人目錄，`hub_assets` 保存 451 個公開密文位置，`hub_vault_config` 保存公開加密參數。題目列實際核對為 P1 594、P2 675、M2 507，每列 `original_row` 與原來源 JSON 完全一致。公開金鑰無法讀取私人目錄，也不能寫入資料或執行匯入 RPC。

五張新表全部啟用 RLS。公開統計／密文位置只允許讀取，私人目錄沒有瀏覽器讀取政策；學生使用加密 GitHub 目錄解鎖。教師原檔不納入學生庫。service role 只供服務端匯入，不能加入前端、公開資料或 PDF 目錄。資料契約見 `supabase/DATA_CONTRACT.md`。

原始統計檔 SHA-256 為 `29f018f2b76dda7c324761d7101cc92e354bb6e0ee2757a927e232898208e6dd`。數據未因遷移重算或修改。完整 Supabase 快照已與原檔解析後的所有 JSON 值核對；日後授權 Sheets 更新會自然產生新 checksum，不能永久鎖定舊 checksum。格式錯誤的 RPC 實測被拒絕，原資料保持完整。

**既有專案的安全提醒：** Supabase 檢查發現原有 22 張非 `hub_` 資料表未啟用 RLS，存在未授權讀寫風險。此次未更動那些資料表，以免中斷原有應用；應按原有應用所需權限另行審查及加入政策。這不影響此次新增表已限制公開讀寫的實測結果。

匯出與匯入工具拒絕 acquisition paths、憑證欄位、不完整 uploaded index 及錯誤統計。生成的 seed／JSON 放在 Git 以外的私人目錄，不提交至公開儲存庫。首次匯入使用已驗證 `complete=true` 的 GitHub uploaded index。

## Vercel 設定及舊網址

沿用 GitHub-connected Vercel 專案 `dse-math-hub`，team `kingtmc314s-projects`，Node 22.x、Vite、`pnpm build`，輸出 `dist/public`，Functions 位於 `sin1`。`vercel.json` 保留 API 優先路由與 SPA 深層網址。正式 build 不載入 Manus runtime 或 Manus analytics；圖像與 PDF 不依賴 Manus 儲存。

Vercel 已設定 server-only `SUPABASE_URL` 及新版 `SUPABASE_PUBLISHABLE_KEY`。這裡只用公開讀取權限，没有 service role、入口密碼或 GitHub token。GitHub 公開 Release 下載不需要 token。

`/api/statistics` 實際讀取 Supabase 完整快照，原分析頁保持公開。前端在 API 失敗時保留原始／上次快照並顯示真實備援提示；正常每 15 分鐘或重新開啟頁面更新。`/api/vault-config` 只傳回 salt、iterations、catalogIv、catalogUrl。`/api/cipher` 只允許資料庫白名單的密文 SHA 檔名，以及指定 GitHub 儲存庫的 Release URL；任意下載網址及未登錄資產均被拒絕。

密文下載採 Node 串流，已經真實 Vercel 部署實測四份 PDF，包括最大的 36,927,096-byte 文件，全部解密後大小及 SHA-256 吻合。不是只以本機 mock 或小檔測試推斷。

入口仍使用 PBKDF2-SHA256 600,000 iterations 與 AES-256-GCM。密碼只在學生瀏覽器輸入，解密 key 僅在記憶體；下載各份檔案不再詢問密碼。離開文件庫後返回會重新鎖定，localStorage／sessionStorage 不保存密碼。

GitHub Pages 無法執行這些 API。`GITHUB_PAGES=true` 建置因此改為轉址頁：保留 `/past-papers`、`/paper1/2026` 等原路徑、query 及 hash，導向同一 Vercel 正式網址；`404.html` 同樣保留深層網址。舊 Manus 管理站與自訂網域此次沒有切換，仍是舊版本，不應誤當新 Vercel 正式站。

## Google Sheets 同步連續性

原有每 15 分鐘的監察器仍保留，只讀取兩份已授權 Sheets，從不修改來源。既有驗證同步腳本也保留。要完成新資料庫的持續更新，需在驗證成功後以服務端金鑰呼叫 `hub_replace_statistics`，原子替換統計快照及題目投影。

管理 OAuth 在初始匯入成功後又回到另一組織，可讀公開 API 不受影響，但不能依賴該管理授權進行日後寫入。已開啟 **Maths Hub Sync API** 安全設定卡，等待填入 Maths Hub 專用 Secret key（`sb_secret_…`）；不需要更換正常工作的 Publishable key。**在金鑰完成及既有同步工作修訂／實測之前，不宣稱 Supabase 十五分鐘自動匯入已啟用。**

`docs/workflows/sync-supabase.yml` 仍只是範本。GitHub App 缺少 workflows 權限，沒有安裝為 GitHub Actions。背景匯入將接在既有監察工作中，避免建立另一個重複排程。預設統計匯入不接觸 vault、資產或教師資料。同步失敗要明確報告並重試同一份已驗證資料，不能偽稱新資料庫已更新。

## 已完成驗證

`pnpm check`、`pnpm build`、44 個 TypeScript 單元測試及 27 個匯入／RLS 契約測試通過。之前 29 個 Chromium mock 統計執行期檢查涵蓋完整替換、增刪年份及備援；另有本次 **52 項無 mock 的真實 Vercel 瀏覽器檢查全部通過**。

真實網站檢查包含 10 個公開路由、Supabase API 成功及沒有備援提示、GitHub 圖像載入、首次鎖定、錯密碼拒絕、721 筆目錄實際解密、中英文 2026 P1／P2 正確篩選、桌面與手機 PDF 下載、真實 PDF Blob 預覽、41 行 P1 題目表現及完整分析連結、返回重鎖。390×844 手機各頁沒有頁面級水平溢出，瀏覽器 pageerror／console error／requestfailed／HTTP error 均為零。

GitHub Pages 轉址另經正式 Pages build 及執行產生的 script 核對首頁、文件庫、年份深層網址與 query／hash 保留；未修改既有 GitHub workflow。

平台參考：[GitHub 大型檔案與 Release](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github)、[Vercel Vite SPA](https://vercel.com/docs/frameworks/frontend/vite)、[Vercel 串流限制](https://vercel.com/docs/functions/limitations)、[Supabase API 金鑰](https://supabase.com/docs/guides/api/api-keys)、[Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security)。

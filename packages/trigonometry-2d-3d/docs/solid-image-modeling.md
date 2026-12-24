# 幾何圖片條件建模（AI paused）

## 使用方式：本機手動輸入 → 審閱 → 套用

目前不要依賴 AI 看圖；`solidVision.status` 預設為 `{ available: false, reason: "paused", model: null }`。請在「導入題目」中使用本機文字／JSON、OCR 或選頁 PDF，或選擇圖片後以手動條件標註輸入圖形種類、頂點順序、邊長、角度、垂直／平行及虛線等**明示**資料。

逐項對照原圖與輸入條件，修正標籤、單位、邊序及未知欄位；條件足夠時預覽三角形或立體模型。確認資料沒有矛盾後，按確認套用到主計算器，由既有精確求解器計算邊角、面積或體積，並保留 LaTeX 推導及互動圖形。流程不會補足未知條件，也不會從透視外觀猜測長度或角度。

PNG、JPEG、WebP 原图限 10 MiB。請一次只保留一道題目、完整標籤及所有已知條件；HEIC 請先轉成 JPEG 或截圖。模糊、裁掉標記或複合題圖可能需要人工修正。

## 支援範圍

單一平面三角形支援足夠的 SSS、SAS、ASA／AAS，以及唯一的 SSA 條件。角度依中間的角頂點對應，邊長按循環邊序映射；真實直角標記可提供 90°，不從外觀推斷。模型使用 `mode: constraints`，保留原有已知／未知欄位，讓主計算器顯示公式推導，不要求使用者輸入座標。

立體支援底面為唯一可解三角形、長方形或正方形的明確直柱；以及錐頂明確在底面形心或指定底面頂點正上方的三角／四角錐。垂直側稜可提供柱體高度；錐體有足夠條件時可由畢氏定理推導高度。頂面依底面循環順序配對，不自行按字母排序或更名。

所有輸入的標籤、單位、邊角、線／面關係都需驗證。缺高度、缺垂足、SSA 多解、AAA 無比例尺、未給數值的 k、矛盾與未知標籤，不會補成猜測模型。一般多邊形照片、圓形、組合圖、證明題、等長刻痕關係或任意 x 方程不是此版的通用解題範圍；無法表示的條件須指出，不宣稱題目已完全解決。

圖像中的透視比例不是長度或角度條件。虛線只保留為隱藏／輔助邊資訊，不代表垂直或平行。生成的標準 2D／3D 圖不保證重現原相片視角及所有輔助線。立體預覽可旋轉、縮放和平移；套用後保留主頁的真實拖點與即時計算。

## 模型與後端狀態

AI 看圖目前由主程式預設暫停：只有伺服器環境變數 `SOLID_VISION_ENABLED` 經 trim 後恰為 `true`，才會繼續檢查其他後端設定；預設回覆 `available: false, reason: "paused", model: null`。本文件不提供重新啟用或登入操作。

先前保留的 `server/visionGateway.ts`、Gateway adapter、OIDC 與模型目錄檢查是 dormant technical history。目錄曾顯示 `google/gemini-3-flash` 的圖片／結構化輸出能力，但 catalog-ready 不等於已驗證成功；沒有把 Manus 金鑰搬移到專案。

`shared/solidImage.ts` 仍定義嚴格條件 schema，手動輸入與既有重建器沿用所有欄位驗證，不生成 AI 度量座標。指定 Gateway 失敗時不暗中改用 Manus。

## 圖片、隱私及費用

選圖、手動標註、本機 OCR 和 PDF 都不自動上傳；目前 AI paused，因此建議使用本機流程。本站程式不把題圖寫入資料庫或檔案儲存。

Gateway 專案每月 US$1 硬預算仍保留，但目前沒有購買 credits、沒有 top-up，也沒有進行新的登入、推論或監控；預算不代表 AI 已啟用。

單一程序的 IP／session 限流與最多兩個實際工作是額外負載保護，不宣稱為 Vercel 全站分散式請求限額。30 秒結果等待上限不代表供應商工作／計費已取消；「停止接收」只丟棄結果，既有鎖保留至上游 settle。Gateway 的 fetch abort 亦不保證上游沒有計費。

## 靜態版與驗證

GitHub `main` 保存完整前後端及測試，由 Vercel 自動部署。原 `gh-pages` 分支保持獨立靜態版，不因 `main` 更新而更改；GitHub Pages 沒有 AI 後端。`VITE_STATIC_MODE=true` 時不查詢 API，仍可用本機手動建模、OCR 和 PDF。

單元測試的模型／HTTP 都是 mock，驗證能力檢查、欄位契約、條件計算、隔離、額度拒絕和路由，**不是辨識準確率測試**。先前兩次正式站合成三角形推論均失敗：第一次為安全的 generic 503；診斷部署曾顯示上游 403，外層 tRPC 回 503。文件不推斷 403 的確切原因，也不宣稱曾成功辨識。

## References

[1]: https://vercel.com/docs/ai-gateway/authentication-and-byok/oidc "Vercel AI Gateway OIDC Authentication"
[2]: https://vercel.com/docs/ai-gateway/models-and-providers "Vercel AI Gateway Models and Providers"
[3]: https://platform.openai.com/docs/guides/images-vision "Vision input limitations"
[4]: https://vercel.com/docs/ai-gateway/observability-and-spend/budgets "AI Gateway hard budgets"
[5]: https://vercel.com/docs/ai-gateway/pricing "AI Gateway pricing and credits"

# Supabase 資料契約

已於 2026-12-07 在指定既有 Maths Hub 專案 ref `mwhppdxrfekyazcliqcc`（`https://mwhppdxrfekyazcliqcc.supabase.co`，region `ap-northeast-2`）套用五表 RLS migration 及私人 seed。真實公開 API 已核對完整統計快照、1,776 題目原始列及 451 密文資產；私人目錄讀取、公開金鑰寫入／RPC 均被拒絕。Vercel 已實際連接並完成下載與桌面／手機測試。持續 Sheets → Supabase 同步尚待安全設定卡的專用服務端金鑰；完整狀態見 `docs/GITHUB_VERCEL_SUPABASE.md`。以下是匯入工具及資料格式契約，範例不是再次套用 DDL 或匯入的指令。

## 資料表與存取權

| 資料表 | 契約 | anon／authenticated |
|---|---|---|
| `public.hub_statistics` | `id='current'`、`data jsonb`、`sha256 text`、`updated_at timestamptz` | 只有 SELECT |
| `public.hub_question_performance` | `(paper,year,question)` 複合主鍵；`paper` 為 `paper1/paper2/m2`，`year integer`、`question text`、`source_index integer`（原陣列零起算位置）、`original_row jsonb`、`full/mean/pct numeric`、`ans text`、`a_rate/b_rate/c_rate/d_rate numeric` | 只有 SELECT |
| `public.hub_resources` | `id,subject,language,year,kind,status text`、`metadata jsonb`（完整原始**已清理**文件列）；`year` 保留 `TOPIC/PP/SP` 等字串 | 沒有讀寫權限／RLS policy，僅 service role |
| `public.hub_vault_config` | `id='current'`、`config jsonb`、`updated_at`；config 僅允許 `salt,iterations,catalogIv,catalogUrl` | 只有 SELECT |
| `public.hub_assets` | `name text` 主鍵、`github_url text`、`cipher_sha256 text`、`bytes bigint` | 只有 SELECT |

所有表均啟用 RLS，沒有 client 寫入政策。`service_role` 可寫入；不得把 service-role／secret key 放入前端或 GitHub。SQL function 撤銷 `PUBLIC/anon/authenticated` 執行權，只授予 `service_role`；資料庫管理員仍可執行。

API 可按主要代理指定讀取：`hub_statistics(data,sha256,updated_at)`、按 name 讀取 `hub_assets(github_url,cipher_sha256,bytes)`、`hub_vault_config(config)`。單筆查詢請使用 `LIMIT 1`；列表請以必要欄位、`LIMIT/OFFSET` 分頁。

## 原始統計與原子替換

`public.hub_replace_statistics(data jsonb, sha256 text) -> jsonb` 的 PostgREST body 為：

```json
{"data": "完整 dseData.json 解析後的物件（非字串）", "sha256": "原始檔案 bytes 的 SHA-256"}
```

上例只表示型別，實際 `data` 必須傳完整物件。返回 `{id:'current',sha256:'…',questions:1776}`（列數依實際資料而定）。RPC 驗證 15 個既有 root 欄位的 object／array 型別、2000–2099 年份、非空題目陣列、題號／答案／數值型別及範圍、重複題號、`paper2_summary` 與 `available_years` 一致性。未批准的新 root 欄位會失敗；批准擴充時應同步修改 migration 與 Python 契約。上限為每年 10,000 列、總計 100,000 列；不限制目前只有 2012–2026。

RPC 在同一交易內先驗證，再取得 transaction advisory lock、upsert 統計快照、完整替換 derived rows。錯誤整筆 rollback；並行／網路重試不會累積重複題目。PostgreSQL 不支援 `DELETE LIMIT`，完整刪除 derived table 是原子替換的必要操作；其他可行的 seed／RPC SELECT 均具顯式 LIMIT。

`original_row` 保存實際來源列的 JSON 值，沒有課題／文件映射或修正原始百分比。Paper 1／M2 的 `full/mean/pct` 直接複製；MC 的 `pct=row[row.ans]`，四個 rate 複製 `A/B/C/D`，`full/mean` 留 null。統計 `data` 仍保存全部課題、cut-off、syllabus 與連結，不由 derived rows 重建。

原始基準：248,053 bytes，SHA-256 `29f018f2b76dda7c324761d7101cc92e354bb6e0ee2757a927e232898208e6dd`；1,776 列＝Paper 1 594＋Paper 2 675＋M2 507。`sha256` 指檔案原始 bytes；PostgreSQL jsonb 不保存空白、object key order 或文字數字表示，無法直接由 jsonb 計算同一 byte hash。Python 匯出額外保留 `dseData.source.json` 原始 bytes；不覆寫 repo 來源檔。

## 加密資產索引

主要代理提供的乾淨索引契約：

```json
{
  "version": 1,
  "vault_config": {
    "salt": "既有 base64 salt",
    "iterations": 600000,
    "catalogIv": "12-byte IV 的 base64",
    "catalogUrl": "/api/cipher?asset=catalogue-<cipher-sha256-64hex>.bin"
  },
  "assets": [
    {
      "name": "pdf-<cipher-sha256-64hex>.bin",
      "github_url": "https://github.com/<owner>/<repo>/releases/download/<tag>/pdf-<cipher-sha256-64hex>.bin",
      "cipher_sha256": "ciphertext 的 64 字元小寫 SHA-256",
      "bytes": 123
    }
  ]
}
```

實際 assets 必須另外包含一筆 `catalogue-<cipher-sha256>.bin`，與 config pointer 一致。`iterations` 固定 600000，以相容既有 runtime；salt 必須是 16–64 bytes 的標準 base64，catalogIv 是 12 bytes。`catalogUrl` **只允許**精確 `/api/cipher?asset=catalogue-<64hex>.bin`，不允許額外 query、外站或 plaintext URL。

資產 name 只能是 `pdf-` 或 `catalogue-` 加完整 **ciphertext** SHA-256 和 `.bin`；名稱 SHA 必須與 `cipher_sha256` 相同。`github_url` 只能是 GitHub／raw.githubusercontent.com 的 HTTPS URL、末端檔名等於 name，沒有 query／credentials。公開資料不包含文件名稱、plaintext SHA、PDF 明文、密碼、key 或 acquisition path。加密 catalogue 內的 student `encryptedUrl` 為 `/api/cipher?asset=pdf-<64cipherSHA>.bin`，由主要代理負責，不在本腳本重建或修改。

也支援父代理 `{repository,tag,documents,student_pdf_count,vault_config,assets,complete}` 格式：**正式匯入／匯出要求 `complete=true`**；plan 只能 `--dry-run`。`assets.local/github_asset_id/verified_digest` 不會寫入表或輸出；若有 `verified_digest`，必須吻合 `cipher_sha256`。未知 asset／config 欄位失敗，避免意外公開。乾淨 version-1 migration index 無 complete 旗標，屬主要代理已清理、已驗證的輸入；腳本無法替它證明遠端上傳成功，正式啟用宜優先使用 `github-vault-uploaded.json complete=true`。

若同時提供 sanitized catalogue，saved unique PDF 數必須等於 `pdf-*` 資產數；目前為 450，總 assets 應為 451。catalogue 的 721 個 source document IDs 與 plaintext SHA 只放在 private `hub_resources`；6 筆既有公開 `originalFileUrl` provenance 欄位保留。**不要使用原始 private `library-manifest.json`**。

## 本機驗證與私人匯出

```bash
python3 scripts/test_supabase_data.py
python3 scripts/import_supabase_data.py --dry-run \
  --catalogue /home/ubuntu/dse-past-papers/deliverables/DSE-Maths-library-manifest.json \
  --expect-sha256 29f018f2b76dda7c324761d7101cc92e354bb6e0ee2757a927e232898208e6dd
```

乾跑不讀 credentials、不呼叫網路、不改來源。已上傳索引可加 `--asset-index /home/ubuntu/dse-past-papers/source/github-vault-uploaded.json`；尚未完成 plan 只可在 dry-run 使用。

```bash
python3 scripts/export_supabase_data.py \
  --catalogue /home/ubuntu/dse-past-papers/deliverables/DSE-Maths-library-manifest.json \
  --asset-index /home/ubuntu/dse-past-papers/source/github-vault-uploaded.json \
  --output-dir /home/ubuntu/dse-past-papers/private-supabase-export \
  --expect-sha256 29f018f2b76dda7c324761d7101cc92e354bb6e0ee2757a927e232898208e6dd
```

`--asset-index` 可省略以先匯出統計／private catalogue。輸出必須在 Git repo **外部**，directory 0700、files 0600：`hub_statistics.json`、`hub_question_performance.json`（檢驗用、不直接匯入）、`hub_resources.json`、選用 `hub_vault_config.json/hub_assets.json`、`dseData.source.json`、`seed.private.sql`、`summary.json`。generated JSON／SQL 不得提交或公開。seed 沒有 DDL，透過 RPC＋upsert 操作；大 SQL 請由主要代理使用 `--input-file`，不要塞入 inline command。

## 已獲授權後的服務端匯入／Sheets 連續性

migration 必須先由主要代理套用。只在安全服務端環境設定 `SUPABASE_URL` 與 `SUPABASE_SERVICE_ROLE_KEY`（支援 service-role JWT 或 `sb_secret_`；拒絕 anon key，不列印秘密）。然後：

```bash
python3 scripts/import_supabase_data.py \
  --catalogue /home/ubuntu/dse-past-papers/deliverables/DSE-Maths-library-manifest.json \
  --asset-index /home/ubuntu/dse-past-papers/source/github-vault-uploaded.json
```

完整輸入全部先驗證，然後 stats RPC，resource upsert，asset upsert，最後切換 config pointer。metadata/assets 以主鍵 merge upsert，每批預設 100 列；HTTP 408/429/5xx 或網路失敗最多重試 3 次，同樣內容不增殖列。400/401/403 等立即失敗，不列印 payload 或 response body。只有統計／題目替換是單一原子交易；額外 resource/assets/config 批次**不是**跨表原子交易，可安全重試。upsert 不刪除不再出現在索引的舊 resource/assets；若需清理，主要代理另行審核。vault pointer 最後才切換，避免指向尚未 upsert 的新資產。

由主要代理在**既有** Sheets 同步成功後追加呼叫，勿修改本任務未授權的 sync script／trigger：

```bash
python3 scripts/sync_google_sheets.py --source all && \
python3 scripts/import_supabase_data.py
```

此預設只更新統計，不接觸 vault/catalogue。Sheets 授權更新後原始 byte SHA 會自然改變，匯入應**省略** `--expect-sha256`；那個旗標只供初次基準核對。匯入器永不修改 dseData。

## 測試範圍

Python 單元測試使用真實統計檔／sanitized catalogue 進行完整 row 對照與原始 byte hash、保密欄位拒絕、asset URL／完成旗標、檔案權限、SQL 靜態 RLS／RPC 契約、mock HTTP 重試及 upsert 次序測試。本次另透過授權 Supabase 管理連線成功執行真實 migration／seed RPC，格式錯誤 RPC 被拒絕；公開金鑰讀取統計成功，私人目錄 SELECT、資料 INSERT 及匯入 RPC 實際返回權限拒絕。完整快照與題目原始列已逐值核對一致；authenticated 的限制依 migration grants／policies，未建立測試使用者或改動原有帳戶。

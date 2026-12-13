# 冰島團 聖誕交換禮物

同一個網址就是整團的活動。打開首頁，用暱稱和密碼登入。第一個登入的人是主辦人，滿 5 人後可以抽籤，冰島現場再揭曉。

```bash
npm install
npm run dev
```

開啟 <http://localhost:3000>。揭曉前，API 只會把你抽到的注音字首和提示交給你。密碼以 scrypt 雜湊保存，登入用 HttpOnly 簽名 Cookie。

## 資料

預設寫入 `data/store.json`（已列入 `.gitignore`），適合本機單一行程。多實例或 Vercel 請改用 Redis 或 Postgres。

| 變數 | 用途 |
| --- | --- |
| `STORE_DRIVER` | `file`（預設）、`redis`、`postgres` |
| `DATA_FILE` | JSON 路徑，預設 `./data/store.json` |
| `DATABASE_URL` | Postgres。未指定 driver 且有此變數時使用 |
| `PGSSL` | `require` 或 `disable` |
| `UPSTASH_REDIS_REST_URL` 與 `UPSTASH_REDIS_REST_TOKEN` | Upstash REST |
| `KV_REST_API_URL` 與 `KV_REST_API_TOKEN` | Vercel KV |
| `REDIS_URL` | 一般 Redis。REST 變數優先 |
| `SESSION_SECRET` | Cookie 簽章，至少 16 字。多實例一定要設 |
| `ALLOW_EVENT_RESET` | 設為 `1` 才開放測試用的清空。正式環境不要設 |
| `REDIS_KEY_PREFIX` | 預覽環境隔離。正式環境留空。設成 `preview:` 時，禮物交換與旅程資料的 Redis 鍵都會加上這個前綴，不會讀寫正式資料。畫面上會顯示「預覽測試模式」。 |

Cookie 只在 HTTPS（或 `x-forwarded-proto: https`）時加上 `Secure`。

## 檢查

```bash
npm test
npm run build
ALLOW_EVENT_RESET=1 npm start
npm run e2e
```

抽籤在所有沒有人抽到自己的排列裡均勻分布。

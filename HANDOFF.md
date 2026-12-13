# 北歐之旅 Hub — 交接說明

這份文件讓下一位協作者（人或 AI）接著改這個 repo，而不碰到正式環境的交換禮物資料。

## 1. 專案總覽與背景

Steven 和四位台灣朋友（Alice、Una、S、Jen，連 Steven 共 5 人）要在 **2026-12-20 到 2027-01-05** 去芬蘭羅瓦涅米，再自駕冰島，跨年後回家。

這個 Web App 從原本的「冰島團 聖誕交換禮物」長成四個底部頁籤：

`旅程` · `禮物` · `分帳` · `互動`

- **禮物**頁維持原本的交換禮物：暱稱 + 4 位數密碼登入、注音字首、抽籤、揭曉。正式環境的 5 人已經投完籤。
- 其餘三頁是這趟旅程的共用工具：行程與行李、分帳、回憶／轉盤／留言／結案。
- 介面是台灣繁體中文，手機 390px 優先。

技術棧：Next.js（App Router，`cacheComponents`）、React、TypeScript。資料可以是本機 JSON、Upstash Redis，或 Postgres。正式環境用 Upstash Redis。

## 2. 正式版安全紅線與環境隔離

這一段是硬性規定。

| | 正式版 Production | 預覽 Preview |
| --- | --- | --- |
| 網址 | `https://iceland-xmas-draw.vercel.app` | Vercel Preview URL |
| Vercel 專案 | `iceland-xmas-draw` | 同一個專案的 Preview |
| 目前上線的分支 | `cursor/christmas-wish-draw-f0ec` | 功能分支 `cursor/nordic-trip-hub-6258` |
| Redis 前綴 | **沒有**。`REDIS_KEY_PREFIX` 必須是空的 | 只在 Preview 設 `REDIS_KEY_PREFIX=preview:` |

正式版禮物房間的 Redis 鍵是 `santa:room:ICELND`（沒有前綴）。5 位團員已經在這個鍵完成交換禮物投籤。

**絕對不要**清空、覆蓋、或改掉這個 Room 的資料結構。可以改的只有既有欄位裡的暱稱字串。參加者 `id` 必須維持不變，心願、抽籤、分帳、回憶、留言都靠這個 id 串在一起。

旅程資料是**另一份**文件，邏輯鍵 `santa:trip`（頭像、行李、花費、回憶、轉盤、留言都在這裡），不在 Room 文件裡。有前綴時，兩個鍵都會變成 `preview:santa:room:ICELND` 和 `preview:santa:trip`。前綴函式在 `src/lib/keys.ts`。

預覽限定的功能必須在 API **和** UI 都檢查 `REDIS_KEY_PREFIX` 不是空字串（`Boolean(process.env.REDIS_KEY_PREFIX)`）。正式版這個變數是空的，這些功能會自己關掉：

- `POST /api/preview/seed`：沒有前綴就回 403。只在預覽列出現「載入模擬 5 人測試資料」。
- **留言**和**結案**在正式版要到台北時間 `2027-01-04`（或主辦按「提前解鎖」）才出現。預覽模式會提早顯示，並標「預覽」。

測試完、Steven 確認之後，才能把 `cursor/nordic-trip-hub-6258` 送到正式版。在那之前，正式版繼續跑 `cursor/christmas-wish-draw-f0ec`。

不要把訂位代號、航空公司 PIN、Redis token、`SESSION_SECRET`、或任何人的密碼寫進程式、文件、或 commit。

## 3. 旅程時間線與航班概覽

時間以台北時間理解。只記航段和行李，沒有訂位代號。實際文案在 `src/lib/trip-data.ts` 的 `FLIGHT_GROUPS`。

**去程**

- `2026-12-20 23:00` 桃園 T2 → `12/21 04:45` 杜拜（EK367，行李直掛）
- `12/21 08:30` 杜拜 → `12/21 12:30` 哥本哈根（EK151，可能要領出並重新托運）
- `12/21 17:00` 哥本哈根 → `12/21 20:15` 羅瓦涅米（SK1976）

**在當地**

- `12/21–12/25` 芬蘭羅瓦涅米
- `12/26 15:20` 赫爾辛基 → `17:15` 雷克雅維克（這段沒有在畫面上編航班號碼）
- `12/27–01/03` 冰島自駕。畫面依日期猜區域，也會看當天行程文字（冰河湖、黃金圈、維克、雷克雅維克）
- `2027-01-04 07:40` 雷克雅維克出發，`01/05 15:35` 抵桃園 T2。倫敦轉機要領出並重新托運

倒數終點是 `2026-12-20 23:00`（`2026-12-20T15:00:00.000Z`）。當天晚上算旅程第 1 天，`01/05` 是第 17 天，隔天早上顯示旅程結束。

## 4. 架構與檔案地圖

```
src/app/page.tsx              首頁。Server 讀前綴，把 preview 傳給 EventApp
src/app/api/event/            交換禮物
src/app/api/hub/              旅程、行李、分帳、回憶、轉盤、留言、頭像
src/app/api/live/             極光與路況（/api/weather 是同一份資料）
src/app/api/preview/seed/     只在有 REDIS_KEY_PREFIX 時可用
src/components/               四個頁籤與共用 Modal、Profile
src/lib/keys.ts               Redis 前綴。空字串 = 正式鍵
src/lib/event.ts              禮物房間代碼 ICELND、容量 5
src/lib/service.ts            加入、心願、抽籤、揭曉、改暱稱（id 不變）
src/lib/trip-service.ts       旅程文件的讀寫
src/lib/store/                file / redis / postgres。Room 與 blob 分開
src/lib/live.ts               NOAA Kp + Open-Meteo，15 分鐘快取
src/lib/privacy.ts            行李只回傳本人；留言在解鎖前只回傳自己的草稿
src/lib/settlement.ts         多幣別、自訂分攤、最少轉帳
src/lib/trip-phase.ts         倒數、當天該看哪個地方、1/4 是否打開驚喜
```

### API（實際路徑）

沒有 `/api/trip`、`/api/expenses`、`/api/fun` 這三個路徑。旅程、花費、互動都在 `/api/hub/*`。

| 路徑 | 用途 |
| --- | --- |
| `GET /api/event` | 目前登入者看得到的禮物房間 |
| `POST /api/event/join` | 暱稱 + 4 位數密碼 |
| `PUT /api/event/wish` | 注音字首、提示、正解 |
| `POST /api/event/draw` | 主辦抽籤（滿 5 人且都寫了心願） |
| `POST /api/event/reveal` | 主辦兩段確認後揭曉 |
| `POST /api/event/logout` | 登出 |
| `POST /api/event/reset` | 只有 `ALLOW_EVENT_RESET=1` 才存在。正式版不要開 |
| `GET /api/hub` | 旅程 hub（依登入者過濾私人資料） |
| `POST /api/hub/stops` | 行程站點 |
| `POST /api/hub/gear` · `POST /api/hub/packing` | 公用物品、私人行李 |
| `POST /api/hub/expenses` · `PUT /api/hub/fx` | 分帳與匯率 |
| `POST /api/hub/memories` | 經典回憶（最多 6 張照片） |
| `POST /api/hub/notes` | 留言；主辦可 `op: "unlock"` |
| `POST /api/hub/wheel` | 伺服器決定轉盤贏家，前端只負責動畫 |
| `POST /api/hub/profile` · `POST /api/hub/avatar` | 暱稱與大頭貼 |
| `GET /api/hub/recap` | 結案。未到 1/4 且未解鎖時內容是封住的 |
| `GET /api/live` | 極光機率與路況。`/api/weather` 同一份 |
| `POST /api/preview/seed` | 預覽專用。正式版 403 |

### 儲存與相容

- Room 文件（`src/lib/types.ts` 的 `RoomDoc`）是交換禮物。欄位形狀維持原樣。暱稱更新走 `renameMe`，不換 id。
- 旅程文件（`TripDoc`）用 blob。Redis 實作用版本比對（optimistic replace）。舊的單張照片欄位 `photoDataUrl` 在讀取時併進 `photos`（`src/lib/photos.ts` 的 `collectMemoryPhotos`）。舊的公用物品分類名稱也有對照表（`src/lib/gear.ts`）。
- 大頭貼存在旅程文件的 `avatars[participantId]`，不在 Room 上。
- 本機預設 `STORE_DRIVER` 空白時，若沒有 Redis / Postgres 連線就寫 `data/store.json`。

### 外部資料

- 極光：NOAA SWPC 的 K 指數。解析要同時接受陣列列和 `{ time_tag, Kp }` 物件。Kp 只留在伺服器計算，畫面不出現「Kp」。
- 路況與雲量：Open-Meteo，風速單位必須是 `wind_speed_unit=ms`（預設是 km/h，會把路況全部算成紅燈）。
- 匯率：open.er-api，失敗再試 Frankfurter，再不行用內建近似值。使用者可以在分帳頁手動覆寫。
- 以上快取約 15 分鐘，在行程記憶體裡。改了解析之後要重啟 process，舊快取才會丟掉。
- 行程站點可以開 Google 地圖。不要加 road.is、vedur.is 這類外站連結。

## 5. 產品與介面原則

- 手機寬度 **390px** 優先。繁體中文，用台灣說法。
- 對比要過得去：深森林底 `#0f241c` 上的字用 `#f7f3e8` / `#e8dfc8` / `#e7c87e`。暖象牙卡片 `#fffaf0` 上的字用 `#13221c` / `#4b5b53`。不要把卡片用的深色字直接放在森林底上。表單標籤 `.label` 和人名膠囊 `.person-pick` 在卡片裡是深色，在森林底上是淺色。
- 少寫說明。同一件事不要在頁首、篩選、卡片上各算一次。
- 畫面先給「現在需要看的」：出發前是倒數；在芬蘭或冰島時，先給當地的極光「看到機率」（一句建議、一行雲量）和一條路況燈（綠／黃／紅，台灣人開車的說法）。其他路段收在「查看其他」。
- **旅程**：行程 + 公用物品（數量認領，加在清單上方）+ 只有自己看得到的私人行李。
- **禮物**：登入畫面只有暱稱和密碼。不要出現切換帳號、PIN 字樣、或訂單編號。深色字寫在暖紙上。團員進度留著。
- **分帳**：個人淨額在最上面，幣別和金額在記帳視窗的第一區。沒有分類膠囊；沒寫分類就存成「其他」。平均分攤或自訂金額。結清是人對人的轉帳。
- **互動**：子頁「經典回憶」維持這個名字（一次最多 6 張，可先預覽再刪）。轉盤題目自己打，至少 2 人；只選 1 人時畫滿圓，不要畫 0°–360° 的弧（那條弧面積是 0）。轉盤控制項放在象牙卡片裡。留言和結案正式版 1/4 才出現。
- 右上角 Profile：圓形裁切（拖曳、縮放滑桿、雙指），「套用並儲存」輸出 200×200 JPEG。可以改暱稱，id 不變。不要做「改回文字」。成功時 toast「大頭貼已更新 ✓」或「暱稱已更新 ✓」。

## 6. 本地開發、測試、與切換正式版

```bash
npm install
npm test
npm run build
npm run dev
```

本機開發開 `http://localhost:3000`（不要用 `127.0.0.1`，否則 dev 的登入表單可能不會 hydrate）。

預覽部署：

1. 部署分支 `cursor/nordic-trip-hub-6258` 為 Vercel Preview。
2. **只在 Preview** 設定 `REDIS_KEY_PREFIX=preview:`。
3. 確認畫面上有「預覽測試模式」，而且可以載入模擬 5 人。正式網址不該出現這條。
4. 模擬資料寫進 `preview:` 前綴。已用 Steven 登入時，他的參加者 id 和密碼雜湊保留，只補上另外 4 人。

確認可以上正式版時：

1. 再跑一次 `npm test` 和 `npm run build`。
2. 在 Vercel **Production** 確認沒有 `REDIS_KEY_PREFIX`（空的或不存在）。有前綴的話，正式版會去讀寫另一組鍵，或更糟的是把隔離搞反。
3. 確認沒有打開 `ALLOW_EVENT_RESET`。
4. 把 `cursor/nordic-trip-hub-6258` 部署成 Production。不要對 Upstash 下 FLUSH，不要重寫 `santa:room:ICELND`。
5. 上線後用一位已經加入的團員登入，確認心願和抽籤還在，再看旅程頁是否讀得到新的 `santa:trip`（那是新鍵，空的是正常的，不影響禮物）。

`src/lib/keys.test.ts` 鎖住「空前綴時禮物鍵仍是 `santa:room:ICELND`」。改鍵名之前先看那支測試。

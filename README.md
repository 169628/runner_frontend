# Pacer Frontend

Pacer 的前端（Vue 3.5 + Vite 7 + TypeScript + Pinia 3 + Tailwind CSS 4），畫面依設計稿 `../design`（pen.dev `pacer.pen` 匯出）實作。

## 開始

```bash
npm install
cp .env.example .env   # 第一次才需要
npm run dev            # http://localhost:5173
```

| 指令 | 說明 |
| --- | --- |
| `npm run dev` | 開發模式 |
| `npm run build` | 型別檢查 + 打包到 `dist/` |
| `npm run preview` | 預覽打包結果 |
| `npm run type-check` | 只跑 vue-tsc |
| `npm run lint` | ESLint（js / ts / vue / css / json / md） |

## Mock 模式

後端還在開發中，`.env` 預設 `VITE_USE_MOCK=true`：所有 API 請求由 `src/mock/adapter.ts`（axios adapter）回應，假資料在記憶體中，重新整理頁面就會還原。

API 格式以後端 Swagger（`http://localhost:3006/api-docs`）為準，mock 也照同樣格式回應；後端還沒做的 API 暫時依 `pacer-實作計畫.md` §8。

| 後端已完成 | 前端串接位置 |
| --- | --- |
| `POST /auth/register` | `api/auth.ts` `signup`、`SignupView.vue` |
| `POST /auth/login` | `api/auth.ts` `login`、`stores/user.ts` |
| `POST /admin/crawl-jobs` | `api/admin.ts` `triggerCrawl`、後台 `EventsView.vue` |

失敗回應統一為 `{ success: false, message, code }`，由 `api/request.ts` 轉成 `ApiError`。

測試帳號（登入頁下方也有一鍵帶入）：

| 帳號 | 密碼 | 情境 |
| --- | --- | --- |
| `runner@pacer.tw` | `pacer1234` | 一般會員，未綁定 Google |
| `admin@pacer.tw` | `pacer1234` | 管理員，登入後進後台 |
| `bohan.h@yahoo.com.tw` | `Pcr-7K2q-9Xm` | 臨時密碼登入 → 強制修改密碼 |
| 「使用 Google 帳號登入」 | — | Google 會員（張雅婷），已綁定 |

註冊時 Gmail 信箱會被擋下（後端規則：Gmail 只能用 Google 登入），測試註冊請用其他網域。

可以操作的狀態：

- 個人基本資料按「綁定 Google 帳號」→ 健康分析、依訓練能力找賽事解鎖
- 路線推薦選「澎湖縣」→ 找不到路線；按「目前位置」並拒絕定位 → 定位權限被拒
- 活動列表篩選到沒有結果 → 空狀態
- 後台「手動爬取」→ 固定回傳失敗，展示爬取失敗 Modal

串接後端時把 `VITE_USE_MOCK` 改成 `false`、設定 `VITE_API_BASE_URL`（預設 `http://localhost:3006`）；要用 Google 登入 / 綁定再設定 `GOOGLE_CLIENT_ID`（見 `.env.example`）。

## 路由

| 路徑 | 頁面 | 權限 |
| --- | --- | --- |
| `/login`、`/signup` | 登入 / 註冊 | 未登入 |
| `/auth/callback` | Google OAuth 回呼 | — |
| `/change-password` | 臨時密碼強制修改 | 登入 |
| `/events`、`/events/:id` | 活動探索 / 活動詳情 | USER |
| `/routes`、`/routes/:routeId` | 路線推薦 / 路線詳情 | USER |
| `/health` | 健康分析 | USER |
| `/profile` | 個人基本資料 | USER |
| `/admin/dashboard` | 後台總覽 | ADMIN |
| `/admin/events`、`/admin/events/new`、`/admin/events/:id/edit` | 活動管理 / 新增 / 編輯與審核 | ADMIN |
| `/admin/members` | 會員與角色 | ADMIN |
| `/admin/password` | 修改密碼 | ADMIN |

`meta.requiredRole: 'USER'` 代表登入即可（ADMIN 也能看前台），`'ADMIN'` 限管理員。守衛在 `src/router/index.ts`。

## 資料夾

```text
src/
├── main.ts            # createApp + Pinia + Router，註冊 $formatCurrency / $swal
├── router/            # 路由表與權限守衛
├── config/            # routeTable（不帶 token 的 API）、列舉文字與縣市清單
├── api/               # axios 實例與各模組 API（auth / users / events / routes / admin）
├── mock/              # mock adapter 與假資料
├── stores/            # user（currentUser）、routeSearch（最近一次路線推薦結果）
├── layouts/           # 頁首、頁尾、手機版底部 Tab Bar
├── pages/             # public（登入相關、404）、user（前台）、admin（後台）
├── components/        # 共用元件（卡片、Modal、表單、地圖、圖表）
├── composables/       # useNow
├── chart/             # ECharts 按需引入與圖表 option
├── utils/             # token 與使用者資料（localStorage）、日期 / 金額格式化、驗證、SweetAlert2 封裝
└── types/             # API 型別
```

## 注意事項

- 地圖目前是靜態底圖 + SVG 路線（`components/MapCanvas.vue`），之後換成 Leaflet / Google Maps 只需改這個元件。
- 活動列表的排序參數 `sort` 在 API 規格中尚未定義，前端先以 `eventDate` / `-eventDate` 傳送。
- 登入狀態：登入成功後，後端回傳的 token 與使用者資料都存在 localStorage（`utils/token.ts`、`utils/userStorage.ts`）。重新整理頁面時由路由守衛用 token 打 `GET /me` 查回使用者（後端連不上時才沿用 localStorage 的資料）。修改密碼後後端會讓舊 token 全部失效，`stores/user.ts` 的 `changePassword` 會換上回傳的新 token。後端沒有登出 API，登出就是清掉前端的 token。`api/request.ts` 除了 `ROUTE_TABLE` 列出的公開 API（註冊、登入、路線推薦）以外都會帶 `Authorization: Bearer <token>`，收到 401 時清除 token 並導回登入頁。
- 註冊（A02）不發 token：註冊成功後導向登入頁並帶入 Email，使用者需再登入一次。
- Google 登入 / 綁定（`utils/googleOAuth.ts`、`pages/public/auth/AuthCallback.vue`）：前端導去 Google 同意畫面（需設定 `GOOGLE_CLIENT_ID`），Google 帶 `code` 導回 `/auth/callback`，檢查 `state` 後把 `code` 與 `redirectUri` 交給 `POST /auth/google`（登入）或 `POST /auth/google/bind`（綁定），再用 `GET /me` 取得完整使用者資料。`<前端網址>/auth/callback` 要加進 Google Cloud Console 的「已授權的重新導向 URI」。mock 模式不會真的導去 Google。
- 配色規範見 [COLOR_GUIDE.md](COLOR_GUIDE.md)。

## Docker

```bash
docker build --build-arg VITE_API_BASE_URL=https://api.example.com -t pacer-frontend .
docker run -p 8080:80 pacer-frontend
```

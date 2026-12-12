// axios 的假後端：VITE_USE_MOCK=true 時，所有 API 請求都交給這裡處理，回應格式與 API 規格一致。
import { AxiosError, type AxiosAdapter, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import dayjs from 'dayjs'
import type {
  AdminEventInput,
  ApiErrorBody,
  AdminEventRow,
  DistanceBucket,
  EventCategory,
  EventDetail,
  EventStatus,
  EventSummary,
  HealthRange,
  Role,
  User,
} from '@/types'
import { daysUntil, isWithinRange, registrationBadge } from '@/utils/timeComparison'
import { isGmail, isValidHttpsUrl, isValidPassword, PASSWORD_RULE_HINT } from '@/utils/validators'
import { crawlLogs, events, MOCK_NOW, users, type MockEvent, type MockUser } from './db'
import { buildHealthAnalysis } from './health'
import { findRoutes } from './routes'

/** 假後端丟出的錯誤，最後會被轉成跟真實 API 一樣格式的錯誤回應 */
class MockError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message)
  }
}

/** 每個假 API 收到的資料 */
interface Ctx {
  /** 路徑參數，例如 /events/:id 的 id */
  params: string[]
  query: Record<string, string>
  body: Record<string, unknown>
  /** 依 Authorization header 找出的目前登入者，沒帶 token 是 null */
  me: MockUser | null
}

type Handler = (ctx: Ctx) => unknown | Promise<unknown>

// 所有註冊過的假 API
const routes: { method: string; pattern: RegExp; handler: Handler; delay?: number }[] = []

/**
 * 註冊一個假 API
 * 例：on('GET', '/events/:id', handler) → 路徑會轉成正則 ^/events/([^/]+)$
 * @param delay 模擬的回應時間（毫秒），沒給預設 250ms
 */
function on(method: string, path: string, handler: Handler, delay?: number) {
  const pattern = new RegExp(`^${path.replace(/:\w+/g, '([^/]+)')}$`)
  routes.push({ method, pattern, handler, delay })
}

/** 成功回應的格式（對應 API 規格）：{ success: true, data, meta? } */
function ok(data: unknown, meta?: unknown) {
  if (meta) return { success: true, data, meta }
  return { success: true, data }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// ---------- 共用 ----------

/** 轉成後端規格的使用者資料（不含密碼） */
function toPublicUser(user: MockUser): User {
  return {
    id: user.id,
    nickname: user.nickname,
    email: user.email,
    role: user.role,
    authProvider: user.authProvider,
    google: { ...user.google },
    mustChangePassword: user.mustChangePassword,
    createdAt: user.createdAt,
  }
}

/** 需要登入：沒登入回 401 */
function requireUser(ctx: Ctx) {
  if (!ctx.me) throw new MockError(401, 'UNAUTHORIZED', '請先登入')
  return ctx.me
}

/** 需要管理員：一般會員回 403 */
function requireAdmin(ctx: Ctx) {
  const me = requireUser(ctx)
  if (me.role !== 'ADMIN') throw new MockError(403, 'FORBIDDEN', '權限不足')
  return me
}

/** 需要綁定 Google：沒綁定回 403 GOOGLE_NOT_LINKED */
function requireGoogle(ctx: Ctx) {
  const me = requireUser(ctx)
  if (!me.google.linked) throw new MockError(403, 'GOOGLE_NOT_LINKED', '尚未綁定 Google 帳號')
  return me
}

function findEvent(id: string) {
  const event = events.find((e) => e.id === Number(id))
  if (!event) throw new MockError(404, 'NOT_FOUND', '找不到這場賽事')
  return event
}

/** 分頁：回傳這一頁的資料與分頁資訊 */
function paginate<T>(list: T[], page = 1, pageSize = 8) {
  const start = (page - 1) * pageSize
  const end = page * pageSize
  // 至少 1 頁（沒有資料時也顯示第 1 頁）
  const totalPages = Math.max(1, Math.ceil(list.length / pageSize))

  return {
    data: list.slice(start, end),
    meta: { page, pageSize, total: list.length, totalPages },
  }
}

/** 逗號分隔的 query 轉陣列：'A,B' → ['A', 'B']；沒有值回傳空陣列 */
function csv(value?: string) {
  if (!value) return []
  return value.split(',').filter(Boolean)
}

/** 判斷某個距離（km）是否屬於某個距離區間 */
function inBucket(km: number, bucket: DistanceBucket) {
  switch (bucket) {
    case 'LE_5K':
      return km <= 5
    case 'K6_10':
      return km > 5 && km <= 10
    case 'K11_21':
      return km > 10 && km <= 21.1 // 半馬 21.0975 km
    case 'K22_42':
      return km > 21.1 && km <= 42.2 // 全馬 42.195 km
    case 'ULTRA':
      return km > 42.2
  }
}

/** 沒上傳封面時使用的預設圖 */
const DEFAULT_COVER = '/images/cover-meadow.jpg'

/** 後台完整活動資料 → 前台列表卡片需要的欄位 */
function toSummary(e: MockEvent): EventSummary {
  return {
    id: e.id,
    name: e.name,
    category: e.category,
    county: e.county,
    district: e.district,
    eventDate: e.eventDate,
    registrationEnd: e.registrationEnd,
    distanceKm: e.distanceKm,
    badge: registrationBadge(e.registrationEnd, new Date(MOCK_NOW)),
    coverUrl: e.coverUrl ?? DEFAULT_COVER,
  }
}

/**
 * 假資料的「現在時間」：日期固定是 MOCK_NOW 那天，時分秒用真實時間
 * 這樣新增的資料日期跟設計稿一致，排序時又會排在最新
 */
function nowIso() {
  const secondsSinceMidnight = dayjs().diff(dayjs().startOf('day'), 'second')
  return dayjs(MOCK_NOW).add(secondsSinceMidnight, 'second').format()
}

/**
 * 新增 / 編輯活動的欄位檢查，跟後端一樣：有錯回 400 VALIDATION_ERROR，message 是第一個錯誤欄位的說明
 */
function validateEvent(body: Partial<AdminEventInput>) {
  const { registrationStart, registrationEnd, eventDate } = body
  const checks: [boolean, string][] = [
    [!body.name?.trim(), '請輸入活動名稱'],
    [!body.category, '請選擇活動分類'],
    [!body.county, '請選擇縣市'],
    [!body.district, '請選擇鄉鎮區'],
    [!body.venue?.trim(), '請輸入活動地點'],
    [!body.organizer?.trim(), '請輸入主辦單位'],
    [!eventDate, '請選擇活動日期'],
    [!registrationEnd, '請選擇報名截止日期'],
    [!body.registrationUrl || !isValidHttpsUrl(body.registrationUrl), '請輸入以 https:// 開頭的有效網址'],
    [!(Number(body.distanceKm) > 0), '距離需大於 0'],
    [!!registrationStart && !!registrationEnd && registrationStart > registrationEnd, '報名開始日期不可晚於報名截止日期'],
    [!!registrationEnd && !!eventDate && registrationEnd > eventDate, '報名截止日期不可晚於活動日期'],
  ]
  const failed = checks.find(([hasError]) => hasError)
  if (failed) throw new MockError(400, 'VALIDATION_ERROR', failed[1])
}

// ---------- A02–A10 認證與會員 ----------

// 註冊、登入的回應與錯誤代碼對照後端 Swagger
on('POST', '/auth/register', ({ body }) => {
  const { nickname, email, password } = body as Record<string, string>

  if (!nickname || !email || !password) {
    throw new MockError(400, 'VALIDATION_ERROR', 'email、nickname、password 為必填')
  }
  if (isGmail(email)) {
    throw new MockError(400, 'GOOGLE_ACCOUNT', '此為 Gmail 帳號，請使用 Google 登入')
  }
  if (!isValidPassword(password)) {
    throw new MockError(400, 'INVALID_PASSWORD', '密碼需為 8～72 字，且至少包含一個英文字母與一個數字')
  }
  if (users.some((u) => u.email === email)) {
    throw new MockError(409, 'EMAIL_EXISTS', '此 Email 已被註冊')
  }

  const user: MockUser = {
    id: Math.max(...users.map((u) => u.id)) + 1,
    nickname,
    email,
    role: 'USER',
    authProvider: 'PASSWORD',
    google: { linked: false, email: null, needsReauth: false },
    mustChangePassword: false,
    createdAt: nowIso(),
    password,
    tempPassword: null,
  }
  users.push(user)
  return ok(toPublicUser(user))
})

on('POST', '/auth/login', ({ body }) => {
  const { email, password } = body as Record<string, string>
  const user = users.find((u) => u.email === email)

  // Google 帳號沒有密碼，要用 Google 登入
  if (user?.authProvider === 'GOOGLE') {
    throw new MockError(401, 'GOOGLE_ACCOUNT', '此為 Gmail 帳號，請使用 Google 登入')
  }

  if (user?.tempPassword && user.tempPassword === password) {
    user.mustChangePassword = true
  } else if (!user || !user.password || user.password !== password) {
    throw new MockError(401, 'INVALID_CREDENTIALS', '帳號或密碼錯誤')
  }

  return ok({ message: 'Login successful', token: `mock-${user.id}`, user: toPublicUser(user) })
})

/** Google 登入 / 綁定回傳的使用者（後端規格：只有這四個欄位） */
function toGoogleAuthUser(user: MockUser) {
  return { nickname: user.nickname, email: user.email, role: user.role, hasOauth: user.google.linked }
}

/** 檢查 Google 登入 / 綁定的必填欄位 */
function requireAuthCode(ctx: Ctx) {
  if (!ctx.body.code || !ctx.body.redirectUri) throw new MockError(400, 'VALIDATION_ERROR', 'code、redirectUri 為必填')
}

/** Google 登入：mock 沒有真的 Google，固定以 Google 會員「張雅婷」登入 */
on(
  'POST',
  '/auth/google',
  (ctx) => {
    requireAuthCode(ctx)
    const user = users.find((u) => u.email === 'yating.c@gmail.com')!
    return ok({ message: 'Login successful', token: `mock-${user.id}`, user: toGoogleAuthUser(user) })
  },
  600,
)

/** 綁定 Google：把目前登入者標記為已綁定 */
on(
  'POST',
  '/auth/google/bind',
  (ctx) => {
    const me = requireUser(ctx)
    requireAuthCode(ctx)
    me.google = { linked: true, email: 'chen.run@gmail.com', needsReauth: false }
    return ok({ user: toGoogleAuthUser(me) })
  },
  600,
)

// 真實後端會遞增 tokenVersion 讓所有 token 失效；mock 的 token 固定是 mock-{id}，只檢查有登入
on('POST', '/auth/logout', (ctx) => {
  requireUser(ctx)
  return ok(null)
})

on('GET', '/me', (ctx) => ok(toPublicUser(requireUser(ctx))))

on('PATCH', '/me', (ctx) => {
  const me = requireUser(ctx)
  const nickname = String(ctx.body.nickname ?? '').trim()
  if (nickname.length < 2 || nickname.length > 20) throw new MockError(400, 'VALIDATION_ERROR', '暱稱需為 2～20 字')
  me.nickname = nickname
  return ok(toPublicUser(me))
})

on('PUT', '/me/password', (ctx) => {
  const me = requireUser(ctx)
  const { currentPassword, newPassword } = ctx.body as Record<string, string>
  if (me.authProvider === 'GOOGLE') throw new MockError(400, 'NO_PASSWORD_ACCOUNT', 'Google 會員沒有密碼')
  const current = me.mustChangePassword ? me.tempPassword : me.password
  if (current !== currentPassword) throw new MockError(400, 'WRONG_PASSWORD', '目前密碼不正確')
  if (!isValidPassword(newPassword)) throw new MockError(400, 'VALIDATION_ERROR', PASSWORD_RULE_HINT)
  if (newPassword === currentPassword) throw new MockError(400, 'VALIDATION_ERROR', '新密碼不可與目前密碼相同')
  me.password = newPassword
  me.tempPassword = null
  me.mustChangePassword = false
  // 真實後端會發新 token、讓舊的失效；mock 的 token 固定是 mock-{id}
  return ok({ mustChangePassword: false, token: `mock-${me.id}` })
})

on('DELETE', '/me', (ctx) => {
  const me = requireUser(ctx)
  if (me.role === 'ADMIN') throw new MockError(403, 'ADMIN_CANNOT_DELETE_SELF', '管理員不可刪除自己的帳號')
  users.splice(users.indexOf(me), 1)
  return ok(null)
})

// ---------- A11–A15 前台 ----------

on('GET', '/events', (ctx) => {
  requireUser(ctx)
  const { keyword = '', county, dateFrom, dateTo } = ctx.query
  const categories = csv(ctx.query.categories) as EventCategory[]
  const distance = csv(ctx.query.distance) as DistanceBucket[]
  const today = MOCK_NOW.slice(0, 10)

  const visible = events.filter((e) => e.status === 'PUBLISHED' && e.registrationEnd >= today)
  const matchesExceptCategory = visible.filter(
    (e) =>
      (!keyword || e.name.includes(keyword) || e.county.includes(keyword) || e.district.includes(keyword)) &&
      (!county || e.county === county) &&
      (!distance.length || distance.some((b) => inBucket(e.distanceKm, b))) &&
      isWithinRange(e.eventDate, dateFrom, dateTo),
  )
  const categoryCounts = { MARATHON: 0, ROAD_RUN: 0, TRAIL: 0, RELAY: 0 }
  matchesExceptCategory.forEach((e) => categoryCounts[e.category]++)

  const list = matchesExceptCategory
    .filter((e) => !categories.length || categories.includes(e.category))
    .sort((a, b) => (ctx.query.sort === '-eventDate' ? -1 : 1) * a.eventDate.localeCompare(b.eventDate))
    .map(toSummary)
  const { data, meta } = paginate(list, Number(ctx.query.page) || 1, Number(ctx.query.pageSize) || 6)
  return ok(data, { ...meta, categoryCounts })
})

on('GET', '/events/:id', (ctx) => {
  requireUser(ctx)
  const e = findEvent(ctx.params[0])
  // 跟後端一樣：未發布或報名已截止都當作找不到
  if (e.status !== 'PUBLISHED' || e.registrationEnd < MOCK_NOW.slice(0, 10)) throw new MockError(404, 'NOT_FOUND', '找不到這場賽事')
  const detail: EventDetail = {
    ...toSummary(e),
    venue: e.venue,
    organizer: e.organizer,
    registrationStart: e.registrationStart,
    daysUntilDeadline: daysUntil(e.registrationEnd, new Date(MOCK_NOW)),
    registrationUrl: e.registrationUrl,
    description: e.description,
    divisionName: e.divisionName,
    feeNtd: e.feeNtd,
    startTime: e.startTime,
  }
  return ok(detail)
})

on('GET', '/me/race-recommendation', (ctx) => {
  requireGoogle(ctx)
  return ok({
    distanceBuckets: ['K6_10', 'K11_21'],
    basis: { weeks: 4, avgWeeklyKm: 37.5, longestRunKm: 9.36 },
    message: '近 4 週平均每週跑 37.5 km，適合 10K～半馬賽事',
  })
})

on(
  'GET',
  '/routes/recommendations',
  (ctx) => {
    // 跟後端一樣是公開 API，不需要登入；沒給的條件回傳 null
    const { county, district } = ctx.query
    const lat = ctx.query.lat ? Number(ctx.query.lat) : null
    const lng = ctx.query.lng ? Number(ctx.query.lng) : null
    if (!county && (lat === null || lng === null)) {
      throw new MockError(400, 'VALIDATION_ERROR', '請提供縣市（county）或提供經緯度座標（lat 與 lng）')
    }
    // 假資料只能依縣市行政區找，用經緯度查詢時用臺北市中山區代替
    const routes = findRoutes(county ?? '臺北市', district ?? '中山區')
    return ok({
      origin: { county: county ?? null, district: district ?? null, lat, lng },
      cached: false,
      routes,
    })
  },
  1800,
)

on('GET', '/me/health-analysis', (ctx) => {
  requireGoogle(ctx)
  return ok(buildHealthAnalysis((ctx.query.range as HealthRange) || '8W'))
})

// ---------- A16–A27 後台 ----------

on('GET', '/admin/overview', (ctx) => {
  requireAdmin(ctx)
  const pending = events.filter((e) => e.status === 'PENDING').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const published = events.filter((e) => e.status === 'PUBLISHED')
  return ok({
    pendingEvents: { total: pending.length, fromScheduled: pending.filter((e) => e.source === 'SCHEDULED_CRAWL').length },
    publishedEvents: {
      total: published.length,
      addedThisMonth: published.filter((e) => e.publishedAt?.startsWith(MOCK_NOW.slice(0, 7))).length,
    },
    members: { total: users.length, admins: users.filter((u) => u.role === 'ADMIN').length },
    pendingList: pending.map((e) => ({
      id: e.id,
      name: e.name,
      eventDate: e.eventDate,
      county: e.county,
      source: e.source,
      submittedAt: e.submittedAt ?? e.updatedAt,
    })),
    crawlLogs,
  })
})

on('GET', '/admin/events', (ctx) => {
  requireAdmin(ctx)
  const { status, keyword = '', category, county, source } = ctx.query
  const base = events.filter(
    (e) =>
      (!keyword || e.name.includes(keyword)) &&
      (!category || e.category === category) &&
      (!county || e.county === county) &&
      (!source || e.source === source),
  )
  const statusCounts = { ALL: base.length, PENDING: 0, PUBLISHED: 0, REJECTED: 0, CLOSED: 0 }
  base.forEach((e) => statusCounts[e.status]++)

  const rows: AdminEventRow[] = base
    .filter((e) => !status || e.status === status)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map(({ id, name, category, eventDate, county, source, status, updatedAt, coverUrl }) => ({
      id, name, category, eventDate, county, source, status, updatedAt, coverUrl: coverUrl ?? DEFAULT_COVER,
    }))
  const { data, meta } = paginate(rows, Number(ctx.query.page) || 1, Number(ctx.query.pageSize) || 8)
  return ok(data, { ...meta, statusCounts })
})

on('GET', '/admin/events/:id', (ctx) => {
  requireAdmin(ctx)
  return ok(findEvent(ctx.params[0]))
})

on('POST', '/admin/events', (ctx) => {
  const me = requireAdmin(ctx)
  const body = ctx.body as unknown as AdminEventInput
  validateEvent(body)
  const now = nowIso()
  const event: MockEvent = {
    ...body,
    coverUrl: body.coverUrl || DEFAULT_COVER,
    id: Math.max(...events.map((e) => e.id)) + 1,
    status: 'PUBLISHED',
    source: 'MANUAL',
    sourceName: null,
    sourceUrl: null,
    submittedAt: null,
    publishedAt: now,
    updatedAt: now,
    updatedBy: me.nickname,
  }
  events.push(event)
  return ok(event)
})

on('PUT', '/admin/events/:id', (ctx) => {
  const me = requireAdmin(ctx)
  const event = findEvent(ctx.params[0])
  if (event.status !== 'PENDING' && event.status !== 'PUBLISHED')
    throw new MockError(409, 'EVENT_NOT_EDITABLE', '此狀態的賽事無法編輯')
  const body = ctx.body as unknown as AdminEventInput
  validateEvent(body)
  Object.assign(event, body, { coverUrl: body.coverUrl || DEFAULT_COVER, updatedAt: nowIso(), updatedBy: me.nickname })
  return ok(event)
})

const TRANSITIONS: Record<EventStatus, EventStatus[]> = {
  PENDING: ['PUBLISHED', 'REJECTED'],
  PUBLISHED: ['CLOSED'],
  REJECTED: [],
  CLOSED: [],
}

on('PATCH', '/admin/events/:id/status', (ctx) => {
  const me = requireAdmin(ctx)
  const event = findEvent(ctx.params[0])
  const next = ctx.body.status as EventStatus
  if (!TRANSITIONS[event.status].includes(next))
    throw new MockError(409, 'INVALID_STATUS_TRANSITION', '目前狀態不允許此操作')
  event.status = next
  event.updatedAt = nowIso()
  event.updatedBy = me.nickname
  if (next === 'PUBLISHED') event.publishedAt = event.updatedAt
  return ok({ id: event.id, status: event.status, publishedAt: event.publishedAt })
})

on('DELETE', '/admin/events/:id', (ctx) => {
  requireAdmin(ctx)
  events.splice(events.indexOf(findEvent(ctx.params[0])), 1)
  return ok(null)
})

on('POST', '/admin/uploads/event-cover', (ctx) => {
  requireAdmin(ctx)
  const { contentType, fileSize } = ctx.body as { contentType?: string; fileSize?: number }
  if (contentType !== 'image/jpeg' && contentType !== 'image/png')
    throw new MockError(400, 'VALIDATION_ERROR', '僅支援 JPG 或 PNG 圖片')
  if (!fileSize || fileSize > 5 * 1024 * 1024) throw new MockError(400, 'VALIDATION_ERROR', '圖片大小不可超過 5MB')
  // mock 沒有 S3；前端 mock 模式不會打這支（uploadCover 直接用本機預覽）
  return ok({ uploadUrl: 'mock://upload', fileUrl: DEFAULT_COVER, expiresIn: 300 })
})

// 手動爬取：回應格式對照後端 Swagger；mock 固定回傳失敗，用來展示「爬取失敗」Modal
on(
  'POST',
  '/admin/crawl-jobs',
  (ctx) => {
    const me = requireAdmin(ctx)
    const id = Math.max(...crawlLogs.map((l) => l.id)) + 1

    // 寫一筆紀錄到後台總覽的爬取紀錄
    crawlLogs.unshift({
      id,
      trigger: 'MANUAL',
      operator: me.nickname,
      startedAt: nowIso(),
      status: 'FAILED',
      fetchedCount: 0,
      submittedCount: 0,
      failureReason: '連線逾時，未抓取任何活動',
    })

    return ok({
      jobId: String(id),
      status: 'FAILED',
      summary: { fetchedCount: 0, submittedCount: 0, skippedCount: 0 },
      insertedEvents: [],
      skippedEvents: [],
    })
  },
  1500,
)

on('GET', '/admin/users', (ctx) => {
  const me = requireAdmin(ctx)
  const { keyword = '', role } = ctx.query
  const base = users.filter((u) => !keyword || u.nickname.includes(keyword) || u.email.includes(keyword))
  const roleCounts = { ALL: base.length, USER: 0, ADMIN: 0 }
  base.forEach((u) => roleCounts[u.role]++)
  const rows = base
    .filter((u) => !role || u.role === role)
    .map((u) => ({
      id: u.id,
      nickname: u.nickname,
      email: u.email,
      role: u.role,
      authProvider: u.authProvider,
      createdAt: u.createdAt,
      isSelf: u.id === me.id,
    }))
  const { data, meta } = paginate(rows, Number(ctx.query.page) || 1, Number(ctx.query.pageSize) || 8)
  return ok(data, { ...meta, roleCounts })
})

on('PATCH', '/admin/users/:id/role', (ctx) => {
  const me = requireAdmin(ctx)
  const user = users.find((u) => u.id === Number(ctx.params[0]))
  if (!user) throw new MockError(404, 'NOT_FOUND', '找不到此會員')
  if (user.id === me.id) throw new MockError(403, 'CANNOT_MODIFY_SELF', '不能修改自己的角色')
  const role = ctx.body.role as Role
  if (user.role === 'ADMIN' && role === 'USER' && users.filter((u) => u.role === 'ADMIN').length <= 1)
    throw new MockError(409, 'LAST_ADMIN', '至少需保留 1 位管理員')
  user.role = role
  return ok({ id: user.id, role })
})

on('POST', '/admin/users/:id/temp-password', (ctx) => {
  requireAdmin(ctx)
  const user = users.find((u) => u.id === Number(ctx.params[0]))
  if (!user) throw new MockError(404, 'NOT_FOUND', '找不到此會員')
  if (user.authProvider === 'GOOGLE')
    throw new MockError(400, 'NO_PASSWORD_ACCOUNT', 'Google 會員沒有密碼，無法產生臨時密碼')
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  const part = (n: number) => Array.from({ length: n }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
  user.tempPassword = `Pcr-${part(4)}-${part(3)}`
  user.mustChangePassword = true
  return ok({ userId: user.id, nickname: user.nickname, tempPassword: user.tempPassword })
})

// ---------- adapter ----------

/**
 * 從 Authorization header 找出目前登入者
 * mock 的 token 格式是 'mock-使用者id'，例如 'Bearer mock-1024'
 */
function currentUser(config: InternalAxiosRequestConfig) {
  const auth = String(config.headers?.Authorization ?? '')
  const id = Number(auth.replace('Bearer mock-', ''))
  return users.find((u) => u.id === id) ?? null
}

/** 把 axios 的 params 轉成字串物件，空值（undefined、null、''）不放進去 */
function toQuery(params: Record<string, unknown> = {}) {
  const query: Record<string, string> = {}
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') query[key] = String(value)
  })
  return query
}

/** axios 送出時已經把 body 轉成 JSON 字串，這裡轉回物件 */
function toBody(data: unknown) {
  if (typeof data === 'string') return JSON.parse(data || '{}')
  return data ?? {}
}

/**
 * axios 的 adapter：取代真正發出 HTTP 請求的那一步
 * 找到對應的假 API → 模擬延遲 → 執行 → 包成 axios 的回應格式
 */
export const mockAdapter: AxiosAdapter = async (config) => {
  const url = new URL(config.url ?? '', 'http://mock')
  const method = (config.method ?? 'get').toUpperCase()
  const route = routes.find((r) => r.method === method && r.pattern.test(url.pathname))

  /** 組成 axios 的回應物件 */
  function respond(status: number, data: unknown): AxiosResponse {
    return { data, status, statusText: String(status), headers: {}, config }
  }

  // 模擬網路延遲，才看得到載入中的畫面
  await sleep(route?.delay ?? 250)

  try {
    if (!route) throw new MockError(404, 'NOT_FOUND', `Mock 尚未實作 ${method} ${url.pathname}`)

    // 正則的第 1 個以後的比對結果就是路徑參數
    const params = url.pathname.match(route.pattern)!.slice(1)
    const result = await route.handler({
      params,
      query: toQuery(config.params),
      body: toBody(config.data),
      me: currentUser(config),
    })

    // 回傳深拷貝，避免頁面直接改到假資料庫
    const status = method === 'POST' ? 201 : 200
    return respond(status, structuredClone(result))
  } catch (err) {
    // 不是 MockError 代表假 API 本身寫錯了，直接丟出去方便除錯
    if (!(err instanceof MockError)) throw err

    // 後端規格：{ success: false, message, code }
    const body: ApiErrorBody = { success: false, message: err.message, code: err.code }
    if (err.fields) body.fields = err.fields

    // 跟真實 API 失敗時一樣，丟出帶有 response 的 AxiosError，request.ts 的攔截器會轉成 ApiError
    const response = respond(err.status, body)
    throw new AxiosError(err.message, String(err.status), config, null, response)
  }
}

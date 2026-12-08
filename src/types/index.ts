// API 型別
// 已完成的後端 API 以後端 Swagger（/api-docs）為準，標有「後端規格」的型別要跟文件保持一致；
// 其餘是後端還沒做完、前端先依 pacer-實作計畫.md §8 定義的，串接時再依後端文件調整

export type Role = 'USER' | 'ADMIN'
export type AuthProvider = 'PASSWORD' | 'GOOGLE'
export type EventCategory = 'MARATHON' | 'ROAD_RUN' | 'TRAIL' | 'RELAY'
export type DistanceBucket = 'LE_5K' | 'K6_10' | 'K11_21' | 'K22_42' | 'ULTRA'
export type EventStatus = 'PENDING' | 'PUBLISHED' | 'REJECTED' | 'CLOSED'
export type EventSource = 'MANUAL' | 'MANUAL_CRAWL' | 'SCHEDULED_CRAWL'
export type RegistrationBadge = 'OPEN' | 'CLOSING_SOON'
export type HealthRange = '4W' | '8W' | '12W' | '6M' | '1Y'
export type CrawlStatus = 'SUCCESS' | 'NO_NEW' | 'FAILED'
/** 後端規格：手動爬取回傳的狀態多了 RUNNING */
export type CrawlJobStatus = 'RUNNING' | CrawlStatus

export interface ApiSuccess<T, M = undefined> {
  success: true
  data: T
  meta?: M
}

/**
 * 後端規格：失敗時的回應
 * 例：{ success: false, message: '帳號或密碼錯誤', code: 'INVALID_CREDENTIALS' }
 */
export interface ApiErrorBody {
  success: false
  message: string
  code: string
  /** 文件目前沒有；保留給之後的欄位驗證錯誤（{ 欄位名稱: 錯誤訊息 }） */
  fields?: Record<string, string>
}

export interface PageMeta {
  page: number
  pageSize: number
  total: number
  totalPages: number
}

/** 後端規格：使用者的 Google 綁定狀態 */
export interface UserGoogle {
  /** 是否已連結 Google 帳號（健康分析、依訓練能力找賽事需要） */
  linked: boolean
  email: string | null
  /** Google 授權過期，需要重新綁定 */
  needsReauth: boolean
}

/**
 * 後端規格：使用者資料（components.schemas.User）
 * 註冊、登入、GET /me、PATCH /me 都回傳這個格式
 */
export interface User {
  id: number
  nickname: string
  email: string
  role: Role
  /** 帳號類型：PASSWORD 帳密註冊；GOOGLE 用 Google 註冊（沒有密碼，不能改密碼） */
  authProvider: AuthProvider
  google: UserGoogle
  /** 臨時密碼登入，需要先設定新密碼 */
  mustChangePassword: boolean
  createdAt: string
}

/** 後端規格：登入（/auth/login）回傳的資料 */
export interface LoginResult {
  message: string
  token: string
  user: User
}

/** 後端規格：Google 登入 / 綁定要送的資料；redirectUri 必須跟導去 Google 時用的完全一樣 */
export interface GoogleAuthCodeBody {
  code: string
  redirectUri: string
}

/** 後端規格：Google 登入 / 綁定回傳的使用者（欄位比 User 少，完整資料要打 GET /me） */
export interface GoogleAuthUser {
  nickname: string
  email: string
  role: Role
  hasOauth: boolean
}

/** 後端規格：Google 登入（POST /auth/google）回傳的資料 */
export interface GoogleLoginResult {
  message?: string
  token: string
  user: GoogleAuthUser
}

/** 後端規格：修改密碼（PUT /me/password）回傳的資料；舊 token 會全部失效，要換成這裡的新 token */
export interface ChangePasswordResult {
  mustChangePassword: boolean
  token: string
}

export interface Division {
  name: string
  distanceKm: number
  startTime: string
  feeNtd: number
}

export interface EventSummary {
  id: number
  name: string
  category: EventCategory
  county: string
  district: string
  eventDate: string
  registrationEnd: string
  distancesKm: number[]
  badge: RegistrationBadge
  coverUrl: string
}

export interface EventDetail extends Omit<EventSummary, 'distancesKm'> {
  venue: string
  organizer: string
  registrationStart: string
  daysUntilDeadline: number
  registrationUrl: string
  description: string
  divisions: Division[]
}

export interface EventListQuery {
  keyword?: string
  categories?: EventCategory[]
  county?: string
  distance?: DistanceBucket[]
  dateFrom?: string
  dateTo?: string
  /** 設計稿有排序下拉選單；API 規格尚未定義，先以 eventDate / -eventDate 表示 */
  sort?: 'eventDate' | '-eventDate'
  page?: number
  pageSize?: number
}

export interface EventListMeta extends PageMeta {
  categoryCounts: Record<EventCategory, number>
}

export interface RaceRecommendation {
  distanceBuckets: DistanceBucket[]
  basis: { weeks: number; avgWeeklyKm: number; longestRunKm: number }
  message: string
}

export interface RoutePoint {
  name: string
  /** 後端目前都回空字串 */
  note: string
  /** 後端規格可能是 null；畫地圖用的是 path，不靠這兩個欄位 */
  lat: number | null
  lng: number | null
}

export interface RunRoute {
  id: string
  name: string
  distanceKm: number
  county: string
  district: string
  surface: string[]
  start: RoutePoint
  end: RoutePoint
  loop: boolean
  path: [number, number][]
  description: string
  coverUrl: string
  source: { name: string; url: string }
}

/**
 * 後端規格：GET /routes/recommendations 的查詢參數
 * 1. 縣市（county）與經緯度（lat + lng）至少要給一種
 * 2. 其餘不給由後端套預設值
 */
export interface RouteQuery {
  /** 縣市（沒給 lat、lng 時必填） */
  county?: string
  /** 行政區（同行政區的路線排前面） */
  district?: string
  /** 緯度，要跟 lng 一起給 */
  lat?: number
  /** 經度，要跟 lat 一起給 */
  lng?: number
  /** 目標距離（km，> 0；不給就不依距離篩選） */
  targetDistance?: number
  /** 距離容差（km，>= 0，預設 2） */
  toleranceKm?: number
  /** 最多回傳幾筆（1～20，預設 4） */
  limit?: number
}

/**
 * 後端規格：路線推薦結果
 * origin 是查詢條件（縣市已把「台」正規化為「臺」），沒給的欄位是 null
 * 例如用經緯度查詢：{ county: null, district: null, lat: 25.04, lng: 121.51 }
 */
export interface RouteRecommendation {
  origin: { county: string | null; district: string | null; lat: number | null; lng: number | null }
  cached: boolean
  routes: RunRoute[]
}

export interface Training {
  name: string
  startedAt: string
  distanceKm: number
  durationMin: number
  paceSecPerKm: number | null
  avgHeartRate: number | null
  caloriesKcal: number
  quality: 'VALID' | 'FILTERED'
}

export interface HealthAnalysis {
  range: HealthRange
  syncedAt: string
  headline: string
  summary: {
    runnerType: string
    todaySuggestion: string
    dataQuality: { days: number; validTrainings: number; note: string }
  }
  today: { steps: number; distanceKm: number; caloriesKcal: number; activeMinutes: number }
  weeklyMileage: {
    growthPercent: number
    weeks: { week: number; km: number; type: 'NORMAL' | 'DELOAD' | 'CURRENT' }[]
  }
  achievements: {
    unlocked: number
    total: number
    items: { key: string; title: string; value: string; unlocked: boolean }[]
  }
  trainings: Training[]
}

export interface CrawlLog {
  id: number
  startedAt: string
  trigger: 'MANUAL' | 'SCHEDULED'
  operator: string | null
  status: CrawlStatus
  fetchedCount: number
  submittedCount: number
  failureReason: string | null
}

export interface AdminOverview {
  pendingEvents: { total: number; fromScheduled: number }
  publishedEvents: { total: number; addedThisMonth: number }
  members: { total: number; admins: number }
  pendingList: { id: number; name: string; eventDate: string; county: string; source: EventSource; submittedAt: string }[]
  crawlLogs: CrawlLog[]
}

export interface AdminEventRow {
  id: number
  name: string
  category: EventCategory
  eventDate: string
  county: string
  source: EventSource
  status: EventStatus
  updatedAt: string
  coverUrl: string
}

export interface AdminEventQuery {
  status?: EventStatus
  keyword?: string
  category?: EventCategory
  county?: string
  source?: EventSource
  page?: number
  pageSize?: number
}

export interface AdminEventListMeta extends PageMeta {
  statusCounts: Record<EventStatus | 'ALL', number>
}

export interface AdminEventDetail extends Omit<EventDetail, 'daysUntilDeadline' | 'badge'> {
  status: EventStatus
  source: EventSource
  sourceName: string | null
  submittedAt: string | null
  publishedAt: string | null
  updatedAt: string
  updatedBy: string | null
}

export type AdminEventPayload = Pick<
  AdminEventDetail,
  | 'name'
  | 'category'
  | 'county'
  | 'district'
  | 'venue'
  | 'organizer'
  | 'eventDate'
  | 'registrationStart'
  | 'registrationEnd'
  | 'registrationUrl'
  | 'description'
  | 'coverUrl'
  | 'divisions'
>

/** 後端規格：手動爬取（POST /admin/crawl-jobs）的結果 */
export interface CrawlJobResult {
  jobId: string | null
  status: CrawlJobStatus
  summary: {
    /** 抓到幾筆 */
    fetchedCount: number
    /** 匯入成為待審核活動的筆數 */
    submittedCount: number
    /** 略過的筆數（例如已經匯入過） */
    skippedCount: number
  }
  insertedEvents: Record<string, unknown>[]
  skippedEvents: Record<string, unknown>[]
}

export interface AdminUserRow {
  id: number
  nickname: string
  email: string
  role: Role
  authProvider: AuthProvider
  createdAt: string
  isSelf: boolean
}

export interface AdminUserListMeta extends PageMeta {
  roleCounts: Record<Role | 'ALL', number>
}

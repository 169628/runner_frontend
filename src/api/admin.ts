// A16–A27 管理後台
import request, { USE_MOCK } from './request'
import type {
  AdminEventDetail,
  AdminEventInput,
  AdminEventListMeta,
  AdminEventQuery,
  AdminEventRow,
  AdminOverview,
  AdminUserListMeta,
  AdminUserRow,
  ApiSuccess,
  CoverUploadTicket,
  CrawlJobResult,
  EventStatus,
  EventStatusResult,
  Role,
} from '@/types'

// ---------- 總覽 ----------

/**
 * 後台總覽（A16）：待審 / 已發布 / 會員數統計、最新 4 筆待審核與最近 6 筆爬取紀錄
 */
export function getOverview() {
  return request.get<ApiSuccess<AdminOverview>>('/admin/overview').then((res) => res.data.data)
}

// ---------- 活動管理 ----------

/**
 * 後台活動列表（A17）：不含已刪除（CANCELLED），依更新時間新到舊
 * 回傳 { list, meta }：meta 有分頁與各狀態筆數（statusCounts 不受 status 篩選影響）
 */
export function getAdminEvents(params: AdminEventQuery = {}) {
  return request
    .get<ApiSuccess<AdminEventRow[], AdminEventListMeta>>('/admin/events', { params })
    .then((res) => ({ list: res.data.data, meta: res.data.meta! }))
}

/**
 * 後台單一活動（A18）：比前台多了狀態、來源、更新者等欄位
 */
export function getAdminEvent(id: number | string) {
  return request.get<ApiSuccess<AdminEventDetail>>(`/admin/events/${id}`).then((res) => res.data.data)
}

/**
 * 新增活動（A19）：手動新增的活動會直接發布，來源是 MANUAL
 * 失敗：400 VALIDATION_ERROR，message 是第一個錯誤欄位的說明
 */
export function createEvent(body: AdminEventInput) {
  return request.post<ApiSuccess<AdminEventDetail>>('/admin/events', body).then((res) => res.data.data)
}

/**
 * 編輯活動（A20）：整筆送出，不會改變狀態
 * 只有待審核、已發布可以編輯，其他狀態回 409 EVENT_NOT_EDITABLE
 */
export function updateEvent(id: number | string, body: AdminEventInput) {
  return request.put<ApiSuccess<AdminEventDetail>>(`/admin/events/${id}`, body).then((res) => res.data.data)
}

/**
 * 變更活動狀態（A21）：PENDING→PUBLISHED（發布）、PENDING→REJECTED（棄用）、PUBLISHED→CLOSED（下架）
 * 不能改回 PENDING，所以型別把它排除
 * 狀態不允許（含被其他管理員搶先變更）回 409 INVALID_STATUS_TRANSITION
 */
export function updateEventStatus(id: number | string, status: Exclude<EventStatus, 'PENDING'>) {
  return request
    .patch<ApiSuccess<EventStatusResult>>(`/admin/events/${id}/status`, { status })
    .then((res) => res.data.data)
}

/**
 * 刪除活動（A22）：後端改為 CANCELLED 保留資料，之後前後台都查不到
 */
export function deleteEvent(id: number | string) {
  return request.delete(`/admin/events/${id}`)
}

/** 封面圖片限制：JPG / PNG，5MB 以內（後端規格） */
export const COVER_TYPES = ['image/jpeg', 'image/png']
export const MAX_COVER_SIZE = 5 * 1024 * 1024

/**
 * 取得封面圖片上傳網址（A23）
 * uploadUrl 300 秒後失效；上傳時的 Content-Type、檔案大小要跟這裡送出的一樣
 */
export function getCoverUploadUrl(file: File) {
  const body = {
    fileName: file.name,
    contentType: file.type,
    fileSize: file.size,
  }

  return request
    .post<ApiSuccess<CoverUploadTicket>>('/admin/uploads/event-cover', body)
    .then((res) => res.data.data)
}

/**
 * 上傳封面圖片，回傳要填進活動 coverUrl 的網址
 * 流程：先拿 uploadUrl → 直接 PUT 檔案到 S3 → 回傳 fileUrl
 * 1. PUT 到 S3 用 fetch，不走 request：S3 預簽名網址不能帶我們的 Authorization header
 * 2. mock 模式沒有 S3，直接用本機預覽網址
 */
export async function uploadCover(file: File) {
  if (USE_MOCK) return URL.createObjectURL(file)

  const { uploadUrl, fileUrl } = await getCoverUploadUrl(file)
  const res = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  })
  if (!res.ok) throw new Error('封面上傳失敗，請稍後再試')

  return fileUrl
}

/**
 * 手動觸發爬取活動（POST /admin/crawl-jobs，後端已完成，僅管理員）
 * 新匯入的活動一律是待審核（PENDING）
 * 失敗代碼：409 CRAWL_JOB_ALREADY_RUNNING（已有爬蟲正在執行）
 *
 * @param maxItems 這次最多抓幾筆（1～50），不給由後端決定（預設 10）
 */
export function triggerCrawl(maxItems?: number) {
  const body = maxItems ? { maxItems } : {}

  return request
    .post<ApiSuccess<CrawlJobResult>>('/admin/crawl-jobs', body, {
      // 後端會等爬蟲跑完（含上傳封面到 S3）才回應，比一般 API 久，逾時時間放寬到 3 分鐘
      timeout: 180_000,
    })
    .then((res) => res.data.data)
}

// ---------- 會員管理 ----------

/**
 * 會員列表（A25）：依建立時間新到舊，keyword 搜尋暱稱或 Email
 * 回傳 { list, meta }：meta 有分頁與各角色人數（roleCounts 不受 role 篩選影響）
 */
export function getUsers(params: { keyword?: string; role?: Role; page?: number; pageSize?: number } = {}) {
  return request
    .get<ApiSuccess<AdminUserRow[], AdminUserListMeta>>('/admin/users', { params })
    .then((res) => ({ list: res.data.data, meta: res.data.meta! }))
}

/**
 * 變更會員角色（A26）
 * 失敗代碼：403 CANNOT_MODIFY_SELF（不能改自己）、409 LAST_ADMIN（至少保留 1 位管理員）、404 NOT_FOUND
 */
export function updateUserRole(id: number, role: Role) {
  return request
    .patch<ApiSuccess<{ id: number; role: Role }>>(`/admin/users/${id}/role`, { role })
    .then((res) => res.data.data)
}

/**
 * 為會員產生臨時密碼（POST /admin/users/{id}/temp-password，後端已完成）
 * 會員下次登入後會被要求設定新密碼；臨時密碼只會出現這一次
 * 失敗代碼：400 NO_PASSWORD_ACCOUNT（Google 會員沒有密碼）、404 NOT_FOUND
 */
export function createTempPassword(id: number) {
  return request
    .post<ApiSuccess<{ userId: number; nickname: string; tempPassword: string }>>(`/admin/users/${id}/temp-password`)
    .then((res) => res.data.data)
}

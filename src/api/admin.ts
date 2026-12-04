// A16–A27 管理後台
import request from './request'
import type {
  AdminEventDetail,
  AdminEventListMeta,
  AdminEventPayload,
  AdminEventQuery,
  AdminEventRow,
  AdminOverview,
  AdminUserListMeta,
  AdminUserRow,
  ApiSuccess,
  CrawlJobResult,
  EventStatus,
  Role,
} from '@/types'

// ---------- 總覽 ----------

/**
 * 後台總覽（A16）：待審 / 已發布 / 會員數統計與最近爬取紀錄
 */
export function getOverview() {
  return request.get<ApiSuccess<AdminOverview>>('/admin/overview').then((res) => res.data.data)
}

// ---------- 活動管理 ----------

/**
 * 後台活動列表（A17）
 * 回傳 { list, meta }：meta 有分頁與各狀態筆數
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
 * 新增活動（A19）：手動新增的活動會直接發布
 */
export function createEvent(body: AdminEventPayload) {
  return request.post<ApiSuccess<AdminEventDetail>>('/admin/events', body).then((res) => res.data.data)
}

/**
 * 編輯活動（A20）
 */
export function updateEvent(id: number | string, body: AdminEventPayload) {
  return request.put<ApiSuccess<AdminEventDetail>>(`/admin/events/${id}`, body).then((res) => res.data.data)
}

/**
 * 變更活動狀態（A21）：發布、棄用、下架
 * 不能改回 PENDING，所以型別把它排除
 */
export function updateEventStatus(id: number | string, status: Exclude<EventStatus, 'PENDING'>) {
  return request.patch(`/admin/events/${id}/status`, { status }).then((res) => res.data.data)
}

/**
 * 刪除活動（A22）
 */
export function deleteEvent(id: number | string) {
  return request.delete(`/admin/events/${id}`)
}

/**
 * 取得封面圖片上傳網址（A23）
 * 流程：先拿 uploadUrl → 前端直接 PUT 檔案到 uploadUrl → 把 fileUrl 存進活動
 */
export function getCoverUploadUrl(file: File) {
  const body = {
    fileName: file.name,
    contentType: file.type,
    fileSize: file.size,
  }

  return request
    .post<ApiSuccess<{ uploadUrl: string; fileUrl: string; expiresIn: number }>>('/admin/uploads/event-cover', body)
    .then((res) => res.data.data)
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
 * 會員列表（A25）
 * 回傳 { list, meta }：meta 有分頁與各角色人數
 */
export function getUsers(params: { keyword?: string; role?: Role; page?: number; pageSize?: number } = {}) {
  return request
    .get<ApiSuccess<AdminUserRow[], AdminUserListMeta>>('/admin/users', { params })
    .then((res) => ({ list: res.data.data, meta: res.data.meta! }))
}

/**
 * 變更會員角色（A26）
 */
export function updateUserRole(id: number, role: Role) {
  return request.patch(`/admin/users/${id}/role`, { role }).then((res) => res.data.data)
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

// A11–A12 前台賽事
import request from './request'
import type { ApiSuccess, EventDetail, EventListMeta, EventListQuery, EventSummary } from '@/types'

/**
 * 活動列表（GET /events，後端已完成）：只有已發布、報名還沒截止的賽事
 * 回傳 { list, meta }：list 是當頁資料，meta 有分頁與各分類筆數（categoryCounts 不受分類篩選影響）
 * 失敗代碼：400 VALIDATION_ERROR（篩選值無效、日期起晚於日期迄）
 */
export function getEvents(query: EventListQuery = {}) {
  // API 規格的多選參數是用逗號串起來的字串，例如 categories=MARATHON,TRAIL
  const params = {
    ...query,
    categories: query.categories?.join(','),
    distance: query.distance?.join(','),
  }

  return request
    .get<ApiSuccess<EventSummary[], EventListMeta>>('/events', { params })
    .then((res) => ({ list: res.data.data, meta: res.data.meta! }))
}

/**
 * 單一活動詳情（GET /events/{id}，後端已完成）
 * 未發布、已刪除或報名已截止都回 404 NOT_FOUND
 */
export function getEvent(id: number | string) {
  return request.get<ApiSuccess<EventDetail>>(`/events/${id}`).then((res) => res.data.data)
}

// A11–A12 前台賽事
import request from './request'
import type { ApiSuccess, EventDetail, EventListMeta, EventListQuery, EventSummary } from '@/types'

/**
 * 活動列表（A11）
 * 回傳 { list, meta }：list 是當頁資料，meta 有分頁與各分類筆數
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
 * 單一活動詳情（A12）
 */
export function getEvent(id: number | string) {
  return request.get<ApiSuccess<EventDetail>>(`/events/${id}`).then((res) => res.data.data)
}

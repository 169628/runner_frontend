// A14 路線推薦（後端即時爬取，不落 DB）
import request from './request'
import type { ApiSuccess, RouteQuery, RouteRecommendation } from '@/types'

/**
 * 依出發地點取得附近的跑步路線
 * query 可以給「縣市 + 行政區」或「經緯度」其中一種
 */
export function getRouteRecommendations(query: RouteQuery) {
  return request
    .get<ApiSuccess<RouteRecommendation>>('/routes/recommendations', { params: query })
    .then((res) => res.data.data)
}

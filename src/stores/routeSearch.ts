import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import type { RouteRecommendation } from '@/types'

const STORAGE_KEY = 'pacer_route_result'

/** 從 sessionStorage 讀回上一次的結果；沒有資料或讀取失敗時回傳 null */
function loadSaved(): RouteRecommendation | null {
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY)
    return saved ? JSON.parse(saved) : null
  } catch {
    // 無痕模式封鎖儲存空間，或存的內容不是合法 JSON
    return null
  }
}

/**
 * 路線推薦的最近一次結果
 * 後端不落 DB、沒有單筆 API，所以路線詳情頁從這裡拿資料；
 * 存在 sessionStorage，重新整理也不會遺失
 */
export const useRouteSearchStore = defineStore('routeSearch', () => {
  const result = ref<RouteRecommendation | null>(loadSaved())

  // 結果有變動就同步寫回 sessionStorage
  watch(result, (value) => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    } catch {
      /* 無法寫入時略過 */
    }
  })

  /** 依路線 id 找出那一條路線，找不到回傳 null */
  function findRoute(id: string) {
    const routes = result.value?.routes ?? []
    return routes.find((r) => r.id === id) ?? null
  }

  return { result, findRoute }
})

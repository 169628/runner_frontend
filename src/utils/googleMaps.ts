import { importLibrary, setOptions } from '@googlemaps/js-api-loader'

// Google Maps 金鑰（.env 的 GOOGLE_MAPS_API_KEY）；沒設定時地圖改用靜態底圖
export const GOOGLE_MAPS_API_KEY = import.meta.env.GOOGLE_MAPS_API_KEY ?? ''

/**
 * 進階標記（AdvancedMarkerElement）一定要有 Map ID
 * DEMO_MAP_ID 是 Google 提供的測試用 ID；正式上線可在 Google Cloud 建立自己的 Map ID 替換
 */
export const GOOGLE_MAP_ID = 'DEMO_MAP_ID'

declare global {
  interface Window {
    /** 金鑰無效、網域未授權時 Google 會呼叫這個函式（不會讓 importLibrary 失敗） */
    gm_authFailure?: () => void
  }
}

let loading: Promise<[google.maps.MapsLibrary, google.maps.MarkerLibrary]> | null = null
// 金鑰驗證失敗後，所有地圖都改用靜態底圖
let authFailed = false
const authFailureListeners = new Set<() => void>()

window.gm_authFailure = () => {
  authFailed = true
  console.error('[Google Maps] 金鑰驗證失敗，請檢查 GOOGLE_MAPS_API_KEY、是否啟用 Maps JavaScript API，以及網域限制')
  authFailureListeners.forEach((fn) => fn())
}

/** 金鑰驗證失敗時通知（回傳取消監聽的函式） */
export function onGoogleMapsAuthFailure(fn: () => void) {
  if (authFailed) fn()
  authFailureListeners.add(fn)
  return () => authFailureListeners.delete(fn)
}

/** 載入 Google Maps 的地圖與標記函式庫，整個網站只會載入一次 */
export function loadGoogleMaps() {
  if (!loading) {
    setOptions({ key: GOOGLE_MAPS_API_KEY, v: 'weekly', language: 'zh-TW', region: 'TW' })
    loading = Promise.all([importLibrary('maps'), importLibrary('marker')])
  }
  return loading
}

import axios, { AxiosError } from 'axios'
// 判斷哪些 API 不需要帶 token
import { isPublicApi } from '@/config/routeTable'
// token 存放在 localStorage
import { getToken, removeToken } from '@/utils/token'
import type { ApiErrorBody } from '@/types'

// 是否使用假資料（.env 的 VITE_USE_MOCK）
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true'

/**
 * API 呼叫失敗時統一丟出的錯誤
 * 後端失敗回應：{ success: false, message, code }
 * 頁面可以用 err instanceof ApiError 判斷，再讀 code / message / fields
 */
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    // 欄位驗證錯誤：{ 欄位名稱: 錯誤訊息 }（後端目前沒有回傳，預設空物件）
    public fields: Record<string, string> = {},
  ) {
    super(message)
  }
}

const request = axios.create({
  // mock 模式不需要 baseURL，請求會直接交給 mockAdapter
  baseURL: USE_MOCK ? '' : import.meta.env.VITE_API_BASE_URL,
  timeout: 35_000,
})

if (USE_MOCK) {
  // 動態載入，正式 build（VITE_USE_MOCK=false）時不會把假資料打包進去
  const { mockAdapter } = await import('@/mock/adapter')
  request.defaults.adapter = mockAdapter
}

// 除了 ROUTE_TABLE 列出的公開 API（註冊、登入），其餘請求都帶上 Bearer token
request.interceptors.request.use((config) => {
  const token = getToken()
  const needToken = !isPublicApi(config.url)

  if (token && needToken) config.headers.Authorization = 'Bearer ' + token
  return config
})

// 回 401 時不自動登出的 API
// 1. Google 綁定：401 也可能只是 Google 授權失敗
// 2. 登出：token 本來就可能已失效，由 store.logout 自己清除與導頁
const SKIP_AUTO_LOGOUT = ['/auth/google/bind', '/auth/logout']

// 登入失效（401）時要做的事，由 router 註冊進來（清除使用者、導回登入頁）
// 放在這裡用變數接，是為了避免 request.ts 直接 import router 造成循環引用
let onUnauthorized: (() => void) | null = null

export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler
}

/**
 * 後端沒有回傳 message 時（例如 500 只有狀態碼、逾時、斷網）顯示的文字
 * @param axiosCode axios 自己的錯誤代碼，逾時是 ECONNABORTED
 */
function defaultMessage(status: number, axiosCode?: string) {
  if (axiosCode === 'ECONNABORTED') return '連線逾時，請稍後再試'
  if (status >= 500) return '伺服器發生錯誤，請稍後再試'
  return '連線失敗，請稍後再試'
}

request.interceptors.response.use(
  // 成功：原樣回傳
  (response) => response,

  // 失敗：統一轉成 ApiError
  (error: AxiosError<ApiErrorBody>) => {
    // 沒有 response 代表連線失敗（斷網、逾時），status 記為 0
    const status = error.response?.status ?? 0
    // 後端的 message、code 直接放在回應的最外層
    const body = error.response?.data

    // 登入、註冊打錯密碼也會回 401，那不算「登入失效」，所以要排除公開 API
    // Google 綁定的 401 也可能只是 Google 授權失敗，交給呼叫端（AuthCallback.vue）再用 GET /me 確認
    const url = error.config?.url?.split('?')[0]
    const isTokenExpired = status === 401 && !isPublicApi(url) && !SKIP_AUTO_LOGOUT.includes(url ?? '')
    if (isTokenExpired) {
      removeToken()
      onUnauthorized?.()
    }

    // 正常情況後端都會給 code、message；沒有的話依狀況給預設值
    const code = body?.code ?? (status ? 'HTTP_' + status : 'NETWORK_ERROR')
    const message = body?.message ?? defaultMessage(status, error.code)

    return Promise.reject(new ApiError(status, code, message, body?.fields))
  },
)

export default request

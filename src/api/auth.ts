// A02–A06 認證
import request, { USE_MOCK } from './request'
import type { ApiSuccess, LoginResult, SignupResult, User } from '@/types'

/**
 * 註冊（POST /auth/register，後端已完成）
 * 只回傳 { id, email, nickname }，不發 token；使用者要再登入一次
 * 失敗代碼：
 * 1. 400 VALIDATION_ERROR：缺少必填欄位或格式錯誤
 * 2. 400 GOOGLE_ACCOUNT：Gmail 帳號不能用帳密註冊，要用 Google 登入
 * 3. 400 INVALID_PASSWORD：密碼需 8～72 字，且包含英文與數字
 * 4. 409 EMAIL_EXISTS：Email 已被註冊
 */
export function signup(body: { nickname: string; email: string; password: string }) {
  return request.post<ApiSuccess<SignupResult>>('/auth/register', body).then((res) => res.data.data)
}

/**
 * 登入（POST /auth/login，後端已完成）：回傳 { message, token, user }
 * 失敗代碼：
 * 1. 401 INVALID_CREDENTIALS：帳號或密碼錯誤
 * 2. 401 GOOGLE_ACCOUNT：這是 Google 帳號，要用 Google 登入
 */
export function login(body: { email: string; password: string }) {
  return request.post<ApiSuccess<LoginResult>>('/auth/login', body).then((res) => res.data.data)
}

/**
 * 登出（A04，後端尚未完成）
 */
export function logout() {
  return request.post('/auth/logout')
}

/**
 * Google 登入 / 綁定（A05，後端尚未完成，callback 要怎麼交付 token 與使用者資料待確認）
 * 1. 真實環境：整頁導向後端，後端完成 OAuth 後導回 /auth/callback，由 AuthCallback.vue 處理
 * 2. mock 模式：沒有後端可以導，改呼叫假 API，直接拿到 token 與使用者資料
 *
 * @returns mock 模式回傳 { redirect, token, user }；真實環境頁面會直接離開，回傳 null
 */
export async function startGoogleAuth(intent: 'LOGIN' | 'BIND', redirect?: string) {
  if (USE_MOCK) {
    const res = await request.post<ApiSuccess<{ redirect: string; token: string; user: User }>>('/auth/google/mock', {
      intent,
    })
    return res.data.data
  }

  // 有指定完成後要回到哪一頁才帶 redirect 參數
  const params: Record<string, string> = { intent }
  if (redirect) params.redirect = redirect

  const query = new URLSearchParams(params)
  window.location.href = `${import.meta.env.VITE_API_BASE_URL}/auth/google?${query}`
  return null
}

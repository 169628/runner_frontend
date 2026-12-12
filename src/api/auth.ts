// A02–A06 認證
import request from './request'
import type { ApiSuccess, GoogleAuthCodeBody, GoogleAuthUser, GoogleLoginResult, LoginResult, User } from '@/types'

/**
 * 註冊（POST /auth/register，後端已完成）
 * 回傳完整的 User，但不發 token；使用者要再登入一次
 * 失敗代碼：
 * 1. 400 VALIDATION_ERROR：缺少必填欄位、格式錯誤，或暱稱不是 2～20 字
 * 2. 400 GOOGLE_ACCOUNT：Gmail 帳號不能用帳密註冊，要用 Google 登入
 * 3. 400 INVALID_PASSWORD：密碼需 8～72 字，且包含英文與數字
 * 4. 409 EMAIL_EXISTS：Email 已被註冊
 */
export function signup(body: { nickname: string; email: string; password: string }) {
  return request.post<ApiSuccess<User>>('/auth/register', body).then((res) => res.data.data)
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
 * 登出（POST /auth/logout，後端已完成）
 * 後端會讓這個會員所有已發出的 token 立即失效（其他裝置也會被登出）；前端另外清掉自己存的 token
 */
export function logout() {
  return request.post('/auth/logout')
}

/**
 * Google 登入 / 註冊（POST /auth/google）
 * 用 Google 導回來的 authorization code 換取我們的 token；第一次用 Google 登入會自動建立帳號
 * 回傳的 user 只有 nickname、email、role、hasOauth，完整的使用者資料要再打 GET /me
 * 失敗：400 缺少 code / redirectUri、401 Google 授權失敗或 Email 未驗證、
 *      409 這個 Email 已用帳密註冊（要先用帳密登入再綁定）、503 後端沒有設定 Google OAuth
 */
export function googleLogin(body: GoogleAuthCodeBody) {
  return request.post<ApiSuccess<GoogleLoginResult>>('/auth/google', body).then((res) => res.data.data)
}

/**
 * 綁定 Google（POST /auth/google/bind，需登入）：不會改變原本的密碼登入方式，也不會發新的 token
 * 回傳的 user 同樣不完整，要再打 GET /me
 * 失敗：400 缺少 code / redirectUri、401 token 無效或 Google 授權失敗、409 這個 Google 帳號已綁定其他會員
 */
export function bindGoogle(body: GoogleAuthCodeBody) {
  return request.post<ApiSuccess<{ user: GoogleAuthUser }>>('/auth/google/bind', body).then((res) => res.data.data)
}

import { USE_MOCK } from '@/api/request'

/**
 * Google OAuth（Authorization Code flow）
 * 1. 前端把使用者導去 Google 同意畫面，Google 再導回 /auth/callback?code=...&state=...
 * 2. AuthCallback.vue 把 code 與 redirectUri 交給後端（POST /auth/google 或 /auth/google/bind）
 * 後端用同一個 redirectUri 跟 Google 換 token，所以兩邊的 redirectUri 必須一模一樣，
 * 也要加進 Google Cloud Console 的「已授權的重新導向 URI」
 */

/** OAuth Client ID（.env 的 GOOGLE_CLIENT_ID），要跟後端用的是同一組 */
export const GOOGLE_CLIENT_ID = import.meta.env.GOOGLE_CLIENT_ID ?? ''

/**
 * 要求的權限（登入與綁定都會用到）
 * 1. openid、email、profile：登入 / 綁定必要
 * 2. fitness.*：健康分析（GET /me/health-analysis）要讀 Google Fitness 的活動、位置、心率，少了會回 403 GOOGLE_SCOPE_REQUIRED
 */
const GOOGLE_SCOPES = [
  'openid',
  'email',
  'profile',
  'https://www.googleapis.com/auth/fitness.activity.read',
  'https://www.googleapis.com/auth/fitness.location.read',
  'https://www.googleapis.com/auth/fitness.heart_rate.read',
]

/** Google 導回前端的網址 */
export const GOOGLE_REDIRECT_URI = `${window.location.origin}/auth/callback`

/** 前端沒設定 Google OAuth Client ID，無法導去 Google */
export class GoogleOAuthConfigError extends Error {
  constructor() {
    super('尚未設定 Google 登入（.env 缺少 GOOGLE_CLIENT_ID），請聯絡網站管理員')
  }
}

const STORAGE_KEY = 'pacer_google_oauth'

export type GoogleAuthIntent = 'LOGIN' | 'BIND'

/** 導去 Google 前記下的資料，回來時用來驗證與決定下一步 */
export interface GoogleAuthPending {
  /** 隨機字串，回來時要相同才是自己發出的請求（防 CSRF） */
  state: string
  intent: GoogleAuthIntent
  /** 完成後要回到的站內頁面 */
  redirect?: string
}

function randomState() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * 開始 Google 登入 / 綁定
 * 1. 真實環境：整頁導去 Google，回傳 null
 * 2. mock 模式：沒有真的 Google 可以導，直接回傳 callback 的站內路徑，由呼叫端用 router 前往
 */
export function startGoogleAuth(intent: GoogleAuthIntent, redirect?: string): string | null {
  const pending: GoogleAuthPending = { state: randomState(), intent, redirect }
  // 用 sessionStorage：只在這個分頁有效，關掉分頁就清掉
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(pending))

  if (USE_MOCK) {
    return `/auth/callback?${new URLSearchParams({ code: 'mock-code', state: pending.state })}`
  }

  if (!GOOGLE_CLIENT_ID) throw new GoogleOAuthConfigError()

  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: GOOGLE_REDIRECT_URI,
    response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '),
    state: pending.state,
    // 讓後端拿得到 refresh token，之後才能在背景讀取健康資料
    access_type: 'offline',
    prompt: 'consent',
  })
  window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params}`)
  return null
}

/**
 * 取出並清掉導去 Google 前記下的資料（只能用一次）
 * state 對不上（或根本沒有）就回傳 null
 */
export function takeGoogleAuthPending(state: unknown): GoogleAuthPending | null {
  const raw = sessionStorage.getItem(STORAGE_KEY)
  sessionStorage.removeItem(STORAGE_KEY)
  if (!raw || typeof state !== 'string') return null

  try {
    const pending = JSON.parse(raw) as GoogleAuthPending
    return pending.state === state ? pending : null
  } catch {
    return null
  }
}

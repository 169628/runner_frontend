import type { User } from '@/types'

/**
 * 讀寫 localStorage 中的登入者資料
 * 重新整理頁面時會用 GET /me 查回最新資料，這份只在後端連不上時暫時沿用；跟 token 一起存、一起清除
 */
export const USER_KEY = 'pacer_user'

export function getStoredUser(): User | null {
  try {
    const saved = localStorage.getItem(USER_KEY)
    if (!saved) return null

    const user = JSON.parse(saved) as User
    // 簡單確認是不是使用者資料，避免讀到壞掉或舊格式的內容
    const isUser = !!user && typeof user.email === 'string' && typeof user.role === 'string'
    // 舊版存的資料沒有 google 欄位，當作沒有
    const hasGoogle = isUser && typeof user.google === 'object' && user.google !== null
    if (!hasGoogle) return null
    return user
  } catch {
    // 無痕模式封鎖儲存空間，或存的內容不是合法 JSON
    return null
  }
}

export function setStoredUser(user: User): void {
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user))
  } catch {
    /* 無法寫入時略過 */
  }
}

export function removeStoredUser(): void {
  try {
    localStorage.removeItem(USER_KEY)
  } catch {
    /* 無法刪除時略過 */
  }
}

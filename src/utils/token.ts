// 讀寫 localStorage 中的 token（登入成功後由後端發給）
export const TOKEN_KEY = 'pacer_token'

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    // 無痕模式或瀏覽器封鎖儲存空間時，localStorage 可能會拋錯
    return null
  }
}

export function setToken(token: string): void {
  try {
    localStorage.setItem(TOKEN_KEY, token)
  } catch {
    /* 無法寫入時略過 */
  }
}

export function removeToken(): void {
  try {
    localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* 無法刪除時略過 */
  }
}

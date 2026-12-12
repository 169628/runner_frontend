import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import * as api from '@/api'
// token 與使用者資料都存放在 localStorage
import { getToken, removeToken, setToken } from '@/utils/token'
import { getStoredUser, removeStoredUser, setStoredUser } from '@/utils/userStorage'
import type { User } from '@/types'

/**
 * 目前登入者的狀態
 * 重新整理頁面後，由 router 守衛呼叫 ensureChecked()，用 token 打 GET /me 查回使用者；
 * localStorage 也存一份使用者資料，只在後端連不上時暫時沿用
 */
export const useUserStore = defineStore('currentUser', () => {
  // ---------- state ----------

  const user = ref<User | null>(null)
  /** 已確認過登入狀態（只需要確認一次） */
  const checked = ref(false)
  /** 臨時密碼登入時暫存，強制修改密碼頁要當作 currentPassword 送出；只放記憶體 */
  const tempPassword = ref<string | null>(null)

  // ---------- getters ----------

  const isLoggedIn = computed(() => !!user.value)
  const name = computed(() => user.value?.nickname ?? '')
  const role = computed(() => user.value?.role ?? null)
  /** 頭像上顯示的字：取暱稱最後一個字，例如「陳小跑」→「跑」 */
  const initial = computed(() => user.value?.nickname.slice(-1) ?? '')
  /** 已連結 Google 帳號 */
  const googleLinked = computed(() => !!user.value?.google?.linked)
  /** 用 Google 註冊的帳號沒有密碼，不能修改密碼 */
  const hasPassword = computed(() => user.value?.authProvider !== 'GOOGLE')

  // user 有任何變動（例如改暱稱、改完密碼、綁定 Google）就同步寫回 localStorage，
  // deep: true 才能偵測到 user.value.nickname 這種物件內部的修改
  watch(
    user,
    (value) => {
      if (value) {
        setStoredUser(value)
      } else {
        removeStoredUser()
      }
    },
    { deep: true },
  )

  // ---------- actions ----------

  /** 寫入登入狀態：有 token 就存進 localStorage（user 由上面的 watch 自動存） */
  function setSession(next: User, token?: string) {
    if (token) setToken(token)
    user.value = next
    checked.value = true
  }

  /** 用 token 向後端查回目前登入者 */
  async function restore() {
    const token = getToken()
    if (!token) {
      clear()
      return null
    }

    try {
      user.value = await api.getMe()
    } catch (err) {
      if (err instanceof api.ApiError && err.status === 401) {
        // token 失效或帳號已被刪除：當作沒登入
        clear()
      } else {
        // 後端連不上（斷網、500）：先沿用上次存的使用者資料，不要把人登出
        user.value = getStoredUser()
      }
    }
    return user.value
  }

  // 同一時間可能有多個地方呼叫 ensureChecked()，共用同一個請求
  let checking: Promise<User | null> | null = null

  /** 進路由前確認登入狀態（整個頁面生命週期只查一次） */
  async function ensureChecked() {
    if (checked.value) return user.value
    if (!checking) {
      checking = restore().finally(() => {
        checked.value = true
      })
    }
    return checking
  }

  async function login(email: string, password: string) {
    const { user: next, token } = await api.login({ email, password })

    // 臨時密碼登入：把這組密碼暫存起來，強制修改密碼頁就不用再請使用者輸入一次
    if (next.mustChangePassword) {
      tempPassword.value = password
    } else {
      tempPassword.value = null
    }

    setSession(next, token)
    return next
  }

  /**
   * Google 登入：後端回傳的 user 欄位不完整（沒有 id、google 綁定狀態等），
   * 所以先存 token，再用 GET /me 取得完整的使用者資料
   */
  async function loginWithGoogle(code: string, redirectUri: string) {
    const { token } = await api.googleLogin({ code, redirectUri })
    setToken(token)
    tempPassword.value = null
    setSession(await api.getMe())
    return user.value!
  }

  /** 綁定 Google：後端不發新 token，回傳的 user 也不完整，綁定後重新打 GET /me 更新綁定狀態 */
  async function bindGoogle(code: string, redirectUri: string) {
    await api.bindGoogle({ code, redirectUri })
    user.value = await api.getMe()
    return user.value
  }

  /** 註冊：後端回傳 User 但不發 token，使用者需以新帳號登入 */
  async function signup(nickname: string, email: string, password: string) {
    return api.signup({ nickname, email, password })
  }

  /**
   * 修改密碼：後端會讓舊 token 全部失效，所以要換上回傳的新 token，
   * 否則下一個請求就會收到 401 TOKEN_REVOKED 而被登出
   */
  async function changePassword(currentPassword: string, newPassword: string) {
    const result = await api.changePassword({ currentPassword, newPassword })

    setToken(result.token)
    tempPassword.value = null
    if (user.value) user.value.mustChangePassword = result.mustChangePassword
    return result
  }

  /** 只清前端的登入狀態，用於登出、token 失效或帳號已刪除 */
  function clear() {
    removeToken()
    removeStoredUser()
    user.value = null
    tempPassword.value = null
  }

  /**
   * 登出：先請後端讓 token 失效，再清掉前端的登入狀態
   * 後端失敗（token 已失效、連不上）也照樣清除，不能讓使用者登出不了
   */
  async function logout() {
    try {
      await api.logout()
    } catch {
      /* 忽略：前端一樣會清除登入狀態 */
    } finally {
      clear()
    }
  }

  return {
    user,
    checked,
    tempPassword,
    isLoggedIn,
    name,
    role,
    initial,
    googleLinked,
    hasPassword,
    setSession,
    ensureChecked,
    login,
    loginWithGoogle,
    bindGoogle,
    signup,
    changePassword,
    logout,
    clear,
  }
})

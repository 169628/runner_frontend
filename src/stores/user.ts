import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import * as api from '@/api'
// token 與使用者資料都存放在 localStorage
import { getToken, removeToken, setToken } from '@/utils/token'
import { getStoredUser, removeStoredUser, setStoredUser } from '@/utils/userStorage'
import type { User } from '@/types'

/**
 * 目前登入者的狀態
 * 後端沒有 GET /me，所以登入時把後端回傳的 user 存進 localStorage；
 * 重新整理頁面後，由 router 守衛呼叫 ensureChecked() 從 localStorage 讀回來
 */
export const useUserStore = defineStore('currentUser', () => {
  // ---------- state ----------

  const user = ref<User | null>(null)
  /** 已從 localStorage 讀回登入狀態（只需要讀一次） */
  const checked = ref(false)
  /** 臨時密碼登入時暫存，強制修改密碼頁要當作 currentPassword 送出；只放記憶體 */
  const tempPassword = ref<string | null>(null)

  // ---------- getters ----------

  const isLoggedIn = computed(() => !!user.value)
  const name = computed(() => user.value?.nickname ?? '')
  const role = computed(() => user.value?.role ?? null)
  /** 頭像上顯示的字：取暱稱最後一個字，例如「陳小跑」→「跑」 */
  const initial = computed(() => user.value?.nickname.slice(-1) ?? '')
  /** 已連結 Google 帳號（後端的 hasOauth） */
  const googleLinked = computed(() => !!user.value?.hasOauth)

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

  /** 進路由前確認登入狀態：從 localStorage 讀回 token 與使用者資料 */
  async function ensureChecked() {
    // 已經讀過就直接回傳
    if (checked.value) return user.value
    checked.value = true

    const token = getToken()
    const storedUser = getStoredUser()

    // token 和使用者資料要同時存在才算登入；只剩其中一個（例如舊版只存了 token）就當作沒登入
    if (token && storedUser) {
      user.value = storedUser
    } else {
      clear()
    }
    return user.value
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

  /** 註冊：後端只回傳 { id, email, nickname }，不發 token，使用者需以新帳號登入 */
  async function signup(nickname: string, email: string, password: string) {
    return api.signup({ nickname, email, password })
  }

  /** 只清前端的登入狀態（不打 API），用於登出、token 失效或帳號已刪除 */
  function clear() {
    removeToken()
    removeStoredUser()
    user.value = null
    tempPassword.value = null
  }

  async function logout() {
    try {
      await api.logout()
    } catch {
      // 登出 API 失敗（或後端還沒做）也不影響：token 存在前端，清掉就等於登出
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
    setSession,
    ensureChecked,
    login,
    signup,
    logout,
    clear,
  }
})

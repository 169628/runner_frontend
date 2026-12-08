<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
// icon
import { LoaderCircle, TriangleAlert } from 'lucide-vue-next'
import LayoutHeader from '@/layouts/LayoutHeader.vue'
import { ApiError, getMe } from '@/api'
import { homeOf } from '@/router'
import { useUserStore } from '@/stores/user'
import { GOOGLE_REDIRECT_URI, takeGoogleAuthPending, type GoogleAuthIntent } from '@/utils/googleOAuth'
// 自製提示框
import { swalHandler } from '@/utils/swalHandler'

/**
 * Google 同意畫面結束後導回這頁：
 * 1. 成功：/auth/callback?code=...&state=...
 * 2. 使用者取消：/auth/callback?error=access_denied&state=...
 * 檢查 state 後，把 code 交給後端：登入打 POST /auth/google，綁定打 POST /auth/google/bind
 */

/** 後端錯誤代碼文件沒寫，先依 HTTP 狀態碼對應提示文字 */
const LOGIN_ERROR: Record<number, string> = {
  401: 'Google 授權失敗，或這個 Google 帳號的 Email 尚未驗證。',
  409: '這個 Google 帳號的 Email 已經用帳號密碼註冊過，請改用 Email 登入後，到個人基本資料綁定 Google。',
  503: '目前暫時無法使用 Google 登入，請改用 Email 登入。',
}
const BIND_ERROR: Record<number, string> = {
  401: 'Google 授權失敗，請再試一次。',
  409: '這個 Google 帳號已被其他會員綁定。',
}

const route = useRoute()
const router = useRouter()
const store = useUserStore()
const error = ref('')
const intent = ref<GoogleAuthIntent>('LOGIN')

const title = computed(() => (intent.value === 'BIND' ? '無法綁定 Google 帳號' : '無法完成 Google 登入'))
const loadingText = computed(() => (intent.value === 'BIND' ? '正在綁定 Google 帳號…' : '正在完成 Google 登入…'))

/** 只接受站內路徑（/ 開頭），避免被帶去外部網站 */
function safeRedirect(redirect?: string) {
  if (redirect && redirect.startsWith('/') && !redirect.startsWith('//')) return redirect
  return null
}

async function login(code: string, redirect?: string) {
  try {
    const user = await store.loginWithGoogle(code, GOOGLE_REDIRECT_URI)
    // 用 replace：code 不會留在瀏覽器的上一頁紀錄裡
    await router.replace(safeRedirect(redirect) ?? homeOf(user.role))
  } catch (err) {
    store.clear()
    error.value = (err instanceof ApiError && LOGIN_ERROR[err.status]) || 'Google 登入失敗，請稍後再試。'
  }
}

async function bind(code: string, redirect?: string) {
  try {
    await store.bindGoogle(code, GOOGLE_REDIRECT_URI)
    await router.replace(safeRedirect(redirect) ?? '/profile')
    swalHandler.success('已綁定 Google 帳號')
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      // 401 可能是登入失效，也可能是 Google 授權失敗；打 GET /me 確認，登入失效時 request.ts 會自動導回登入頁
      try {
        await getMe()
      } catch {
        return
      }
    }
    error.value = (err instanceof ApiError && BIND_ERROR[err.status]) || 'Google 綁定失敗，請稍後再試。'
  }
}

onMounted(() => {
  const { code, state, error: googleError } = route.query
  const pending = takeGoogleAuthPending(state)
  if (pending) intent.value = pending.intent

  if (googleError === 'access_denied') {
    error.value = '你已取消 Google 授權。'
    return
  }
  // state 對不上（不是本站發出的請求，或重新整理了這頁）
  if (!pending || typeof code !== 'string' || !code) {
    error.value = '驗證資料已失效，請重新操作一次。'
    return
  }

  if (pending.intent === 'BIND') {
    // 綁定一定要先登入（例如在 Google 頁停留太久，token 已失效）
    if (!store.isLoggedIn) {
      error.value = '登入狀態已失效，請重新登入後再綁定。'
      return
    }
    bind(code, pending.redirect)
  } else {
    login(code, pending.redirect)
  }
})
</script>

<template>
  <div class="min-h-screen bg-bg">
    <LayoutHeader />
    <main class="mx-auto flex max-w-[480px] flex-col items-center px-5 py-32 text-center">
      <template v-if="error">
        <div class="flex size-12 items-center justify-center rounded-xl bg-heart-soft text-danger">
          <TriangleAlert class="size-[22px]" />
        </div>
        <h1 class="mt-5 font-heading text-2xl font-bold">{{ title }}</h1>
        <p class="mt-3 text-sm leading-relaxed text-text-lo">{{ error }}</p>
        <RouterLink :to="store.isLoggedIn ? '/profile' : '/login'" class="btn btn-primary mt-8 h-[46px] px-7">
          {{ store.isLoggedIn ? '回到個人基本資料' : '返回登入' }}
        </RouterLink>
      </template>
      <template v-else>
        <LoaderCircle class="size-8 animate-spin text-accent" />
        <p class="mt-4 text-sm text-text-lo">{{ loadingText }}</p>
      </template>
    </main>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
// icon
import { LoaderCircle, TriangleAlert } from 'lucide-vue-next'
import LayoutHeader from '@/layouts/LayoutHeader.vue'
import { useUserStore } from '@/stores/user'
// token 存放在 localStorage
import { setToken } from '@/utils/token'

/**
 * Google OAuth 完成後，後端（A06）會導回這頁並以 query 告知結果（後端尚未完成，格式待確認）：
 * 1. 成功：/auth/callback?status=success&token=xxx&redirect=/events
 * 2. 失敗：/auth/callback?status=error&code=GOOGLE_CANCELLED
 *
 * 注意：後端沒有 GET /me，前端無法用 token 查出使用者是誰
 * 1. 綁定 Google（已經登入）：沿用 store 裡的使用者資料，把 hasOauth 改成 true
 * 2. 用 Google 登入（還沒登入）：需要後端在 callback 一併提供使用者資料，目前先顯示錯誤
 */
const ERROR_MESSAGE: Record<string, string> = {
  EMAIL_REGISTERED_WITH_PASSWORD: '這個 Google 帳號的 Email 已經用帳號密碼註冊過，請改用 Email 登入後，到個人基本資料綁定 Google。',
  GOOGLE_ACCOUNT_IN_USE: '這個 Google 帳號已被其他會員綁定。',
  GOOGLE_CANCELLED: '你已取消 Google 授權。',
}

const route = useRoute()
const router = useRouter()
const store = useUserStore()
const error = ref('')

onMounted(() => {
  const { status, code, token, redirect } = route.query

  if (status !== 'success') {
    error.value = ERROR_MESSAGE[String(code)] ?? 'Google 登入失敗，請稍後再試。'
    return
  }

  // 用 Google 登入：拿不到使用者資料，無法完成登入
  if (!store.user) {
    error.value = '目前尚未開放使用 Google 帳號登入，請改用 Email 登入。'
    return
  }

  // 綁定 Google：後端有發新的 token 就換上，並更新綁定狀態（store 會自動存回 localStorage）
  if (typeof token === 'string' && token) {
    setToken(token)
  }
  store.user.hasOauth = true

  // 只接受站內路徑（/ 開頭），避免被帶去外部網站
  const isSafeRedirect = typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//')
  const target = isSafeRedirect ? redirect : '/events'

  // 用 replace：token 不會留在瀏覽器的上一頁紀錄裡
  router.replace(target)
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
        <h1 class="mt-5 font-heading text-2xl font-bold">無法完成 Google 登入</h1>
        <p class="mt-3 text-sm leading-relaxed text-text-lo">{{ error }}</p>
        <RouterLink :to="store.isLoggedIn ? '/profile' : '/login'" class="btn btn-primary mt-8 h-[46px] px-7">
          {{ store.isLoggedIn ? '回到個人基本資料' : '返回登入' }}
        </RouterLink>
      </template>
      <template v-else>
        <LoaderCircle class="size-8 animate-spin text-accent" />
        <p class="mt-4 text-sm text-text-lo">正在完成 Google 登入…</p>
      </template>
    </main>
  </div>
</template>

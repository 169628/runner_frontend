import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { startGoogleAuth } from '@/api'
import { useUserStore } from '@/stores/user'
// 自製提示框
import { swalHandler } from '@/utils/swalHandler'

/**
 * 登入 / 註冊頁共用的「使用 Google 帳號」流程
 * 真實環境會整頁導去 Google，回來後由 AuthCallback.vue 處理
 */
export function useGoogleLogin() {
  const router = useRouter()
  const store = useUserStore()
  const loading = ref(false)

  async function start() {
    loading.value = true
    try {
      const result = await startGoogleAuth('LOGIN')

      // 真實環境：瀏覽器已經整頁導去 Google，result 會是 null，這裡不用做事
      // mock 模式：直接拿到 token 與使用者資料，存起來後進入網站
      if (result) {
        store.setSession(result.user, result.token)
        await router.push(result.redirect)
      }
    } catch {
      swalHandler.error('Google 登入失敗，請稍後再試')
    } finally {
      loading.value = false
    }
  }

  return { loading, start }
}

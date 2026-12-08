import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { GoogleOAuthConfigError, startGoogleAuth } from '@/utils/googleOAuth'
// 自製提示框
import { swalHandler } from '@/utils/swalHandler'

/**
 * 登入 / 註冊頁共用的「使用 Google 帳號」流程
 * 導去 Google 同意畫面，回來後由 AuthCallback.vue 處理
 */
export function useGoogleLogin() {
  const router = useRouter()
  const loading = ref(false)

  async function start() {
    loading.value = true
    try {
      // 真實環境：瀏覽器整頁導去 Google，回傳 null；mock 模式：回傳 callback 路徑，直接前往
      const callback = startGoogleAuth('LOGIN')
      if (callback) await router.push(callback)
    } catch (err) {
      console.error('[Google 登入]', err)
      swalHandler.error(err instanceof GoogleOAuthConfigError ? err.message : 'Google 登入失敗，請稍後再試')
      loading.value = false
    }
  }

  return { loading, start }
}

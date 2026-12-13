<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
// icon
import { ArrowRight, CircleAlert, LoaderCircle, Mail, User } from 'lucide-vue-next'
import AuthShell from '@/components/AuthShell.vue'
import AuthTabs from '@/components/AuthTabs.vue'
// 自製 google 按鈕元件與 password 輸入元件
import GoogleButton from '@/components/GoogleButton.vue'
import PasswordInput from '@/components/PasswordInput.vue'
import { ApiError } from '@/api'
import { useUserStore } from '@/stores/user'
// 自製格式審查
import { isGmail, isValidEmail, isValidPassword, PASSWORD_RULE_HINT } from '@/utils/validators'
// 自製提示框
import { swalHandler } from '@/utils/swalHandler'
import { useGoogleLogin } from './useGoogleLogin'

const store = useUserStore()
const router = useRouter()
const google = useGoogleLogin()

const form = reactive({ nickname: '', email: '', password: '', confirmPassword: '' })
const errors = ref<Record<string, string>>({})
const loading = ref(false)

function validate() {
  // 以 next 為暫時接收驗証錯誤的訊息，因為每次進來 next 都是新的 errors 就不會接收到上一輪的錯誤
  const next: Record<string, string> = {}
  const nickname = form.nickname.trim()
  if (nickname.length < 2 || nickname.length > 20) next.nickname = '暱稱需為 2～20 字'
  if (!isValidEmail(form.email)) {
    next.email = '請輸入有效的 Email'
  } else if (isGmail(form.email)) {
    // 跟後端的 GOOGLE_ACCOUNT 規則一致，先在前端擋下來
    next.email = '此為 Gmail 帳號，請使用 Google 登入'
  }
  if (!isValidPassword(form.password)) next.password = PASSWORD_RULE_HINT
  if (form.confirmPassword !== form.password) next.confirmPassword = '兩次輸入的密碼不一致'
  errors.value = next
  return Object.keys(next).length === 0 // 都沒有錯誤會回傳 true
}

async function onSubmit() {
  if (!validate()) return
  loading.value = true
  try {
    const email = form.email.trim()
    await store.signup(form.nickname.trim(), email, form.password)

    // 註冊不會自動登入：帶著 Email 去登入頁，使用者只要再輸入密碼
    swalHandler.success('註冊成功，請登入')
    await router.replace({ name: 'login', query: { email } })
  } catch (err) {
    if (err instanceof ApiError) {
      // 依後端的錯誤代碼，把訊息顯示在對應的欄位下方；其他錯誤顯示在表單最下方
      if (err.code === 'EMAIL_EXISTS' || err.code === 'GOOGLE_ACCOUNT') {
        errors.value = { email: err.message }
      } else if (err.code === 'INVALID_PASSWORD') {
        errors.value = { password: err.message }
      } else {
        errors.value = { ...err.fields, form: err.message }
      }
    }
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <AuthShell>
    <h1 class="font-heading text-[28px] font-bold text-ink lg:text-[34px]">建立 Pacer 帳號</h1>
    <p class="mt-3 text-sm leading-relaxed text-text-lo">註冊後即為一般會員，可探索活動與取得路線推薦。</p>

    <div class="mt-8"><AuthTabs active="signup" /></div>

    <form class="mt-8 flex flex-col gap-5" novalidate @submit.prevent="onSubmit">
      <div>
        <label class="field-label">暱稱</label>
        <label class="input-box" :class="{ 'is-error': errors.nickname }">
          <User class="size-[18px] shrink-0 text-ink-2" />
          <input v-model="form.nickname" placeholder="你的跑者名稱" autocomplete="nickname" />
        </label>
        <p v-if="errors.nickname" class="field-error"><CircleAlert class="size-3.5" />{{ errors.nickname }}</p>
      </div>
      <div>
        <label class="field-label">Email</label>
        <label class="input-box" :class="{ 'is-error': errors.email }">
          <Mail class="size-[18px] shrink-0 text-ink-2" />
          <input v-model="form.email" type="email" placeholder="runner@pacer.tw" autocomplete="email" />
        </label>
        <p v-if="errors.email" class="field-error"><CircleAlert class="size-3.5" />{{ errors.email }}</p>
      </div>
      <div>
        <label class="field-label">密碼</label>
        <PasswordInput v-model="form.password" autocomplete="new-password" :error="!!errors.password" />
        <p :class="errors.password ? 'field-error' : 'field-hint'">
          <CircleAlert v-if="errors.password" class="size-3.5" />{{ PASSWORD_RULE_HINT }}
        </p>
      </div>
      <div>
        <label class="field-label">確認密碼</label>
        <PasswordInput v-model="form.confirmPassword" autocomplete="new-password" :error="!!errors.confirmPassword" />
        <p v-if="errors.confirmPassword" class="field-error"><CircleAlert class="size-3.5" />{{ errors.confirmPassword }}</p>
      </div>

      <p v-if="errors.form" class="field-error"><CircleAlert class="size-3.5" />{{ errors.form }}</p>
      <button type="submit" class="btn btn-primary mt-2 h-[52px] text-base" :disabled="loading">
        {{ loading ? '建立中…' : '建立帳號' }}
        <LoaderCircle v-if="loading" class="size-[18px] animate-spin" />
        <ArrowRight v-else class="size-[18px]" />
      </button>
    </form>

    <div class="my-6 flex items-center gap-4 text-[13px] text-text-lo">
      <span class="h-px flex-1 bg-line" />或<span class="h-px flex-1 bg-line" />
    </div>
    <GoogleButton label="使用 Google 帳號註冊" :loading="google.loading.value" @click="google.start" />

    <p class="mt-6 text-center text-sm text-text-lo">
      已經有帳號？
      <RouterLink :to="{ name: 'login' }" class="ml-1 font-bold text-accent hover:underline">返回登入</RouterLink>
    </p>
  </AuthShell>
</template>

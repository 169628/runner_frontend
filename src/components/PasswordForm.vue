<script setup lang="ts">
import { reactive, ref } from 'vue'
// icon
import { CircleAlert, LoaderCircle } from 'lucide-vue-next'
// 自製 password 輸入元件
import PasswordInput from './PasswordInput.vue'
import { ApiError } from '@/api'
// 自製格式審查
import { isValidPassword, PASSWORD_RULE_HINT } from '@/utils/validators'

/** 送出時交給父層的資料 */
export interface PasswordPayload {
  currentPassword: string
  newPassword: string
}

// 修改密碼表單：前台個人資料、後台修改密碼、臨時密碼強制修改共用
const props = withDefaults(
  defineProps<{
    title?: string
    description?: string
    submitLabel?: string
    /** 是否顯示「目前密碼」欄位（臨時密碼登入時由外部帶入，不必顯示） */
    requireCurrent?: boolean
    /** 實際送出的動作由父層決定；丟出 ApiError 時表單會顯示錯誤訊息 */
    submit: (payload: PasswordPayload) => Promise<void>
  }>(),
  { title: '修改密碼', description: '', submitLabel: '更新密碼', requireCurrent: true },
)

const form = reactive({ currentPassword: '', newPassword: '', confirmPassword: '' })
const errors = ref<Record<string, string>>({})
const loading = ref(false)

function validate() {
  // 以 next 暫時接收驗證錯誤的訊息，每次進來都是新的物件，就不會留著上一輪的錯誤
  const next: Record<string, string> = {}
  if (props.requireCurrent && !form.currentPassword) next.currentPassword = '請輸入目前密碼'
  if (!isValidPassword(form.newPassword)) next.newPassword = PASSWORD_RULE_HINT
  if (form.confirmPassword !== form.newPassword) next.confirmPassword = '兩次輸入的新密碼不一致'
  errors.value = next
  return Object.keys(next).length === 0 // 都沒有錯誤會回傳 true
}

function resetForm() {
  form.currentPassword = ''
  form.newPassword = ''
  form.confirmPassword = ''
}

async function onSubmit() {
  if (!validate()) return
  loading.value = true
  try {
    await props.submit({ currentPassword: form.currentPassword, newPassword: form.newPassword })
    // 成功後清空欄位，避免密碼留在畫面上
    resetForm()
  } catch (err) {
    if (err instanceof ApiError) {
      // 目前密碼不正確顯示在「目前密碼」欄位下方（臨時密碼登入時沒有這個欄位，就顯示在表單下方）
      if (err.code === 'WRONG_PASSWORD' && props.requireCurrent) {
        errors.value = { currentPassword: err.message }
      } else {
        errors.value = { form: err.message, ...err.fields }
      }
    }
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <form class="card rounded-3xl p-6 sm:p-8" novalidate @submit.prevent="onSubmit">
    <h2 class="text-lg font-bold text-ink">{{ title }}</h2>
    <p v-if="description" class="mt-1 text-[13px] text-text-lo">{{ description }}</p>

    <div v-if="requireCurrent" class="mt-6">
      <label class="field-label">目前密碼</label>
      <PasswordInput v-model="form.currentPassword" :error="!!errors.currentPassword" />
      <p v-if="errors.currentPassword" class="field-error"><CircleAlert class="size-3.5" />{{ errors.currentPassword }}</p>
    </div>

    <div class="mt-6 grid gap-4 sm:grid-cols-2">
      <div>
        <label class="field-label">新密碼</label>
        <PasswordInput v-model="form.newPassword" autocomplete="new-password" :error="!!errors.newPassword" />
      </div>
      <div>
        <label class="field-label">確認新密碼</label>
        <PasswordInput v-model="form.confirmPassword" autocomplete="new-password" :error="!!errors.confirmPassword" />
      </div>
    </div>
    <p v-if="errors.newPassword || errors.confirmPassword" class="field-error">
      <CircleAlert class="size-3.5" />{{ errors.newPassword || errors.confirmPassword }}
    </p>
    <p v-else class="field-hint">{{ PASSWORD_RULE_HINT }}</p>
    <p v-if="errors.form && !errors.currentPassword && !errors.newPassword" class="field-error">
      <CircleAlert class="size-3.5" />{{ errors.form }}
    </p>

    <div class="mt-8 flex justify-end">
      <button type="submit" class="btn btn-primary h-[46px] w-full px-7 sm:w-auto" :disabled="loading">
        <LoaderCircle v-if="loading" class="size-[18px] animate-spin" />
        {{ loading ? '處理中…' : submitLabel }}
      </button>
    </div>
  </form>
</template>

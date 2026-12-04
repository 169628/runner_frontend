<script setup lang="ts">
// 自製元件
import AdminPageHeader from '@/components/AdminPageHeader.vue'
import PasswordForm, { type PasswordPayload } from '@/components/PasswordForm.vue'
import { useUserStore } from '@/stores/user'
// 自製提示框
import { swalHandler } from '@/utils/swalHandler'

const store = useUserStore()

// 管理員修改自己的密碼（由 store 處理：後端會讓舊 token 失效，要換上新 token）
async function submit({ currentPassword, newPassword }: PasswordPayload) {
  await store.changePassword(currentPassword, newPassword)
  swalHandler.success('密碼已更新', '其他裝置上的登入狀態已失效')
}
</script>

<template>
  <AdminPageHeader :crumbs="[{ label: '管理後台', to: '/admin' }, { label: '修改密碼' }]" title="修改密碼" />
  <div class="mt-7 max-w-[720px]">
    <PasswordForm title="變更登入密碼" description="更新後，其他裝置上的登入狀態將會失效。" :submit="submit" />
  </div>
</template>

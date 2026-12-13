<script setup lang="ts">
import type { Component } from 'vue'
// icon
import { LoaderCircle, TriangleAlert } from 'lucide-vue-next'
import BaseModal from './BaseModal.vue'

// 確認彈窗（例如刪除前再確認一次）：圖示 + 標題 + 說明 + 取消 / 確認按鈕
withDefaults(
  defineProps<{
    open: boolean
    title: string
    description?: string
    /** 標題上方的圖示，預設是警告三角形 */
    icon?: Component
    confirmLabel?: string
    /** 確認按鈕文字前的圖示 */
    confirmIcon?: Component
    cancelLabel?: string
    /** danger：紅色確認鈕（刪除）；primary：綠色確認鈕 */
    variant?: 'danger' | 'primary'
    /** 處理中：確認按鈕停用並顯示「處理中…」 */
    loading?: boolean
  }>(),
  {
    description: '',
    // 元件型別的預設值要用函式回傳
    icon: () => TriangleAlert,
    confirmLabel: '確認',
    confirmIcon: undefined,
    cancelLabel: '取消',
    variant: 'danger',
    loading: false,
  },
)
const emit = defineEmits<{ close: []; confirm: [] }>()
</script>

<template>
  <BaseModal :open="open" @close="emit('close')">
    <div class="flex size-12 items-center justify-center rounded-xl bg-heart-soft text-danger">
      <component :is="icon" class="size-[22px]" />
    </div>
    <h2 class="mt-5 font-heading text-[22px] font-bold text-ink">{{ title }}</h2>
    <p v-if="description" class="mt-2.5 text-sm leading-[1.6] text-text-lo">{{ description }}</p>
    <slot />
    <div class="mt-6 flex justify-end gap-3">
      <button type="button" class="btn btn-outline h-[42px] px-5" @click="emit('close')">{{ cancelLabel }}</button>
      <button
        type="button"
        class="btn h-[42px] px-5"
        :class="variant === 'danger' ? 'btn-danger' : 'btn-primary'"
        :disabled="loading"
        @click="emit('confirm')"
      >
        <LoaderCircle v-if="loading" class="size-4 animate-spin" />
        <component :is="confirmIcon" v-else-if="confirmIcon" class="size-4" />
        {{ loading ? '處理中…' : confirmLabel }}
      </button>
    </div>
  </BaseModal>
</template>

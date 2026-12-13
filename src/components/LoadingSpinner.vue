<script setup lang="ts">
// icon
import { LoaderCircle } from 'lucide-vue-next'

// 載入中的動態圖示：旋轉圈圈 + 文字
// - 預設：置中顯示，用在骨架或空白區塊裡（第一次載入）
// - overlay：半透明蓋在既有內容上，用在換頁 / 篩選重新查詢時（父層要加 relative）
withDefaults(defineProps<{ label?: string; overlay?: boolean }>(), {
  label: '載入中…',
  overlay: false,
})
</script>

<template>
  <div v-if="overlay" class="absolute inset-0 z-10 flex justify-center rounded-[inherit] bg-surface/50 pt-16" role="status" aria-live="polite">
    <div class="flex h-11 items-center gap-2.5 self-start rounded-full border border-line bg-surface px-5 text-sm font-semibold text-ink shadow-lg">
      <LoaderCircle class="size-[18px] animate-spin text-accent" />{{ label }}
    </div>
  </div>
  <div v-else class="flex flex-col items-center justify-center gap-3" role="status" aria-live="polite">
    <LoaderCircle class="size-9 animate-spin text-accent" />
    <p class="text-sm font-semibold text-ink-2">{{ label }}</p>
  </div>
</template>

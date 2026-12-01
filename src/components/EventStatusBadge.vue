<script setup lang="ts">
import StatusBadge, { type BadgeTone } from './StatusBadge.vue'
// 狀態中文對照
import { STATUS_LABEL } from '@/config/constants'
import type { EventStatus } from '@/types'

// 後台活動狀態標籤：依狀態決定顏色與文字
defineProps<{ status: EventStatus }>()

// 狀態 → 標籤顏色
const TONE: Record<EventStatus, BadgeTone> = {
  PENDING: 'warn', // 待審核：黃
  PUBLISHED: 'accent', // 已發布：綠
  REJECTED: 'danger', // 已棄用：紅
  CLOSED: 'muted', // 已下架：灰
}
</script>

<template>
  <StatusBadge :tone="TONE[status]">{{ STATUS_LABEL[status] }}</StatusBadge>
</template>

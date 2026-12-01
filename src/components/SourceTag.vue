<script setup lang="ts">
// 來源中文對照
import { SOURCE_LABEL } from '@/config/constants'
import type { EventSource } from '@/types'

// 後台活動來源標籤：排程爬取用藍紫色，其他（手動新增、手動爬取）用灰色
defineProps<{ source: EventSource }>()
</script>

<template>
  <span
    class="inline-flex shrink-0 rounded-md px-2 py-1 text-xs font-semibold whitespace-nowrap"
    :class="source === 'SCHEDULED_CRAWL' ? 'bg-sleep-soft text-sleep-ink' : 'bg-surface-2 text-ink-2'"
  >
    {{ SOURCE_LABEL[source] }}
  </span>
</template>

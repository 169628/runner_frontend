<script setup lang="ts">
import { computed } from 'vue'

// 分頁器：用 v-model 綁定目前頁碼
const props = withDefaults(
  defineProps<{
    totalPages: number
    /** md：圓形按鈕（前台）；sm：小方塊（後台表格） */
    size?: 'md' | 'sm'
  }>(),
  { size: 'md' },
)
const page = defineModel<number>({ required: true })

/**
 * 要顯示的頁碼，例如 1 2 3 … 8
 * 規則：前 3 頁、最後一頁、目前頁前後各一頁；中間跳號的地方補「…」
 */
const items = computed(() => {
  const total = props.totalPages

  // 用 Set 去除重複的頁碼（例如目前在第 2 頁時，1、2、3 會重複）
  const candidates = new Set([1, 2, 3, page.value - 1, page.value, page.value + 1, total])

  // 去掉超出範圍的頁碼，再由小到大排序
  const sorted = [...candidates].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b)

  const result: (number | '…')[] = []
  sorted.forEach((p, i) => {
    const prev = sorted[i - 1]
    // 跟前一個頁碼不連續，中間補「…」
    if (i > 0 && p - prev > 1) result.push('…')
    result.push(p)
  })
  return result
})

/** 換頁（超出範圍時不動作） */
function go(p: number) {
  if (p >= 1 && p <= props.totalPages) page.value = p
}

// 依尺寸決定按鈕樣式
const box = computed(() => {
  if (props.size === 'md') return 'size-10 rounded-full text-sm'
  return 'h-8 min-w-8 px-2 rounded-lg text-[13px]'
})
</script>

<template>
  <nav class="flex items-center gap-2" aria-label="分頁">
    <button type="button" :class="box" class="border border-line bg-surface text-ink-2 disabled:opacity-40" :disabled="page === 1" @click="go(page - 1)">‹</button>
    <template v-for="(item, i) in items" :key="i">
      <span v-if="item === '…'" class="w-6 text-center text-sm text-text-lo">…</span>
      <button
        v-else
        type="button"
        :class="[box, item === page ? 'bg-ink font-semibold text-white' : 'border border-line bg-surface text-ink']"
        class="font-display"
        @click="go(item)"
      >
        {{ item }}
      </button>
    </template>
    <button type="button" :class="box" class="border border-line bg-surface text-ink-2 disabled:opacity-40" :disabled="page === totalPages" @click="go(page + 1)">›</button>
  </nav>
</template>

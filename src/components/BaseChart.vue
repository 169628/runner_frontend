<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
// 按需引入的 ECharts
import { echarts } from '@/chart'

// 通用圖表元件：只要傳入 ECharts 的 option，option 改變時會自動重畫
const props = defineProps<{ option: Record<string, unknown> }>()

const el = ref<HTMLDivElement>()
// 圖表實例很大，用 shallowRef 避免 Vue 深層追蹤它的內部屬性
const chart = shallowRef<echarts.ECharts>()
let observer: ResizeObserver | undefined

onMounted(() => {
  chart.value = echarts.init(el.value!)
  chart.value.setOption(props.option)

  // 外框尺寸改變時（例如視窗縮放、側欄收合），圖表跟著重新計算大小
  observer = new ResizeObserver(() => chart.value?.resize())
  observer.observe(el.value!)
})

watch(
  () => props.option,
  (option) => {
    // 第二個參數 true = 不跟舊的 option 合併，整個換掉
    chart.value?.setOption(option, true)
  },
)

// 元件卸載時釋放資源，避免記憶體洩漏
onBeforeUnmount(() => {
  observer?.disconnect()
  chart.value?.dispose()
})
</script>

<template>
  <div ref="el" />
</template>

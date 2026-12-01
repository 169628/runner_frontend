<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'

// 通用彈窗：只負責遮罩、動畫、ESC 關閉與鎖住背景捲動，內容由 default slot 決定
const props = withDefaults(
  defineProps<{
    open: boolean
    /** 彈窗最大寬度（Tailwind class） */
    width?: string
  }>(),
  { width: 'max-w-[440px]' },
)
const emit = defineEmits<{ close: [] }>()

/** 按下 ESC 關閉彈窗 */
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}

watch(
  () => props.open,
  (open) => {
    // 彈窗開著的時候，背後的頁面不能捲動
    document.body.style.overflow = open ? 'hidden' : ''

    // 只有開著的時候才需要監聽鍵盤
    if (open) {
      window.addEventListener('keydown', onKey)
    } else {
      window.removeEventListener('keydown', onKey)
    }
  },
  { immediate: true },
)

// 彈窗還開著就換頁時，也要把狀態還原
onBeforeUnmount(() => {
  document.body.style.overflow = ''
  window.removeEventListener('keydown', onKey)
})
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-150"
      enter-from-class="opacity-0"
      leave-active-class="transition duration-100"
      leave-to-class="opacity-0"
    >
      <div v-if="open" class="fixed inset-0 z-50 flex items-center justify-center bg-[#2F2B28]/45 p-4" @click.self="emit('close')">
        <div
          role="dialog"
          aria-modal="true"
          class="w-full rounded-3xl bg-surface p-8 shadow-[0_24px_48px_-16px_rgba(47,43,40,0.35)]"
          :class="width"
        >
          <slot />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

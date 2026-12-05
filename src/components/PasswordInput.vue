<script setup lang="ts">
import { ref } from 'vue'
// icon
import { Eye, EyeOff, Lock } from 'lucide-vue-next'

// 密碼輸入框：右側眼睛按鈕可以切換顯示 / 隱藏密碼
defineProps<{
  placeholder?: string
  /** 紅框樣式 */
  error?: boolean
  /** 瀏覽器自動填入：登入用 current-password（預設），設定新密碼用 new-password */
  autocomplete?: string
}>()
const model = defineModel<string>({ default: '' })

// true = 以明碼顯示
const visible = ref(false)

function toggleVisible() {
  visible.value = !visible.value
}
</script>

<template>
  <label class="input-box" :class="{ 'is-error': error }">
    <Lock class="size-[18px] shrink-0 text-ink-2" />
    <input
      v-model="model"
      :type="visible ? 'text' : 'password'"
      :placeholder="placeholder ?? '••••••••'"
      :autocomplete="autocomplete ?? 'current-password'"
      maxlength="72"
      class="tracking-wide"
    />
    <button
      type="button"
      class="shrink-0 text-ink-2 hover:text-ink"
      :aria-label="visible ? '隱藏密碼' : '顯示密碼'"
      @click="toggleVisible"
    >
      <Eye v-if="visible" class="size-[18px]" />
      <EyeOff v-else class="size-[18px]" />
    </button>
  </label>
</template>

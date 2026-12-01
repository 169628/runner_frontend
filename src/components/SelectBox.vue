<script setup lang="ts" generic="T extends string">
import type { Component } from 'vue'
// icon
import { ChevronDown } from 'lucide-vue-next'

// 表單用的下拉選單（原生 <select> 加上 Pacer 的外框樣式）
withDefaults(
  defineProps<{
    options: { value: T; label: string }[]
    /** 有給的話會多一個值為空字串的選項，例如「全部縣市」 */
    placeholder?: string
    /** 左側圖示 */
    icon?: Component
    error?: boolean
    disabled?: boolean
    size?: 'md' | 'sm'
  }>(),
  { placeholder: '', icon: undefined, error: false, disabled: false, size: 'md' },
)

// 空字串代表還沒選
const model = defineModel<T | ''>({ default: '' })
</script>

<template>
  <label
    class="input-box relative"
    :class="[{ 'is-error': error, 'opacity-60': disabled }, size === 'sm' ? 'h-[42px] px-3.5 text-sm' : '']"
  >
    <component :is="icon" v-if="icon" class="size-[18px] shrink-0 text-ink-2" />
    <select v-model="model" :disabled="disabled" class="appearance-none pr-6" :class="{ 'text-text-lo': !model }">
      <option v-if="placeholder" value="">{{ placeholder }}</option>
      <option v-for="o in options" :key="o.value" :value="o.value">{{ o.label }}</option>
    </select>
    <ChevronDown class="pointer-events-none absolute right-4 size-4 text-ink-2" />
  </label>
</template>

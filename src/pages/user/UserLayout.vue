<script setup lang="ts">
// 前台頁面的共用外框：頁首 + 頁面內容 + 頁尾（桌機）/ 底部 Tab Bar（手機）
import LayoutFooter from '@/layouts/LayoutFooter.vue'
import LayoutHeader from '@/layouts/LayoutHeader.vue'
import LayoutTabBar from '@/layouts/LayoutTabBar.vue'
</script>

<template>
  <div class="flex min-h-screen flex-col bg-bg pb-24 md:pb-0">
    <LayoutHeader />
    <main class="flex-1">
      <RouterView />
    </main>
    <LayoutFooter v-if="!$route.meta.hideFooter" class="hidden md:block" />
    <LayoutTabBar />
  </div>
</template>

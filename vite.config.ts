import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  // 預設只有 VITE_ 開頭的變數會給前端；另外開放 GOOGLE_MAPS_API_KEY（Maps 金鑰本來就會出現在瀏覽器，要在 Google Cloud 限制網域）
  envPrefix: ['VITE_', 'GOOGLE_MAPS_'],
  build: {
    // ECharts 只在健康分析頁按需載入，單一 chunk 約 500 kB
    chunkSizeWarningLimit: 600,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})

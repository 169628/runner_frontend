import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
// 註冊成全域方法，template 中可以直接用 $formatCurrency / $swal
import { formatCurrency } from './utils/formatCurrency'
import { swalHandler } from './utils/swalHandler'
// Tailwind 與全站樣式
import './style.css'

const app = createApp(App)

app.use(createPinia())
app.use(router)

// 型別宣告在 src/types/global.d.ts
app.config.globalProperties.$formatCurrency = formatCurrency
app.config.globalProperties.$swal = swalHandler

app.mount('#app')

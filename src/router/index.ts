import { createRouter, createWebHistory } from 'vue-router'
import { setUnauthorizedHandler } from '@/api/request'
import { useUserStore } from '@/stores/user'

const router = createRouter({
  history: createWebHistory(),
  // 按瀏覽器上一頁時回到原本的捲動位置，其他情況捲回頂端
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
  routes: [
    { path: '/', redirect: '/events' },

    // 不需登入
    { path: '/login', name: 'login', component: () => import('@/pages/public/auth/LoginView.vue'), meta: { guestOnly: true, title: '登入' } },
    { path: '/signup', name: 'signup', component: () => import('@/pages/public/auth/SignupView.vue'), meta: { guestOnly: true, title: '註冊' } },
    { path: '/auth/callback', name: 'auth-callback', component: () => import('@/pages/public/auth/AuthCallback.vue') },

    // 登入後：臨時密碼登入要先改密碼
    {
      path: '/change-password',
      name: 'force-change-password',
      component: () => import('@/pages/public/auth/ForceChangePassword.vue'),
      meta: { requiredRole: 'USER', title: '設定新密碼' },
    },

    // 前台（meta.requiredRole: USER）
    {
      path: '/',
      component: () => import('@/pages/user/UserLayout.vue'),
      meta: { requiredRole: 'USER' },
      children: [
        { path: 'events', name: 'events', component: () => import('@/pages/user/EventsView.vue'), meta: { title: '活動探索' } },
        { path: 'events/:id', name: 'event-detail', component: () => import('@/pages/user/EventDetail.vue'), meta: { title: '活動詳情' } },
        { path: 'routes', name: 'routes', component: () => import('@/pages/user/RoutesView.vue'), meta: { title: '路線推薦', hideFooter: true } },
        { path: 'routes/:routeId', name: 'route-detail', component: () => import('@/pages/user/RouteDetail.vue'), meta: { title: '路線詳情' } },
        { path: 'health', name: 'health', component: () => import('@/pages/user/HealthView.vue'), meta: { title: '健康分析' } },
        { path: 'profile', name: 'profile', component: () => import('@/pages/user/ProfileView.vue'), meta: { title: '個人基本資料' } },
      ],
    },

    // 管理後台（meta.requiredRole: ADMIN）
    {
      path: '/admin',
      component: () => import('@/pages/admin/AdminLayout.vue'),
      meta: { requiredRole: 'ADMIN' },
      redirect: { name: 'admin-dashboard' },
      children: [
        { path: 'dashboard', name: 'admin-dashboard', component: () => import('@/pages/admin/DashboardView.vue'), meta: { title: '總覽' } },
        { path: 'events', name: 'admin-events', component: () => import('@/pages/admin/EventsView.vue'), meta: { title: '活動管理' } },
        { path: 'events/new', name: 'admin-event-new', component: () => import('@/pages/admin/EventEditor.vue'), meta: { title: '新增活動' } },
        { path: 'events/:id/edit', name: 'admin-event-edit', component: () => import('@/pages/admin/EventEditor.vue'), meta: { title: '編輯活動' } },
        { path: 'members', name: 'admin-members', component: () => import('@/pages/admin/MembersView.vue'), meta: { title: '會員與角色' } },
        { path: 'password', name: 'admin-password', component: () => import('@/pages/admin/PasswordView.vue'), meta: { title: '修改密碼' } },
      ],
    },

    // 以上都沒對到 → 404
    { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/pages/public/NotFound.vue') },
  ],
})

/**
 * 依角色決定「首頁」：管理員進後台總覽，一般會員進活動探索
 */
export function homeOf(role: string) {
  if (role === 'ADMIN') return { name: 'admin-dashboard' }
  return { name: 'events' }
}

// 權限守衛：巡邏 meta.requiredRole（父路由的 meta 會合併到子路由）
router.beforeEach(async (to) => {
  const store = useUserStore()
  const user = await store.ensureChecked()

  // to.matched 是「從最外層到這一頁」的所有路由，找出第一個有設定 requiredRole 的
  const requiredRole = to.matched.map((r) => r.meta.requiredRole).find(Boolean)

  // 1. 沒登入：需要權限的頁面導去登入頁，並記下原本要去哪（登入後導回來）
  if (!user) {
    if (requiredRole) return { name: 'login', query: { redirect: to.fullPath } }
    return true
  }

  // 2. 臨時密碼登入：改完密碼之前，哪裡都不能去
  if (user.mustChangePassword && to.name !== 'force-change-password') {
    return { name: 'force-change-password' }
  }

  // 3. 已經不需要改密碼的人，不該再進強制改密碼頁
  if (!user.mustChangePassword && to.name === 'force-change-password') {
    return homeOf(user.role)
  }

  // 4. 已登入者不該看到登入 / 註冊頁
  if (to.meta.guestOnly) return homeOf(user.role)

  // 5. 一般會員不能進後台
  if (requiredRole === 'ADMIN' && user.role !== 'ADMIN') return { name: 'events' }

  return true
})

// 換頁後更新瀏覽器分頁標題
router.afterEach((to) => {
  document.title = to.meta.title ? `${to.meta.title}｜Pacer` : 'Pacer'
})

// 任何 API 回 401（token 失效）時：清掉登入狀態，導回登入頁
setUnauthorizedHandler(() => {
  const store = useUserStore()
  // 進站時 GET /me 回 401：由路由守衛自己導去登入頁（才能帶上原本要去的頁面）
  if (!store.checked) return

  store.clear()

  const current = router.currentRoute.value
  if (current.name !== 'login') {
    router.push({ name: 'login', query: { redirect: current.fullPath } })
  }
})

export default router

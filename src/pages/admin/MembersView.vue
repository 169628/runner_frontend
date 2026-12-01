<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
// icon
import { Check, ChevronDown, Copy, KeyRound, Lock, Search } from 'lucide-vue-next'
// 自製元件
import AdminPageHeader from '@/components/AdminPageHeader.vue'
import GoogleIcon from '@/components/GoogleIcon.vue'
import Pagination from '@/components/Pagination.vue'
import { ApiError, createTempPassword, getUsers, updateUserRole } from '@/api'
// 日期格式化
import { formatDate } from '@/utils/formatDateTime'
// 自製提示框
import { swalHandler } from '@/utils/swalHandler'
import type { AdminUserListMeta, AdminUserRow, Role } from '@/types'

const PAGE_SIZE = 8

// ---------- 篩選條件與列表 ----------

// 空字串代表「全部」
const role = ref<Role | ''>('')
const keyword = ref('')
const page = ref(1)
const list = ref<AdminUserRow[]>([])
const meta = ref<AdminUserListMeta | null>(null)

async function load() {
  // 空字串改成 undefined，axios 就不會把這個參數帶上去
  const result = await getUsers({
    role: role.value || undefined,
    keyword: keyword.value || undefined,
    page: page.value,
    pageSize: PAGE_SIZE,
  })
  list.value = result.list
  meta.value = result.meta
}

// 條件改變：等 200ms 沒有再變動才查詢（debounce），避免打關鍵字時每個字都打一次 API
let timer: ReturnType<typeof setTimeout>

watch([role, keyword], () => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    // 回到第 1 頁；本來就在第 1 頁的話 watch(page) 不會觸發，要自己呼叫 load()
    if (page.value === 1) {
      load()
    } else {
      page.value = 1
    }
  }, 200)
})

watch(page, load)

// 進入頁面先載入第一次
load()

/** 角色頁籤，附上人數 */
const tabs = computed(() => {
  const counts = meta.value?.roleCounts
  return [
    { value: '' as const, label: '全部', count: counts?.ALL },
    { value: 'USER' as const, label: 'USER', count: counts?.USER },
    { value: 'ADMIN' as const, label: 'ADMIN', count: counts?.ADMIN },
  ]
})

/** 表格下方的筆數說明，例如「顯示 1–8，共 1,024 筆」 */
const rangeText = computed(() => {
  if (!meta.value?.total) return '共 0 筆'

  // 這一頁第一筆是全部的第幾筆
  const from = (meta.value.page - 1) * meta.value.pageSize + 1
  const to = from + list.value.length - 1

  return `顯示 ${from}–${to}，共 ${meta.value.total.toLocaleString()} 筆`
})

// 頭像底色：依會員 id 輪流使用四種顏色，同一個人每次看到的顏色都一樣
const AVATAR_TONES = ['bg-accent-soft text-accent', 'bg-sleep-soft text-sleep-ink', 'bg-warn-soft text-warn-ink', 'bg-heart-soft text-heart-ink']

function avatarTone(id: number) {
  return AVATAR_TONES[id % AVATAR_TONES.length]
}

// ---------- 彈出層（角色選單 / 臨時密碼） ----------

/** 目前打開角色選單的是哪位會員（id），null 代表都沒打開 */
const roleMenuFor = ref<number | null>(null)
/** 剛產生的臨時密碼，有值時在該會員那一列顯示 */
const tempResult = ref<{ userId: number; nickname: string; tempPassword: string } | null>(null)
const copied = ref(false)

function closePopovers() {
  roleMenuFor.value = null
  tempResult.value = null
}

/** 點擊角色按鈕：同一個人再點一次就收起來，並關掉臨時密碼的彈出層 */
function toggleRoleMenu(userId: number) {
  roleMenuFor.value = roleMenuFor.value === userId ? null : userId
  tempResult.value = null
}

/** 點擊彈出層以外的地方就關閉（彈出層外框有 data-popover 屬性） */
function onDocClick(e: MouseEvent) {
  const clickedInside = (e.target as HTMLElement).closest('[data-popover]')
  if (!clickedInside) closePopovers()
}

onMounted(() => {
  document.addEventListener('click', onDocClick)
})

// 離開頁面要移除監聽，否則在其他頁面點擊也會觸發
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
})

// 角色選單的選項與說明
const ROLE_OPTIONS: { value: Role; desc: string }[] = [
  { value: 'USER', desc: '一般會員：瀏覽活動與推薦路線' },
  { value: 'ADMIN', desc: '管理員：可進入管理後台' },
]

// ---------- 操作 ----------

async function changeRole(user: AdminUserRow, next: Role) {
  roleMenuFor.value = null
  // 選了原本的角色，不用打 API
  if (user.role === next) return

  try {
    await updateUserRole(user.id, next)
    user.role = next
    swalHandler.success(`已將 ${user.nickname} 變更為 ${next}`)
    // 重新載入，頁籤上的人數才會更新
    load()
  } catch (err) {
    swalHandler.error(err instanceof ApiError ? err.message : '變更失敗')
  }
}

async function resetPassword(user: AdminUserRow) {
  closePopovers()

  const confirmed = await swalHandler.confirm(
    `為 ${user.nickname} 產生臨時密碼？`,
    '原密碼與所有裝置的登入狀態將立即失效。',
    '產生臨時密碼',
  )
  if (!confirmed) return

  try {
    tempResult.value = await createTempPassword(user.id)
    copied.value = false
  } catch (err) {
    swalHandler.error(err instanceof ApiError ? err.message : '產生失敗')
  }
}

/** 複製臨時密碼到剪貼簿，按鈕會變成「已複製」 */
async function copyTemp() {
  if (!tempResult.value) return

  await navigator.clipboard.writeText(tempResult.value.tempPassword)
  copied.value = true
}
</script>

<template>
  <AdminPageHeader :crumbs="[{ label: '管理後台', to: '/admin' }, { label: '會員與角色' }]" title="會員與角色" />

  <div class="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <div class="flex w-fit rounded-xl bg-surface-2 p-1">
      <button
        v-for="tab in tabs"
        :key="tab.value"
        type="button"
        class="flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-sm"
        :class="role === tab.value ? 'bg-surface font-bold text-ink shadow-sm' : 'text-ink-2 hover:text-ink'"
        @click="role = tab.value"
      >
        {{ tab.label }} <span class="font-display text-xs font-normal">{{ tab.count?.toLocaleString() ?? '–' }}</span>
      </button>
    </div>
    <label class="flex h-[42px] items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 sm:w-[320px]">
      <Search class="size-4 text-ink-2" />
      <input v-model="keyword" class="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-text-lo" placeholder="搜尋暱稱或 Email" />
    </label>
  </div>

  <div class="mt-6 overflow-x-auto rounded-[20px] border border-line bg-surface pb-1">
    <table class="w-full min-w-[920px] text-left text-sm">
      <thead class="bg-paper text-xs text-ink-2">
        <tr>
          <th class="px-6 py-4 font-medium">會員</th>
          <th class="px-3 py-4 font-medium">Email</th>
          <th class="px-3 py-4 font-medium">註冊日期</th>
          <th class="px-3 py-4 font-medium">角色</th>
          <th class="px-6 py-4 font-medium">密碼</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="user in list" :key="user.id" class="border-t border-line">
          <td class="px-6 py-3">
            <div class="flex items-center gap-3">
              <span class="flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-bold" :class="avatarTone(user.id)">{{ user.nickname.slice(0, 1) }}</span>
              <span class="font-bold text-ink">{{ user.nickname }}<template v-if="user.isSelf">（你）</template></span>
            </div>
          </td>
          <td class="px-3 py-3 text-ink-2">{{ user.email }}</td>
          <td class="px-3 py-3 font-display text-ink-2">{{ formatDate(user.createdAt) }}</td>
          <td class="px-3 py-3">
            <div class="relative" data-popover>
              <span v-if="user.isSelf" class="inline-flex items-center gap-1.5 rounded-full bg-sleep-soft px-3 py-1 font-display text-xs font-semibold text-sleep-ink/70" title="不能修改自己的角色">
                {{ user.role }} <Lock class="size-3" />
              </span>
              <button
                v-else
                type="button"
                class="inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-display text-xs font-semibold"
                :class="user.role === 'ADMIN' ? 'bg-sleep-soft text-sleep-ink' : 'bg-surface-2 text-ink-2'"
                @click="toggleRoleMenu(user.id)"
              >
                {{ user.role }} <ChevronDown class="size-3.5" />
              </button>
              <div v-if="roleMenuFor === user.id" class="absolute top-9 left-0 z-20 w-[240px] rounded-2xl border border-line bg-surface p-1.5 shadow-[0_12px_32px_-12px_rgba(47,43,40,0.3)]">
                <button
                  v-for="opt in ROLE_OPTIONS"
                  :key="opt.value"
                  type="button"
                  class="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-paper"
                  :class="{ 'bg-paper/70': user.role === opt.value }"
                  @click="changeRole(user, opt.value)"
                >
                  <div class="flex-1">
                    <p class="font-display text-[13px] font-semibold text-ink">{{ opt.value }}</p>
                    <p class="mt-0.5 text-xs text-ink-2">{{ opt.desc }}</p>
                  </div>
                  <Check v-if="user.role === opt.value" class="size-4 text-accent" />
                </button>
              </div>
            </div>
          </td>
          <td class="px-6 py-3">
            <div class="relative" data-popover>
              <span v-if="user.authProvider === 'GOOGLE'" class="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1.5 text-xs font-semibold text-ink-2">
                <GoogleIcon class="size-3.5 text-[#4285F4]" />Google 會員
              </span>
              <button
                v-else
                type="button"
                class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold"
                :class="tempResult?.userId === user.id ? 'border-accent bg-accent-soft text-accent' : 'border-line text-ink hover:bg-paper'"
                @click="resetPassword(user)"
              >
                <KeyRound class="size-3.5" />重設密碼
              </button>
              <div v-if="tempResult?.userId === user.id" class="absolute top-10 right-0 z-20 w-[300px] rounded-2xl border border-line bg-surface p-4 shadow-[0_12px_32px_-12px_rgba(47,43,40,0.3)]">
                <p class="flex items-center gap-2 text-sm font-bold text-ink"><KeyRound class="size-4" />已為 {{ tempResult.nickname }} 產生臨時密碼</p>
                <div class="mt-3 flex items-center justify-between rounded-xl bg-paper px-3.5 py-2.5">
                  <code class="font-display text-[15px] font-semibold tracking-wide text-ink">{{ tempResult.tempPassword }}</code>
                  <button type="button" class="flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-semibold" @click="copyTemp">
                    <Check v-if="copied" class="size-3.5 text-accent" /><Copy v-else class="size-3.5" />{{ copied ? '已複製' : '複製' }}
                  </button>
                </div>
                <p class="mt-3 text-xs leading-relaxed text-ink-2">請將密碼提供給會員。會員以臨時密碼登入後，需先設定新密碼才能進入網站。</p>
              </div>
            </div>
          </td>
        </tr>
        <tr v-if="!list.length">
          <td colspan="5" class="py-16 text-center text-sm text-text-lo">沒有符合條件的會員</td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="mt-6 flex flex-col items-center justify-between gap-4 sm:flex-row">
    <p class="text-[13px] text-ink-2">{{ rangeText }}</p>
    <Pagination v-if="meta && meta.totalPages > 1" v-model="page" :total-pages="meta.totalPages" size="sm" />
  </div>
  <p class="mt-8 text-xs text-ink-2">角色分為 USER（一般會員）與 ADMIN（管理員），變更後立即生效。</p>
</template>

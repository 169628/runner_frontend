<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
// icon
import { CloudOff, Pencil, Plus, RefreshCw, RotateCcw, Search, Trash2 } from 'lucide-vue-next'
// 自製元件
import AdminPageHeader from '@/components/AdminPageHeader.vue'
import ConfirmModal from '@/components/ConfirmModal.vue'
import EventStatusBadge from '@/components/EventStatusBadge.vue'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import Pagination from '@/components/Pagination.vue'
import PillSelect from '@/components/PillSelect.vue'
import SourceTag from '@/components/SourceTag.vue'
import { ApiError, deleteEvent, getAdminEvents, triggerCrawl, updateEventStatus } from '@/api'
// 分類、縣市、來源、狀態的中文對照
import { CATEGORY_LABEL, COUNTIES, SOURCE_LABEL, STATUS_LABEL } from '@/config/constants'
// 日期格式化
import { formatDate, formatDotDateTime, formatShortDateTime } from '@/utils/formatDateTime'
// 自製提示框
import { swalHandler } from '@/utils/swalHandler'
import { useUserStore } from '@/stores/user'
import type { AdminEventListMeta, AdminEventRow, EventCategory, EventSource, EventStatus } from '@/types'

const PAGE_SIZE = 8
const route = useRoute()
const router = useRouter()

// ---------- 篩選條件（空字串代表「全部」） ----------

// 狀態頁籤會同步到網址 ?status=，從總覽頁點「查看全部」可以直接帶入待審核
const status = ref<EventStatus | ''>((route.query.status as EventStatus) ?? '')
const keyword = ref('')
const category = ref<EventCategory | ''>('')
const county = ref('')
const source = ref<EventSource | ''>('')
const page = ref(1)

// ---------- 列表資料 ----------

const list = ref<AdminEventRow[]>([])
const meta = ref<AdminEventListMeta | null>(null)
const loading = ref(false)

async function load() {
  loading.value = true
  try {
    // 空字串改成 undefined，axios 就不會把這個參數帶上去
    const result = await getAdminEvents({
      status: status.value || undefined,
      keyword: keyword.value || undefined,
      category: category.value || undefined,
      county: county.value || undefined,
      source: source.value || undefined,
      page: page.value,
      pageSize: PAGE_SIZE,
    })
    list.value = result.list
    meta.value = result.meta
  } finally {
    loading.value = false
  }
}

// 條件改變：等 200ms 沒有再變動才查詢（debounce），避免打關鍵字時每個字都打一次 API
let timer: ReturnType<typeof setTimeout>

watch([status, keyword, category, county, source], () => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    // 回到第 1 頁；本來就在第 1 頁的話 watch(page) 不會觸發，要自己呼叫 load()
    if (page.value === 1) {
      load()
    } else {
      page.value = 1
    }
  }, 200)

  // 狀態頁籤同步到網址
  router.replace({ query: status.value ? { status: status.value } : {} })
})

watch(page, load)

// 進入頁面先載入第一次
load()

// ---------- 頁籤與下拉選項 ----------

/** 狀態頁籤：「全部」+ 每種狀態，附上筆數 */
const tabs = computed(() => {
  const counts = meta.value?.statusCounts
  const statusTabs = (Object.keys(STATUS_LABEL) as EventStatus[]).map((s) => ({
    value: s,
    label: STATUS_LABEL[s],
    count: counts?.[s],
  }))

  return [{ value: '' as const, label: '全部', count: counts?.ALL }, ...statusTabs]
})

const categoryOptions = (Object.keys(CATEGORY_LABEL) as EventCategory[]).map((v) => ({ value: v, label: CATEGORY_LABEL[v] }))
const countyOptions = COUNTIES.map((c) => ({ value: c, label: c }))
const sourceOptions = (Object.keys(SOURCE_LABEL) as EventSource[]).map((v) => ({ value: v, label: SOURCE_LABEL[v] }))

/** 表格下方的筆數說明，例如「顯示 9–16，共 30 筆」 */
const rangeText = computed(() => {
  if (!meta.value || !meta.value.total) return '共 0 筆'

  // 這一頁第一筆是全部的第幾筆
  const from = (meta.value.page - 1) * meta.value.pageSize + 1
  const to = from + list.value.length - 1

  return `顯示 ${from}–${to}，共 ${meta.value.total} 筆`
})

// ---------- 下架 ----------

async function close(row: AdminEventRow) {
  const confirmed = await swalHandler.confirm(`確定要下架「${row.name}」？`, '下架後前台活動列表將不再顯示此活動。', '下架')
  if (!confirmed) return

  try {
    await updateEventStatus(row.id, 'CLOSED')
    swalHandler.success('已下架')
  } catch (err) {
    // 409 INVALID_STATUS_TRANSITION：可能已被其他管理員處理，重新載入列表看最新狀態
    swalHandler.error(err instanceof ApiError ? err.message : '下架失敗')
  }
  load()
}

// ---------- 刪除 ----------

/** 準備刪除的活動（有值時顯示確認彈窗） */
const deleting = ref<AdminEventRow | null>(null)
const deleteLoading = ref(false)

async function confirmDelete() {
  if (!deleting.value) return

  deleteLoading.value = true
  try {
    await deleteEvent(deleting.value.id)
    swalHandler.success('活動已刪除')
  } catch (err) {
    swalHandler.error(err instanceof ApiError ? err.message : '刪除失敗')
  } finally {
    deleting.value = null
    load()
    deleteLoading.value = false
  }
}

// ---------- 手動爬取 ----------

const userStore = useUserStore()
const crawling = ref(false)
/**
 * 爬取失敗的資訊（有值時顯示失敗彈窗，彈窗內可以重試）
 * 後端回傳沒有失敗原因與時間，所以只記錄前端按下的時間與操作者
 */
const failedJob = ref<{ startedAt: string; operator: string } | null>(null)

async function crawl() {
  failedJob.value = null
  crawling.value = true
  const startedAt = new Date().toISOString()

  try {
    const job = await triggerCrawl()
    const { fetchedCount, submittedCount, skippedCount } = job.summary

    if (job.status === 'FAILED') {
      failedJob.value = { startedAt, operator: userStore.name }
    } else if (job.status === 'RUNNING') {
      // 後端還在背景執行：完成後重新整理列表就看得到新活動
      swalHandler.info('爬蟲執行中', '完成後重新整理列表即可看到新匯入的活動')
    } else if (job.status === 'NO_NEW' || submittedCount === 0) {
      swalHandler.info('沒有新的活動', skippedCount ? `略過 ${skippedCount} 筆已存在的活動` : undefined)
    } else {
      // 有匯入新活動：重新載入列表，才看得到新的待審核活動
      const skippedText = skippedCount ? `，略過 ${skippedCount} 筆` : ''
      swalHandler.success(`抓取 ${fetchedCount} 筆，${submittedCount} 筆已送審${skippedText}`)
      load()
    }
  } catch (err) {
    // 409 CRAWL_JOB_ALREADY_RUNNING 等錯誤，直接顯示後端的訊息
    swalHandler.error(err instanceof ApiError ? err.message : '爬取失敗')
  } finally {
    crawling.value = false
  }
}
</script>

<template>
  <AdminPageHeader :crumbs="[{ label: '管理後台', to: '/admin' }, { label: '活動管理' }]" title="活動管理">
    <template #actions>
      <button type="button" class="btn btn-outline h-11 px-5" :disabled="crawling" @click="crawl">
        <RefreshCw class="size-4" :class="{ 'animate-spin': crawling }" />{{ crawling ? '爬取中…' : '手動爬取' }}
      </button>
      <RouterLink :to="{ name: 'admin-event-new' }" class="btn btn-primary h-11 px-5"><Plus class="size-4" />新增活動</RouterLink>
    </template>
  </AdminPageHeader>

  <!-- 狀態分頁 -->
  <div class="mt-6 flex gap-1 overflow-x-auto border-b border-line">
    <button
      v-for="tab in tabs"
      :key="tab.value"
      type="button"
      class="-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3.5 pt-1 pb-3 text-sm"
      :class="status === tab.value ? 'border-ink font-bold text-ink' : 'border-transparent text-ink-2 hover:text-ink'"
      @click="status = tab.value"
    >
      {{ tab.label }}
      <span
        class="rounded-full px-2 py-0.5 font-display text-[11px] font-semibold"
        :class="tab.value === 'PENDING' ? 'bg-warn-soft text-warn-ink' : 'bg-surface-2 text-ink-2'"
      >{{ tab.count ?? '–' }}</span>
    </button>
  </div>

  <!-- 篩選 -->
  <div class="mt-6 flex flex-wrap gap-2.5">
    <label class="flex h-11 w-full items-center gap-2.5 rounded-xl border border-line bg-surface px-3.5 sm:w-[340px]">
      <Search class="size-4 text-ink-2" />
      <input v-model="keyword" class="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-text-lo" placeholder="搜尋活動名稱" />
    </label>
    <PillSelect v-model="category" label="分類" :options="categoryOptions" />
    <PillSelect v-model="county" label="地區" :options="countyOptions" />
    <PillSelect v-model="source" label="來源" :options="sourceOptions" />
  </div>

  <!-- 表格 -->
  <div class="relative mt-6 overflow-x-auto rounded-[20px] border border-line bg-surface">
    <LoadingSpinner v-if="loading && list.length" overlay label="正在載入活動…" />
    <table class="w-full min-w-[1000px] text-left text-sm">
      <thead class="bg-paper text-xs text-ink-2">
        <tr>
          <th class="px-5 py-4 font-medium">活動</th>
          <th class="px-3 py-4 font-medium">活動日期</th>
          <th class="px-3 py-4 font-medium">地區</th>
          <th class="px-3 py-4 font-medium">來源</th>
          <th class="px-3 py-4 font-medium">狀態</th>
          <th class="px-3 py-4 font-medium">更新時間</th>
          <th class="px-5 py-4 font-medium">操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in list" :key="row.id" class="border-t border-line">
          <td class="px-5 py-3">
            <div class="flex items-center gap-3">
              <span class="size-11 shrink-0 rounded-lg bg-cover bg-center" :style="{ backgroundImage: `url(${row.coverUrl})` }" />
              <div class="min-w-0">
                <p class="truncate font-bold text-ink">{{ row.name }}</p>
                <p class="mt-1 text-xs text-ink-2">{{ CATEGORY_LABEL[row.category] }}</p>
              </div>
            </div>
          </td>
          <td class="px-3 py-3 font-display text-ink-2">{{ formatDate(row.eventDate) }}</td>
          <td class="px-3 py-3 text-ink-2">{{ row.county }}</td>
          <td class="px-3 py-3"><SourceTag :source="row.source" /></td>
          <td class="px-3 py-3"><EventStatusBadge :status="row.status" /></td>
          <td class="px-3 py-3 font-display text-ink-2">{{ formatShortDateTime(row.updatedAt) }}</td>
          <td class="px-5 py-3">
            <div class="flex items-center gap-1.5">
              <RouterLink v-if="row.status === 'PENDING'" :to="{ name: 'admin-event-edit', params: { id: row.id } }" class="btn btn-primary h-8 w-[50px] text-xs">審核</RouterLink>
              <button v-else-if="row.status === 'PUBLISHED'" type="button" class="btn btn-outline h-8 w-[50px] text-xs font-semibold" @click="close(row)">下架</button>
              <span v-else class="w-[50px]" />
              <RouterLink
                v-if="row.status === 'PENDING' || row.status === 'PUBLISHED'"
                :to="{ name: 'admin-event-edit', params: { id: row.id } }"
                class="flex size-8 items-center justify-center rounded-lg text-ink-2 hover:bg-paper hover:text-ink"
                title="編輯"
              >
                <Pencil class="size-4" />
              </RouterLink>
              <span v-else class="size-8" />
              <button type="button" class="flex size-8 items-center justify-center rounded-lg text-danger hover:bg-heart-soft" title="刪除" @click="deleting = row">
                <Trash2 class="size-4" />
              </button>
            </div>
          </td>
        </tr>
        <tr v-if="loading && !list.length">
          <td colspan="7" class="py-16"><LoadingSpinner label="正在載入活動…" /></td>
        </tr>
        <tr v-else-if="!list.length">
          <td colspan="7" class="py-16 text-center text-sm text-text-lo">沒有符合條件的活動</td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="mt-6 flex flex-col items-center justify-between gap-4 sm:flex-row">
    <p class="text-[13px] text-ink-2">{{ rangeText }}</p>
    <Pagination v-if="meta && meta.totalPages > 1" v-model="page" :total-pages="meta.totalPages" size="sm" />
  </div>

  <!-- 刪除確認 -->
  <ConfirmModal
    :open="!!deleting"
    title="確定要刪除這個活動嗎？"
    description="刪除後將無法復原，活動資料與爬取紀錄都會一併移除。"
    confirm-label="確認刪除"
    :confirm-icon="Trash2"
    :loading="deleteLoading"
    @close="deleting = null"
    @confirm="confirmDelete"
  >
    <div v-if="deleting" class="mt-5 rounded-xl bg-paper px-4 py-3.5">
      <p class="text-sm font-bold text-ink">{{ deleting.name }}</p>
      <p class="mt-1 text-xs text-ink-2">{{ formatDate(deleting.eventDate) }} · {{ deleting.county }} · {{ STATUS_LABEL[deleting.status] }}</p>
    </div>
  </ConfirmModal>

  <!-- 爬取失敗 -->
  <ConfirmModal
    :open="!!failedJob"
    title="手動爬取失敗"
    description="這次沒有抓到任何活動，現有資料不受影響。請稍後再試一次。"
    :icon="CloudOff"
    cancel-label="關閉"
    confirm-label="重新爬取"
    :confirm-icon="RotateCcw"
    variant="primary"
    :loading="crawling"
    @close="failedJob = null"
    @confirm="crawl"
  >
    <div v-if="failedJob" class="mt-5 rounded-xl bg-paper px-4 py-3.5">
      <p class="text-xs text-ink-2">{{ formatDotDateTime(failedJob.startedAt) }} · {{ failedJob.operator }} · 手動爬取</p>
    </div>
  </ConfirmModal>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
// icon
import { Ban, Calendar, Check, CircleAlert, ClipboardCheck, EyeOff, Globe, ImagePlus, Landmark, Link2, LoaderCircle, Lock, MapPin, Save, Send } from 'lucide-vue-next'
// 自製元件
import AdminPageHeader from '@/components/AdminPageHeader.vue'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import EventStatusBadge from '@/components/EventStatusBadge.vue'
import SelectBox from '@/components/SelectBox.vue'
import { ApiError, COVER_TYPES, createEvent, getAdminEvent, MAX_COVER_SIZE, updateEvent, updateEventStatus, uploadCover } from '@/api'
// 分類、縣市、來源的中文對照
import { CATEGORY_LABEL, COUNTIES, COUNTY_DISTRICTS, SOURCE_LABEL } from '@/config/constants'
// 日期格式化
import { formatDotDateTime } from '@/utils/formatDateTime'
// 自製提示框
import { swalHandler } from '@/utils/swalHandler'
// 自製格式審查
import { isValidHttpsUrl } from '@/utils/validators'
import type { AdminEventDetail, AdminEventInput, EventCategory } from '@/types'

/**
 * 新增 / 編輯活動共用這一頁：
 * 1. /admin/events/new：沒有 id，是新增
 * 2. /admin/events/:id/edit：有 id，依活動狀態顯示不同的右側操作區（審核、下架、儲存）
 */
const route = useRoute()
const router = useRouter()

const id = computed(() => (route.params.id ? String(route.params.id) : null))
const event = ref<AdminEventDetail | null>(null)
/** 正在進行的操作，用來停用按鈕、顯示「儲存中…」；空字串代表沒有在處理 */
const busy = ref<'' | 'save' | 'publish' | 'reject' | 'close'>('')
const errors = ref<Record<string, string>>({})

/**
 * 表單欄位：後端可以是 null 的欄位在表單裡一律用字串（空字串 = 沒填），送出時由 payload() 轉回 null
 * 數字欄位用 v-model.number，清空時會變成空字串，所以型別多一個 ''
 */
interface EventForm {
  name: string
  category: EventCategory | ''
  county: string
  district: string
  venue: string
  organizer: string
  eventDate: string
  registrationStart: string
  registrationEnd: string
  registrationUrl: string
  description: string
  coverUrl: string
  divisionName: string
  distanceKm: number | ''
  feeNtd: number | ''
  startTime: string
}

/** 空白表單（用函式回傳，每次都是新物件） */
function emptyForm(): EventForm {
  return {
    name: '',
    category: '',
    county: '',
    district: '',
    venue: '',
    organizer: '',
    eventDate: '',
    registrationStart: '',
    registrationEnd: '',
    registrationUrl: '',
    description: '',
    coverUrl: '',
    divisionName: '',
    distanceKm: '',
    feeNtd: '',
    startTime: '',
  }
}

const form = reactive<EventForm>(emptyForm())

/** 把後端的活動資料填進表單（只取表單需要的欄位，null 轉成空字串） */
function fillForm(e: AdminEventDetail) {
  Object.assign(form, {
    name: e.name,
    category: e.category,
    county: e.county,
    district: e.district,
    venue: e.venue,
    organizer: e.organizer,
    eventDate: e.eventDate,
    registrationStart: e.registrationStart ?? '',
    registrationEnd: e.registrationEnd,
    registrationUrl: e.registrationUrl,
    description: e.description ?? '',
    coverUrl: e.coverUrl ?? '',
    divisionName: e.divisionName ?? '',
    distanceKm: e.distanceKm,
    feeNtd: e.feeNtd ?? '',
    startTime: e.startTime ?? '',
  })
}

/** 載入活動資料並填進表單 */
async function loadEvent(value: string) {
  event.value = await getAdminEvent(value)
  fillForm(event.value)
}

// 網址上的 id 改變（例如從編輯頁按「新增活動」）就重新載入表單
watch(
  id,
  async (value) => {
    errors.value = {}

    // 新增：清空表單
    if (!value) {
      event.value = null
      Object.assign(form, emptyForm())
      return
    }

    // 編輯：載入活動資料
    await loadEvent(value)
  },
  { immediate: true },
)

/** 頁面模式：'new' 新增；編輯時是活動的狀態（PENDING、PUBLISHED…）；資料還沒回來是 'loading' */
const mode = computed(() => {
  if (!id.value) return 'new'
  return event.value?.status ?? 'loading'
})

const title = computed(() => {
  if (mode.value === 'new') return '新增活動'
  return event.value?.name ?? ''
})

/** 能不能修改內容：後端只允許新增、待審核、已發布；已棄用 / 已下架只能看 */
const editable = computed(() => ['new', 'PENDING', 'PUBLISHED'].includes(mode.value))

// ---------- 下拉選單選項 ----------

const categoryOptions = (Object.keys(CATEGORY_LABEL) as EventCategory[]).map((v) => ({ value: v, label: CATEGORY_LABEL[v] }))
const countyOptions = COUNTIES.map((c) => ({ value: c, label: c }))

/** 鄉鎮區選項依目前選的縣市變動 */
const districtOptions = computed(() => {
  const districts = COUNTY_DISTRICTS[form.county] ?? []
  return districts.map((d) => ({ value: d, label: d }))
})

// 換了縣市，原本選的鄉鎮區不屬於新縣市的話就清掉
watch(
  () => form.county,
  (county) => {
    const stillValid = COUNTY_DISTRICTS[county]?.includes(form.district)
    if (form.district && !stillValid) form.district = ''
  },
)

// 三個日期欄位（template 用 v-for 產生）
const DATE_FIELDS = [
  { key: 'eventDate', label: '活動日期 *' },
  { key: 'registrationStart', label: '報名開始' },
  { key: 'registrationEnd', label: '報名截止 *' },
] as const

// ---------- 封面圖片 ----------

// 封面：選好檔案就上傳（getCoverUploadUrl → PUT 到 S3），把拿到的 fileUrl 填進表單；mock 模式用本機預覽
const fileInput = ref<HTMLInputElement>()
const uploading = ref(false)

async function onCoverChange(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  // 清空選擇，下次選同一個檔案也會觸發 change
  input.value = ''
  if (!file) return

  if (!COVER_TYPES.includes(file.type)) {
    swalHandler.error('僅支援 JPG 或 PNG 圖片')
    return
  }
  if (file.size > MAX_COVER_SIZE) {
    swalHandler.error('圖片大小不可超過 5MB')
    return
  }

  uploading.value = true
  try {
    form.coverUrl = await uploadCover(file)
  } catch (err) {
    swalHandler.error(err instanceof Error ? err.message : '封面上傳失敗，請稍後再試')
  } finally {
    uploading.value = false
  }
}

// ---------- 驗證與送出 ----------

function validate() {
  // 以 next 暫時接收驗證錯誤的訊息，每次進來都是新的物件，就不會留著上一輪的錯誤
  const next: Record<string, string> = {}
  if (!form.name.trim()) next.name = '請輸入活動名稱'
  if (!form.category) next.category = '請選擇分類'
  if (!form.county) next.county = '請選擇縣市'
  if (!form.district) next.district = '請選擇鄉鎮區'
  if (!form.venue.trim()) next.venue = '請輸入活動地點'
  if (!form.organizer.trim()) next.organizer = '請輸入主辦單位'
  if (!form.eventDate) next.eventDate = '請選擇活動日期'
  if (!form.registrationEnd) next.registrationEnd = '請選擇報名截止日期'

  // 日期格式是 YYYY-MM-DD，可以直接用字串比大小
  const { registrationStart, registrationEnd, eventDate } = form
  if (registrationStart && registrationEnd && registrationStart > registrationEnd) {
    next.registrationEnd = '報名截止需晚於報名開始'
  }
  if (registrationEnd && eventDate && registrationEnd > eventDate) {
    next.registrationEnd = '報名截止需早於活動日期'
  }

  if (!isValidHttpsUrl(form.registrationUrl)) next.registrationUrl = '請輸入以 https:// 開頭的有效網址'

  if (!(Number(form.distanceKm) > 0)) next.distanceKm = '請輸入大於 0 的距離'
  if (form.feeNtd !== '' && Number(form.feeNtd) < 0) next.feeNtd = '報名費不可小於 0'

  errors.value = next
  return Object.keys(next).length === 0 // 都沒有錯誤會回傳 true
}

/** 空字串轉成 null（後端可以是 null 的欄位，沒填就送 null） */
function orNull(value: string) {
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

/** 整理要送給後端的資料：去掉前後空白、空值轉 null、數字欄位轉成 number */
function payload(): AdminEventInput {
  return {
    name: form.name.trim(),
    category: form.category as EventCategory, // validate() 已確認有選
    county: form.county,
    district: form.district,
    venue: form.venue.trim(),
    organizer: form.organizer.trim(),
    eventDate: form.eventDate,
    registrationStart: orNull(form.registrationStart),
    registrationEnd: form.registrationEnd,
    registrationUrl: form.registrationUrl.trim(),
    description: orNull(form.description),
    coverUrl: orNull(form.coverUrl),
    divisionName: orNull(form.divisionName),
    distanceKm: Number(form.distanceKm),
    feeNtd: form.feeNtd === '' ? null : Number(form.feeNtd),
    startTime: orNull(form.startTime),
  }
}

/** 這些錯誤代表活動狀態已經變了（例如被其他管理員先處理），要重新載入畫面 */
const STALE_CODES = ['EVENT_NOT_EDITABLE', 'INVALID_STATUS_TRANSITION', 'NOT_FOUND']

/**
 * 執行一個操作的共用流程：標記 busy → 執行 → 錯誤處理 → 清除 busy
 * 1. 後端回傳欄位錯誤就顯示在欄位下方；沒有欄位錯誤才跳提示（後端目前只回 message）
 * 2. 活動狀態已經變了：重新載入，畫面才會顯示最新狀態
 */
async function run(action: typeof busy.value, task: () => Promise<void>) {
  busy.value = action
  try {
    await task()
  } catch (err) {
    if (err instanceof ApiError) {
      errors.value = err.fields
      const hasFieldErrors = Object.keys(err.fields).length > 0
      if (!hasFieldErrors) swalHandler.error(err.message)

      if (err.code === 'NOT_FOUND') backToList()
      else if (STALE_CODES.includes(err.code) && id.value) await loadEvent(id.value)
    }
  } finally {
    busy.value = ''
  }
}

function backToList() {
  router.push({ name: 'admin-events' })
}

/** 新增：手動新增的活動會直接發布 */
function create() {
  if (!validate()) return
  run('save', async () => {
    await createEvent(payload())
    swalHandler.success('活動已建立並發布')
    backToList()
  })
}

/** 儲存變更（留在這一頁） */
function save() {
  if (!validate()) return
  run('save', async () => {
    event.value = await updateEvent(id.value!, payload())
    swalHandler.success('已儲存變更')
  })
}

/** 審核通過：先存下管理員修改的內容，再改成已發布 */
function publish() {
  if (!validate()) return
  run('publish', async () => {
    await updateEvent(id.value!, payload())
    await updateEventStatus(id.value!, 'PUBLISHED')
    swalHandler.success('已通過並發布')
    backToList()
  })
}

/** 審核不通過（棄用） */
async function reject() {
  const confirmed = await swalHandler.confirm('確定要棄用這個活動嗎？', '棄用後不會出現在前台，且無法再發布。', '棄用')
  if (!confirmed) return

  run('reject', async () => {
    await updateEventStatus(id.value!, 'REJECTED')
    swalHandler.success('已棄用')
    backToList()
  })
}

/** 下架已發布的活動 */
async function closeEvent() {
  const confirmed = await swalHandler.confirm('確定要下架這個活動嗎？', '下架後前台活動列表將不再顯示此活動。', '下架')
  if (!confirmed) return

  run('close', async () => {
    await updateEventStatus(id.value!, 'CLOSED')
    swalHandler.success('已下架')
    backToList()
  })
}

/** 來源文字，爬取來的會附上來源網站，例如「排程爬取（運動筆記）」 */
const sourceText = computed(() => {
  const e = event.value
  if (!e) return ''

  const label = SOURCE_LABEL[e.source]
  return e.sourceName ? `${label}（${e.sourceName}）` : label
})
</script>

<template>
  <AdminPageHeader
    :crumbs="[{ label: '管理後台', to: '/admin' }, { label: '活動管理', to: '/admin/events' }, { label: mode === 'new' ? '新增活動' : '編輯活動' }]"
    :title="title"
  >
    <template v-if="event" #badge><EventStatusBadge :status="event.status" /></template>
    <template #actions>
      <button type="button" class="btn btn-outline h-11 px-5" @click="backToList">取消</button>
    </template>
  </AdminPageHeader>

  <div v-if="mode === 'loading'" class="relative mt-7 h-[720px] rounded-3xl bg-surface-2">
    <div class="absolute inset-0 animate-pulse rounded-3xl bg-surface-2" />
    <LoadingSpinner label="正在載入活動資料…" class="absolute inset-0" />
  </div>

  <div v-else class="mt-7 grid items-start gap-6 xl:grid-cols-[1fr_340px]">
    <!-- 活動內容 -->
    <form class="card rounded-3xl p-6 lg:p-7" novalidate @submit.prevent>
      <h2 class="text-base font-bold text-ink">活動內容</h2>

      <!-- 已棄用 / 已下架不能修改，整個表單停用 -->
      <fieldset :disabled="!editable" class="disabled:opacity-70">
        <div class="mt-6">
          <label class="field-label">活動名稱 *</label>
          <label class="input-box h-11 text-sm" :class="{ 'is-error': errors.name }"><input v-model="form.name" maxlength="150" placeholder="輸入活動名稱" /></label>
          <p v-if="errors.name" class="field-error"><CircleAlert class="size-3.5" />{{ errors.name }}</p>
        </div>

        <div class="mt-6 grid gap-4 md:grid-cols-3">
          <div>
            <label class="field-label">活動分類 *</label>
            <SelectBox v-model="form.category" size="sm" :options="categoryOptions" placeholder="選擇分類" :disabled="!editable" :error="!!errors.category" />
          </div>
          <div>
            <label class="field-label">縣市 *</label>
            <SelectBox v-model="form.county" size="sm" :options="countyOptions" placeholder="選擇縣市" :disabled="!editable" :error="!!errors.county" />
          </div>
          <div>
            <label class="field-label">鄉鎮區 *</label>
            <SelectBox v-model="form.district" size="sm" :options="districtOptions" placeholder="選擇鄉鎮區" :disabled="!editable || !form.county" :error="!!errors.district" />
          </div>
        </div>
        <p v-if="errors.category || errors.county || errors.district" class="field-error">
          <CircleAlert class="size-3.5" />{{ errors.category || errors.county || errors.district }}
        </p>

        <div class="mt-6 grid gap-4 md:grid-cols-2">
          <div>
            <label class="field-label">活動地點 *</label>
            <label class="input-box h-11 text-sm" :class="{ 'is-error': errors.venue }">
              <MapPin class="size-4 shrink-0 text-ink-2" /><input v-model="form.venue" maxlength="150" placeholder="集合 / 起跑地點" />
            </label>
          </div>
          <div>
            <label class="field-label">主辦單位 *</label>
            <label class="input-box h-11 text-sm" :class="{ 'is-error': errors.organizer }">
              <Landmark class="size-4 shrink-0 text-ink-2" /><input v-model="form.organizer" maxlength="150" placeholder="輸入主辦單位" />
            </label>
          </div>
        </div>
        <p v-if="errors.venue || errors.organizer" class="field-error">
          <CircleAlert class="size-3.5" />{{ errors.venue || errors.organizer }}
        </p>

        <div class="mt-6 grid gap-4 md:grid-cols-3">
          <div v-for="f in DATE_FIELDS" :key="f.key">
            <label class="field-label">{{ f.label }}</label>
            <label class="input-box h-11 text-sm" :class="{ 'is-error': errors[f.key] }">
              <Calendar class="size-4 shrink-0 text-ink-2" /><input v-model="form[f.key]" type="date" />
            </label>
          </div>
        </div>
        <p v-if="errors.eventDate || errors.registrationEnd" class="field-error">
          <CircleAlert class="size-3.5" />{{ errors.eventDate || errors.registrationEnd }}
        </p>

        <div class="mt-6">
          <label class="field-label">官方報名連結 *</label>
          <label class="input-box h-11 text-sm" :class="{ 'is-error': errors.registrationUrl }">
            <Link2 class="size-4 shrink-0 text-ink-2" /><input v-model="form.registrationUrl" type="url" maxlength="500" placeholder="https://" />
          </label>
          <p v-if="errors.registrationUrl" class="field-error"><CircleAlert class="size-3.5" />{{ errors.registrationUrl }}</p>
        </div>

        <div class="mt-6">
          <label class="field-label">活動簡介</label>
          <textarea
            v-model="form.description"
            rows="3"
            class="w-full resize-y rounded-xl border border-line bg-surface px-3.5 py-3 text-sm leading-relaxed outline-none placeholder:text-text-lo focus:border-accent"
            placeholder="簡單介紹路線特色、適合對象…"
          />
        </div>

        <div class="mt-6">
          <label class="text-[13px] font-bold text-ink">賽事組別</label>
          <div class="mt-3 grid grid-cols-2 items-center gap-2.5 md:grid-cols-[2fr_1fr_1fr_1fr]">
            <input v-model="form.divisionName" maxlength="100" class="col-span-2 h-10 rounded-lg border border-line bg-paper/60 px-3 text-sm outline-none focus:border-accent md:col-span-1" placeholder="組別名稱（例：挑戰組）" />
            <label class="flex h-10 items-center gap-1.5 rounded-lg border bg-paper/60 px-3 text-sm" :class="errors.distanceKm ? 'border-danger' : 'border-line'">
              <input v-model.number="form.distanceKm" type="number" min="0" step="0.1" class="w-full min-w-0 bg-transparent font-display outline-none" placeholder="距離 *" aria-label="距離（公里）" />
              <span class="text-xs text-text-lo">km</span>
            </label>
            <input v-model="form.startTime" type="time" class="h-10 rounded-lg border border-line bg-paper/60 px-3 font-display text-sm outline-none" aria-label="起跑時間" />
            <label class="flex h-10 items-center gap-1.5 rounded-lg border bg-paper/60 px-3 text-sm" :class="errors.feeNtd ? 'border-danger' : 'border-line'">
              <span class="text-xs text-text-lo">NT$</span>
              <input v-model.number="form.feeNtd" type="number" min="0" step="50" class="w-full min-w-0 bg-transparent font-display outline-none" placeholder="報名費" aria-label="報名費" />
            </label>
          </div>
          <p v-if="errors.distanceKm || errors.feeNtd" class="field-error">
            <CircleAlert class="size-3.5" />{{ errors.distanceKm || errors.feeNtd }}
          </p>
        </div>
      </fieldset>
    </form>

    <!-- 右欄 -->
    <div class="flex flex-col gap-4">
      <section class="card p-5">
        <p class="text-[13px] font-bold text-ink">封面圖片</p>
        <input ref="fileInput" type="file" accept="image/jpeg,image/png" class="hidden" @change="onCoverChange" />
        <div v-if="form.coverUrl" class="relative mt-3 h-[150px] rounded-xl bg-cover bg-center" :style="{ backgroundImage: `url(${form.coverUrl})` }">
          <button
            v-if="editable"
            type="button"
            class="absolute right-2.5 bottom-2.5 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-ink disabled:opacity-60"
            :disabled="uploading"
            @click="fileInput?.click()"
          >
            <span class="flex items-center gap-1.5"><LoaderCircle v-if="uploading" class="size-3.5 animate-spin" />{{ uploading ? '上傳中…' : '更換' }}</span>
          </button>
        </div>
        <button
          v-else
          type="button"
          class="mt-3 flex h-[180px] w-full flex-col items-center justify-center gap-3 rounded-xl border border-line bg-paper/60 hover:bg-paper disabled:opacity-60"
          :disabled="!editable || uploading"
          @click="fileInput?.click()"
        >
          <LoaderCircle v-if="uploading" class="size-6 animate-spin text-accent" />
          <ImagePlus v-else class="size-6 text-ink-2" />
          <span class="rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink">{{ uploading ? '上傳中…' : '上傳封面' }}</span>
          <span class="text-xs text-ink-2">建議 1200×630，JPG / PNG，5MB 以內</span>
        </button>
      </section>

      <!-- 新增：直接發布 -->
      <section v-if="mode === 'new'" class="card p-5">
        <h2 class="flex items-center gap-2 text-base font-bold text-ink"><Send class="size-[18px]" />發布</h2>
        <p class="mt-3 text-[13px] leading-relaxed text-ink-2">手動新增的活動不需審核，建立後會直接以「已發布」狀態顯示在前台活動列表。</p>
        <dl class="mt-4 flex flex-col gap-2.5 rounded-xl bg-paper/70 px-3.5 py-3 text-xs">
          <div class="flex justify-between"><dt class="text-ink-2">來源</dt><dd class="font-bold">手動新增</dd></div>
          <div class="flex justify-between"><dt class="text-ink-2">建立後狀態</dt><dd class="font-bold text-accent">已發布</dd></div>
        </dl>
        <button type="button" class="btn btn-primary mt-4 h-10 w-full" :disabled="!!busy || uploading" @click="create">
          <LoaderCircle v-if="busy" class="size-4 animate-spin" /><Check v-else class="size-4" />{{ busy ? '建立中…' : '建立並發布' }}
        </button>
      </section>

      <!-- 待審核 -->
      <section v-else-if="mode === 'PENDING' && event" class="card border-2 border-warn p-5">
        <h2 class="flex items-center gap-2 text-base font-bold text-ink"><ClipboardCheck class="size-[18px] text-warn" />審核</h2>
        <ol class="mt-4 flex items-center gap-2 text-xs">
          <li class="flex items-center gap-1.5 text-ink-2"><span class="flex size-[18px] items-center justify-center rounded-full bg-accent text-white"><Check class="size-3" :stroke-width="3" /></span>{{ SOURCE_LABEL[event.source] }}</li>
          <li class="h-px flex-1 bg-line" />
          <li class="flex items-center gap-1.5 font-bold text-ink"><span class="size-[18px] rounded-full bg-warn" />待審核</li>
          <li class="h-px flex-1 bg-line" />
          <li class="flex items-center gap-1.5 text-ink-2"><span class="size-[18px] rounded-full bg-surface-2" />已發布</li>
        </ol>
        <dl class="mt-4 flex flex-col gap-2.5 rounded-xl bg-paper/70 px-3.5 py-3 text-xs">
          <div class="flex justify-between gap-3"><dt class="shrink-0 text-ink-2">來源</dt><dd class="font-bold">{{ sourceText }}</dd></div>
          <div class="flex justify-between gap-3"><dt class="shrink-0 text-ink-2">送審時間</dt><dd class="font-display font-semibold">{{ event.submittedAt ? formatDotDateTime(event.submittedAt) : '—' }}</dd></div>
        </dl>
        <div class="mt-4 grid grid-cols-2 gap-2.5">
          <button type="button" class="btn h-10 border border-danger bg-surface text-danger hover:bg-heart-soft" :disabled="!!busy || uploading" @click="reject"><Ban class="size-4" />棄用</button>
          <button type="button" class="btn btn-primary h-10" :disabled="!!busy || uploading" @click="publish"><LoaderCircle v-if="busy === 'publish'" class="size-4 animate-spin" /><Check v-else class="size-4" />{{ busy === 'publish' ? '發布中…' : '通過並發布' }}</button>
        </div>
      </section>

      <!-- 已發布 -->
      <section v-else-if="mode === 'PUBLISHED' && event" class="card p-5">
        <h2 class="flex items-center gap-2 text-base font-bold text-ink"><Globe class="size-[18px] text-accent" />發布狀態</h2>
        <p class="mt-3 text-[13px] leading-relaxed text-ink-2">此活動目前顯示在前台活動列表，儲存後會立即更新前台內容。</p>
        <dl class="mt-4 flex flex-col gap-2.5 rounded-xl bg-paper/70 px-3.5 py-3 text-xs">
          <div class="flex justify-between gap-3"><dt class="shrink-0 text-ink-2">來源</dt><dd class="font-bold">{{ SOURCE_LABEL[event.source] }}</dd></div>
          <div class="flex justify-between gap-3"><dt class="shrink-0 text-ink-2">發布時間</dt><dd class="font-display font-semibold">{{ event.publishedAt ? formatDotDateTime(event.publishedAt) : '—' }}</dd></div>
          <div class="flex justify-between gap-3"><dt class="shrink-0 text-ink-2">最後更新</dt><dd class="font-display font-semibold">{{ formatDotDateTime(event.updatedAt) }}<template v-if="event.updatedBy"> · {{ event.updatedBy }}</template></dd></div>
        </dl>
        <div class="mt-4 grid grid-cols-2 gap-2.5">
          <button type="button" class="btn btn-outline h-10" :disabled="!!busy || uploading" @click="closeEvent"><EyeOff class="size-4" />下架</button>
          <button type="button" class="btn btn-primary h-10" :disabled="!!busy || uploading" @click="save"><LoaderCircle v-if="busy === 'save'" class="size-4 animate-spin" /><Save v-else class="size-4" />{{ busy === 'save' ? '儲存中…' : '儲存變更' }}</button>
        </div>
      </section>

      <!-- 已棄用 / 已下架：後端不允許再修改，只能檢視 -->
      <section v-else-if="event" class="card p-5">
        <h2 class="flex items-center gap-2 text-base font-bold text-ink">活動狀態 <EventStatusBadge :status="event.status" /></h2>
        <p class="mt-3 flex items-start gap-1.5 text-[13px] leading-relaxed text-ink-2">
          <Lock class="mt-0.5 size-3.5 shrink-0" />此活動目前不會顯示在前台，且無法再修改內容。
        </p>
        <dl class="mt-4 flex flex-col gap-2.5 rounded-xl bg-paper/70 px-3.5 py-3 text-xs">
          <div class="flex justify-between gap-3"><dt class="shrink-0 text-ink-2">來源</dt><dd class="font-bold">{{ sourceText }}</dd></div>
          <div class="flex justify-between gap-3"><dt class="shrink-0 text-ink-2">最後更新</dt><dd class="font-display font-semibold">{{ formatDotDateTime(event.updatedAt) }}<template v-if="event.updatedBy"> · {{ event.updatedBy }}</template></dd></div>
        </dl>
      </section>
    </div>
  </div>
</template>

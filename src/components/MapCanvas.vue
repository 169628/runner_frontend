<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
// icon
import { Minus, Plus } from 'lucide-vue-next'
import LoadingSpinner from './LoadingSpinner.vue'
import type { RunRoute } from '@/types'
import { GOOGLE_MAP_ID, GOOGLE_MAPS_API_KEY, loadGoogleMaps, onGoogleMapsAuthFailure } from '@/utils/googleMaps'

/**
 * 地圖區塊
 * 1. 有 Google Maps 金鑰：用 Google 地圖畫出路線與起終點
 * 2. 沒有金鑰或載入失敗：改用靜態底圖 + SVG 畫出路線形狀（設計稿樣式）
 */
const props = withDefaults(
  defineProps<{
    route?: RunRoute | null
    /** 淡化底圖（蒐集中 / 尚未設定出發地點） */
    dimmed?: boolean
    /** 起終點旁顯示地點名稱 */
    showLabels?: boolean
    /** 縮放到整條路線時，四周要留的空間（px），用來避開疊在地圖上的資訊卡 */
    fitPadding?: number | google.maps.Padding
  }>(),
  { route: null, dimmed: false, showLabels: false, fitPadding: 56 },
)

// 路線顏色（對應 Tailwind 的 accent）
const ROUTE_COLOR = '#4A6F5C'
// 還沒有路線時，地圖顯示整個臺灣
const TAIWAN = { center: { lat: 23.7, lng: 120.96 }, zoom: 7 }

// ---------- Google 地圖 ----------

const mapEl = ref<HTMLDivElement>()
/** Google 地圖載入完成 */
const mapReady = ref(false)
/** 沒有金鑰、載入失敗或金鑰驗證失敗：改用靜態底圖 */
const useFallback = ref(!GOOGLE_MAPS_API_KEY)

// Google 地圖物件不需要 Vue 追蹤內部變化，用 shallowRef / 一般變數存放
const map = shallowRef<google.maps.Map | null>(null)
let routeLine: google.maps.Polyline | null = null
let markers: google.maps.marker.AdvancedMarkerElement[] = []
let MarkerClass: typeof google.maps.marker.AdvancedMarkerElement | null = null
let stopAuthListener: (() => void) | null = null

/** 起點 / 終點標記：圓形色塊 + （可選）地點名稱 */
function createMarkerContent(text: string, bgClass: string, label?: string) {
  const wrap = document.createElement('div')
  wrap.className = 'flex items-center gap-2'

  const dot = document.createElement('span')
  dot.className = `flex size-9 items-center justify-center rounded-full border-[3px] border-white text-[13px] font-bold text-white shadow-md ${bgClass}`
  dot.textContent = text
  wrap.append(dot)

  if (label) {
    const tag = document.createElement('span')
    tag.className = 'rounded-lg bg-white px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-ink shadow-sm'
    tag.textContent = label
    wrap.append(tag)
  }
  return wrap
}

/** 清掉地圖上舊的路線與標記 */
function clearRoute() {
  routeLine?.setMap(null)
  routeLine = null
  markers.forEach((m) => (m.map = null))
  markers = []
}

/** 依目前的 route 重畫路線、起終點，並把視角縮放到整條路線 */
function drawRoute() {
  // 已改用靜態底圖（例如金鑰驗證失敗）就不再操作 Google 地圖
  if (useFallback.value || !map.value || !MarkerClass) return

  // 畫地圖出錯時改用靜態底圖；不能讓錯誤往外丟，否則整個區塊會停止更新
  try {
    drawGoogleRoute(map.value, MarkerClass)
  } catch (err) {
    console.error('[Google Maps] 畫路線失敗，改用靜態底圖', err)
    switchToFallback()
  }
}

/** 改用靜態底圖，並丟掉 Google 地圖物件 */
function switchToFallback() {
  try {
    clearRoute()
  } catch {
    /* 地圖已失效，清不掉也沒關係 */
  }
  map.value = null
  useFallback.value = true
}

function drawGoogleRoute(gmap: google.maps.Map, Marker: typeof google.maps.marker.AdvancedMarkerElement) {
  clearRoute()

  const path = (props.route?.path ?? []).map(([lat, lng]) => ({ lat, lng }))
  if (!props.route || props.dimmed || path.length < 2) {
    gmap.setOptions(TAIWAN)
    return
  }

  routeLine = new google.maps.Polyline({
    map: gmap,
    path,
    strokeColor: ROUTE_COLOR,
    strokeOpacity: 1,
    strokeWeight: 6,
  })

  const { start, end, loop } = props.route
  const startPos = path[0]
  const endPos = path[path.length - 1]
  markers.push(
    new Marker({
      map: gmap,
      position: startPos,
      title: start.name,
      content: createMarkerContent('起', 'bg-accent', props.showLabels ? start.name : undefined),
      zIndex: 2,
    }),
  )
  // 環狀路線起終點相同，只標起點
  if (!loop) {
    markers.push(
      new Marker({
        map: gmap,
        position: endPos,
        title: end.name,
        content: createMarkerContent('終', 'bg-ink', props.showLabels ? end.name : undefined),
        zIndex: 1,
      }),
    )
  }

  const bounds = new google.maps.LatLngBounds()
  path.forEach((p) => bounds.extend(p))
  gmap.fitBounds(bounds, props.fitPadding)
}

onMounted(async () => {
  if (useFallback.value) return

  stopAuthListener = onGoogleMapsAuthFailure(switchToFallback)

  try {
    const [{ Map }, { AdvancedMarkerElement }] = await loadGoogleMaps()
    if (!mapEl.value) return

    MarkerClass = AdvancedMarkerElement
    map.value = new Map(mapEl.value, {
      ...TAIWAN,
      mapId: GOOGLE_MAP_ID,
      // 用自己的縮放按鈕，關掉 Google 預設的控制項
      disableDefaultUI: true,
      clickableIcons: false,
      // 手機上單指滑動是捲動頁面，雙指才移動地圖
      gestureHandling: 'cooperative',
    })
    mapReady.value = true
    drawRoute()
  } catch (err) {
    console.error('[Google Maps] 載入失敗，改用靜態底圖', err)
    switchToFallback()
  }
})

onBeforeUnmount(() => {
  stopAuthListener?.()
  if (!useFallback.value) clearRoute()
})

watch(() => [props.route, props.dimmed, props.showLabels], drawRoute)

// ---------- 縮放按鈕 ----------

// 靜態底圖的縮放倍率：1 ～ 2，每次按 + / - 變動 0.25
const zoom = ref(1)

function zoomIn() {
  if (!useFallback.value && map.value) {
    map.value.setZoom((map.value.getZoom() ?? TAIWAN.zoom) + 1)
    return
  }
  zoom.value = Math.min(zoom.value + 0.25, 2)
}

function zoomOut() {
  if (!useFallback.value && map.value) {
    map.value.setZoom((map.value.getZoom() ?? TAIWAN.zoom) - 1)
    return
  }
  zoom.value = Math.max(zoom.value - 0.25, 1)
}

// ---------- 靜態底圖（備用） ----------

/**
 * 經緯度 → 地圖上的百分比座標
 * 把整條路線縮放到地圖中間的範圍：x 10%～90%、y 30%～68%
 */
const points = computed(() => {
  const path = props.route?.path ?? []
  // 少於兩個點畫不出線
  if (path.length < 2) return []

  // path 的每個點是 [緯度, 經度]
  const lats = path.map((p) => p[0])
  const lngs = path.map((p) => p[1])
  const minLat = Math.min(...lats)
  const maxLat = Math.max(...lats)
  const minLng = Math.min(...lngs)
  const maxLng = Math.max(...lngs)

  // 經緯度範圍（|| 1 是為了避免所有點都在同一條線上時除以 0）
  const lngSpan = maxLng - minLng || 1
  const latSpan = maxLat - minLat || 1

  // 經度 → x：越東越右
  function toX(lng: number) {
    return 10 + ((lng - minLng) / lngSpan) * 80
  }
  // 緯度 → y：越北越上面（螢幕座標 y 往下變大，所以用減的）
  function toY(lat: number) {
    return 68 - ((lat - minLat) / latSpan) * 38
  }

  return path.map(([lat, lng]) => ({ x: toX(lng), y: toY(lat) }))
})

// SVG polyline 需要的格式：'x1,y1 x2,y2 ...'
const polyline = computed(() => points.value.map((p) => `${p.x},${p.y}`).join(' '))
const start = computed(() => points.value[0])
const end = computed(() => points.value[points.value.length - 1])
</script>

<template>
  <div class="relative overflow-hidden rounded-[28px] border border-line bg-[#EFEAE0]">
    <!-- Google 地圖 -->
    <template v-if="!useFallback">
      <div ref="mapEl" class="absolute inset-0" />
      <!-- 載入中 / 淡化時蓋一層底色 -->
      <div
        class="pointer-events-none absolute inset-0 bg-[#EFEAE0] transition-opacity duration-300"
        :class="!mapReady ? 'opacity-100' : dimmed ? 'opacity-65' : 'opacity-0'"
      />
      <LoadingSpinner v-if="!mapReady" label="地圖載入中…" class="pointer-events-none absolute inset-0" />
    </template>

    <!-- 靜態底圖（沒有金鑰或載入失敗時） -->
    <div v-else class="absolute inset-0 transition-transform duration-300" :style="{ transform: `scale(${zoom})` }">
      <img src="/images/map.jpg" alt="" class="size-full object-cover transition-opacity" :class="dimmed ? 'opacity-35' : ''" />

      <template v-if="route && points.length && !dimmed">
        <svg class="absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          <polyline
            :points="polyline"
            fill="none"
            :stroke="ROUTE_COLOR"
            stroke-width="6"
            stroke-linecap="round"
            stroke-linejoin="round"
            vector-effect="non-scaling-stroke"
          />
        </svg>
        <div class="absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-2" :style="{ left: `${start.x}%`, top: `${start.y}%` }">
          <span class="flex size-9 items-center justify-center rounded-full border-[3px] border-white bg-accent text-[13px] font-bold text-white shadow-md">起</span>
        </div>
        <span
          v-if="showLabels"
          class="absolute translate-x-7 -translate-y-1/2 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-ink shadow-sm"
          :style="{ left: `${start.x}%`, top: `${start.y}%` }"
        >
          {{ route.start.name }}
        </span>
        <template v-if="!route.loop">
          <div class="absolute -translate-x-1/2 -translate-y-1/2" :style="{ left: `${end.x}%`, top: `${end.y}%` }">
            <span class="flex size-9 items-center justify-center rounded-full border-[3px] border-white bg-ink text-[13px] font-bold text-white shadow-md">終</span>
          </div>
          <span
            v-if="showLabels"
            class="absolute translate-x-7 -translate-y-1/2 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-ink shadow-sm"
            :style="{ left: `${end.x}%`, top: `${end.y}%` }"
          >
            {{ route.end.name }}
          </span>
        </template>
      </template>
    </div>

    <!-- 疊在地圖上的資訊（摘要卡、狀態提示、圖例） -->
    <slot />

    <div class="absolute top-6 right-6 flex flex-col overflow-hidden rounded-xl bg-white shadow-sm" :class="{ 'opacity-50': dimmed }">
      <button type="button" class="flex size-10 items-center justify-center text-ink hover:bg-paper" aria-label="放大" @click="zoomIn">
        <Plus class="size-4" />
      </button>
      <button type="button" class="flex size-10 items-center justify-center text-ink hover:bg-paper" aria-label="縮小" @click="zoomOut">
        <Minus class="size-4" />
      </button>
    </div>
    <!-- Google 地圖自己會顯示版權資訊，靜態底圖才需要 -->
    <p v-if="useFallback" class="absolute right-5 bottom-3 text-xs text-ink-2/80">Map data © 第三方地圖服務</p>
  </div>
</template>

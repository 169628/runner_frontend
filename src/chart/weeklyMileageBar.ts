// 健康分析：過去 N 週跑量長條圖
import type { HealthAnalysis } from '@/types'

type Week = HealthAnalysis['weeklyMileage']['weeks'][number]

// ECharts 畫在 canvas 上，吃不到 Tailwind 的 class，只能直接寫色碼（對應 style.css 的 token）
const COLORS = {
  NORMAL: '#A9C4B6', // 常規週長條：accent-muted
  DELOAD: '#B9842F', // 減量週長條：warn
  CURRENT: '#4A6F5C', // 本週長條：accent
  ink: '#2F2B28',
  inkSoft: '#6F6760',
  warnInk: '#7A5418',
  line: '#E8DFD4',
}

// x 軸下方的週別說明（本週在 x 軸上也顯示「常規週」）
const TYPE_LABEL = { NORMAL: '常規週', DELOAD: '減量週', CURRENT: '常規週' }

// 滑鼠移上去時 tooltip 顯示的週別
const TOOLTIP_TYPE_LABEL = { NORMAL: '常規週', DELOAD: '減量週', CURRENT: '本週' }

export function weeklyMileageBarOption(weeks: Week[]) {
  // 超過 12 週（6 個月、1 年）長條會很密，改用精簡版樣式：不顯示數值、x 軸只顯示週數
  const dense = weeks.length > 12

  /** tooltip 內容：第 3 週・減量週 / 25 km */
  function tooltipFormatter(params: { dataIndex: number }[]) {
    const w = weeks[params[0].dataIndex]
    const typeLabel = TOOLTIP_TYPE_LABEL[w.type]

    return `第 ${w.week} 週・${typeLabel}<br/><b>${w.km} km</b>`
  }

  /**
   * x 軸文字，使用 ECharts 的 rich text 語法 {樣式名|文字}
   * 一般：兩行「第 3 週 / 減量週」；精簡版：只顯示週數
   */
  function axisLabelFormatter(_: string, i: number) {
    const w = weeks[i]
    if (dense) return `{week|${w.week}}`

    // 減量週的第二行用醒目的 deload 樣式
    const typeStyle = w.type === 'DELOAD' ? 'deload' : 'type'
    return `{week|第 ${w.week} 週}\n{${typeStyle}|${TYPE_LABEL[w.type]}}`
  }

  // 每根長條的資料與顏色
  const barData = weeks.map((w) => ({
    value: w.km,
    itemStyle: {
      color: COLORS[w.type],
      borderRadius: dense ? [3, 3, 0, 0] : [6, 6, 0, 0], // 只有上方兩個角是圓角
    },
    label: { color: w.type === 'DELOAD' ? COLORS.warnInk : COLORS.ink },
  }))

  return {
    animationDuration: 600,
    grid: { left: 0, right: 0, top: dense ? 16 : 32, bottom: dense ? 28 : 56 },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(232,223,212,0.35)' } },
      formatter: tooltipFormatter,
    },
    xAxis: {
      type: 'category',
      data: weeks.map((w) => w.week),
      axisTick: { show: false },
      axisLine: { lineStyle: { color: COLORS.line } },
      axisLabel: {
        interval: dense ? 'auto' : 0, // 0 = 每一週都顯示；auto = 太擠時由 ECharts 自動略過
        margin: 14,
        lineHeight: 24,
        formatter: axisLabelFormatter,
        rich: {
          week: { fontSize: 12, color: COLORS.ink, fontFamily: 'Noto Sans TC' },
          type: { fontSize: 12, color: COLORS.inkSoft, fontFamily: 'Noto Sans TC' },
          deload: { fontSize: 12, color: COLORS.DELOAD, fontWeight: 600, fontFamily: 'Noto Sans TC' },
        },
      },
    },
    // 不顯示 y 軸，數值直接標在長條上方
    yAxis: { type: 'value', show: false },
    series: [
      {
        type: 'bar',
        barCategoryGap: dense ? '30%' : '14%',
        data: barData,
        label: {
          show: !dense,
          position: 'top',
          distance: 8,
          formatter: '{c} km', // {c} 代表這根長條的數值
          fontFamily: 'Outfit',
          fontSize: 13,
          fontWeight: 500,
        },
      },
    ],
  }
}

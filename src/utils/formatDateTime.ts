import dayjs from 'dayjs'

// dayjs 的 day() 回傳 0（星期日）～ 6（星期六），用索引對應中文
const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六']

/**
 * 日期：2026.11.16
 */
export function formatDate(value: string | Date): string {
  return dayjs(value).format('YYYY.MM.DD')
}

/**
 * 日期 + 星期：2026.11.16 (日)
 */
export function formatDateWithWeekday(value: string | Date): string {
  const weekday = WEEKDAY[dayjs(value).day()]

  return `${formatDate(value)} (${weekday})`
}

/**
 * 完整中文日期：2026 年 11 月 16 日（日）
 */
export function formatDateLong(value: string | Date): string {
  const d = dayjs(value)
  const month = d.month() + 1 // dayjs 的月份從 0 開始，要 +1 才是實際月份
  const weekday = WEEKDAY[d.day()]

  return `${d.year()} 年 ${month} 月 ${d.date()} 日（${weekday}）`
}

/**
 * 月/日：10/31
 */
export function formatMonthDay(value: string | Date): string {
  return dayjs(value).format('MM/DD')
}

/**
 * 月/日 時:分：10/09 03:02
 */
export function formatShortDateTime(value: string | Date): string {
  return dayjs(value).format('MM/DD HH:mm')
}

/**
 * 年-月-日 時:分：2026-10-12 06:45
 */
export function formatDateTime(value: string | Date): string {
  return dayjs(value).format('YYYY-MM-DD HH:mm')
}

/**
 * 年.月.日 時:分：2026.10.09 03:02
 */
export function formatDotDateTime(value: string | Date): string {
  return dayjs(value).format('YYYY.MM.DD HH:mm')
}

/**
 * 配速：每公里秒數 → 分'秒"/km
 * 例：375 秒 → 6'15"/km；沒有資料（null）時顯示「—」
 */
export function formatPace(secPerKm: number | null): string {
  if (secPerKm == null) return '—'

  const min = Math.floor(secPerKm / 60)
  const sec = String(secPerKm % 60).padStart(2, '0') // 不足兩位數補 0，例如 5 → '05'

  return `${min}'${sec}"/km`
}

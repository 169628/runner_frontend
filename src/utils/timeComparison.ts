import dayjs from 'dayjs'
import type { RegistrationBadge } from '@/types'

/**
 * 距離某天還有幾天（只比日期、不比時間）
 * 當天回傳 0，已經過了回傳負數
 */
export function daysUntil(date: string, now: Date | number = Date.now()): number {
  // 兩邊都先切到當天 00:00，避免「還差 23 小時」被算成 0 天
  const target = dayjs(date).startOf('day')
  const today = dayjs(now).startOf('day')

  return target.diff(today, 'day')
}

/**
 * 報名狀態標籤：截止前 7 天內為「即將截止」，其餘為「報名中」
 */
export function registrationBadge(registrationEnd: string, now: Date | number = Date.now()): RegistrationBadge {
  const daysLeft = daysUntil(registrationEnd, now)

  if (daysLeft <= 7) return 'CLOSING_SOON'
  return 'OPEN'
}

/**
 * 判斷 date 是否落在 [from, to] 區間內
 * 1. 含頭尾兩天
 * 2. 沒有給的邊界視為不限制
 */
export function isWithinRange(date: string, from?: string, to?: string): boolean {
  const d = dayjs(date)

  const isBeforeFrom = !!from && d.isBefore(dayjs(from), 'day')
  const isAfterTo = !!to && d.isAfter(dayjs(to), 'day')

  return !isBeforeFrom && !isAfterTo
}

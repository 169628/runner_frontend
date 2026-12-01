/**
 * 金額格式化（在 main.ts 全域註冊為 $formatCurrency）
 * 例：1200 → 'NT$ 1,200'
 */
export function formatCurrency(value: number, prefix = 'NT$ '): string {
  // Intl.NumberFormat 會依地區自動加上千分位逗號
  const formatted = new Intl.NumberFormat('zh-TW').format(value)

  return `${prefix}${formatted}`
}

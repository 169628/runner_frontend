/**
 * 「哪些 API 不需要帶 token」的對照表
 * 1. 字串：完全比對路徑（不含 baseURL 與 query）
 * 2. 正則：用於帶參數的路徑
 */
export const ROUTE_TABLE: { public: (string | RegExp)[] } = {
  // 路線推薦依 Swagger 不需要登入；Google 綁定（/auth/google/bind）需要登入，不在這裡
  public: ['/auth/register', '/auth/login', '/auth/google', '/routes/recommendations'],
}

/**
 * 判斷某個 API 是否為公開 API（不需要 token）
 */
export function isPublicApi(url = ''): boolean {
  // 去掉 ?後面的 query，只留路徑來比對
  const path = url.split('?')[0]

  return ROUTE_TABLE.public.some((rule) => {
    if (typeof rule === 'string') return rule === path
    return rule.test(path)
  })
}

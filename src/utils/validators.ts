/**
 * 驗證 Email 格式
 */
export function isValidEmail(email: string): boolean {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

  return emailRegex.test(email)
}

/**
 * 是否為 Gmail 信箱（後端規定 Gmail 只能用 Google 登入，不能用帳密註冊）
 */
export function isGmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith('@gmail.com')
}

/**
 * 驗證密碼（與後端規格一致）
 * 1. 8～72 碼
 * 2. 至少包含一個英文字母
 * 3. 至少包含一個數字
 */
export function isValidPassword(password: string): boolean {
  const hasValidLength = password.length >= 8 && password.length <= 72
  const hasLetter = /[A-Za-z]/.test(password)
  const hasNumber = /[0-9]/.test(password)

  return hasValidLength && hasLetter && hasNumber
}

/**
 * 驗證網址必須是 https:// 開頭（用於活動報名連結）
 */
export function isValidHttpsUrl(url: string): boolean {
  const httpsUrlRegex = /^https:\/\/[^\s.]+\.[^\s]+$/

  return httpsUrlRegex.test(url)
}

// 密碼規則提示文字
// 後端上限 72 碼，由 PasswordInput 的 maxlength 擋住，提示只寫下限
export const PASSWORD_RULE_HINT = '至少 8 碼，需包含英文與數字'

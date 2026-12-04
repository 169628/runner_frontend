// A07–A10、A13、A15 目前登入者（/me）
import request from './request'
import type { ApiSuccess, ChangePasswordResult, HealthAnalysis, HealthRange, RaceRecommendation, User } from '@/types'

/**
 * 取得目前登入者資料（GET /me，後端已完成）
 * 重新整理頁面時用 token 查回使用者；token 失效會回 401
 */
export function getMe() {
  return request.get<ApiSuccess<User>>('/me').then((res) => res.data.data)
}

/**
 * 修改暱稱（PATCH /me，後端已完成）：回傳更新後的完整 User
 * 失敗代碼：400 VALIDATION_ERROR（暱稱需為 2～20 字）
 */
export function updateNickname(nickname: string) {
  return request.patch<ApiSuccess<User>>('/me', { nickname }).then((res) => res.data.data)
}

/**
 * 修改密碼（PUT /me/password，後端已完成）
 * 1. 臨時密碼登入的使用者，currentPassword 要送臨時密碼
 * 2. 成功後舊 token 全部失效，一定要換成回傳的新 token（由 store.changePassword 處理）
 * 失敗代碼：400 WRONG_PASSWORD / VALIDATION_ERROR / NO_PASSWORD_ACCOUNT（Google 帳號沒有密碼）
 */
export function changePassword(body: { currentPassword: string; newPassword: string }) {
  return request.put<ApiSuccess<ChangePasswordResult>>('/me/password', body).then((res) => res.data.data)
}

/**
 * 刪除自己的帳號（DELETE /me，後端已完成）
 * 失敗代碼：403 ADMIN_CANNOT_DELETE_SELF（管理員不能刪除自己）
 */
export function deleteAccount() {
  return request.delete('/me')
}

/**
 * 依訓練能力推薦賽事距離（A13，需綁定 Google）
 */
export function getRaceRecommendation() {
  return request.get<ApiSuccess<RaceRecommendation>>('/me/race-recommendation').then((res) => res.data.data)
}

/**
 * 健康分析（A15，需綁定 Google）
 * @param range 統計區間，預設 8 週
 */
export function getHealthAnalysis(range: HealthRange = '8W') {
  return request
    .get<ApiSuccess<HealthAnalysis>>('/me/health-analysis', { params: { range } })
    .then((res) => res.data.data)
}

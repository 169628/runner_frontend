// A08–A10、A13、A15 目前登入者（/me）
// 後端不提供 GET /me：登入者資料由前端在登入時存起來（見 stores/user.ts）
import request from './request'
import type { ApiSuccess, HealthAnalysis, HealthRange, RaceRecommendation } from '@/types'

/**
 * 修改暱稱（A08）
 */
export function updateNickname(nickname: string) {
  return request
    .patch<ApiSuccess<{ id: number; nickname: string }>>('/me', { nickname })
    .then((res) => res.data.data)
}

/**
 * 修改密碼（A09）
 * 臨時密碼登入的使用者，currentPassword 要送臨時密碼
 */
export function changePassword(body: { currentPassword: string; newPassword: string }) {
  return request
    .put<ApiSuccess<{ mustChangePassword: boolean }>>('/me/password', body)
    .then((res) => res.data.data)
}

/**
 * 刪除自己的帳號（A10）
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

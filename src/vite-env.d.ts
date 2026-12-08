/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string
  readonly VITE_USE_MOCK: string
  /** Google OAuth Client ID（要跟後端使用同一組；vite.config.ts 的 envPrefix 有開放） */
  readonly GOOGLE_CLIENT_ID?: string
  /** Google Maps JavaScript API 金鑰（vite.config.ts 的 envPrefix 有開放 GOOGLE_MAPS_ 開頭的變數） */
  readonly GOOGLE_MAPS_API_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

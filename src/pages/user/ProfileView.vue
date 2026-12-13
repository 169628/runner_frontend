<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
// icon
import { Check, CircleAlert, LoaderCircle, Lock, LogOut, Trash2 } from 'lucide-vue-next'
// 自製元件
import ConfirmModal from '@/components/ConfirmModal.vue'
import GoogleIcon from '@/components/GoogleIcon.vue'
import PasswordForm, { type PasswordPayload } from '@/components/PasswordForm.vue'
import StatusBadge from '@/components/StatusBadge.vue'
import { ApiError, deleteAccount, updateNickname } from '@/api'
import { useUserStore } from '@/stores/user'
import { GoogleOAuthConfigError, startGoogleAuth } from '@/utils/googleOAuth'
// 日期格式化
import { formatDate } from '@/utils/formatDateTime'
// 自製提示框
import { swalHandler } from '@/utils/swalHandler'

const store = useUserStore()
const router = useRouter()

// 這頁一定是登入後才進得來（router 守衛），所以 user 不會是 null
const user = computed(() => store.user!)

const nickname = ref(user.value.nickname)
const nicknameError = ref('')
const saving = ref(false)
const binding = ref(false)
const deleteOpen = ref(false)
const deleting = ref(false)

// 暱稱在別處被更新時（例如儲存成功），輸入框跟著同步
watch(
  () => user.value.nickname,
  (value) => {
    nickname.value = value
  },
)

// user.google.linked：是否已連結 Google；user.authProvider === 'GOOGLE'：用 Google 註冊、沒有密碼（不顯示修改密碼）

// ---------- 基本資料 ----------

async function saveNickname() {
  const value = nickname.value.trim()

  if (value.length < 2 || value.length > 20) {
    nicknameError.value = '暱稱需為 2～20 字'
    return
  }
  nicknameError.value = ''

  saving.value = true
  try {
    // 後端回傳更新後的完整 User，直接換上
    store.user = await updateNickname(value)
    swalHandler.success('已儲存變更')
  } catch (err) {
    if (err instanceof ApiError) {
      // 後端的錯誤訊息（例如「暱稱需為 2～20 字」）顯示在暱稱欄位下方
      nicknameError.value = err.fields.nickname ?? err.message
    } else {
      nicknameError.value = '儲存失敗'
    }
  } finally {
    saving.value = false
  }
}

/** 取消：還原成目前儲存的暱稱 */
function resetNickname() {
  nickname.value = user.value.nickname
  nicknameError.value = ''
}

// ---------- Google 帳號 ----------

async function bindGoogle() {
  binding.value = true
  try {
    // 綁定完成後回到這一頁；真實環境整頁導去 Google，mock 模式直接前往 callback
    const callback = startGoogleAuth('BIND', '/profile')
    if (callback) await router.push(callback)
  } catch (err) {
    console.error('[Google 綁定]', err)
    swalHandler.error(err instanceof GoogleOAuthConfigError ? err.message : '無法前往 Google，請稍後再試')
    binding.value = false
  }
}

// ---------- 修改密碼 ----------

async function submitPassword({ currentPassword, newPassword }: PasswordPayload) {
  // 由 store 處理：後端會讓舊 token 失效，要換上新 token
  await store.changePassword(currentPassword, newPassword)
  swalHandler.success('密碼已更新', '其他裝置上的登入狀態已失效')
}

// ---------- 登出 / 刪除帳號 ----------

async function logout() {
  await store.logout()
  router.replace({ name: 'login' })
}

async function confirmDelete() {
  deleting.value = true
  try {
    await deleteAccount()

    // 帳號已經不存在，不用再打登出 API，只清前端狀態
    store.clear()
    deleteOpen.value = false
    await router.replace({ name: 'login' })
    swalHandler.success('帳號已刪除')
  } catch (err) {
    deleteOpen.value = false
    // 例如 403 ADMIN_CANNOT_DELETE_SELF：管理員不可刪除自己的帳號
    const message = err instanceof ApiError ? err.message : '刪除失敗，請稍後再試'
    swalHandler.error(message)
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-[720px] px-5 pt-8 pb-16 lg:pt-16 lg:pb-24">
    <!-- 會員資訊 -->
    <header class="flex items-center gap-4 lg:gap-6">
      <div class="flex size-16 shrink-0 items-center justify-center rounded-full bg-accent-soft font-heading text-[28px] font-bold text-accent lg:size-24 lg:text-[40px]">
        {{ store.initial }}
      </div>
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 class="font-heading text-[26px] font-bold text-ink lg:text-[34px]">{{ user.nickname }}</h1>
          <StatusBadge :tone="user.role === 'ADMIN' ? 'sleep' : 'accent'">
            {{ user.role === 'ADMIN' ? '管理員 ADMIN' : '一般會員 USER' }}
          </StatusBadge>
        </div>
        <p class="mt-2 text-sm text-text-lo">{{ formatDate(user.createdAt) }} 加入 Pacer</p>
      </div>
      <button type="button" class="btn btn-outline h-10 shrink-0 px-4" @click="logout"><LogOut class="size-4" />登出</button>
    </header>

    <!-- 基本資料 -->
    <form class="card mt-8 rounded-3xl p-6 lg:p-8" novalidate @submit.prevent="saveNickname">
      <h2 class="text-lg font-bold text-ink">基本資料</h2>
      <label class="field-label mt-6">暱稱</label>
      <label class="input-box" :class="{ 'is-error': nicknameError }">
        <input v-model="nickname" maxlength="20" />
      </label>
      <p v-if="nicknameError" class="field-error"><CircleAlert class="size-3.5" />{{ nicknameError }}</p>

      <label class="field-label mt-6">Email</label>
      <div class="input-box bg-surface-2 text-text-lo">
        <span class="flex-1 truncate">{{ user.email }}</span>
        <Lock class="size-4 shrink-0 text-ink-2" />
      </div>
      <p class="field-hint">Email 為登入帳號，無法修改</p>

      <div class="mt-8 flex gap-3 sm:justify-end">
        <button type="button" class="btn btn-outline h-[46px] flex-1 px-6 sm:flex-none" @click="resetNickname">取消</button>
        <button type="submit" class="btn btn-primary h-[46px] flex-1 px-7 sm:flex-none" :disabled="saving">
          {{ saving ? '儲存中…' : '儲存變更' }}
        </button>
      </div>
    </form>

    <!-- Google 帳號 -->
    <section class="card mt-8 flex flex-col gap-4 rounded-3xl p-6 sm:flex-row sm:items-center sm:gap-4 lg:px-7">
      <div class="flex items-start gap-4 sm:flex-1">
        <span class="flex size-11 shrink-0 items-center justify-center rounded-full bg-surface-2 text-ink"><GoogleIcon class="size-5" /></span>
        <div class="min-w-0">
          <h2 class="text-base font-bold text-ink">Google 帳號</h2>
          <p class="mt-1 text-[13px] leading-relaxed text-text-lo">
            <template v-if="user.google.linked && user.google.needsReauth">Google 授權已失效，請重新授權才能繼續使用「健康分析」。</template>
            <template v-else-if="user.google.linked">已綁定 Google 帳號，訓練紀錄將用於「健康分析」與活動列表的「依訓練能力找賽事」。</template>
            <template v-else>綁定後可讀取你的訓練紀錄，開放「健康分析」與活動列表的「依訓練能力找賽事」。</template>
          </p>
        </div>
      </div>
      <StatusBadge v-if="user.google.linked && !user.google.needsReauth" :dot="false" class="self-start !px-3.5 !py-2 !text-[13px] sm:self-center"><Check class="size-3.5" />已綁定</StatusBadge>
      <!-- 沒綁定，或授權失效要重新授權：都是用 Google 帳號再綁定一次 -->
      <button v-else type="button" class="btn btn-dark h-10 shrink-0 px-5" :disabled="binding" @click="bindGoogle">
        <LoaderCircle v-if="binding" class="size-4 animate-spin" /><GoogleIcon v-else class="size-4" />{{ binding ? '前往 Google…' : user.google.linked ? '重新授權 Google' : '綁定 Google 帳號' }}
      </button>
    </section>

    <!-- 修改密碼（Google 註冊的帳號沒有密碼，不顯示） -->
    <div v-if="store.hasPassword" class="mt-8">
      <PasswordForm description="更新後，其他裝置上的登入狀態將會失效。" :submit="submitPassword" />
    </div>

    <!-- 刪除帳號 -->
    <section class="card mt-8 flex flex-col gap-4 rounded-3xl p-6 sm:flex-row sm:items-center lg:px-7">
      <div class="flex-1">
        <h2 class="text-base font-bold text-ink">刪除此帳號</h2>
        <p class="mt-1 text-[13px] text-text-lo">刪除後將無法復原，帳號與所有個人資料都會被移除。</p>
      </div>
      <button type="button" class="btn btn-danger h-10 px-5" @click="deleteOpen = true"><Trash2 class="size-4" />刪除帳號</button>
    </section>

    <ConfirmModal
      :open="deleteOpen"
      title="確定要刪除帳號嗎？"
      description="刪除後將無法復原，你的帳號、個人資料與已同步的訓練紀錄都會被永久移除。"
      confirm-label="確認刪除帳號"
      :confirm-icon="Trash2"
      :loading="deleting"
      @close="deleteOpen = false"
      @confirm="confirmDelete"
    />
  </div>
</template>

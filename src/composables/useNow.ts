import { onBeforeUnmount, onMounted, ref } from 'vue'

/**
 * 響應式「現在時間」，每 interval 毫秒更新一次（預設 1 分鐘）
 * 用於畫面上需要隨時間變化的文字，例如「剩 3 天」
 */
export function useNow(interval = 60_000) {
  const now = ref(new Date())
  let timer: ReturnType<typeof setInterval> | undefined

  function tick() {
    now.value = new Date()
  }

  onMounted(() => {
    timer = setInterval(tick, interval)
  })

  // 元件卸載時要清掉計時器，否則會一直在背景執行
  onBeforeUnmount(() => {
    clearInterval(timer)
  })

  return now
}

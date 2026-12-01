import Swal from 'sweetalert2'

/**
 * SweetAlert2 封裝：統一 Pacer 的按鈕顏色與字型
 * 在 main.ts 全域註冊為 $swal，script 中則直接 import swalHandler 使用
 */

// 一般對話框（需要使用者按按鈕關閉）的共用設定
const base = Swal.mixin({
  confirmButtonColor: '#4A6F5C',
  cancelButtonColor: '#6F6760',
  customClass: { popup: 'font-body rounded-3xl' },
})

// 右上角小提示（toast）的共用設定：不顯示按鈕，2.2 秒後自動消失
const toast = Swal.mixin({
  toast: true,
  position: 'top',
  showConfirmButton: false,
  timer: 2200,
  timerProgressBar: false,
})

export const swalHandler = {
  /** 成功提示（toast） */
  success(title: string, text?: string) {
    return toast.fire({ icon: 'success', title, text })
  },

  /** 錯誤提示（toast） */
  error(title: string, text?: string) {
    return toast.fire({ icon: 'error', title, text })
  },

  /** 一般資訊提示（toast） */
  info(title: string, text?: string) {
    return toast.fire({ icon: 'info', title, text })
  },

  /** 警告對話框：需要使用者按「知道了」才會關閉 */
  alert(title: string, text?: string) {
    return base.fire({ icon: 'warning', title, text, confirmButtonText: '知道了' })
  },

  /**
   * 確認對話框：使用者按下確認回傳 true，按取消或關閉回傳 false
   * 用法：if (!(await swalHandler.confirm('確定刪除？'))) return
   */
  async confirm(title: string, text?: string, confirmButtonText = '確定') {
    const result = await base.fire({
      icon: 'question',
      title,
      text,
      showCancelButton: true,
      confirmButtonText,
      cancelButtonText: '取消',
    })

    return result.isConfirmed
  },
}

export type SwalHandler = typeof swalHandler

import { ref } from 'vue'

import { i18n } from '@/i18n'

interface Position {
  x: number
  y: number
}

interface ConfirmOptions {
  message: string
  confirmText?: string
  cancelText?: string
  placement?: 'top' | 'bottom' | 'center'
}

export function useConfirmDialog() {
  const showDialog = ref(false)
  const dialogMessage = ref('')
  const dialogPosition = ref<Position | undefined>()
  const dialogConfirmText = ref(i18n.global.t('common.dialog.confirm'))
  const dialogCancelText = ref(i18n.global.t('common.dialog.cancel'))
  const dialogPlacement = ref<'top' | 'bottom' | 'center'>('top')
  
  let resolvePromise: ((value: boolean) => void) | null = null

  const confirm = (
    options: ConfirmOptions,
    targetElement?: HTMLElement | Event
  ): Promise<boolean> => {
    return new Promise((resolve) => {
      resolvePromise = resolve
      
      // 设置弹窗内容
      dialogMessage.value = options.message
      dialogConfirmText.value = options.confirmText || i18n.global.t('common.dialog.confirm')
      dialogCancelText.value = options.cancelText || i18n.global.t('common.dialog.cancel')
      dialogPlacement.value = options.placement || 'top'
      
      // 计算位置
      if (targetElement) {
        let element: HTMLElement | null = null
        
        if (targetElement instanceof Event) {
          element = targetElement.target as HTMLElement
        } else {
          element = targetElement
        }
        
        if (element) {
          const rect = element.getBoundingClientRect()
          dialogPosition.value = {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height // 定位到按钮下方
          }
        }
      } else {
        dialogPosition.value = undefined
      }
      
      showDialog.value = true
    })
  }

  const handleConfirm = () => {
    showDialog.value = false
    if (resolvePromise) {
      resolvePromise(true)
      resolvePromise = null
    }
  }

  const handleCancel = () => {
    showDialog.value = false
    if (resolvePromise) {
      resolvePromise(false)
      resolvePromise = null
    }
  }

  const handleClose = () => {
    showDialog.value = false
    if (resolvePromise) {
      resolvePromise(false)
      resolvePromise = null
    }
  }

  return {
    // 状态
    showDialog,
    dialogMessage,
    dialogPosition,
    dialogConfirmText,
    dialogCancelText,
    dialogPlacement,
    
    // 方法
    confirm,
    handleConfirm,
    handleCancel,
    handleClose
  }
}
import { ref, type ComputedRef, type Ref } from 'vue'
import type { RequestItem } from '@/services/api'
import { requestsStore } from '@/stores/requests'
import { toast } from '@/composables/useToast'
import { useI18n } from 'vue-i18n'

interface RequestMetadataActionsOptions {
  requestsData: ComputedRef<RequestItem[]>
  selectedIds: Ref<Set<string>>
  refreshTable: () => void
}

export function useRequestMetadataActions(options: RequestMetadataActionsOptions) {
  const { t } = useI18n()
  // 对话框状态
  const noteDialog = ref({
    show: false,
    request: null as RequestItem | null,
    initialNote: ''
  })

  // 备注编辑状态
  const noteText = ref<string>('')

  const handleAddNote = (request: RequestItem) => {
    // 设置当前备注文本（如果有的话）
    noteText.value = request.note || ''

    // 设置对话框状态
    noteDialog.value = {
      show: true,
      request,
      initialNote: request.note || ''
    }
  }

  // 颜色值转换函数 - 将十六进制颜色转换为后端接受的颜色名称
  const convertColorToBackendFormat = (hexColor: string | null): string | null => {
    if (!hexColor) return null

    // 十六进制颜色到后端颜色名称的映射
    const colorMap: Record<string, string> = {
      '#ff4444': 'red',
      '#ff8844': 'orange',
      '#ffff44': 'yellow',
      '#44ff44': 'green',
      '#4444ff': 'blue',
      '#8844ff': 'purple'
    }

    return colorMap[hexColor] || null
  }

  const handleSetColor = async (request: RequestItem, color: string | null) => {
    try {
      // 将前端颜色转换为后端格式
      const backendColor = convertColorToBackendFormat(color)

      // 调用API更新颜色标记
      await requestsStore.updateRequestColor(request.id, backendColor)

      // 立即更新本地数据
      const requestIndex = options.requestsData.value.findIndex(r => r.id === request.id)
      if (requestIndex !== -1) {
        const updatedRequest = { ...options.requestsData.value[requestIndex], color: color ?? undefined }
        options.requestsData.value.splice(requestIndex, 1, updatedRequest)

        console.log('📊 本地数据已更新:', {
          requestId: request.id,
          frontendColor: color,
          backendColor,
          updatedRecord: options.requestsData.value[requestIndex]
        })
      }

      // 强制刷新表格显示
      options.refreshTable()

      toast.success(t('request.toast.colorOk'))
    } catch (error) {
      console.error('⚠️ 颜色标记更新失败:', error)
      toast.error(t('request.toast.colorFail'))
    }
  }

  const handleMarkAll = async (color: string) => {
    const idsToMark = Array.from(options.selectedIds.value)
    const colorValue = color === 'none' ? '' : color

    try {
      // 批量更新颜色标记
      for (const id of idsToMark) {
        await requestsStore.updateRequestMetadata(id, { colorMark: colorValue })
      }
    } catch (error) {
      console.error('批量标记颜色失败:', error)
    }
  }

  // 备注确认处理函数
  const handleNoteConfirm = async () => {
    const request = noteDialog.value.request
    if (!request) return

    try {
      // 调用API更新备注
      await requestsStore.updateRequestNote(request.id, noteText.value)

      // 立即更新本地数据
      const requestIndex = options.requestsData.value.findIndex(r => r.id === request.id)
      if (requestIndex !== -1) {
        options.requestsData.value[requestIndex].note = noteText.value
      }

      // 强制刷新表格显示
      options.refreshTable()

      // 关闭对话框
      noteDialog.value.show = false

      // 显示成功通知
      toast.success(t('request.toast.noteOk'))
    } catch (error) {
      console.error('⚠️ 备注更新失败:', error)
      toast.error(t('request.toast.noteFail'))
    }
  }

  return {
    noteDialog,
    noteText,
    handleAddNote,
    handleSetColor,
    handleMarkAll,
    handleNoteConfirm
  }
}

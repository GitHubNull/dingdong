import { ref, type ComputedRef, type Ref } from 'vue'
import type { TableColumn } from '../../types'

export function useGTableResize(
  safeColumns: ComputedRef<TableColumn[]>,
  currentColumnWidths: Ref<Record<string, number>>,
  emitColumnResize: (columnKey: string, width: number) => void
) {
  // 列宽调整状态
  const resizing = ref(false)
  const resizeStartX = ref(0)
  const resizeColumn = ref('')

  // 列宽调整功能
  const startResize = (event: MouseEvent, columnKey: string) => {
    event.preventDefault()
    event.stopPropagation()

    resizing.value = true
    resizeColumn.value = columnKey
    resizeStartX.value = event.clientX

    document.addEventListener('mousemove', handleResize)
    document.addEventListener('mouseup', endResize)
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'

    // 添加拖拽时的视觉反馈
    const header = document.querySelector(`th[data-column="${columnKey}"]`)
    if (header) {
      header.classList.add('resizing')
    }
  }

  const handleResize = (event: MouseEvent) => {
    if (!resizing.value || !resizeColumn.value) return

    const deltaX = event.clientX - resizeStartX.value
    const column = safeColumns.value.find(col => col.key === resizeColumn.value)

    if (column) {
      const currentWidth = currentColumnWidths.value[resizeColumn.value] || parseInt(column.width || '100')
      const newWidth = Math.max(60, currentWidth + deltaX) // 最小宽度60px

      currentColumnWidths.value[resizeColumn.value] = newWidth

      // 立即更新DOM中的列宽
      const header = document.querySelector(`th[data-column="${resizeColumn.value}"]`) as HTMLElement
      if (header) {
        header.style.width = `${newWidth}px`
      }

      emitColumnResize(resizeColumn.value, newWidth)
    }

    resizeStartX.value = event.clientX
  }

  const endResize = () => {
    const columnKey = resizeColumn.value

    resizing.value = false
    resizeColumn.value = ''

    document.removeEventListener('mousemove', handleResize)
    document.removeEventListener('mouseup', endResize)
    document.body.style.cursor = 'default'
    document.body.style.userSelect = 'auto'

    // 移除拖拽时的视觉反馈
    const header = document.querySelector(`th[data-column="${columnKey}"]`)
    if (header) {
      header.classList.remove('resizing')
    }
  }

  return {
    startResize
  }
}

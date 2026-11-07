import { ref, type ComputedRef } from 'vue'
import type { TableColumn } from '../../types'

export function useGTableColumnDrag(
  columnDraggable: () => boolean,
  safeColumns: ComputedRef<TableColumn[]>,
  emitColumnReorder: (newColumnOrder: string[]) => void
) {
  // 列拖拽重排序状态
  const dragging = ref(false)
  const dragStartIndex = ref(-1)
  const dragOverIndex = ref(-1)
  const draggedColumn = ref('')

  const getDragClass = (index: number): string => {
    const classes = []

    if (dragging.value) {
      if (index === dragStartIndex.value) {
        classes.push('dragging')
      }
      if (index === dragOverIndex.value && index !== dragStartIndex.value) {
        classes.push('drag-over')
      }
    }

    return classes.join(' ')
  }

  const handleDragStart = (event: DragEvent, index: number, columnKey: string) => {
    if (!columnDraggable()) return

    dragging.value = true
    dragStartIndex.value = index
    draggedColumn.value = columnKey

    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', columnKey)
    }
  }

  const handleDragOver = (event: DragEvent, index: number) => {
    if (!dragging.value) return

    event.preventDefault()
    event.dataTransfer!.dropEffect = 'move'

    if (index !== dragStartIndex.value) {
      dragOverIndex.value = index
    }
  }

  const handleDragEnter = (event: DragEvent) => {
    if (!dragging.value) return
    event.preventDefault()
  }

  const handleDragLeave = (event: DragEvent) => {
    // 只有在真正离开元素时才清除drag-over状态
    const target = event.target as HTMLElement
    const relatedTarget = event.relatedTarget as HTMLElement

    if (!target.contains(relatedTarget)) {
      dragOverIndex.value = -1
    }
  }

  const handleDrop = (event: DragEvent, dropIndex: number) => {
    if (!dragging.value || !columnDraggable()) return

    event.preventDefault()

    const startIndex = dragStartIndex.value
    const endIndex = dropIndex

    if (startIndex !== endIndex) {
      // 重新排列列顺序
      const newColumnOrder = [...safeColumns.value.map(col => col.key)]
      const draggedItem = newColumnOrder.splice(startIndex, 1)[0]
      newColumnOrder.splice(endIndex, 0, draggedItem)

      emitColumnReorder(newColumnOrder)
    }
  }

  const handleDragEnd = () => {
    dragging.value = false
    dragStartIndex.value = -1
    dragOverIndex.value = -1
    draggedColumn.value = ''
  }

  return {
    getDragClass,
    handleDragStart,
    handleDragOver,
    handleDragEnter,
    handleDragLeave,
    handleDrop,
    handleDragEnd
  }
}

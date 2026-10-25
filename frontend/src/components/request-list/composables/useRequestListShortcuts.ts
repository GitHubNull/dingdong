import { onMounted, onUnmounted, type Ref } from 'vue'

interface RequestListShortcutsOptions {
  selectedIds: Ref<Set<string>>
  showDeleteConfirm: Ref<boolean>
  clearSelection: () => void
  handleSelectAll: (selected: boolean) => void
}

export function useRequestListShortcuts(options: RequestListShortcutsOptions) {
  // 键盘快捷键处理
  const handleKeyDown = (event: KeyboardEvent) => {
    // Delete键快速删除
    if (event.key === 'Delete' && options.selectedIds.value.size > 0) {
      if (!options.showDeleteConfirm.value) {
        options.showDeleteConfirm.value = true
      }
      return
    }

    // Ctrl+A全选
    if (event.ctrlKey && event.key === 'a') {
      event.preventDefault()
      options.handleSelectAll(true)
      return
    }

    // Escape键取消选择或关闭对话框
    if (event.key === 'Escape') {
      if (options.showDeleteConfirm.value) {
        options.showDeleteConfirm.value = false
      } else if (options.selectedIds.value.size > 0) {
        options.clearSelection()
      }
      return
    }
  }

  onMounted(() => {
    // 监听键盘事件
    document.addEventListener('keydown', handleKeyDown)
  })

  onUnmounted(() => {
    document.removeEventListener('keydown', handleKeyDown)
  })
}

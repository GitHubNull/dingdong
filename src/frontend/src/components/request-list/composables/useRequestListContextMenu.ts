import { onMounted, onUnmounted, ref } from 'vue'
import type { RequestItem } from '@/services/api'

export function useRequestListContextMenu() {
  const contextMenu = ref({
    show: false,
    x: 0,
    y: 0,
    request: null as RequestItem | null
  })

  const closeContextMenu = () => {
    contextMenu.value.show = false
  }

  const handleRowRightClick = (request: RequestItem, event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()

    // 组件挂载后会按实际尺寸收敛到视口内
    contextMenu.value = {
      show: true,
      x: event.clientX,
      y: event.clientY,
      request
    }
  }

  // 关闭外部点击事件处理
  const handleClickOutside = (event: MouseEvent) => {
    if (!contextMenu.value.show) return
    const target = event.target
    if (target instanceof Element && target.closest('.request-context-menu')) {
      return
    }
    contextMenu.value.show = false
  }

  onMounted(() => {
    // 监听点击事件关闭右键菜单
    document.addEventListener('click', handleClickOutside)
  })

  onUnmounted(() => {
    document.removeEventListener('click', handleClickOutside)
  })

  return {
    contextMenu,
    closeContextMenu,
    handleRowRightClick
  }
}

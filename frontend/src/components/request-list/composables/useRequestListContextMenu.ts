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

    // 计算菜单位置，确保在视口内
    const menuWidth = 180 // 菜单宽度
    const menuHeight = 300 // 菜单高度
    const x = event.clientX + menuWidth > window.innerWidth
      ? event.clientX - menuWidth
      : event.clientX
    const y = event.clientY + menuHeight > window.innerHeight
      ? event.clientY - menuHeight
      : event.clientY

    contextMenu.value = {
      show: true,
      x,
      y,
      request
    }
  }

  // 关闭外部点击事件处理
  const handleClickOutside = (event: MouseEvent) => {
    if (contextMenu.value.show) {
      // 检查点击是否在菜单内部
      const target = event.target as Element
      const menuElement = document.querySelector('.context-menu')
      if (menuElement && menuElement.contains(target)) {
        return
      }

      contextMenu.value.show = false
    }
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

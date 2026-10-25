import { ref } from 'vue'
import type { DragState, PanelLayout, PanelState } from '../types'

export function usePanelDrag(
  panelLayout: PanelLayout,
  panelStates: Record<string, PanelState>,
  dragLocked: boolean
) {
  const dragState = ref<DragState>({
    isDragging: false,
    draggedPanel: null,
    dragOverRegion: null
  })

  // 开始拖拽
  const startDrag = (event: DragEvent, panelId: string) => {
    if (dragLocked || panelStates[panelId].pinned) return
    
    dragState.value.isDragging = true
    dragState.value.draggedPanel = panelId
    
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', panelId)
    }
  }

  // 处理拖拽悬停
  const handleDragOver = (event: DragEvent, regionId: string) => {
    if (!dragState.value.isDragging || dragLocked) return
    
    event.preventDefault()
    dragState.value.dragOverRegion = regionId
  }

  // 处理拖拽离开
  const handleDragLeave = (event: DragEvent) => {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
    const x = event.clientX
    const y = event.clientY
    
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
      dragState.value.dragOverRegion = null
    }
  }

  // 处理放置
  const handleDrop = (event: DragEvent, targetRegion: string) => {
    if (!dragState.value.isDragging || dragLocked) return
    
    event.preventDefault()
    
    const draggedPanelId = dragState.value.draggedPanel
    if (!draggedPanelId) return
    
    // 找到面板当前所在的区域
    let sourceRegion: string | null = null
    for (const [region, panels] of Object.entries(panelLayout)) {
      if (panels.includes(draggedPanelId)) {
        sourceRegion = region
        break
      }
    }
    
    if (sourceRegion && sourceRegion !== targetRegion) {
      // 从源区域移除面板
      const sourceIndex = panelLayout[sourceRegion as keyof PanelLayout].indexOf(draggedPanelId)
      if (sourceIndex > -1) {
        panelLayout[sourceRegion as keyof PanelLayout].splice(sourceIndex, 1)
      }
      
      // 添加到目标区域的开头（这样更直观）
      panelLayout[targetRegion as keyof PanelLayout].unshift(draggedPanelId)
      
      console.log(`面板 ${draggedPanelId} 从 ${sourceRegion} 移动到 ${targetRegion}`)
      console.log('当前布局:', JSON.stringify(panelLayout, null, 2))
    }
    
    handleDragEnd()
  }

  // 结束拖拽
  const handleDragEnd = () => {
    dragState.value.isDragging = false
    dragState.value.draggedPanel = null
    dragState.value.dragOverRegion = null
  }

  return {
    dragState,
    startDrag,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleDragEnd
  }
}
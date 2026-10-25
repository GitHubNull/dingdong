import { computed } from 'vue'
import type { RegionSize, PanelLayout } from '../types'

export function useLayoutResize(
  regions: Record<string, RegionSize>,
  panelLayout: PanelLayout,
  containerHeight: number
) {
  // 计算中间区域高度
  const middleHeight = computed(() => {
    let height = containerHeight
    if (hasPanel('top')) height -= regions.top.size + 8 // 8px for splitter
    if (hasPanel('bottom')) height -= regions.bottom.size + 8 // 8px for splitter
    return Math.max(200, height)
  })

  // 检查区域是否有面板
  const hasPanel = (region: string): boolean => {
    return panelLayout[region as keyof PanelLayout].length > 0
  }

  // 调整区域大小
  const resizeRegion = (region: string, delta: number) => {
    const regionConfig = regions[region]
    if (!regionConfig) return

    if (region === 'top') {
      // 顶部区域垂直调整
      const newSize = Math.max(regionConfig.min, Math.min(regionConfig.max, regionConfig.size + delta))
      regions[region].size = newSize
    } else {
      // 水平调整 - 需要重新计算百分比
      const currentSize = regionConfig.size
      const deltaPercent = (delta / window.innerWidth) * 100
      
      if (region === 'left') {
        const newSize = Math.max(regionConfig.min, Math.min(regionConfig.max, currentSize + deltaPercent))
        const diff = newSize - currentSize
        regions.left.size = newSize
        regions.center.size = Math.max(regions.center.min, regions.center.size - diff)
      } else if (region === 'center') {
        const newSize = Math.max(regionConfig.min, Math.min(regionConfig.max, currentSize + deltaPercent))
        const diff = newSize - currentSize
        regions.center.size = newSize
        regions.right.size = Math.max(regions.right.min, regions.right.size - diff)
      } else if (region === 'right') {
        // 当拖拽右侧边界时，直接调整右侧面板大小
        const newSize = Math.max(regionConfig.min, Math.min(regionConfig.max, currentSize - deltaPercent))
        const diff = currentSize - newSize
        regions.right.size = newSize
        regions.center.size = Math.max(regions.center.min, regions.center.size + diff)
      }
    }
  }

  // 专门处理底部区域的调整
  const resizeBottomRegion = (delta: number) => {
    const regionConfig = regions.bottom
    if (!regionConfig) return
    
    // 底部区域向上拖动时delta为负值，需要反转以增大面积
    const newSize = Math.max(regionConfig.min, Math.min(regionConfig.max, regionConfig.size - delta))
    regions.bottom.size = newSize
  }

  return {
    middleHeight,
    hasPanel,
    resizeRegion,
    resizeBottomRegion
  }
}
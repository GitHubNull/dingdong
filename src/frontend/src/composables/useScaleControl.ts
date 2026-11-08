import { ref, computed } from 'vue'

import { i18n } from '@/i18n'

/**
 * 缩放控制组合函数
 * 支持1, 1.25, 1.5, 1.75, 2, 2.5, 3倍缩放
 * 左键循环放大，右键回到1倍
 */
export function useScaleControl(storageKey?: string) {
  // 缩放级别数组
  const scaleSteps = [1, 1.25, 1.5, 1.75, 2, 2.5, 3]
  
  // 当前缩放级别索引
  const currentScaleIndex = ref(0)
  
  // 初始化从localStorage恢复
  if (storageKey) {
    const stored = localStorage.getItem(storageKey)
    if (stored) {
      try {
        const savedScale = parseFloat(stored)
        const index = scaleSteps.indexOf(savedScale)
        if (index !== -1) {
          currentScaleIndex.value = index
        }
      } catch (error) {
        console.warn('恢复缩放级别失败:', error)
      }
    }
  }
  
  // 当前缩放值
  const currentScale = computed(() => scaleSteps[currentScaleIndex.value])
  
  // CSS样式对象
  const scaleStyle = computed(() => ({
    transform: `scale(${currentScale.value})`,
    transformOrigin: 'center',
    transition: 'transform 0.2s ease-out'
  }))
  
  // 保存到localStorage
  const saveScale = () => {
    if (storageKey) {
      localStorage.setItem(storageKey, currentScale.value.toString())
    }
  }
  
  // 左键点击：循环放大
  const handleLeftClick = () => {
    currentScaleIndex.value = (currentScaleIndex.value + 1) % scaleSteps.length
    saveScale()
    console.log('缩放等级:', currentScale.value)
  }
  
  // 右键点击：回到1倍
  const handleRightClick = (event: MouseEvent) => {
    event.preventDefault() // 阻止默认右键菜单
    currentScaleIndex.value = 0 // 回到1倍
    saveScale()
    console.log('缩放重置为1倍')
  }
  
  // 设置特定缩放级别
  const setScale = (scale: number) => {
    const index = scaleSteps.indexOf(scale)
    if (index !== -1) {
      currentScaleIndex.value = index
      saveScale()
    }
  }
  
  // 获取下一个缩放级别
  const getNextScale = () => {
    const nextIndex = (currentScaleIndex.value + 1) % scaleSteps.length
    return scaleSteps[nextIndex]
  }
  
  // 检查是否是最大缩放
  const isMaxScale = computed(() => currentScaleIndex.value === scaleSteps.length - 1)
  
  // 检查是否是最小缩放
  const isMinScale = computed(() => currentScaleIndex.value === 0)
  
  return {
    // 状态
    currentScale,
    currentScaleIndex,
    scaleSteps,
    scaleStyle,
    isMaxScale,
    isMinScale,
    
    // 方法
    handleLeftClick,
    handleRightClick,
    setScale,
    getNextScale,
    
    // 工具方法
    saveScale
  }
}

/**
 * 格式化缩放显示文本
 */
export function formatScaleText(scale: number): string {
  if (scale === 1) return '1×'
  if (scale % 1 === 0) return `${scale}×`
  return `${scale}×`
}

/**
 * 获取缩放提示文本
 */
export function getScaleTooltip(scale: number, nextScale: number): string {
  return i18n.global.t('request.viewer.zoomTooltip', { current: formatScaleText(scale), next: formatScaleText(nextScale) })
}
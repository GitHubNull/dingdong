import { nextTick, onMounted, onUnmounted, ref } from 'vue'

export function useRequestListContainerWidth() {
  // 自适应宽度监听
  const containerRef = ref<HTMLElement>()
  const containerWidth = ref(1200) // 默认宽度
  let resizeObserver: ResizeObserver | null = null

  // 设置宽度监听器
  const setupWidthObserver = () => {
    if (!containerRef.value) return

    // 初始化容器宽度
    containerWidth.value = containerRef.value.offsetWidth

    // 创建ResizeObserver
    resizeObserver = new ResizeObserver(entries => {
      for (const entry of entries) {
        containerWidth.value = entry.contentRect.width
      }
    })

    // 开始观察容器大小变化
    resizeObserver.observe(containerRef.value)
  }

  onMounted(() => {
    // 设置容器宽度监听
    nextTick(() => {
      setupWidthObserver()
    })
  })

  onUnmounted(() => {
    // 清理ResizeObserver
    if (resizeObserver) {
      resizeObserver.disconnect()
      resizeObserver = null
    }
  })

  return {
    containerRef
  }
}

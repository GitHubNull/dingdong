import { computed, ref, type Ref } from 'vue'

const ROW_HEIGHT = 26
const OVERSCAN = 6

/** 简易窗口化渲染：按 scrollTop 计算可视行区间。 */
export function useVirtualRows(count: Ref<number>, containerRef: Ref<HTMLElement | undefined>) {
  const scrollTop = ref(0)
  const viewportHeight = ref(400)

  const onScroll = () => {
    const element = containerRef.value
    if (!element) return
    scrollTop.value = element.scrollTop
    viewportHeight.value = element.clientHeight
  }

  const startIndex = computed(() =>
    Math.max(0, Math.floor(scrollTop.value / ROW_HEIGHT) - OVERSCAN)
  )
  const endIndex = computed(() =>
    Math.min(count.value, Math.ceil((scrollTop.value + viewportHeight.value) / ROW_HEIGHT) + OVERSCAN)
  )
  const totalHeight = computed(() => count.value * ROW_HEIGHT)
  const offsetY = computed(() => startIndex.value * ROW_HEIGHT)

  return { ROW_HEIGHT, startIndex, endIndex, totalHeight, offsetY, onScroll }
}

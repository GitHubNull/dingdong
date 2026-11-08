import { computed, ref, type Ref } from 'vue'

const ROW_HEIGHT = 26
const OVERSCAN = 6
/** 距底超过两行视为用户离开底部，停止自动跟随 */
const FOLLOW_THRESHOLD_ROWS = 2

/** 简易窗口化渲染：按 scrollTop 计算可视行区间，并维护底部跟随状态。 */
export function useVirtualRows(
  count: Ref<number>,
  containerRef: Ref<HTMLElement | undefined>,
  rowHeight: Ref<number> = ref(ROW_HEIGHT)
) {
  const scrollTop = ref(0)
  const viewportHeight = ref(400)
  const following = ref(true)

  const sync = () => {
    const element = containerRef.value
    if (!element) return
    scrollTop.value = element.scrollTop
    viewportHeight.value = element.clientHeight
    const distance = element.scrollHeight - element.scrollTop - element.clientHeight
    following.value = distance <= rowHeight.value * FOLLOW_THRESHOLD_ROWS
  }

  const onScroll = () => sync()

  const startIndex = computed(() =>
    Math.max(0, Math.floor(scrollTop.value / rowHeight.value) - OVERSCAN)
  )
  const endIndex = computed(() =>
    Math.min(
      count.value,
      Math.ceil((scrollTop.value + viewportHeight.value) / rowHeight.value) + OVERSCAN
    )
  )
  const totalHeight = computed(() => count.value * rowHeight.value)
  const offsetY = computed(() => startIndex.value * rowHeight.value)

  function scrollToBottom(): void {
    const element = containerRef.value
    if (!element) return
    element.scrollTop = element.scrollHeight
    scrollTop.value = element.scrollTop
    following.value = true
  }

  function scrollToIndex(index: number): void {
    const element = containerRef.value
    if (!element) return
    element.scrollTop = Math.max(0, index * rowHeight.value)
    scrollTop.value = element.scrollTop
  }

  function measure(): void {
    sync()
  }

  return {
    ROW_HEIGHT,
    startIndex,
    endIndex,
    totalHeight,
    offsetY,
    onScroll,
    following,
    scrollToBottom,
    scrollToIndex,
    measure
  }
}

import { onUnmounted, ref } from 'vue'

/** HttpMessageViewer 左右/上下分栏的拖拽分割逻辑（基线 + delta，20%~80% 钳制） */
export function usePaneSplit() {
  const horizontalSplit = ref(50)
  const verticalSplit = ref(50)

  const isDragging = ref(false)
  const dragType = ref<'horizontal' | 'vertical' | null>(null)
  const startPosition = ref({ x: 0, y: 0 })
  const startSplit = ref(0)

  const beginDrag = (event: MouseEvent, type: 'horizontal' | 'vertical') => {
    isDragging.value = true
    dragType.value = type
    startPosition.value = { x: event.clientX, y: event.clientY }
    startSplit.value = type === 'horizontal' ? horizontalSplit.value : verticalSplit.value

    const divider = event.target as HTMLElement
    divider.classList.add('dragging')

    document.addEventListener('mousemove', handleDrag)
    document.addEventListener('mouseup', stopDrag)
    document.body.style.cursor = type === 'horizontal' ? 'col-resize' : 'row-resize'
    document.body.style.userSelect = 'none'

    event.preventDefault()
  }

  const startHorizontalDrag = (event: MouseEvent) => beginDrag(event, 'horizontal')
  const startVerticalDrag = (event: MouseEvent) => beginDrag(event, 'vertical')

  const handleDrag = (event: MouseEvent) => {
    if (!isDragging.value || !dragType.value) return

    const horizontal = dragType.value === 'horizontal'
    const container = document.querySelector(horizontal ? '.horizontal-layout' : '.vertical-layout') as HTMLElement
    if (!container) return

    const total = horizontal ? container.offsetWidth : container.offsetHeight
    const delta = horizontal
      ? event.clientX - startPosition.value.x
      : event.clientY - startPosition.value.y
    const next = Math.max(20, Math.min(80, startSplit.value + (delta / total) * 100))

    if (horizontal) horizontalSplit.value = next
    else verticalSplit.value = next
  }

  const stopDrag = () => {
    document.querySelectorAll('.pane-divider.dragging').forEach(divider => divider.classList.remove('dragging'))

    isDragging.value = false
    dragType.value = null

    document.removeEventListener('mousemove', handleDrag)
    document.removeEventListener('mouseup', stopDrag)
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
  }

  onUnmounted(() => {
    if (isDragging.value) stopDrag()
  })

  return { horizontalSplit, verticalSplit, startHorizontalDrag, startVerticalDrag }
}

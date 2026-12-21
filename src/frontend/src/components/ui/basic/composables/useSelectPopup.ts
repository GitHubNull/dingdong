import { onBeforeUnmount, ref, type Ref } from 'vue'

interface SelectPopupOptions {
  gap?: number
  margin?: number
  maxHeight?: number
  minHeight?: number
}

let cachedScrollbarWidth: number | null = null

function getScrollbarWidth(): number {
  if (cachedScrollbarWidth !== null) return cachedScrollbarWidth
  const probe = document.createElement('div')
  probe.style.position = 'absolute'
  probe.style.top = '-9999px'
  probe.style.width = '100px'
  probe.style.height = '100px'
  probe.style.overflow = 'scroll'
  document.body.appendChild(probe)
  cachedScrollbarWidth = Math.max(0, probe.offsetWidth - probe.clientWidth)
  probe.remove()
  return cachedScrollbarWidth
}

export function useSelectPopup(
  rootRef: Ref<HTMLElement | undefined>,
  triggerRef: Ref<HTMLElement | undefined>,
  panelRef: Ref<HTMLElement | undefined>,
  isOpen: Ref<boolean>,
  onOutside: () => void,
  options: SelectPopupOptions = {}
) {
  const gap = options.gap ?? 4
  const margin = options.margin ?? 8
  const maxHeight = options.maxHeight ?? 320
  const minHeight = options.minHeight ?? 80
  const panelStyle = ref<Record<string, string>>({})
  let naturalWidth = 0

  function measureNaturalWidth(panel: HTMLElement): number {
    const previous = panel.style.cssText
    panel.style.width = 'max-content'
    panel.style.maxWidth = `${window.innerWidth - margin * 2}px`
    panel.style.maxHeight = 'none'
    const width = panel.offsetWidth
    panel.style.cssText = previous
    return width
  }

  function updatePosition(): void {
    const rect = triggerRef.value?.getBoundingClientRect()
    const panel = panelRef.value
    if (!rect || !panel) return
    if (naturalWidth <= 0) naturalWidth = measureNaturalWidth(panel)
    const viewportWidth = window.innerWidth
    const viewportHeight = window.innerHeight
    const maxAvailableWidth = viewportWidth - margin * 2
    const contentHeight = panel.scrollHeight
    const spaceBelow = viewportHeight - rect.bottom - gap - margin
    const spaceAbove = rect.top - gap - margin
    const openUp = spaceBelow < Math.min(contentHeight, maxHeight) && spaceAbove > spaceBelow
    const limit = Math.min(maxHeight, openUp ? spaceAbove : spaceBelow)
    const needsScroll = contentHeight > limit
    const scrollbar = needsScroll ? getScrollbarWidth() : 0
    const width = Math.min(Math.max(rect.width, naturalWidth) + scrollbar, maxAvailableWidth)
    const left = Math.max(margin, Math.min(rect.left, viewportWidth - width - margin))
    const style: Record<string, string> = {
      left: `${left}px`,
      width: `${width}px`
    }
    if (openUp) style.bottom = `${viewportHeight - rect.top + gap}px`
    else style.top = `${rect.bottom + gap}px`
    if (needsScroll) style.maxHeight = `${Math.max(minHeight, limit)}px`
    panelStyle.value = style
  }

  function resetMetrics(): void {
    naturalWidth = 0
  }

  function handlePointerDown(event: Event): void {
    const target = event.target as Node | null
    if (!target) return
    if (rootRef.value?.contains(target) || panelRef.value?.contains(target)) return
    onOutside()
  }

  function handleScroll(event: Event): void {
    if (!isOpen.value) return
    const target = event.target
    if (target instanceof Node && panelRef.value?.contains(target)) return
    updatePosition()
  }

  function handleResize(): void {
    if (isOpen.value) updatePosition()
  }

  function attach(): void {
    document.addEventListener('pointerdown', handlePointerDown, true)
    window.addEventListener('resize', handleResize)
    window.addEventListener('scroll', handleScroll, true)
  }

  function detach(): void {
    document.removeEventListener('pointerdown', handlePointerDown, true)
    window.removeEventListener('resize', handleResize)
    window.removeEventListener('scroll', handleScroll, true)
  }

  onBeforeUnmount(detach)

  return { panelStyle, updatePosition, resetMetrics, attach, detach }
}

import { getCurrentInstance, onBeforeUnmount, ref, type Ref } from 'vue'

export interface TourTargetRect {
  top: number
  right: number
  bottom: number
  left: number
  width: number
  height: number
}

const MAX_ATTEMPTS = 24
const RETRY_MS = 100

function toRect(value: DOMRect): TourTargetRect {
  return {
    top: value.top,
    right: value.right,
    bottom: value.bottom,
    left: value.left,
    width: value.width,
    height: value.height
  }
}

function isVisible(element: HTMLElement): boolean {
  const style = window.getComputedStyle(element)
  if (style.display === 'none' || style.visibility === 'hidden') return false
  const rect = element.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0
}

export function useTourTarget(): {
  rect: Ref<TourTargetRect | null>
  refresh: (selectors: string[]) => void
  stop: () => void
} {
  const rect = ref<TourTargetRect | null>(null)
  let selectors: string[] = []
  let attempts = 0
  let retryTimer: ReturnType<typeof setTimeout> | null = null
  let frame = 0
  let mutationObserver: MutationObserver | null = null
  let resizeObserver: ResizeObserver | null = null
  let observedElement: HTMLElement | null = null

  function findTarget(): HTMLElement | null {
    for (const name of selectors) {
      const element = document.querySelector<HTMLElement>(`[data-tour="${name}"]`)
      if (element && isVisible(element)) return element
    }
    return null
  }

  function clearRetry(): void {
    if (retryTimer !== null) clearTimeout(retryTimer)
    retryTimer = null
    if (frame) cancelAnimationFrame(frame)
    frame = 0
  }

  function bindResize(element: HTMLElement): void {
    if (observedElement === element) return
    resizeObserver?.disconnect()
    observedElement = element
    if (typeof ResizeObserver === 'undefined') return
    resizeObserver = new ResizeObserver(measure)
    resizeObserver.observe(element)
  }

  function measure(): void {
    const element = observedElement && document.contains(observedElement) && isVisible(observedElement)
      ? observedElement
      : findTarget()
    if (!element) {
      rect.value = null
      return
    }
    observedElement = element
    bindResize(element)
    rect.value = toRect(element.getBoundingClientRect())
  }

  function scheduleMeasure(): void {
    if (frame) cancelAnimationFrame(frame)
    frame = requestAnimationFrame(measure)
  }

  function attempt(): void {
    const element = findTarget()
    if (!element) {
      rect.value = null
      observedElement = null
      if (attempts < MAX_ATTEMPTS) {
        attempts += 1
        retryTimer = setTimeout(attempt, RETRY_MS)
      }
      return
    }
    observedElement = element
    mutationObserver?.disconnect()
    mutationObserver = null
    bindResize(element)
    element.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    frame = requestAnimationFrame(measure)
  }

  function refresh(nextSelectors: string[]): void {
    clearRetry()
    selectors = nextSelectors
    attempts = 0
    mutationObserver?.disconnect()
    if (typeof MutationObserver !== 'undefined') {
      mutationObserver = new MutationObserver(scheduleMeasure)
      mutationObserver.observe(document.body, { childList: true, subtree: true })
    }
    attempt()
  }

  function stop(): void {
    clearRetry()
    mutationObserver?.disconnect()
    resizeObserver?.disconnect()
    mutationObserver = null
    resizeObserver = null
    observedElement = null
    rect.value = null
  }

  function teardown(): void {
    stop()
    window.removeEventListener('resize', scheduleMeasure)
    document.removeEventListener('scroll', scheduleMeasure, true)
    window.visualViewport?.removeEventListener('resize', scheduleMeasure)
    window.visualViewport?.removeEventListener('scroll', scheduleMeasure)
  }

  window.addEventListener('resize', scheduleMeasure)
  document.addEventListener('scroll', scheduleMeasure, true)
  window.visualViewport?.addEventListener('resize', scheduleMeasure)
  window.visualViewport?.addEventListener('scroll', scheduleMeasure)

  if (getCurrentInstance()) onBeforeUnmount(teardown)

  return { rect, refresh, stop }
}

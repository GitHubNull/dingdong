import { computed, onBeforeUnmount, ref, watch, type ComputedRef, type Ref } from 'vue'
import { HEX_LINE_TEXT_WIDTH, type HexLine } from './useHexDump'
import { highlightHexRegion } from './hexSearch'
import { computeHexVisibleRange, hexLineScrollTop } from './hexViewport'
import type { TextSearchResult } from './useTextSearch'

interface Options {
  lines: ComputedRef<HexLine[]>
  rowHeight: ComputedRef<number>
  contentElement: Ref<HTMLElement> | Ref<HTMLElement | undefined>
  searchResults: Ref<TextSearchResult[]>
  currentMatch: Ref<number>
}

/** 十六进制虚拟列表：只渲染视口附近的行，并用上下占位保持总滚动高度。 */
export function useHexVirtualRows(options: Options) {
  const scrollTop = ref(0)
  const viewportHeight = ref(0)
  let viewportFrame = 0
  let viewportObserver: ResizeObserver | null = null
  let viewportElement: HTMLElement | null = null

  function readViewport() {
    viewportFrame = 0
    const element = options.contentElement.value
    if (!element) return
    scrollTop.value = element.scrollTop
    viewportHeight.value = element.clientHeight
  }

  function scheduleViewport() {
    if (viewportFrame) return
    viewportFrame = requestAnimationFrame(readViewport)
  }

  function attachViewport(element: HTMLElement | null | undefined) {
    viewportElement?.removeEventListener('scroll', scheduleViewport)
    viewportObserver?.disconnect()
    viewportObserver = null
    viewportElement = element ?? null
    if (!viewportElement) return
    viewportElement.addEventListener('scroll', scheduleViewport, { passive: true })
    viewportObserver = new ResizeObserver(scheduleViewport)
    viewportObserver.observe(viewportElement)
    readViewport()
  }

  function scrollToMatch(result: TextSearchResult) {
    const element = options.contentElement.value
    if (!element) return
    const lineIndex = Math.floor(result.start / (HEX_LINE_TEXT_WIDTH + 1))
    element.scrollTop = hexLineScrollTop(
      lineIndex,
      options.rowHeight.value,
      options.rowHeight.value,
      element.clientHeight
    )
    readViewport()
  }

  const visibleRange = computed(() => computeHexVisibleRange({
    scrollTop: scrollTop.value,
    viewportHeight: viewportHeight.value,
    rowHeight: options.rowHeight.value,
    headerHeight: options.rowHeight.value,
    totalLines: options.lines.value.length
  }))
  const topSpacerHeight = computed(() => visibleRange.value.start * options.rowHeight.value)
  const bottomSpacerHeight = computed(() => (
    Math.max(0, options.lines.value.length - visibleRange.value.end) * options.rowHeight.value
  ))

  const renderedLines = computed(() => {
    const { start, end } = visibleRange.value
    const lines = options.lines.value
    const result: Array<{ line: HexLine; hexHtml: string; asciiHtml: string }> = []
    for (let index = start; index < end; index++) {
      const line = lines[index]
      if (!line) continue
      result.push({
        line,
        hexHtml: highlightHexRegion(line, 'hex', options.searchResults.value, options.currentMatch.value),
        asciiHtml: highlightHexRegion(line, 'ascii', options.searchResults.value, options.currentMatch.value)
      })
    }
    return result
  })

  watch(() => options.contentElement.value, (element) => attachViewport(element), { immediate: true })

  onBeforeUnmount(() => {
    viewportElement?.removeEventListener('scroll', scheduleViewport)
    viewportObserver?.disconnect()
    if (viewportFrame) cancelAnimationFrame(viewportFrame)
  })

  return {
    topSpacerHeight,
    bottomSpacerHeight,
    renderedLines,
    scrollToMatch,
    readViewport,
    scheduleViewport,
    attachViewport
  }
}

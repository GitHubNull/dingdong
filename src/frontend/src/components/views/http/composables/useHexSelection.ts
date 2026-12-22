import { computed, onBeforeUnmount, ref, type ComputedRef, type Ref } from 'vue'
import type { HexLine, HexModel } from './useHexDump'
import {
  byteIndexFromColumn,
  hexCharacterForByte,
  normalizeByteRange,
  selectionForLine,
  type HexRegion
} from './hexSelection'
import { indexAtPosition, metricSpan, type CellMetric } from './hexMetrics'

interface Options {
  hexModel: ComputedRef<HexModel>
  columnMetrics: Ref<CellMetric[]>
  asciiMetrics: Ref<CellMetric[]>
  editable: () => boolean
  beginByteEdit: (event: MouseEvent) => void
}

/** 十六进制字节选区：点选/拖选、当前字节高亮与双击进入字节编辑。 */
export function useHexSelection(options: Options) {
  const selectionAnchor = ref<number | null>(null)
  const selectionFocus = ref<number | null>(null)
  const selectedRange = computed(() => (
    selectionAnchor.value === null || selectionFocus.value === null
      ? null
      : normalizeByteRange(
        selectionAnchor.value,
        selectionFocus.value,
        options.hexModel.value.bytes.length
      )
  ))
  let dragging = false
  let lastByteDown = { offset: -1, time: 0 }

  const metricsFor = (region: HexRegion) => (
    region === 'hex' ? options.columnMetrics.value : options.asciiMetrics.value
  )

  function selectionStyle(line: HexLine, region: HexRegion) {
    const selected = selectionForLine(line, selectedRange.value)
    if (!selected) return null
    const span = metricSpan(metricsFor(region), selected.start, selected.end)
    return span ? { left: `${span.left}px`, width: `${span.width}px` } : null
  }

  function currentByteStyle(line: HexLine, region: HexRegion) {
    const focus = selectionFocus.value
    if (focus === null || focus < line.offset || focus >= line.offset + line.byteCount) return null
    const span = metricSpan(metricsFor(region), focus - line.offset, focus - line.offset)
    return span ? { left: `${span.left}px`, width: `${span.width}px` } : null
  }

  function byteAtPointer(event: MouseEvent | PointerEvent, element: HTMLElement): number | null {
    const line = options.hexModel.value.lines[Number(element.dataset.offset) / 16]
    const region = element.dataset.byteRegion as HexRegion
    const metrics = metricsFor(region)
    if (!line || !region || !metrics.length) return null
    const index = indexAtPosition(event.clientX - element.getBoundingClientRect().left, metrics)
    if (index === null) return null
    const column = region === 'hex' ? hexCharacterForByte(index) : index
    return byteIndexFromColumn(line, region, column)
  }

  function moveSelection(event: PointerEvent) {
    if (!dragging) return
    const element = document.elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>('[data-byte-region]')
    if (!element) return
    const index = byteAtPointer(event, element)
    if (index !== null) selectionFocus.value = index
  }

  function endSelection() {
    dragging = false
    window.removeEventListener('pointermove', moveSelection)
    window.removeEventListener('pointerup', endSelection)
  }

  function beginSelection(event: PointerEvent) {
    if (event.button !== 0) return
    const resolved = byteAtPointer(event, event.currentTarget as HTMLElement)
    if (resolved === null) return
    const now = performance.now()
    const repeatedByte = resolved === lastByteDown.offset && now - lastByteDown.time < 500
    const clickedSelectedByte = selectionAnchor.value === resolved && selectionFocus.value === resolved
    if (options.editable() && (repeatedByte || clickedSelectedByte)) {
      lastByteDown = { offset: -1, time: 0 }
      options.beginByteEdit(event)
      return
    }
    lastByteDown = { offset: resolved, time: now }
    selectionAnchor.value = resolved
    selectionFocus.value = resolved
    dragging = true
    window.addEventListener('pointermove', moveSelection)
    window.addEventListener('pointerup', endSelection, { once: true })
  }

  function resetSelection() {
    selectionAnchor.value = null
    selectionFocus.value = null
  }

  onBeforeUnmount(endSelection)

  return {
    beginSelection,
    selectionStyle,
    currentByteStyle,
    byteAtPointer,
    resetSelection
  }
}

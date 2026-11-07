import { buildHexModel, HEX_COLUMN_STARTS } from './useHexDump'

export const ASCII_HEADER = '0123456789ABCDEF'
const HEX_COLUMN_PROBE = buildHexModel('0'.repeat(16)).lines[0].hex
const ASCII_STARTS = Array.from({ length: 16 }, (_, index) => index)

export interface CellMetric {
  left: number
  width: number
}

export interface HexLayoutMetrics {
  columns: CellMetric[]
  ascii: CellMetric[]
}

export interface CellSpan {
  left: number
  width: number
}

export function measureCellMetrics(
  cell: HTMLElement | null | undefined,
  probeText: string,
  starts: number[],
  charCount: number
): CellMetric[] {
  if (!cell) return []
  const probe = document.createElement('span')
  probe.textContent = probeText
  probe.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;white-space:pre;pointer-events:none;'
  cell.appendChild(probe)
  const text = probe.firstChild
  if (!(text instanceof Text)) {
    probe.remove()
    return []
  }
  const origin = cell.getBoundingClientRect().left
  const range = document.createRange()
  const metrics = starts.map(start => {
    range.setStart(text, start)
    range.setEnd(text, Math.min(start + charCount, text.length))
    const rect = range.getBoundingClientRect()
    return { left: rect.left - origin, width: rect.width }
  })
  probe.remove()
  return metrics.every(metric => metric.width > 0) ? metrics : []
}

export function measureHexColumns(content: HTMLElement | null | undefined): HexLayoutMetrics {
  const hexCell = content?.querySelector<HTMLElement>('.hex-cell[data-byte-region="hex"]')
  const asciiCell = content?.querySelector<HTMLElement>('.hex-cell[data-byte-region="ascii"]')
  const columns = measureCellMetrics(hexCell, HEX_COLUMN_PROBE, HEX_COLUMN_STARTS, 2)
  const ascii = measureCellMetrics(asciiCell, ASCII_HEADER, ASCII_STARTS, 1)
  return {
    columns: columns.length === HEX_COLUMN_STARTS.length ? columns : [],
    ascii: ascii.length === ASCII_STARTS.length ? ascii : []
  }
}

export function indexAtPosition(x: number, metrics: CellMetric[]): number | null {
  if (!metrics.length) return null
  for (let index = 0; index < metrics.length; index++) {
    if (x < metrics[index].left) return Math.max(0, index - 1)
    if (x < metrics[index].left + metrics[index].width) return index
  }
  return metrics.length - 1
}

export function metricSpan(metrics: CellMetric[], start: number, end: number): CellSpan | null {
  const first = metrics[start]
  const last = metrics[end]
  if (!first || !last) return null
  return { left: first.left, width: last.left + last.width - first.left }
}

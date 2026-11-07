import { markersFromText, scanTemplate } from './templateMarkers'
import { autoRanges, parseRequestTemplate } from './templateParsing'

export type AddMarkFailure =
  | 'empty'
  | 'invalid-boundary'
  | 'contains-marker'
  | 'overlaps'

export type AddMarkResult =
  | { ok: true; text: string }
  | { ok: false; reason: AddMarkFailure }

function insideSurrogatePair(text: string, index: number): boolean {
  if (index <= 0 || index >= text.length) return false
  const before = text.charCodeAt(index - 1)
  const at = text.charCodeAt(index)
  return before >= 0xd800 && before <= 0xdbff && at >= 0xdc00 && at <= 0xdfff
}

/** 任意选区 → 成对 §；拒绝空/含 §/与已有 § 区间重叠/切在代理对内部。 */
export function addMarkAtSelection(
  marked: string,
  start: number,
  end: number
): AddMarkResult {
  if (start < 0 || end > marked.length || start >= end) {
    return { ok: false, reason: 'empty' }
  }
  if (insideSurrogatePair(marked, start) || insideSurrogatePair(marked, end)) {
    return { ok: false, reason: 'invalid-boundary' }
  }
  const selected = marked.slice(start, end)
  if (selected.includes('§')) {
    return { ok: false, reason: 'contains-marker' }
  }
  if (markersFromText(marked).some((marker) => start < marker.end && end > marker.start)) {
    return { ok: false, reason: 'overlaps' }
  }
  return {
    ok: true,
    text: `${marked.slice(0, start)}§${selected}§${marked.slice(end)}`
  }
}

export interface AutoMarkResult {
  text: string
  added: number
  error?: string
}

/** Auto §：按字段自动发现参数，映射到干净模板偏移后增量插入 §，保留其他任意编辑。 */
export function autoMarkTemplate(marked: string): AutoMarkResult {
  const scan = scanTemplate(marked)
  const layout = parseRequestTemplate(scan.clean)
  if (layout.errors.length) {
    return { text: marked, added: 0, error: layout.errors[0] }
  }
  const occupied = scan.pairs.map((pair) => ({ start: pair.start, end: pair.end }))
  const unique = new Map<string, { start: number; end: number }>()
  for (const range of autoRanges(layout)) {
    if (occupied.some((pair) => range.start < pair.end && range.end > pair.start)) continue
    unique.set(`${range.start}:${range.end}`, range)
  }
  const sorted = [...unique.values()].sort(
    (left, right) => right.start - left.start || right.end - left.end
  )
  let text = marked
  let added = 0
  for (const range of sorted) {
    const openAt = scan.cleanToMarked[range.start]
    const closeAt = scan.cleanToMarked[range.end]
    if (openAt === undefined || closeAt === undefined) continue
    text = `${text.slice(0, closeAt)}§${text.slice(closeAt)}`
    text = `${text.slice(0, openAt)}§${text.slice(openAt)}`
    added += 1
  }
  return { text, added }
}

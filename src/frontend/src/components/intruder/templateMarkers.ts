import type { IntruderBaseRequest, IntruderPosition } from '@/services/api'

import { formatHeaderLines } from '@/utils/httpHeaders'
import { parseRequestTemplate, type TemplateLayout } from './templateParsing'

/**
 * 模板以「含 § 的文本」为唯一真源：成对 § 之间的内容是一个攻击位置（干净模板的 UTF-8 字节偏移）；
 * 未成对 § 按字面文本保留。编辑器高亮与位置标签均基于此扫描结果。
 */

export interface RenderedMarker {
  start: number
  end: number
  positionIndex: number
}

export interface MarkPair {
  /** 干净文本中的内容起止（字符下标） */
  start: number
  end: number
  openMarked: number
  closeMarked: number
}

export interface ScannedTemplate {
  clean: string
  pairs: MarkPair[]
  /** 干净文本边界 → 标记文本插入点；用于在保留其他编辑的前提下插入 § */
  cleanToMarked: number[]
}

export interface ParsedTemplate {
  request: IntruderBaseRequest
  /** raw 位置：干净模板 UTF-8 字节偏移 */
  positions: IntruderPosition[]
  errors: string[]
  cleanText: string
  pairs: MarkPair[]
  layout: TemplateLayout
}

const MARKER = '§'

export function scanTemplate(marked: string): ScannedTemplate {
  const markerIndices: number[] = []
  for (let index = 0; index < marked.length; index++) {
    if (marked[index] === MARKER) markerIndices.push(index)
  }
  const pairedCount = markerIndices.length - (markerIndices.length % 2)
  const paired = new Set(markerIndices.slice(0, pairedCount))

  let clean = ''
  const pairs: MarkPair[] = []
  const cleanToMarked: number[] = []
  let openMarked = -1
  let openClean = -1
  for (let index = 0; index < marked.length; index++) {
    if (paired.has(index)) {
      if (openMarked < 0) {
        openMarked = index
        openClean = clean.length
        if (cleanToMarked[clean.length] === undefined) cleanToMarked[clean.length] = index
      } else {
        pairs.push({ start: openClean, end: clean.length, openMarked, closeMarked: index })
        openMarked = -1
        cleanToMarked[clean.length] = index + 1
      }
      continue
    }
    if (cleanToMarked[clean.length] === undefined) cleanToMarked[clean.length] = index
    clean += marked[index]
  }
  if (cleanToMarked[clean.length] === undefined) cleanToMarked[clean.length] = marked.length
  return { clean, pairs, cleanToMarked }
}

/** 编辑器底衬高亮区间（含 § 定界符，标记文本下标）。 */
export function markersFromText(marked: string): RenderedMarker[] {
  return scanTemplate(marked).pairs.map((pair, index) => ({
    start: pair.openMarked,
    end: pair.closeMarked + 1,
    positionIndex: index
  }))
}

export function stripMarkers(marked: string): string {
  return scanTemplate(marked).clean
}

/** Clear §：删除所有 §（含未成对字面 §）。 */
export function clearMarkers(marked: string): string {
  return marked.split(MARKER).join('')
}

/** UTF-8 字节偏移表；代理对内部边界映射到码点起始字节。 */
export function byteOffsets(text: string): number[] {
  const offsets = new Array<number>(text.length + 1)
  const encoder = new TextEncoder()
  let bytes = 0
  for (let index = 0; index < text.length; ) {
    const codePoint = text.codePointAt(index)
    if (codePoint === undefined) break
    const char = String.fromCodePoint(codePoint)
    offsets[index] = bytes
    if (char.length === 2) offsets[index + 1] = bytes
    bytes += encoder.encode(char).length
    index += char.length
    offsets[index] = bytes
  }
  return offsets
}

export function positionLabels(marked: string): string[] {
  return scanTemplate(marked).pairs.map((pair) => {
    const label = marked.slice(pair.openMarked + 1, pair.closeMarked)
    return label || '∅'
  })
}

export function parseTemplate(marked: string): ParsedTemplate {
  const scan = scanTemplate(marked)
  const layout = parseRequestTemplate(scan.clean)
  const offsets = byteOffsets(scan.clean)
  const positions: IntruderPosition[] = scan.pairs.map((pair) => ({
    field: 'raw',
    start: offsets[pair.start],
    end: offsets[pair.end]
  }))
  return {
    request: layout.request,
    positions,
    errors: layout.errors,
    cleanText: scan.clean,
    pairs: scan.pairs,
    layout
  }
}

/** 由结构化请求生成初始模板文本（无位置标记）。 */
export function renderTemplate(request: IntruderBaseRequest): string {
  const headerLines = formatHeaderLines(request.headers)
  return [`${request.method} ${request.url}`, ...headerLines, '', request.body].join('\n')
}

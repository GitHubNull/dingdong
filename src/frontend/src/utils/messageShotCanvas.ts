import { DEFAULT_CODE_FONT_FAMILY } from '@/stores/codeFontModel'
import {
  clipTokensToRange,
  tokenizeMessage,
  TOKEN_VARS_LIGHT,
  type SyntaxToken
} from '@/components/views/http/editor/httpSyntax'
import { dataUrlToBytes } from './tableScreenshot'
import {
  CANVAS_SHOT_MAX_CHUNK_HEIGHT,
  FULL_SHOT_MAX_LINES,
  FullShotTooLargeError,
  SHOT_DISPLAY_MAX_ROWS,
  SHOT_EXPORT_PIXEL_BUDGET,
  SHOT_MIN_RENDER_SCALE
} from './messageShotLimits'
import type { FullTextShotOptions } from './messageScreenshot'
import type { TextShotRenderRequest, TextShotTokenRange } from '@/services/api/apiTypes'

const MAX_RENDER_SCALE = 2
const TEXT_PADDING_X = 12
const TEXT_COLOR = '#374151'
const GUTTER_BG = '#f8fafc'
const GUTTER_TEXT = '#94a3b8'
const GUTTER_BORDER = '#e2e8f0'
const EOL_MARK = '¶'
const EOL_COLOR = '#94a3b8'

/** className（dd-tok-*）→ 浅色高亮 rgb 颜色（与 TOKEN_VARS_LIGHT 同源） */
const TOKEN_COLORS: Record<string, string> = Object.fromEntries(
  Object.entries(TOKEN_VARS_LIGHT).map(([name, rgb]) => [
    name.slice(2),
    `rgb(${rgb.trim().split(/\s+/).join(',')})`
  ])
)

export interface CanvasShotRow {
  text: string
  /** 在整篇 text 中的起始偏移（token 裁剪用） */
  offset: number
  /** 行号；软换行拆出的续行为 null（保留空白行号格） */
  lineNumber: number | null
  eol: boolean
}

export interface ShotChunkResult {
  chunks: Uint8Array[]
  lines: number
}

function colorOfToken(className: string): string {
  return TOKEN_COLORS[className] ?? TEXT_COLOR
}

/** 与后端 TOKEN_COLORS 同序的高亮类名列表 */
const SHOT_TOKEN_ORDER = [
  'dd-tok-keyword', 'dd-tok-string', 'dd-tok-number', 'dd-tok-comment',
  'dd-tok-function', 'dd-tok-type', 'dd-tok-operator', 'dd-tok-punctuation',
  'dd-tok-variable', 'dd-tok-property', 'dd-tok-meta', 'dd-tok-invalid'
]
const SHOT_TOKEN_INDEX: Record<string, number> = Object.fromEntries(
  SHOT_TOKEN_ORDER.map((name, index) => [name, index])
)

/** 组装后端文本渲染请求：文本 + 字体设置 + 高亮区间（UTF-16 偏移 + 调色板索引） */
export function buildTextShotPayload(opts: FullTextShotOptions): TextShotRenderRequest {
  const tokens: TextShotTokenRange[] = []
  for (const token of tokenizeMessage(opts.text)) {
    const c = SHOT_TOKEN_INDEX[token.className]
    if (c !== undefined) tokens.push({ from: token.from, to: token.to, c })
  }
  return {
    text: opts.text,
    width: Math.max(1, Math.floor(opts.width)),
    fontSize: opts.fontSize ?? 13,
    lineHeight: opts.lineHeight ?? 1.4,
    showLineNumbers: opts.showLineNumbers ?? true,
    softWrap: opts.softWrap ?? true,
    showEol: opts.showEol ?? false,
    tokens
  }
}

/** 按像素宽度把一行拆成多段（等宽字体下等价 pre-wrap/overflow-wrap:anywhere） */
export function wrapSegmentWidths(
  line: string,
  measureChar: (char: string) => number,
  maxWidth: number
): Array<{ start: number; end: number }> {
  if (!line) return [{ start: 0, end: 0 }]
  const segments: Array<{ start: number; end: number }> = []
  let segStart = 0
  let segWidth = 0
  let pos = 0
  while (pos < line.length) {
    const char = String.fromCodePoint(line.codePointAt(pos) ?? 0)
    const width = measureChar(char)
    if (segWidth > 0 && segWidth + width > maxWidth) {
      segments.push({ start: segStart, end: pos })
      segStart = pos
      segWidth = 0
    }
    segWidth += width
    pos += char.length
  }
  segments.push({ start: segStart, end: line.length })
  return segments
}

export function buildCanvasRows(
  opts: { text: string; softWrap: boolean; showEol: boolean },
  measureChar: (char: string) => number,
  maxTextWidth: number
): { rows: CanvasShotRow[]; lines: number } {
  const lines = opts.text.split('\n')
  if (lines.length > FULL_SHOT_MAX_LINES) throw new FullShotTooLargeError()
  const rows: CanvasShotRow[] = []
  let lineOffset = 0
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    const lineStart = lineOffset
    lineOffset += line.length + 1
    const eolAllowed = opts.showEol && index < lines.length - 1
    if (!opts.softWrap || line.length === 0) {
      rows.push({ text: line, offset: lineStart, lineNumber: index + 1, eol: eolAllowed })
      continue
    }
    const segments = wrapSegmentWidths(line, measureChar, maxTextWidth)
    segments.forEach((segment, segIndex) => {
      rows.push({
        text: line.slice(segment.start, segment.end),
        offset: lineStart + segment.start,
        lineNumber: segIndex === 0 ? index + 1 : null,
        eol: eolAllowed && segIndex === segments.length - 1
      })
    })
  }
  if (rows.length > SHOT_DISPLAY_MAX_ROWS) throw new FullShotTooLargeError()
  return { rows, lines: lines.length }
}

/** 输出总像素 ≤ 预算的渲染缩放：小报文 2× 清晰输出，超大报文自动降采样而非直接拒绝 */
export function computeRenderScale(width: number, height: number): number {
  const area = width * height
  if (!(area > 0)) return 1
  const scale = Math.sqrt(SHOT_EXPORT_PIXEL_BUDGET / area)
  if (scale < SHOT_MIN_RENDER_SCALE) throw new FullShotTooLargeError()
  return Math.min(MAX_RENDER_SCALE, scale)
}

function createMeasureContext(font: string): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas 2d context unavailable')
  ctx.font = font
  return ctx
}

interface ChunkGeometry {
  width: number
  linePx: number
  gutterW: number
  textX: number
  font: string
  showLineNumbers: boolean
}

function drawChunk(
  ctx: CanvasRenderingContext2D,
  rows: CanvasShotRow[],
  tokens: SyntaxToken[],
  startRow: number,
  endRow: number,
  geom: ChunkGeometry,
  scale: number
): void {
  const { width, linePx, gutterW, textX, font, showLineNumbers } = geom
  const cssHeight = (endRow - startRow) * linePx
  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, cssHeight)
  ctx.font = font
  ctx.textBaseline = 'middle'
  for (let rowIndex = startRow; rowIndex < endRow; rowIndex++) {
    const row = rows[rowIndex]
    const y = (rowIndex - startRow) * linePx
    const midY = y + linePx / 2
    if (showLineNumbers && gutterW > 0) {
      ctx.fillStyle = GUTTER_BG
      ctx.fillRect(0, y, gutterW, linePx)
      ctx.fillStyle = GUTTER_BORDER
      ctx.fillRect(gutterW - 1, y, 1, linePx)
      if (row.lineNumber !== null) {
        ctx.fillStyle = GUTTER_TEXT
        ctx.textAlign = 'right'
        ctx.fillText(String(row.lineNumber), gutterW - 6, midY)
        ctx.textAlign = 'left'
      }
    }
    let x = textX
    const drawRun = (text: string, color: string) => {
      if (!text) return
      ctx.fillStyle = color
      ctx.fillText(text, x, midY)
      x += ctx.measureText(text).width
    }
    const lineTokens = clipTokensToRange(tokens, row.offset, row.offset + row.text.length)
    let pos = 0
    for (const token of lineTokens) {
      if (token.from > pos) drawRun(row.text.slice(pos, token.from), TEXT_COLOR)
      if (token.to > token.from) drawRun(row.text.slice(token.from, token.to), colorOfToken(token.className))
      pos = Math.max(pos, token.to)
    }
    if (pos < row.text.length) drawRun(row.text.slice(pos), TEXT_COLOR)
    if (row.eol) drawRun(EOL_MARK, EOL_COLOR)
  }
}

/** 文本完整长图：Canvas 2D 直接栅格化（绕开 WebKitGTK 大 foreignObject 限制），超长按安全高度分段 */
export async function captureTextCanvasChunks(opts: FullTextShotOptions): Promise<ShotChunkResult> {
  const softWrap = opts.softWrap ?? true
  const showLineNumbers = opts.showLineNumbers ?? true
  const showEol = opts.showEol ?? false
  const fontSize = opts.fontSize ?? 13
  const linePx = fontSize * (opts.lineHeight ?? 1.4)
  const width = Math.max(1, Math.floor(opts.width))
  const font = `${fontSize}px ${opts.fontFamily ?? DEFAULT_CODE_FONT_FAMILY}`

  const measureCtx = createMeasureContext(font)
  const charWidths = new Map<string, number>()
  const measureChar = (char: string): number => {
    let charW = charWidths.get(char)
    if (charW === undefined) {
      charW = measureCtx.measureText(char).width
      charWidths.set(char, charW)
    }
    return charW
  }
  const digits = String(opts.text.split('\n').length).length
  const asciiCharW = measureChar('0') || fontSize * 0.6
  const gutterW = showLineNumbers ? (digits + 1) * asciiCharW + 13 : 0
  const textX = gutterW + TEXT_PADDING_X
  const maxTextWidth = Math.max(asciiCharW, width - textX - TEXT_PADDING_X)

  const tokens = tokenizeMessage(opts.text)
  const { rows, lines: totalLines } = buildCanvasRows(
    { text: opts.text, softWrap, showEol },
    measureChar,
    maxTextWidth
  )
  const totalHeight = Math.max(linePx, rows.length * linePx)
  const scale = computeRenderScale(width, totalHeight)
  const outWidth = Math.max(1, Math.round(width * scale))
  const rowsPerChunk = Math.max(1, Math.floor(CANVAS_SHOT_MAX_CHUNK_HEIGHT / (linePx * scale)))
  const geom: ChunkGeometry = { width, linePx, gutterW, textX, font, showLineNumbers }

  const chunks: Uint8Array[] = []
  for (let startRow = 0; startRow < rows.length; startRow += rowsPerChunk) {
    const endRow = Math.min(startRow + rowsPerChunk, rows.length)
    const outHeight = Math.max(1, Math.round((endRow - startRow) * linePx * scale))
    const canvas = document.createElement('canvas')
    canvas.width = outWidth
    canvas.height = outHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('canvas 2d context unavailable')
    drawChunk(ctx, rows, tokens, startRow, endRow, geom, scale)
    chunks.push(dataUrlToBytes(canvas.toDataURL('image/png')))
  }
  return { chunks, lines: totalLines }
}

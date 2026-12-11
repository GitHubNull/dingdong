import { toPng } from 'html-to-image'
import { DEFAULT_CODE_FONT_FAMILY } from '@/stores/codeFontModel'
import { dataUrlToBytes } from './tableScreenshot'
import {
  clipTokensToRange,
  tokenizeMessage,
  TOKEN_VARS_LIGHT,
  type SyntaxToken
} from '@/components/views/http/editor/httpSyntax'

const OFFSCREEN_LEFT = -100000
const SHOT_PIXEL_RATIO = 2
/** 完整报文长图行数与输出像素上限：防御 WebKitGTK 大 foreignObject 栅格失败/OOM */
export const FULL_SHOT_MAX_LINES = 20000
export const FULL_SHOT_MAX_PIXELS = 1.2e8
/** 大行数长图位图异常小 → 判定为栅格化白图 */
const BLANK_SHOT_MIN_BYTES = 16384
const BLANK_SHOT_LINE_THRESHOLD = 50

/** 完整长图超出大小上限 */
export class FullShotTooLargeError extends Error {
  constructor() {
    super('full message shot exceeds size limits')
    this.name = 'FullShotTooLargeError'
  }
}

/** 完整长图被栅格化为空白（WebKitGTK 大 foreignObject 已知缺陷） */
export class FullShotBlankError extends Error {
  constructor() {
    super('full message shot rasterized blank')
    this.name = 'FullShotBlankError'
  }
}

export interface FullTextShotOptions {
  kind: 'text'
  text: string
  /** 截图宽度，取报文容器当前可视宽（软换行按同宽重排） */
  width: number
  fontFamily?: string
  fontSize?: number
  lineHeight?: number
  showLineNumbers?: boolean
  softWrap?: boolean
  showEol?: boolean
}

export interface FullHexShotOptions {
  kind: 'hex'
  /** .http-hex-view 根元素（DOM 全量渲染，可直接克隆展开） */
  root: HTMLElement
}

export type FullShotOptions = FullTextShotOptions | FullHexShotOptions

/** 生成冻结滚动位置的包裹层样式（相对偏移，避免 html-to-image 克隆丢 scrollTop） */
export function scrollOffsetStyle(top: number, left: number): string {
  return `position:relative;top:${-top}px;left:${-left}px;`
}

function cloneWithFrozenScroll(root: HTMLElement): HTMLElement {
  const clone = root.cloneNode(true) as HTMLElement
  const sources = [root, ...Array.from(root.querySelectorAll<HTMLElement>('*'))]
  const targets = [clone, ...Array.from(clone.querySelectorAll<HTMLElement>('*'))]

  sources.forEach((source, index) => {
    const target = targets[index]
    if (!target) return
    if (source instanceof HTMLCanvasElement && target instanceof HTMLCanvasElement) {
      target.width = source.width
      target.height = source.height
      target.getContext('2d')?.drawImage(source, 0, 0)
    }
    if (!source.scrollTop && !source.scrollLeft) return
    const wrapper = document.createElement('div')
    wrapper.style.cssText = scrollOffsetStyle(source.scrollTop, source.scrollLeft)
    while (target.firstChild) wrapper.appendChild(target.firstChild)
    target.appendChild(wrapper)
    target.style.overflow = 'hidden'
  })

  return clone
}

/** 截取元素当前可视区域（按截图时的滚动位置冻结内容） */
export async function captureVisiblePng(root: HTMLElement): Promise<Uint8Array> {
  const width = root.clientWidth || root.offsetWidth
  const height = root.clientHeight || root.offsetHeight

  const host = document.createElement('div')
  host.style.cssText = [
    'position:fixed',
    `left:${OFFSCREEN_LEFT}px`,
    'top:0',
    `width:${width}px`,
    `height:${height}px`,
    'overflow:hidden',
    'background:#ffffff',
    'pointer-events:none'
  ].join(';')

  const clone = cloneWithFrozenScroll(root)
  clone.style.width = `${width}px`
  clone.style.height = `${height}px`
  host.appendChild(clone)
  document.body.appendChild(host)

  try {
    // 以克隆节点为截图目标，避免离屏 host 的 fixed 定位参与 foreignObject 渲染
    const dataUrl = await toPng(clone, {
      width,
      height,
      pixelRatio: 2,
      backgroundColor: '#ffffff',
      skipFonts: true,
      cacheBust: false
    })
    return dataUrlToBytes(dataUrl)
  } finally {
    host.remove()
  }
}

const EOL_MARK = '¶'

function buildEolMark(): HTMLSpanElement {
  const mark = document.createElement('span')
  mark.textContent = EOL_MARK
  mark.style.cssText = 'color:#94a3b8;opacity:0.65;font-size:0.85em;padding-left:2px;user-select:none'
  return mark
}

/** 一行文本按 token 区间拆成 span（跨行 token 已在上游按行裁剪）。 */
function appendTokenizedLine(container: HTMLElement, line: string, tokens: SyntaxToken[]): void {
  let pos = 0
  for (const token of tokens) {
    if (token.from > pos) {
      container.appendChild(document.createTextNode(line.slice(pos, token.from)))
    }
    if (token.to > token.from) {
      const span = document.createElement('span')
      span.className = token.className
      span.textContent = line.slice(token.from, token.to)
      container.appendChild(span)
    }
    pos = Math.max(pos, token.to)
  }
  if (pos < line.length) container.appendChild(document.createTextNode(line.slice(pos)))
}

/** CodeMirror 是视口渲染，完整长图按纯文本离屏重建（样式对齐 HttpTextEditorView） */
export function buildTextShotNode(opts: FullTextShotOptions): { node: HTMLElement; lines: number } {
  const lines = opts.text.split('\n')
  if (lines.length > FULL_SHOT_MAX_LINES) throw new FullShotTooLargeError()

  const softWrap = opts.softWrap ?? true
  const showLineNumbers = opts.showLineNumbers ?? true
  const root = document.createElement('div')
  root.style.cssText = [
    'background:#ffffff',
    'color:#374151',
    `font-family:${opts.fontFamily ?? DEFAULT_CODE_FONT_FAMILY}`,
    `font-size:${opts.fontSize ?? 13}px`,
    `line-height:${String(opts.lineHeight ?? 1.4)}`,
    'font-variant-ligatures:none',
    softWrap ? `width:${Math.max(1, Math.floor(opts.width))}px` : 'width:max-content',
    softWrap ? '' : `min-width:${Math.max(1, Math.floor(opts.width))}px`
  ].filter(Boolean).join(';')
  // 语法高亮强制浅色调色板：暗色主题下截图仍为白底浅色，不串暗色 token
  Object.entries(TOKEN_VARS_LIGHT).forEach(([name, value]) => {
    root.style.setProperty(name, value)
  })
  // 报文 token 一次算全量（内部含大小阈值），逐行裁剪渲染
  const messageTokens = tokenizeMessage(opts.text)

  const digits = String(lines.length).length
  let lineOffset = 0
  lines.forEach((line, index) => {
    const lineStart = lineOffset
    const lineEnd = lineStart + line.length
    lineOffset = lineEnd + 1
    const lineTokens = clipTokensToRange(messageTokens, lineStart, lineEnd)
    const row = document.createElement('div')
    row.style.display = 'flex'
    if (showLineNumbers) {
      const gutter = document.createElement('span')
      gutter.textContent = String(index + 1)
      gutter.style.cssText = [
        'flex:none',
        `width:${digits + 1}ch`,
        'padding:0 6px',
        'text-align:right',
        'background:#f8fafc',
        'color:#94a3b8',
        'border-right:1px solid #e2e8f0',
        'user-select:none'
      ].join(';')
      row.appendChild(gutter)
    }
    const text = document.createElement('span')
    text.style.cssText = [
      'flex:1',
      'min-width:0',
      'min-height:1em',
      'padding:0 12px',
      softWrap ? 'white-space:pre-wrap;overflow-wrap:anywhere' : 'white-space:pre'
    ].join(';')
    appendTokenizedLine(text, line, lineTokens)
    if (opts.showEol && index < lines.length - 1) text.appendChild(buildEolMark())
    row.appendChild(text)
    root.appendChild(row)
  })
  return { node: root, lines: lines.length }
}

/** hex 视图全量渲染，克隆后放开滚动容器高度即可得完整内容 */
export function buildHexShotNode(source: HTMLElement): { node: HTMLElement; lines: number } {
  const clone = source.cloneNode(true) as HTMLElement
  clone.querySelector('.hex-minimap')?.remove()
  const rows = clone.querySelectorAll('.hex-data-row').length
  if (rows > FULL_SHOT_MAX_LINES) throw new FullShotTooLargeError()

  clone.style.height = 'auto'
  clone.style.width = 'fit-content'
  const scroll = clone.querySelector<HTMLElement>('.hex-scroll')
  if (scroll) {
    scroll.style.flex = 'none'
    scroll.style.overflow = 'visible'
    scroll.style.height = 'auto'
  }
  clone.querySelector<HTMLElement>('.hex-header')?.style.setProperty('position', 'static')
  return { node: clone, lines: rows }
}

/** 截取完整报文长图（不限于可视区）；超限抛 FullShotTooLargeError，白图抛 FullShotBlankError */
export async function captureFullMessagePng(opts: FullShotOptions): Promise<Uint8Array> {
  const { node, lines } = opts.kind === 'text' ? buildTextShotNode(opts) : buildHexShotNode(opts.root)

  const host = document.createElement('div')
  host.style.cssText = `position:fixed;left:${OFFSCREEN_LEFT}px;top:0;pointer-events:none;background:#ffffff`
  host.appendChild(node)
  document.body.appendChild(host)

  try {
    const width = Math.ceil(node.scrollWidth)
    const height = Math.ceil(node.scrollHeight)
    if (width * height * SHOT_PIXEL_RATIO * SHOT_PIXEL_RATIO > FULL_SHOT_MAX_PIXELS) {
      throw new FullShotTooLargeError()
    }
    const dataUrl = await toPng(node, {
      width,
      height,
      pixelRatio: SHOT_PIXEL_RATIO,
      backgroundColor: '#ffffff',
      skipFonts: true,
      cacheBust: false
    })
    const bytes = dataUrlToBytes(dataUrl)
    if (lines > BLANK_SHOT_LINE_THRESHOLD && bytes.length < BLANK_SHOT_MIN_BYTES) {
      throw new FullShotBlankError()
    }
    return bytes
  } finally {
    host.remove()
  }
}

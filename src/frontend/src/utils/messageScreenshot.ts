import { toPng } from 'html-to-image'
import { dataUrlToBytes } from './tableScreenshot'
import { captureHexChunks, stitchChunks } from './messageShotChunks'
import { captureTextCanvasChunks } from './messageShotCanvas'
import {
  BLANK_SHOT_LINE_THRESHOLD,
  BLANK_SHOT_MIN_BYTES,
  FullShotBlankError,
  SHOT_CHUNK_FALLBACK_HEIGHTS,
  ShotChunkRenderError
} from './messageShotLimits'

export {
  FULL_SHOT_CHUNK_MAX_HEIGHT,
  FULL_SHOT_MAX_LINES,
  FULL_SHOT_MAX_PIXELS,
  FullShotBlankError,
  FullShotTooLargeError,
  ShotChunkRenderError,
  describeShotError
} from './messageShotLimits'
export { buildHexShotNode } from './messageShotChunks'

const OFFSCREEN_LEFT = -100000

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

export interface FullShotDeps {
  /** 超长分段截图的后端纵向拼接（单张 canvas 可容纳时不调用） */
  stitch?: (chunks: Uint8Array[]) => Promise<Uint8Array>
}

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

async function finalizeShot(
  chunks: Uint8Array[],
  lines: number,
  stitch?: (chunks: Uint8Array[]) => Promise<Uint8Array>
): Promise<Uint8Array> {
  const bytes = chunks.length === 1 ? chunks[0] : await stitchChunks(chunks, stitch)
  if (lines > BLANK_SHOT_LINE_THRESHOLD && bytes.length < BLANK_SHOT_MIN_BYTES) {
    throw new FullShotBlankError()
  }
  return bytes
}

async function captureHexWithRetry(
  root: HTMLElement,
  stitch?: (chunks: Uint8Array[]) => Promise<Uint8Array>
): Promise<Uint8Array> {
  let lastError: unknown
  // WebKitGTK 分片栅格化偶发图片加载失败（Event）：逐级降小分片高度重试
  for (const chunkHeight of SHOT_CHUNK_FALLBACK_HEIGHTS) {
    try {
      const { chunks, lines } = await captureHexChunks(root, chunkHeight)
      return await finalizeShot(chunks, lines, stitch)
    } catch (error) {
      if (!(error instanceof ShotChunkRenderError)) throw error
      lastError = error
      console.warn(`[messageScreenshot] hex chunk render failed at ${chunkHeight}px, retrying smaller`, error)
    }
  }
  throw lastError
}

/** 截取完整报文长图（不限于可视区）；文本走 Canvas 分段、hex 走 DOM 分段，超长经 stitch 后端拼接 */
export async function captureFullMessagePng(
  opts: FullShotOptions,
  deps: FullShotDeps = {}
): Promise<Uint8Array> {
  if (opts.kind === 'text') {
    const { chunks, lines } = await captureTextCanvasChunks(opts)
    return finalizeShot(chunks, lines, deps.stitch)
  }
  return captureHexWithRetry(opts.root, deps.stitch)
}

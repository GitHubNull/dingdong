import { toPng } from 'html-to-image'
import { dataUrlToBytes } from './tableScreenshot'
import {
  FULL_SHOT_MAX_LINES,
  FULL_SHOT_MAX_PIXELS,
  FullShotTooLargeError,
  SHOT_CANVAS_MAX_HEIGHT,
  SHOT_PIXEL_RATIO,
  ShotChunkRenderError
} from './messageShotLimits'

const OFFSCREEN_LEFT = -100000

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

function createShotHost(): HTMLElement {
  const host = document.createElement('div')
  host.style.cssText = `position:fixed;left:${OFFSCREEN_LEFT}px;top:0;pointer-events:none;background:#ffffff`
  return host
}

async function toPngBytes(node: HTMLElement, width: number, height: number): Promise<Uint8Array> {
  if (height * SHOT_PIXEL_RATIO > SHOT_CANVAS_MAX_HEIGHT) throw new FullShotTooLargeError()
  try {
    const dataUrl = await toPng(node, {
      width,
      height,
      pixelRatio: SHOT_PIXEL_RATIO,
      backgroundColor: '#ffffff',
      skipFonts: true,
      cacheBust: false
    })
    return dataUrlToBytes(dataUrl)
  } catch (error) {
    throw new ShotChunkRenderError(width, height, error)
  }
}

function assertShotArea(usedArea: number, width: number, height: number): number {
  const area = width * height
  if ((usedArea + area) * SHOT_PIXEL_RATIO * SHOT_PIXEL_RATIO > FULL_SHOT_MAX_PIXELS) {
    throw new FullShotTooLargeError()
  }
  return usedArea + area
}

export async function captureHexChunks(
  source: HTMLElement,
  chunkMaxHeight: number
): Promise<{ chunks: Uint8Array[]; lines: number }> {
  const { node: template, lines } = buildHexShotNode(source)
  const host = createShotHost()
  host.appendChild(template)
  document.body.appendChild(host)

  try {
    const width = Math.max(1, Math.ceil(template.scrollWidth))
    const totalHeight = Math.ceil(template.scrollHeight)
    assertShotArea(0, width, totalHeight)
    if (totalHeight <= chunkMaxHeight) {
      return { chunks: [await toPngBytes(template, width, totalHeight)], lines }
    }
    const dataRows = Array.from(template.querySelectorAll<HTMLElement>('.hex-data-row'))
    if (dataRows.length === 0) {
      return { chunks: [await toPngBytes(template, width, totalHeight)], lines }
    }
    const rowH = dataRows[0].getBoundingClientRect().height || 18
    const headerH = template.querySelector<HTMLElement>('.hex-header')?.getBoundingClientRect().height ?? 0
    const rowsPerChunk = Math.max(1, Math.floor((chunkMaxHeight - headerH) / rowH))
    const chunks: Uint8Array[] = []
    let usedArea = 0
    for (let start = 0; start < dataRows.length; start += rowsPerChunk) {
      const end = Math.min(start + rowsPerChunk, dataRows.length)
      const chunkNode = template.cloneNode(true) as HTMLElement
      Array.from(chunkNode.querySelectorAll<HTMLElement>('.hex-data-row')).forEach((row, index) => {
        if (index < start || index >= end) row.remove()
      })
      if (start > 0) chunkNode.querySelector<HTMLElement>('.hex-header')?.style.setProperty('display', 'none')
      chunkNode.style.width = `${width}px`
      host.replaceChildren(chunkNode)
      const height = Math.ceil(chunkNode.scrollHeight)
      usedArea = assertShotArea(usedArea, width, height)
      chunks.push(await toPngBytes(chunkNode, width, height))
    }
    return { chunks, lines }
  } finally {
    host.remove()
  }
}

export async function stitchChunks(
  chunks: Uint8Array[],
  stitch?: (chunks: Uint8Array[]) => Promise<Uint8Array>
): Promise<Uint8Array> {
  if (!stitch) throw new Error('screenshot stitching unavailable')
  return stitch(chunks)
}

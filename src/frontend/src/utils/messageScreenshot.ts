import { toPng } from 'html-to-image'
import { dataUrlToBytes } from './tableScreenshot'

const OFFSCREEN_LEFT = -100000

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

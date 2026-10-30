import { toPng } from 'html-to-image'

export function findCaptureTarget(root: HTMLElement): HTMLElement {
  return root.querySelector('table') ?? root
}

// CSP 禁止 fetch(data:...)，手动解码 data URL
export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] ?? ''
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

export async function captureTablePng(root: HTMLElement): Promise<Uint8Array> {
  const dataUrl = await toPng(findCaptureTarget(root), {
    pixelRatio: 2,
    backgroundColor: '#ffffff',
    skipFonts: true,
    cacheBust: false
  })
  return dataUrlToBytes(dataUrl)
}

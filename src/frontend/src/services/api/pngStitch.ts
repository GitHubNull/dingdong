import { invoke } from '@tauri-apps/api/core'
import { base64ToBytes, bytesToBase64 } from '../../utils/encoding'
import type { TextShotRenderRequest } from './apiTypes'

/** 长截图分段 PNG（base64 过 IPC）由 Rust 后端纵向拼接 */
export async function invokeStitchPngChunks(chunks: Uint8Array[]): Promise<Uint8Array> {
  const encoded = await invoke<string>('stitch_png_chunks', {
    chunks: chunks.map(chunk => bytesToBase64(chunk))
  })
  const bytes = base64ToBytes(encoded)
  if (!bytes) throw new Error('stitch result decode failed')
  return bytes
}

/** 文本长图由 Rust 直接渲染并落盘（PNG 不进 IPC） */
export async function invokeRenderTextShotFile(path: string, request: TextShotRenderRequest): Promise<void> {
  await invoke('render_text_shot_file', { path, request })
}

/** 文本长图由 Rust 渲染后直接写入系统剪贴板 */
export async function invokeRenderTextShotClipboard(request: TextShotRenderRequest): Promise<void> {
  await invoke('render_text_shot_clipboard', { request })
}

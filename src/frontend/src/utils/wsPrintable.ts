import type { WebSocketMessage } from '@/services/api'
import { base64ToBytes } from '@/utils/encoding'

export function decodeUtf8Strict(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return null
  }
}

export function isPrintableText(text: string): boolean {
  if (text.length === 0) return true
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0
    if (code === 0x09 || code === 0x0a || code === 0x0d) continue
    if (code < 0x20) return false
    if (code >= 0x7f && code <= 0x9f) return false
    if (code === 0xfffd) return false
  }
  return true
}

export function framePayloadBytes(message: WebSocketMessage): Uint8Array | null {
  if (message.type === 'text') {
    return message.text === undefined ? null : new TextEncoder().encode(message.text)
  }
  if (message.dataBase64 === undefined) return null
  return base64ToBytes(message.dataBase64)
}

export function framePayloadText(message: WebSocketMessage): string | null {
  if (message.type === 'text') return message.text ?? null
  const bytes = framePayloadBytes(message)
  return bytes ? decodeUtf8Strict(bytes) : null
}

export function isPrintableFrame(message: WebSocketMessage): boolean {
  const text = framePayloadText(message)
  return text !== null && isPrintableText(text)
}

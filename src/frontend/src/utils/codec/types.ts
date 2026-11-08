/**
 * 编解码器核心类型与中间态工具
 * 转换链的中间态统一为 文本 或 原始字节 两种
 */

/** 编解码中间态 */
export type CodecData =
  | { kind: 'text'; text: string }
  | { kind: 'bytes'; bytes: Uint8Array }

export type CodecCategory = 'encode' | 'decode' | 'hash' | 'parse'

/** 转换步骤定义 */
export interface CodecStepDef {
  id: string
  label: string
  /** 多语言标签键；存在时 UI 应经 stepLabel() 取当前语言文案 */
  labelKey?: string
  category: CodecCategory
  /** 步骤可接受的输入类型 */
  accepts: 'text' | 'bytes' | 'any'
  run: (data: CodecData) => CodecData
}

export const textData = (text: string): CodecData => ({ kind: 'text', text })
export const bytesData = (bytes: Uint8Array): CodecData => ({ kind: 'bytes', bytes })

const utf8Encoder = new TextEncoder()
const utf8DecoderFatal = new TextDecoder('utf-8', { fatal: true })

/** 中间态转字节：文本按 UTF-8 编码，字节原样返回 */
export function dataToBytes(data: CodecData): Uint8Array {
  return data.kind === 'bytes' ? data.bytes : utf8Encoder.encode(data.text)
}

/** 中间态转文本：字节按 latin1 逐字节映射（保证 0-255 无损），文本原样返回 */
export function dataToText(data: CodecData): string {
  return data.kind === 'text' ? data.text : bytesToLatin1(data.bytes)
}

/** 字节尝试按 UTF-8 解释为文本；失败时保留字节态 */
export function tryUtf8(bytes: Uint8Array): CodecData {
  try {
    return textData(utf8DecoderFatal.decode(bytes))
  } catch {
    return bytesData(bytes)
  }
}

export function bytesToLatin1(bytes: Uint8Array): string {
  let out = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    out += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return out
}

export function dataPreview(data: CodecData, max = 120): string {
  const raw = dataToText(data)
  const flat = raw.replace(/\r?\n/g, '⏎')
  return flat.length > max ? flat.slice(0, max) + '…' : flat
}

/** 中间态的字节数（文本按 UTF-8 计） */
export function dataByteLength(data: CodecData): number {
  return data.kind === 'bytes' ? data.bytes.length : utf8Encoder.encode(data.text).length
}

export function dataEquals(a: CodecData, b: CodecData): boolean {
  if (a.kind !== b.kind) return false
  if (a.kind === 'text' && b.kind === 'text') return a.text === b.text
  if (a.kind === 'bytes' && b.kind === 'bytes') {
    if (a.bytes.length !== b.bytes.length) return false
    for (let i = 0; i < a.bytes.length; i++) {
      if (a.bytes[i] !== b.bytes[i]) return false
    }
    return true
  }
  return false
}

/**
 * 智能识别：按评分检测编码格式，迭代解码直至稳定（上限 8 次）
 * 检测优先级：JWT > gzip/zlib 魔数 > Quoted-Printable > URL > Unicode 转义 > HTML 实体 > Base64
 */

import type { CodecData } from './types'
import { dataToBytes, dataToText, dataEquals } from './types'
import { base64ToBytes } from './base'
import { getStep } from './registry'

export const SMART_MAX_ITERATIONS = 8

const SCORE_THRESHOLD = 0.6

interface Detection {
  id: string
  score: number
}

function strictUtf8(data: CodecData): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(dataToBytes(data))
  } catch {
    return null
  }
}

function detectJwt(data: CodecData): Detection | null {
  const text = strictUtf8(data)
  if (text === null) return null
  if (/^eyJ[A-Za-z0-9\-_]*\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]*$/.test(text.trim())) {
    return { id: 'parse-jwt', score: 0.99 }
  }
  return null
}

function detectGzip(data: CodecData): Detection | null {
  const bytes = dataToBytes(data)
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    return { id: 'gzip-decode', score: 0.95 }
  }
  return null
}

function detectZlib(data: CodecData): Detection | null {
  const bytes = dataToBytes(data)
  if (bytes.length >= 2 && (bytes[0] & 0x0f) === 8 && ((bytes[0] << 8) | bytes[1]) % 31 === 0) {
    return { id: 'zlib-decode', score: 0.95 }
  }
  return null
}

function densityScore(data: CodecData, re: RegExp): number {
  if (data.kind === 'bytes') return 0
  const text = dataToText(data)
  const matches = text.match(re)
  if (!matches || matches.length === 0) return 0
  const d = (matches.length * 3) / Math.max(text.length, 1)
  return d >= 0.3 ? Math.min(0.9, 0.6 + d) : 0
}

function detectQuotedPrintable(data: CodecData): Detection | null {
  const score = densityScore(data, /=[0-9a-fA-F]{2}/g)
  return score > 0 ? { id: 'qp-decode', score } : null
}

function detectUrl(data: CodecData): Detection | null {
  const score = densityScore(data, /%[0-9a-fA-F]{2}/g)
  return score > 0 ? { id: 'url-decode', score } : null
}

function detectUnicodeEscape(data: CodecData): Detection | null {
  const score = densityScore(data, /\\u[0-9a-fA-F]{4}/g)
  return score > 0 ? { id: 'unicode-decode', score } : null
}

function detectHtml(data: CodecData): Detection | null {
  if (data.kind === 'bytes') return null
  const text = dataToText(data)
  const count = (text.match(/&(?:#\d+|#x[0-9a-fA-F]+|[A-Za-z][A-Za-z0-9]+);/g) ?? []).length
  if (count === 0) return null
  return { id: 'html-decode', score: Math.min(0.9, 0.5 + count * 0.1) }
}

function detectBase64(data: CodecData): Detection | null {
  const text = dataToText(data).trim()
  if (text.length < 8 || text.length % 4 === 1) return null
  if (!/^[A-Za-z0-9+/\-_]+={0,2}$/.test(text)) return null
  // 仅当出现 - 或 _ 时按 Base64URL 处理，否则按标准 Base64（无 +/ 的串两种解码等价）
  const urlSafe = text.includes('-') || text.includes('_')
  let bytes: Uint8Array
  try {
    bytes = base64ToBytes(text, urlSafe)
  } catch {
    return null
  }
  if (bytes.length === 0) return null
  let printable = 0
  for (const b of bytes) {
    if (b === 0x09 || b === 0x0a || b === 0x0d || (b >= 0x20 && b <= 0x7e)) printable++
  }
  const ratio = printable / bytes.length
  if (ratio < 0.7) {
    // 低可打印率：大概率是二进制内容的 Base64，给临界分让其进入链后停止文本检测
    return { id: urlSafe ? 'b64url-decode' : 'b64-decode', score: 0.6 }
  }
  return { id: urlSafe ? 'b64url-decode' : 'b64-decode', score: 0.8 }
}

type Detector = (input: CodecData) => Detection | null

const DETECTORS: Detector[] = [
  detectJwt,
  detectGzip,
  detectZlib,
  detectQuotedPrintable,
  detectUrl,
  detectUnicodeEscape,
  detectHtml,
  detectBase64
]

function detect(data: CodecData): Detection | null {
  let best: Detection | null = null
  for (const detector of DETECTORS) {
    const hit = detector(data)
    if (hit && (!best || hit.score > best.score)) best = hit
  }
  if (best && best.score >= SCORE_THRESHOLD) return best
  return null
}

/**
 * 智能识别并返回建议的转换链（算法 id 列表，按应用顺序）
 * 迭代终止：无检测命中 / 输出与输入相同 / 达到迭代上限
 */
export function smartDetectSteps(initial: CodecData): string[] {
  const ids: string[] = []
  let data = initial
  for (let i = 0; i < SMART_MAX_ITERATIONS; i++) {
    const hit = detect(data)
    if (!hit) break
    const def = getStep(hit.id)
    if (!def) break
    let next: CodecData
    try {
      next = def.run(data)
    } catch {
      break
    }
    if (dataEquals(data, next)) break
    ids.push(hit.id)
    data = next
  }
  return ids
}

/** 供 UI 展示：识别链预览输出 */
export interface SmartPreview {
  steps: string[]
  output: CodecData | null
}

export function smartPreview(initial: CodecData): SmartPreview {
  const steps = smartDetectSteps(initial)
  if (steps.length === 0) return { steps, output: null }
  let data: CodecData = initial
  for (const id of steps) {
    const def = getStep(id)
    if (!def) break
    try {
      data = def.run(data)
    } catch {
      break
    }
  }
  return { steps, output: data }
}

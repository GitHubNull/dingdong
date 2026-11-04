/**
 * JWT 解析：header.payload.signature 三段解码 + exp 过期判定
 */

import { base64ToBytes } from './base'

export interface JwtInfo {
  token: string
  header: Record<string, unknown>
  payload: Record<string, unknown>
  signature: string
  headerJson: string
  payloadJson: string
  /** 过期时间（秒级时间戳），无 exp 声明时为 null */
  exp: number | null
  /** null = 无 exp；true = 已过期；false = 有效 */
  expired: boolean | null
}

const SEGMENT_RE = /^[A-Za-z0-9\-_]*$/

function decodeJsonSegment(segment: string, name: string): { obj: Record<string, unknown>; json: string } {
  if (!segment) throw new Error(`JWT ${name} 段为空`)
  if (!SEGMENT_RE.test(segment)) throw new Error(`JWT ${name} 段包含非法字符`)
  const bytes = base64ToBytes(segment, true)
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new Error(`JWT ${name} 段不是有效的 UTF-8 文本`)
  }
  try {
    const obj = JSON.parse(text) as unknown
    if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) {
      throw new Error('not an object')
    }
    return { obj: obj as Record<string, unknown>, json: JSON.stringify(obj, null, 2) }
  } catch {
    throw new Error(`JWT ${name} 段不是有效的 JSON 对象`)
  }
}

export function parseJwt(token: string): JwtInfo {
  const trimmed = token.trim()
  const parts = trimmed.split('.')
  if (parts.length !== 3) {
    throw new Error('JWT 必须包含三段：header.payload.signature')
  }
  const [headerSeg, payloadSeg, signatureSeg] = parts
  const header = decodeJsonSegment(headerSeg, 'Header')
  const payload = decodeJsonSegment(payloadSeg, 'Payload')
  if (!SEGMENT_RE.test(signatureSeg)) throw new Error('JWT Signature 段包含非法字符')

  const expRaw = payload.obj.exp
  const exp = typeof expRaw === 'number' && Number.isFinite(expRaw) ? expRaw : null
  return {
    token: trimmed,
    header: header.obj,
    payload: payload.obj,
    signature: signatureSeg,
    headerJson: header.json,
    payloadJson: payload.json,
    exp,
    expired: exp === null ? null : exp * 1000 < Date.now()
  }
}

/** 流水线文本输出格式 */
export function formatJwtText(info: JwtInfo): string {
  return [
    'Header:',
    info.headerJson,
    '',
    'Payload:',
    info.payloadJson,
    '',
    `Signature: ${info.signature}`
  ].join('\n')
}

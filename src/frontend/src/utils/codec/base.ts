/**
 * 基础编解码算法：Base64 / Base64URL / Hex / Unicode 转义 / Quoted-Printable
 * 所有函数非法输入一律 throw，由上层显示错误
 */

import { i18n } from '@/i18n'

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return btoa(binary)
}

/** 严格 Base64 解码（可空白；urlSafe 时接受 - _） */
export function base64ToBytes(input: string, urlSafe = false): Uint8Array {
  const cleaned = input.replace(/\s+/g, '')
  const re = urlSafe ? /^[A-Za-z0-9\-_]*={0,2}$/ : /^[A-Za-z0-9+/]*={0,2}$/
  if (cleaned.length === 0) return new Uint8Array(0)
  if (!re.test(cleaned) || cleaned.length % 4 === 1) {
    throw new Error(i18n.global.t(urlSafe ? 'decoder.errors.invalidBase64Url' : 'decoder.errors.invalidBase64'))
  }
  const std = urlSafe
    ? cleaned.replace(/-/g, '+').replace(/_/g, '/')
    : cleaned
  const padded = std + '='.repeat((4 - (std.length % 4)) % 4)
  try {
    const binary = atob(padded)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return bytes
  } catch {
    throw new Error(i18n.global.t('decoder.errors.base64DecodeFail'))
  }
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Hex 解码：容忍空白分隔、0x/\x 前缀；奇长或非十六进制字符抛错 */
export function hexDecodeToBytes(text: string): Uint8Array {
  const cleaned = text
    .replace(/\\x/gi, '')
    .replace(/0x/gi, '')
    .replace(/[\s,;:_-]/g, '')
  if (cleaned.length === 0) return new Uint8Array(0)
  if (cleaned.length % 2 !== 0) throw new Error(i18n.global.t('decoder.errors.hexOddLength'))
  if (!/^[0-9a-fA-F]+$/.test(cleaned)) throw new Error(i18n.global.t('decoder.errors.hexNonHex'))
  const bytes = new Uint8Array(cleaned.length / 2)
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(cleaned.slice(i * 2, i * 2 + 2), 16)
  }
  return bytes
}

export function bytesToHex(bytes: Uint8Array, uppercase = true): string {
  const out = new Array<string>(bytes.length)
  for (let i = 0; i < bytes.length; i++) {
    out[i] = bytes[i].toString(16).padStart(2, '0')
  }
  const hex = out.join('')
  return uppercase ? hex.toUpperCase() : hex
}

/** 非 ASCII 与控制字符转 \uXXXX（增补平面拆代理对），同时兼容 \xXX 解码 */
export function unicodeEscapeEncode(text: string): string {
  let out = ''
  for (const ch of text) {
    const cp = ch.codePointAt(0) as number
    if (cp >= 0x20 && cp <= 0x7e) {
      out += ch
    } else if (cp <= 0xffff) {
      out += '\\u' + cp.toString(16).padStart(4, '0')
    } else {
      const v = cp - 0x10000
      out += '\\u' + (0xd800 + (v >> 10)).toString(16).padStart(4, '0')
      out += '\\u' + (0xdc00 + (v & 0x3ff)).toString(16).padStart(4, '0')
    }
  }
  return out
}

export function unicodeEscapeDecode(text: string): string {
  return text.replace(/\\u([0-9a-fA-F]{4})|\\x([0-9a-fA-F]{2})/g, (_m, u, x) => {
    if (u !== undefined) return String.fromCharCode(parseInt(u, 16))
    return String.fromCharCode(parseInt(x, 16))
  })
}

const QP_LINE_LIMIT = 76

/** Quoted-Printable 编码：非打印字符与 '=' 转 =XX，行长按 76 软换行 */
export function quotedPrintableEncode(bytes: Uint8Array): string {
  let line = ''
  const lines: string[] = []
  const pushLine = (softBreak: boolean) => {
    lines.push(softBreak ? line + '=' : line)
    line = ''
  }
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]
    let token: string
    if (((b >= 0x20 && b <= 0x7e) || b === 0x0a || b === 0x0d) && b !== 0x3d) {
      token = String.fromCharCode(b)
    } else {
      token = '=' + b.toString(16).toUpperCase().padStart(2, '0')
    }
    if (line.length + token.length > QP_LINE_LIMIT - 1) {
      pushLine(true)
    }
    line += token
    if (b === 0x0a) pushLine(false)
  }
  if (line.length > 0) pushLine(false)
  return lines.join('\n')
}

/** Quoted-Printable 解码：软换行（=\n）移除，=XX 还原字节；格式错误抛错 */
export function quotedPrintableDecode(input: Uint8Array | string): Uint8Array {
  const bytes = typeof input === 'string'
    ? Uint8Array.from(input, ch => ch.charCodeAt(0) & 0xff)
    : input
  const out: number[] = []
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i]
    if (b !== 0x3d) {
      out.push(b)
      continue
    }
    const h = bytes[i + 1]
    const l = bytes[i + 2]
    if (h === 0x0d && l === 0x0a) {
      i += 2
      continue
    }
    if (h === 0x0a) {
      i += 1
      continue
    }
    if (h === undefined || l === undefined) throw new Error(i18n.global.t('decoder.errors.qpMissingHex'))
    const hs = String.fromCharCode(h)
    const ls = String.fromCharCode(l)
    if (!/[0-9a-fA-F]/.test(hs) || !/[0-9a-fA-F]/.test(ls)) {
      throw new Error(i18n.global.t('decoder.errors.qpIllegalSeq'))
    }
    out.push(parseInt(hs + ls, 16))
    i += 2
  }
  return Uint8Array.from(out)
}

export interface HexdumpResult {
  text: string
  truncated: boolean
}

/** 字节 hexdump（偏移 + 十六进制 + ASCII 列），超限时截断 */
export function hexdump(bytes: Uint8Array, maxBytes = 65536): HexdumpResult {
  const truncated = bytes.length > maxBytes
  const view = truncated ? bytes.subarray(0, maxBytes) : bytes
  const lines: string[] = []
  const bytesPerLine = 16
  for (let row = 0; row < view.length; row += bytesPerLine) {
    const chunk = view.subarray(row, row + bytesPerLine)
    let hex = ''
    let ascii = ''
    for (let i = 0; i < chunk.length; i++) {
      hex += chunk[i].toString(16).padStart(2, '0').toUpperCase() + ' '
      ascii += chunk[i] >= 0x20 && chunk[i] <= 0x7e ? String.fromCharCode(chunk[i]) : '.'
    }
    const offset = row.toString(16).padStart(8, '0').toUpperCase()
    lines.push(`${offset}  ${hex.padEnd(bytesPerLine * 3, ' ')} ${ascii}`)
  }
  return { text: lines.join('\n'), truncated }
}

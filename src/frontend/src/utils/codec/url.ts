/**
 * URL 百分号编解码
 */

import { i18n } from '@/i18n'

const encoder = new TextEncoder()
const FULL_KEEP_RE = /^[A-Za-z0-9]$/
const HEX_RE = /^[0-9a-fA-F]$/

/** Burp 式全编码：仅保留字母数字，其余字节一律 %XX */
export function urlFullEncode(text: string): string {
  const bytes = encoder.encode(text)
  let out = ''
  for (let i = 0; i < bytes.length; i++) {
    const ch = String.fromCharCode(bytes[i])
    out += FULL_KEEP_RE.test(ch) ? ch : '%' + bytes[i].toString(16).toUpperCase().padStart(2, '0')
  }
  return out
}

/** 组件编码：等价 encodeURIComponent，保留 A-Za-z0-9 - _ . ! ~ * ' ( ) */
export function urlComponentEncode(text: string): string {
  return encodeURIComponent(text)
}

/**
 * URL 解码为字节：%XX 还原单字节，其余字符按 UTF-8 编码展开。
 * 非法 % 序列抛错；'+' 保持原义（不转空格）。
 */
export function urlDecodeToBytes(text: string): Uint8Array {
  const bytes: number[] = []
  const chars = Array.from(text)
  let i = 0
  while (i < chars.length) {
    const ch = chars[i]
    if (ch === '%') {
      const h = chars[i + 1]
      const l = chars[i + 2]
      if (h === undefined || l === undefined || !HEX_RE.test(h) || !HEX_RE.test(l)) {
        throw new Error(i18n.global.t('decoder.errors.urlEscape'))
      }
      bytes.push((parseInt(h, 16) << 4) | parseInt(l, 16))
      i += 3
    } else {
      for (const b of encoder.encode(ch)) bytes.push(b)
      i += 1
    }
  }
  return Uint8Array.from(bytes)
}

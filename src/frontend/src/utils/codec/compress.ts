/**
 * 压缩编解码：Gzip / Zlib / Deflate（原始 RFC1951）
 */

import * as pako from 'pako'
import { i18n } from '@/i18n'

export function gzipEncode(bytes: Uint8Array): Uint8Array {
  return pako.gzip(bytes)
}

export function zlibEncode(bytes: Uint8Array): Uint8Array {
  return pako.deflate(bytes)
}

export function deflateEncode(bytes: Uint8Array): Uint8Array {
  return pako.deflateRaw(bytes)
}

export function gzipDecode(bytes: Uint8Array): Uint8Array {
  try {
    return pako.ungzip(bytes)
  } catch {
    throw new Error(i18n.global.t('decoder.errors.gzipFail'))
  }
}

export function zlibDecode(bytes: Uint8Array): Uint8Array {
  try {
    return pako.inflate(bytes)
  } catch {
    throw new Error(i18n.global.t('decoder.errors.zlibFail'))
  }
}

export function deflateDecode(bytes: Uint8Array): Uint8Array {
  try {
    return pako.inflateRaw(bytes)
  } catch {
    throw new Error(i18n.global.t('decoder.errors.deflateFail'))
  }
}

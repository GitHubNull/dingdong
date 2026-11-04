/**
 * 压缩编解码：Gzip / Zlib / Deflate（原始 RFC1951）
 */

import * as pako from 'pako'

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
    throw new Error('Gzip 解压失败：数据不是有效的 gzip 格式')
  }
}

export function zlibDecode(bytes: Uint8Array): Uint8Array {
  try {
    return pako.inflate(bytes)
  } catch {
    throw new Error('Zlib 解压失败：数据不是有效的 zlib 格式')
  }
}

export function deflateDecode(bytes: Uint8Array): Uint8Array {
  try {
    return pako.inflateRaw(bytes)
  } catch {
    throw new Error('Deflate 解压失败：数据不是有效的 deflate 格式')
  }
}

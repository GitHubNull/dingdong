/**
 * 哈希算法：MD5 / SHA-1 / SHA-256 / SHA-384 / SHA-512 / CRC32
 * MD5 与 SHA-1 来自 @noble/hashes 的 legacy 模块（已标记为弱哈希，仅用于兼容场景）
 */

import { md5, sha1 } from '@noble/hashes/legacy.js'
import { sha256, sha384, sha512 } from '@noble/hashes/sha2.js'
import { bytesToHex as nobleBytesToHex } from '@noble/hashes/utils.js'
import type { CHash } from '@noble/hashes/utils.js'

export type HashId = 'md5' | 'sha1' | 'sha256' | 'sha384' | 'sha512' | 'crc32'

type NobleHashId = Exclude<HashId, 'crc32'>

const HASH_FNS: Record<NobleHashId, CHash> = {
  md5,
  sha1,
  sha256,
  sha384,
  sha512
}

/** 计算哈希，返回大写十六进制字符串 */
export function hashHex(id: HashId, bytes: Uint8Array): string {
  if (id === 'crc32') return crc32Hex(bytes)
  return nobleBytesToHex(HASH_FNS[id](bytes)).toUpperCase()
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

/** CRC32（IEEE 802.3），返回 8 位大写十六进制 */
export function crc32Hex(bytes: Uint8Array): string {
  let crc = 0xffffffff
  for (let i = 0; i < bytes.length; i++) {
    crc = (CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)) >>> 0
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0').toUpperCase()
}

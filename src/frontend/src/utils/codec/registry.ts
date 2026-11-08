/**
 * 编解码步骤注册表：所有算法统一登记，UI 按类别分组读取
 */

import type { CodecData, CodecStepDef } from './types'
import { i18n } from '@/i18n'
import { textData, dataToBytes, dataToText, tryUtf8 } from './types'
import {
  bytesToBase64, bytesToBase64Url, base64ToBytes,
  bytesToHex, hexDecodeToBytes,
  unicodeEscapeEncode, unicodeEscapeDecode,
  quotedPrintableEncode, quotedPrintableDecode
} from './base'
import { urlFullEncode, urlComponentEncode, urlDecodeToBytes } from './url'
import { htmlEntityEncode, htmlEntityDecode } from './html'
import {
  gzipEncode, zlibEncode, deflateEncode,
  gzipDecode, zlibDecode, deflateDecode
} from './compress'
import { hashHex, type HashId } from './hash'
import { parseJwt, formatJwtText } from './jwt'

const utf8Text = (data: CodecData): string =>
  data.kind === 'text' ? data.text : new TextDecoder('utf-8', { fatal: true }).decode(data.bytes)

function binaryAwareText(data: CodecData, labelKey: string): string {
  try {
    return utf8Text(data)
  } catch {
    const t = i18n.global.t
    throw new Error(t('decoder.errors.needsUtf8', { label: t(labelKey) }))
  }
}

function hashStep(id: HashId, label: string): CodecStepDef {
  return {
    id: `hash-${id}`,
    label,
    category: 'hash',
    accepts: 'any',
    run: (data) => textData(hashHex(id, dataToBytes(data)))
  }
}

const STEPS: CodecStepDef[] = [
  // ===== 编码 =====
  {
    id: 'b64-encode', label: 'Base64', category: 'encode', accepts: 'any',
    run: (data) => textData(bytesToBase64(dataToBytes(data)))
  },
  {
    id: 'b64url-encode', label: 'Base64URL', category: 'encode', accepts: 'any',
    run: (data) => textData(bytesToBase64Url(dataToBytes(data)))
  },
  {
    id: 'url-full-encode', label: 'URL 全编码', labelKey: 'decoder.algos.urlFull', category: 'encode', accepts: 'any',
    run: (data) => textData(urlFullEncode(binaryAwareText(data, 'decoder.binaryLabels.urlEncode')))
  },
  {
    id: 'url-component-encode', label: 'URL 组件编码', labelKey: 'decoder.algos.urlComponent', category: 'encode', accepts: 'any',
    run: (data) => textData(urlComponentEncode(binaryAwareText(data, 'decoder.binaryLabels.urlEncode')))
  },
  {
    id: 'html-encode', label: 'HTML 实体', labelKey: 'decoder.algos.htmlEntity', category: 'encode', accepts: 'any',
    run: (data) => textData(htmlEntityEncode(binaryAwareText(data, 'decoder.binaryLabels.htmlEncode')))
  },
  {
    id: 'hex-encode', label: 'Hex', category: 'encode', accepts: 'any',
    run: (data) => textData(bytesToHex(dataToBytes(data)))
  },
  {
    id: 'unicode-encode', label: 'Unicode 转义', labelKey: 'decoder.algos.unicodeEscape', category: 'encode', accepts: 'any',
    run: (data) => textData(unicodeEscapeEncode(binaryAwareText(data, 'decoder.binaryLabels.unicodeEscape')))
  },
  {
    id: 'qp-encode', label: 'Quoted-Printable', category: 'encode', accepts: 'any',
    run: (data) => textData(quotedPrintableEncode(dataToBytes(data)))
  },
  {
    id: 'gzip-encode', label: 'Gzip', category: 'encode', accepts: 'any',
    run: (data) => ({ kind: 'bytes', bytes: gzipEncode(dataToBytes(data)) })
  },
  {
    id: 'zlib-encode', label: 'Zlib', category: 'encode', accepts: 'any',
    run: (data) => ({ kind: 'bytes', bytes: zlibEncode(dataToBytes(data)) })
  },
  {
    id: 'deflate-encode', label: 'Deflate', category: 'encode', accepts: 'any',
    run: (data) => ({ kind: 'bytes', bytes: deflateEncode(dataToBytes(data)) })
  },

  // ===== 解码 =====
  {
    id: 'b64-decode', label: 'Base64', category: 'decode', accepts: 'any',
    run: (data) => tryUtf8(base64ToBytes(dataToText(data).trim()))
  },
  {
    id: 'b64url-decode', label: 'Base64URL', category: 'decode', accepts: 'any',
    run: (data) => tryUtf8(base64ToBytes(dataToText(data).trim(), true))
  },
  {
    id: 'url-decode', label: 'URL', category: 'decode', accepts: 'any',
    run: (data) => tryUtf8(urlDecodeToBytes(dataToText(data)))
  },
  {
    id: 'html-decode', label: 'HTML 实体', labelKey: 'decoder.algos.htmlEntity', category: 'decode', accepts: 'any',
    run: (data) => textData(htmlEntityDecode(dataToText(data)))
  },
  {
    id: 'hex-decode', label: 'Hex', category: 'decode', accepts: 'any',
    run: (data) => tryUtf8(hexDecodeToBytes(dataToText(data)))
  },
  {
    id: 'unicode-decode', label: 'Unicode 转义', labelKey: 'decoder.algos.unicodeEscape', category: 'decode', accepts: 'any',
    run: (data) => textData(unicodeEscapeDecode(dataToText(data)))
  },
  {
    id: 'qp-decode', label: 'Quoted-Printable', category: 'decode', accepts: 'any',
    run: (data) => tryUtf8(quotedPrintableDecode(dataToBytes(data)))
  },
  {
    id: 'gzip-decode', label: 'Gzip', category: 'decode', accepts: 'any',
    run: (data) => tryUtf8(gzipDecode(dataToBytes(data)))
  },
  {
    id: 'zlib-decode', label: 'Zlib', category: 'decode', accepts: 'any',
    run: (data) => tryUtf8(zlibDecode(dataToBytes(data)))
  },
  {
    id: 'deflate-decode', label: 'Deflate', category: 'decode', accepts: 'any',
    run: (data) => tryUtf8(deflateDecode(dataToBytes(data)))
  },
  {
    id: 'parse-jwt', label: 'JWT 解析', labelKey: 'decoder.algos.jwtParse', category: 'parse', accepts: 'text',
    run: (data) => textData(formatJwtText(parseJwt(binaryAwareText(data, 'decoder.binaryLabels.jwtParse'))))
  },

  // ===== 哈希 =====
  hashStep('md5', 'MD5'),
  hashStep('sha1', 'SHA-1'),
  hashStep('sha256', 'SHA-256'),
  hashStep('sha384', 'SHA-384'),
  hashStep('sha512', 'SHA-512'),
  hashStep('crc32', 'CRC32')
]

const stepMap = new Map(STEPS.map(step => [step.id, step]))

export const codecSteps: CodecStepDef[] = STEPS

export function getStep(id: string): CodecStepDef | undefined {
  return stepMap.get(id)
}

export const CATEGORY_LABEL_KEYS: Record<CodecStepDef['category'], string> = {
  encode: 'decoder.categories.encode',
  decode: 'decoder.categories.decode',
  hash: 'decoder.categories.hash',
  parse: 'decoder.categories.parse'
}

export const CATEGORY_LABELS: Record<CodecStepDef['category'], string> = CATEGORY_LABEL_KEYS

export function stepLabel(step: CodecStepDef): string {
  return step.labelKey ? i18n.global.t(step.labelKey) : step.label
}

export function categoryLabel(category: CodecStepDef['category']): string {
  return i18n.global.t(CATEGORY_LABEL_KEYS[category])
}

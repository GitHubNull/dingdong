/**
 * 入侵器 payload 生成的 TS 镜像（与 src/backend/src/intruder/payload.rs 语义对齐）。
 * 用于：攻击前数量预估（与 Rust variant_count 做 parity）、payload 预览。
 */

import type { PayloadSetConfig, ProcessingRule } from '@/services/api'
import { utf8ToBase64, base64DecodeUTF8 } from '@/utils/encoding'

const PREVIEW_LIMIT = 200

export interface PreviewResult {
  items: string[]
  total: number
  truncated: boolean
}

export function applyProcessing(value: string, rules: ProcessingRule[]): string {
  let result = value
  for (const rule of rules) {
    if (rule.enabled === false) continue
    const arg = (index: number) => rule.args[index] ?? ''
    switch (rule.type) {
      case 'prefix':
        result = arg(0) + result
        break
      case 'suffix':
        result = result + arg(0)
        break
      case 'replace':
        result = result.split(arg(0)).join(arg(1))
        break
      case 'urlencode':
        result = percentEncode(new TextEncoder().encode(result))
        break
      case 'base64encode':
        result = utf8ToBase64(result)
        break
      case 'base64decode':
        result = base64DecodeUTF8(result)
        break
    }
  }
  return result
}

function percentEncode(bytes: Uint8Array): string {
  let out = ''
  for (const byte of bytes) {
    const keep =
      (byte >= 0x30 && byte <= 0x39) ||
      (byte >= 0x41 && byte <= 0x5a) ||
      (byte >= 0x61 && byte <= 0x7a) ||
      byte === 0x2d ||
      byte === 0x5f ||
      byte === 0x2e ||
      byte === 0x7e
    out += keep ? String.fromCharCode(byte) : `%${byte.toString(16).toUpperCase().padStart(2, '0')}`
  }
  return out
}

/**
 * Payload encoding：对 chars 中出现的每个 UTF-8 字符做百分号编码（与 Rust
 * intruder/payload.rs 的 percent_encode_chars 语义对齐，processing 之后应用）。
 */
export function applyUrlEncoding(value: string, chars: string | undefined): string {
  if (!chars) return value
  const encodeSet = new Set([...chars])
  let out = ''
  for (const char of value) {
    if (!encodeSet.has(char)) {
      out += char
      continue
    }
    for (const byte of new TextEncoder().encode(char)) {
      out += `%${byte.toString(16).toUpperCase().padStart(2, '0')}`
    }
  }
  return out
}

/** 去重并保持首次出现顺序（Burp Simple list 的 Dedup）。 */
export function dedupeStrings(values: string[]): string[] {
  return [...new Set(values)]
}

function str(config: Record<string, unknown>, key: string, fallback = ''): string {
  const value = config[key]
  return typeof value === 'string' ? value : fallback
}

function num(config: Record<string, unknown>, key: string, fallback: number): number {
  const value = config[key]
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function items(config: Record<string, unknown>): string[] {
  const value = config.items
  return Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []
}

/** 与 Rust expand_character_substitution 对齐：按顺序替换，区分大小写。 */
function substitutionPairs(config: Record<string, unknown>): Array<[string, string]> {
  const value = config.pairs
  if (!Array.isArray(value)) return []
  const pairs: Array<[string, string]> = []
  for (const pair of value) {
    if (Array.isArray(pair) && pair.length === 2) {
      pairs.push([String(pair[0]), String(pair[1])])
    }
  }
  return pairs
}

/** 与 Rust expand_case_modification 对齐（properName 以非字母数字为词边界）。 */
function convertCase(item: string, mode: string): string {
  switch (mode) {
    case 'lower':
      return item.toLowerCase()
    case 'upper':
      return item.toUpperCase()
    case 'properName': {
      let boundary = true
      let out = ''
      for (const ch of item) {
        if (/[\p{L}\p{N}]/u.test(ch)) {
          const converted = boundary ? ch.toUpperCase() : ch.toLowerCase()
          out += [...converted][0] ?? ch
          boundary = false
        } else {
          out += ch
          boundary = true
        }
      }
      return out
    }
    case 'alternateCase':
      return [...item]
        .map((ch, index) => {
          const converted = index % 2 === 0 ? ch.toLowerCase() : ch.toUpperCase()
          return [...converted][0] ?? ch
        })
        .join('')
    default:
      return item
  }
}

function formatDate(date: Date, format: string): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return format.replace(/%(.)/g, (_all, ch: string) => {
    switch (ch) {
      case 'Y':
        return String(date.getUTCFullYear())
      case 'm':
        return pad(date.getUTCMonth() + 1)
      case 'd':
        return pad(date.getUTCDate())
      case 'H':
        return pad(date.getUTCHours())
      case 'M':
        return pad(date.getUTCMinutes())
      case 'S':
        return pad(date.getUTCSeconds())
      case '%':
        return '%'
      default:
        return `%${ch}`
    }
  })
}

/** 与 Rust expand_set 相同的惰性生成器；limit 限制产出条数（预览用）。 */
function* generate(set: PayloadSetConfig, limit: number): Generator<string> {
  const config = set.config
  switch (set.kind) {
    case 'simpleList':
      for (const item of items(config)) yield item
      break
    case 'caseModification': {
      const mode = str(config, 'mode', 'lower')
      for (const item of items(config)) yield convertCase(item, mode)
      break
    }
    case 'characterSubstitution': {
      const pairs = substitutionPairs(config)
      for (const item of items(config)) {
        let value = item
        for (const [from, to] of pairs) value = value.split(from).join(to)
        yield value
      }
      break
    }
    case 'nullPayloads': {
      const count = Math.min(Math.max(0, num(config, 'count', 1)), limit)
      for (let i = 0; i < count; i++) yield ''
      break
    }
    case 'numbers': {
      const from = num(config, 'from', 0)
      const to = num(config, 'to', 0)
      const step = num(config, 'step', 1)
      if (step === 0) return
      const hex = str(config, 'format') === 'hex'
      const ascending = to >= from
      if ((ascending && step < 0) || (!ascending && step > 0)) return
      let produced = 0
      for (let current = from; ascending ? current <= to : current >= to; current += step) {
        if (produced++ >= limit) return
        yield hex ? current.toString(16) : String(current)
      }
      break
    }
    case 'dates': {
      const from = Date.parse(str(config, 'from'))
      const to = Date.parse(str(config, 'to'))
      if (Number.isNaN(from) || Number.isNaN(to)) return
      const amount = Math.max(1, num(config, 'stepAmount', 1))
      const unitMs = { minutes: 60_000, hours: 3_600_000, days: 86_400_000 }[
        str(config, 'stepUnit', 'days') as 'minutes' | 'hours' | 'days'
      ] ?? 86_400_000
      const format = str(config, 'format', '%Y-%m-%d')
      const step = amount * unitMs
      let produced = 0
      for (let current = from; current <= to; current += step) {
        if (produced++ >= limit) return
        yield formatDate(new Date(current), format)
      }
      break
    }
    case 'bruteForcer': {
      const charset = [...new Set([...str(config, 'charset')])]
      const min = Math.max(1, num(config, 'minLength', 1))
      const max = Math.max(min, num(config, 'maxLength', min))
      let produced = 0
      for (let length = min; length <= max; length++) {
        const indexes = new Array<number>(length).fill(0)
        let done = false
        while (!done) {
          if (produced++ >= limit) return
          yield indexes.map((i) => charset[i]).join('')
          let position = length - 1
          while (position >= 0) {
            indexes[position] += 1
            if (indexes[position] < charset.length) break
            indexes[position] = 0
            position -= 1
          }
          done = position < 0
        }
      }
      break
    }
  }
}

/** payload 集展开预览：前 PREVIEW_LIMIT 条 + 总条数。 */
export function previewSet(set: PayloadSetConfig): PreviewResult {
  const items: string[] = []
  for (const value of generate(set, PREVIEW_LIMIT + 1)) {
    items.push(value)
    if (items.length > PREVIEW_LIMIT) {
      items.pop()
      return { items, total: estimateSetSize(set), truncated: true }
    }
  }
  return { items, total: items.length, truncated: false }
}

/** 与 Rust expand_set 产出条数对齐的估算（不物化大列表）。 */
export function estimateSetSize(set: PayloadSetConfig): number {
  const config = set.config
  switch (set.kind) {
    case 'simpleList':
    case 'caseModification':
    case 'characterSubstitution':
      return items(config).length
    case 'nullPayloads':
      return Math.max(0, num(config, 'count', 1))
    case 'numbers': {
      const from = num(config, 'from', 0)
      const to = num(config, 'to', 0)
      const step = num(config, 'step', 1)
      if (step === 0) return 0
      const ascending = to >= from
      if ((ascending && step < 0) || (!ascending && step > 0)) return 0
      return Math.floor((to - from) / step) + 1
    }
    case 'dates': {
      const from = Date.parse(str(config, 'from'))
      const to = Date.parse(str(config, 'to'))
      if (Number.isNaN(from) || Number.isNaN(to) || to < from) return 0
      const amount = Math.max(1, num(config, 'stepAmount', 1))
      const unitMs = { minutes: 60_000, hours: 3_600_000, days: 86_400_000 }[
        str(config, 'stepUnit', 'days') as 'minutes' | 'hours' | 'days'
      ] ?? 86_400_000
      return Math.floor((to - from) / (amount * unitMs)) + 1
    }
    case 'bruteForcer': {
      const charsetSize = new Set([...str(config, 'charset')]).size
      const min = Math.max(1, num(config, 'minLength', 1))
      const max = Math.max(min, num(config, 'maxLength', min))
      let total = 0
      for (let length = min; length <= max; length++) {
        total += Math.pow(charsetSize, length)
      }
      return charsetSize === 0 ? 0 : total
    }
  }
}

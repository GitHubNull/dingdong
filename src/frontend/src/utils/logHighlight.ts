import type { LogEntry } from '@/services/api/logTypes'

export type LogTokenClass =
  | 'time'
  | 'level-error'
  | 'level-warn'
  | 'level-info'
  | 'level-debug'
  | 'level-trace'
  | 'target'
  | 'msg'
  | 'msg-num'
  | 'msg-url'
  | 'msg-quote'
  | 'hit'

export interface LogToken {
  text: string
  cls: LogTokenClass
}

const MESSAGE_PATTERN = /(https?:\/\/[^\s"'<>]+)|(\d[\d_]*(?:\.\d+)?)|("[^"\n]*"|'[^'\n]*')/g
const LITERAL_ESCAPE = /[.*+?^${}()|[\]\\]/g

export function compileSearch(
  query: string,
  options: { caseSensitive: boolean; regex: boolean }
): RegExp | null {
  if (!query) return null
  try {
    const source = options.regex ? query : query.replace(LITERAL_ESCAPE, '\\$&')
    return new RegExp(source, options.caseSensitive ? 'g' : 'gi')
  } catch {
    return null
  }
}

export function levelClassOf(level: string): LogTokenClass {
  switch (level) {
    case 'ERROR':
      return 'level-error'
    case 'WARN':
      return 'level-warn'
    case 'DEBUG':
      return 'level-debug'
    case 'TRACE':
      return 'level-trace'
    default:
      return 'level-info'
  }
}

export function tokenizeLogEntry(
  entry: Pick<LogEntry, 'time' | 'level' | 'target' | 'message'>,
  searchRegex: RegExp | null
): LogToken[] {
  return [
    { text: entry.time, cls: 'time' },
    { text: ' ', cls: 'msg' },
    { text: entry.level.padEnd(5), cls: levelClassOf(entry.level) },
    { text: ' ', cls: 'msg' },
    { text: `[${entry.target}]`, cls: 'target' },
    { text: ' ', cls: 'msg' },
    ...tokenizeMessage(entry.message, searchRegex)
  ]
}

export function tokenizeMessage(message: string, searchRegex: RegExp | null): LogToken[] {
  const base = baseMessageTokens(message)
  const hits = findHits(message, searchRegex)
  if (!hits.length) return base
  return overlayHits(message, base, hits)
}

function baseMessageTokens(message: string): LogToken[] {
  const tokens: LogToken[] = []
  let last = 0
  for (const match of message.matchAll(MESSAGE_PATTERN)) {
    const index = match.index ?? 0
    if (index > last) tokens.push({ text: message.slice(last, index), cls: 'msg' })
    const cls = match[1]
      ? 'msg-url'
      : match[2]
        ? 'msg-num'
        : 'msg-quote'
    tokens.push({ text: match[0], cls })
    last = index + match[0].length
  }
  if (last < message.length) tokens.push({ text: message.slice(last), cls: 'msg' })
  return tokens
}

function findHits(message: string, searchRegex: RegExp | null): Array<[number, number]> {
  if (!searchRegex) return []
  const hits: Array<[number, number]> = []
  const regex = new RegExp(searchRegex.source, searchRegex.flags.includes('g') ? searchRegex.flags : `${searchRegex.flags}g`)
  let match: RegExpExecArray | null
  while ((match = regex.exec(message)) !== null) {
    hits.push([match.index, match.index + match[0].length])
    if (match[0].length === 0) regex.lastIndex += 1
  }
  return hits
}

function overlayHits(message: string, tokens: LogToken[], hits: Array<[number, number]>): LogToken[] {
  const chars: Array<LogTokenClass | undefined> = new Array(message.length)
  let offset = 0
  for (const token of tokens) {
    for (let i = 0; i < token.text.length; i++) chars[offset + i] = token.cls
    offset += token.text.length
  }
  for (const [start, end] of hits) {
    for (let i = start; i < end && i < chars.length; i++) chars[i] = 'hit'
  }
  const result: LogToken[] = []
  let index = 0
  while (index < message.length) {
    const cls = chars[index] ?? 'msg'
    let end = index + 1
    while (end < message.length && chars[end] === cls) end++
    result.push({ text: message.slice(index, end), cls })
    index = end
  }
  return result
}

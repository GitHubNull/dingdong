import { lcsDiff, type DiffRow } from './lcs'

export interface WordToken {
  text: string
  start: number
  end: number
}

export interface WordDiffResult {
  rows: DiffRow<WordToken>[]
  added: number
  removed: number
  equal: number
  similarity: number
  degraded: boolean
}

export function tokenizeWords(text: string): WordToken[] {
  const tokens: WordToken[] = []
  const re = /\s+|[^\s]+/g
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    tokens.push({ text: m[0], start: m.index, end: m.index + m[0].length })
  }
  return tokens
}

export function wordDiff(aText: string, bText: string): WordDiffResult {
  const a = tokenizeWords(aText)
  const b = tokenizeWords(bText)
  const { rows, degraded } = lcsDiff(a, b, t => t.text)
  let added = 0
  let removed = 0
  let equal = 0
  let equalWords = 0
  let aWords = 0
  let bWords = 0
  for (const r of rows) {
    if (r.type === 'added') {
      added++
      if (isWord(r.b)) bWords++
    } else if (r.type === 'removed') {
      removed++
      if (isWord(r.a)) aWords++
    } else {
      equal++
      if (isWord(r.a)) {
        equalWords++
        aWords++
        bWords++
      }
    }
  }
  const denom = Math.max(aWords, bWords, 1)
  const similarity = a.length === 0 && b.length === 0 ? 100 : (equalWords / denom) * 100
  return { rows, added, removed, equal, similarity, degraded }
}

function isWord(token: WordToken | undefined): boolean {
  return !!token && !/^\s+$/.test(token.text)
}

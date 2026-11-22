import { lcsDiff, type DiffRow } from './lcs'

export interface LineDiffResult {
  rows: DiffRow<string>[]
  added: number
  removed: number
  modified: number
  equal: number
  similarity: number
  degraded: boolean
}

export function lineDiff(aText: string, bText: string): LineDiffResult {
  const a = aText.split('\n')
  const b = bText.split('\n')
  const { rows, degraded } = lcsDiff(a, b, l => l)
  let added = 0
  let removed = 0
  let equal = 0
  for (const r of rows) {
    if (r.type === 'added') added++
    else if (r.type === 'removed') removed++
    else equal++
  }
  const similarity = (equal / Math.max(rows.length, 1)) * 100
  return { rows, added, removed, modified: Math.min(added, removed), equal, similarity, degraded }
}

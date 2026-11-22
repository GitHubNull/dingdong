export type DiffRowType = 'equal' | 'removed' | 'added'

export interface DiffRow<T> {
  type: DiffRowType
  a?: T
  b?: T
  aIndex?: number
  bIndex?: number
}

export interface LcsDiffResult<T> {
  rows: DiffRow<T>[]
  degraded: boolean
}

export const LCS_MAX_CELLS = 4_000_000

export function lcsDiff<T>(a: T[], b: T[], key: (x: T) => string): LcsDiffResult<T> {
  const m = a.length
  const n = b.length
  if (m === 0 && n === 0) return { rows: [], degraded: false }
  if (m === 0) return { rows: b.map((x, j) => ({ type: 'added', b: x, bIndex: j })), degraded: false }
  if (n === 0) return { rows: a.map((x, i) => ({ type: 'removed', a: x, aIndex: i })), degraded: false }
  if (m * n > LCS_MAX_CELLS) {
    return { rows: degradedRows(a, b, key), degraded: true }
  }

  const ka = a.map(key)
  const kb = b.map(key)
  const width = n + 1
  const dp = new Uint32Array((m + 1) * width)
  for (let i = 1; i <= m; i++) {
    const base = i * width
    const prev = base - width
    for (let j = 1; j <= n; j++) {
      dp[base + j] = ka[i - 1] === kb[j - 1]
        ? dp[prev + j - 1] + 1
        : Math.max(dp[prev + j], dp[base + j - 1])
    }
  }

  const reversed: DiffRow<T>[] = []
  let i = m
  let j = n
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && ka[i - 1] === kb[j - 1]) {
      reversed.push({ type: 'equal', a: a[i - 1], b: b[j - 1], aIndex: i - 1, bIndex: j - 1 })
      i--
      j--
    } else if (j > 0 && (i === 0 || dp[(i - 1) * width + j] <= dp[i * width + j - 1])) {
      reversed.push({ type: 'added', b: b[j - 1], bIndex: j - 1 })
      j--
    } else {
      reversed.push({ type: 'removed', a: a[i - 1], aIndex: i - 1 })
      i--
    }
  }
  return { rows: reversed.reverse(), degraded: false }
}

function degradedRows<T>(a: T[], b: T[], key: (x: T) => string): DiffRow<T>[] {
  const m = a.length
  const n = b.length
  let pre = 0
  while (pre < m && pre < n && key(a[pre]) === key(b[pre])) pre++
  let suf = 0
  while (suf < m - pre && suf < n - pre && key(a[m - 1 - suf]) === key(b[n - 1 - suf])) suf++

  const rows: DiffRow<T>[] = []
  for (let k = 0; k < pre; k++) rows.push({ type: 'equal', a: a[k], b: b[k], aIndex: k, bIndex: k })
  for (let x = pre; x < m - suf; x++) rows.push({ type: 'removed', a: a[x], aIndex: x })
  for (let y = pre; y < n - suf; y++) rows.push({ type: 'added', b: b[y], bIndex: y })
  for (let s = 0; s < suf; s++) {
    const x = m - suf + s
    const y = n - suf + s
    rows.push({ type: 'equal', a: a[x], b: b[y], aIndex: x, bIndex: y })
  }
  return rows
}

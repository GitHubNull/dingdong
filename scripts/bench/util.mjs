export class BenchError extends Error {
  constructor(message, exitCode) {
    super(message)
    this.name = 'BenchError'
    this.exitCode = exitCode
  }
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export function percentile(sorted, value) {
  if (sorted.length === 0) return 0
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(value * sorted.length) - 1))
  return sorted[index]
}

export function median(values) {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return percentile(sorted, 0.5)
}

export function stripAnsi(text) {
  return text.replace(/\u001b\[[0-9;]*m/g, '')
}

export function formatBytes(bytes) {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value.toFixed(unit === 0 ? 0 : 1)} ${units[unit]}`
}

export function formatPercent(value, digits = 3) {
  return `${(value * 100).toFixed(digits)}%`
}

export function formatMs(value) {
  return `${Number(value).toFixed(1)} ms`
}

export function timestamp() {
  const now = new Date()
  const pad = (value) => String(value).padStart(2, '0')
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
}

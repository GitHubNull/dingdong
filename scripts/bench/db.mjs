import fs from 'node:fs'
import { execFileSync } from 'node:child_process'

import { sleep } from './util.mjs'

const SQL = 'PRAGMA busy_timeout=2000; SELECT (SELECT COUNT(*) FROM requests), (SELECT COUNT(*) FROM responses);'

export function createDbProbe(dbPath) {
  return {
    dbPath,
    snapshot() {
      const output = execFileSync(
        'sqlite3',
        ['-batch', '-readonly', '-noheader', '-separator', '|', dbPath, SQL],
        { encoding: 'utf8' }
      ).trim()
      const line = output.split('\n').filter(Boolean).pop()
      if (!line) throw new Error(`sqlite3 未返回计数：${dbPath}`)
      const [requests, responses] = line.split('|').map(Number)
      return { requests, responses }
    },
    async waitForDrain(before, timeoutMs) {
      return waitForCounts(this.snapshot, before, timeoutMs)
    },
    async waitForIdle(timeoutMs) {
      const before = this.snapshot()
      return waitForCounts(this.snapshot, before, timeoutMs)
    },
    sizes() {
      const result = {}
      for (const [name, suffix] of [['db', ''], ['wal', '-wal'], ['shm', '-shm']]) {
        try {
          result[name] = fs.statSync(`${dbPath}${suffix}`).size
        } catch {
          result[name] = 0
        }
      }
      return result
    },
    quickCheck() {
      try {
        const output = execFileSync(
          'sqlite3',
          ['-batch', '-readonly', '-noheader', dbPath, 'PRAGMA quick_check;'],
          { encoding: 'utf8' }
        ).trim()
        return output.split('\n').pop() || 'unknown'
      } catch (error) {
        return `error: ${error.message}`
      }
    }
  }
}

async function waitForCounts(snapshot, before, timeoutMs) {
  const started = Date.now()
  let last = null
  let stable = 0
  while (Date.now() - started <= timeoutMs) {
    let now
    try {
      now = snapshot()
    } catch {
      await sleep(250)
      continue
    }
    const requestsDelta = now.requests - before.requests
    const responsesDelta = now.responses - before.responses
    const caughtUp = responsesDelta >= requestsDelta && now.responses >= now.requests
    if (caughtUp) {
      if (last && now.requests === last.requests && now.responses === last.responses) {
        stable += 1
      } else {
        stable = 0
      }
      if (stable >= 1) {
        return { caughtUp: true, elapsedMs: Date.now() - started, final: now }
      }
    } else {
      stable = 0
    }
    last = now
    await sleep(250)
  }
  return { caughtUp: false, elapsedMs: Date.now() - started, final: last }
}

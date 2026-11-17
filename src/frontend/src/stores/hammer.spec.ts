// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { HammerProgressPayload, HammerResultRow } from '@/services/api'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

const handlers = vi.hoisted(() => ({
  progress: [] as Array<(_data: HammerProgressPayload) => void>,
  issue: [] as Array<(_data: unknown) => void>,
  finished: [] as Array<(_data: unknown) => void>
}))

const mocks = vi.hoisted(() => ({
  onHammerStatusChanged: vi.fn(),
  onHammerProgress: vi.fn((cb: (data: HammerProgressPayload) => void) => {
    handlers.progress.push(cb)
  }),
  onHammerIssue: vi.fn((cb: (data: unknown) => void) => {
    handlers.issue.push(cb)
  }),
  onHammerLog: vi.fn(),
  onHammerFinished: vi.fn((cb: (data: unknown) => void) => {
    handlers.finished.push(cb)
  }),
  listHammerTemplates: vi.fn(),
  startHammer: vi.fn(),
  stopHammer: vi.fn(),
  hammerStatus: vi.fn()
}))

vi.mock('@/services/api', () => ({
  ipcApiService: mocks
}))

import { hammerStore } from './hammer'

function resultRow(id: number, statusCode = 200, durationMs = 10): HammerResultRow {
  return {
    kind: 'result',
    id,
    reqId: id,
    vu: 1,
    iteration: id,
    statusCode,
    length: 5,
    durationMs,
    requestTime: '10:00:00',
    responseTime: '10:00:01',
    note: '',
    markColor: '',
    markNote: '',
    request: 'GET / HTTP/1.1',
    response: 'HTTP/1.1 200 OK'
  }
}

function emitProgress(rows: HammerProgressPayload['rows']): void {
  for (const callback of handlers.progress) {
    callback({ rows })
  }
}

describe('hammerStore', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // ensureListeners 全局只注册一次：handlers 数组持有真实回调，不能清空。
    hammerStore.clearResults()
    hammerStore.requestText.value = ''
    hammerStore.scriptText.value = ''
  })

  it('appends result rows and aggregates stats incrementally', () => {
    hammerStore.ensureListeners()
    emitProgress([resultRow(1, 200, 10), resultRow(2, 500, 30), resultRow(3, 0, 5, )])
    expect(hammerStore.rows.value).toHaveLength(3)
    expect(hammerStore.total.value).toBe(3)
    expect(hammerStore.success.value).toBe(1)
    expect(hammerStore.failed.value).toBe(2)
    expect(hammerStore.avgMs.value).toBe(15)
    expect(hammerStore.maxMs.value).toBe(30)
    expect(hammerStore.minMs.value).toBe(5)
  })

  it('applies mark rows to matching result rows by id', () => {
    hammerStore.ensureListeners()
    emitProgress([resultRow(1), resultRow(2)])
    emitProgress([{ kind: 'mark', id: 2, markColor: 'red', markNote: 'race' }])
    expect(hammerStore.rows.value[0].markColor).toBe('')
    expect(hammerStore.rows.value[1].markColor).toBe('red')
    expect(hammerStore.rows.value[1].markNote).toBe('race')
  })

  it('caps rows at the FIFO limit and keeps stats consistent', () => {
    hammerStore.ensureListeners()
    const rows = Array.from({ length: 100_050 }, (_, index) => resultRow(index + 1))
    emitProgress(rows)
    expect(hammerStore.rows.value).toHaveLength(100_000)
    expect(hammerStore.rows.value[0].id).toBe(51)
    expect(hammerStore.total.value).toBe(100_050)
    emitProgress([{ kind: 'mark', id: 100_050, markColor: 'green', markNote: 'ok' }])
    expect(hammerStore.rows.value[99_999].markColor).toBe('green')
  })

  it('start passes config and resets previous results', async () => {
    hammerStore.ensureListeners()
    emitProgress([resultRow(1)])
    hammerStore.requestText.value = 'GET / HTTP/1.1\r\nHost: a\r\n\r\n'
    hammerStore.scriptText.value = 'package main'
    hammerStore.protocol.value = 'http'
    hammerStore.port.value = 8080
    mocks.startHammer.mockResolvedValueOnce(undefined)
    await hammerStore.start()
    expect(mocks.startHammer).toHaveBeenCalledWith({
      requestText: 'GET / HTTP/1.1\r\nHost: a\r\n\r\n',
      scriptText: 'package main',
      protocol: 'http',
      port: 8080
    })
    expect(hammerStore.rows.value).toHaveLength(0)
    expect(hammerStore.total.value).toBe(0)
    expect(hammerStore.running.value).toBe(true)
  })

  it('finished event records stats and clears running', () => {
    hammerStore.ensureListeners()
    hammerStore.running.value = true
    for (const callback of handlers.finished) {
      callback({ total: 2, success: 2, failed: 0, avgMs: 5, maxMs: 6, minMs: 4, durationMs: 100, rps: 20 })
    }
    expect(hammerStore.running.value).toBe(false)
    expect(hammerStore.finishedStats.value?.rps).toBe(20)
  })

  it('loadRequest fills request text for send-to entry', () => {
    hammerStore.loadRequest('GET /x HTTP/1.1\r\nHost: b\r\n\r\n')
    expect(hammerStore.requestText.value).toContain('Host: b')
  })
})

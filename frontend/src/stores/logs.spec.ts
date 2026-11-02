import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LogEntry } from '@/services/api/logTypes'

const mocks = vi.hoisted(() => ({
  getLogs: vi.fn(),
  getLogRecordingStatus: vi.fn(),
  setLogRecording: vi.fn(),
  clearLogs: vi.fn()
}))

vi.mock('@/services/api/ipcApiService', () => ({ ipcApiService: mocks }))

import { logsStore } from './logs'

function logEntry(id: number, message = `msg ${id}`): LogEntry {
  return {
    id,
    tsMs: 1_000 + id,
    time: `08:30:00.${String(id).padStart(5, '0')}`,
    level: 'INFO',
    target: 'test',
    message
  }
}

function page(logs: LogEntry[], extra: Partial<{ hasMore: boolean; truncated: boolean }> = {}) {
  return {
    logs,
    lastId: logs.length ? logs[logs.length - 1].id : 0,
    hasMore: extra.hasMore ?? false,
    truncated: extra.truncated ?? false
  }
}

describe('logsStore', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    logsStore.entries.value = []
    logsStore.trimmedCount.value = 0
    logsStore.filters.value = {
      query: '',
      caseSensitive: false,
      useRegex: false,
      levels: [],
      fromMs: null,
      toMs: null
    }
    mocks.getLogs.mockReset()
    mocks.getLogRecordingStatus.mockReset()
    mocks.setLogRecording.mockReset()
    mocks.clearLogs.mockReset()
    mocks.getLogRecordingStatus.mockResolvedValue({
      recording: false,
      startedAtMs: null,
      durationMinutes: null,
      remainingMs: null,
      dropped: 0,
      lastLogId: 0
    })
  })

  afterEach(() => {
    logsStore.stopPolling()
    vi.useRealTimers()
  })

  it('refresh replaces entries and tracks lastId', async () => {
    mocks.getLogs.mockResolvedValue(page([logEntry(1), logEntry(2)]))
    await logsStore.refresh()
    expect(logsStore.entries.value.map((entry) => entry.id)).toEqual([1, 2])
    expect(logsStore.hasMore.value).toBe(false)
  })

  it('tail fetch appends only new entries in order', async () => {
    mocks.getLogs.mockResolvedValueOnce(page([logEntry(1), logEntry(2)]))
    await logsStore.refresh()
    logsStore.startPolling()
    mocks.getLogs.mockResolvedValueOnce(page([logEntry(2), logEntry(3)]))
    await vi.advanceTimersByTimeAsync(500)
    expect(logsStore.entries.value.map((entry) => entry.id)).toEqual([1, 2, 3])
  })

  it('refresh chains pages while hasMore is true', async () => {
    mocks.getLogs
      .mockResolvedValueOnce(page([logEntry(1)], { hasMore: true }))
      .mockResolvedValueOnce(page([logEntry(2)]))
    await logsStore.refresh()
    expect(mocks.getLogs).toHaveBeenCalledTimes(2)
    expect(logsStore.entries.value.map((entry) => entry.id)).toEqual([1, 2])
  })

  it('setRecording applies returned status', async () => {
    mocks.setLogRecording.mockResolvedValue({
      recording: true,
      startedAtMs: 1_000,
      durationMinutes: 10,
      remainingMs: 600_000,
      dropped: 0,
      lastLogId: 0
    })
    mocks.getLogs.mockResolvedValue(page([]))
    await logsStore.setRecording(true, 10)
    expect(mocks.setLogRecording).toHaveBeenCalledWith(true, 10)
    expect(logsStore.recording.value).toBe(true)
    expect(logsStore.remainingMs.value).toBe(600_000)
  })

  it('clearLogs resets state and refreshes', async () => {
    mocks.getLogs.mockResolvedValue(page([logEntry(1)]))
    await logsStore.refresh()
    mocks.clearLogs.mockResolvedValue(undefined)
    mocks.getLogs.mockResolvedValue(page([]))
    await logsStore.clearLogs()
    expect(logsStore.entries.value).toEqual([])
    expect(mocks.clearLogs).toHaveBeenCalled()
  })

  it('passes active filters to getLogs', async () => {
    mocks.getLogs.mockResolvedValue(page([]))
    logsStore.setFilters({ query: 'needle', caseSensitive: true, levels: ['ERROR'] })
    await vi.advanceTimersByTimeAsync(350)
    const params = mocks.getLogs.mock.calls[0][0]
    expect(params.query).toBe('needle')
    expect(params.caseSensitive).toBe(true)
    expect(params.levels).toEqual(['ERROR'])
  })

  it('truncation protects memory cap on repeated appends', async () => {
    const many = Array.from({ length: 100 }, (_, index) => logEntry(index + 1))
    for (const entry of many) {
      mocks.getLogs.mockResolvedValueOnce(page([entry]))
      await logsStore.refresh()
    }
    expect(logsStore.entries.value.length).toBeLessThanOrEqual(5000)
  })
})

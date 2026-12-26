// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

const mocks = vi.hoisted(() => ({
  statusCallback: null as null | ((payload: unknown) => void),
  getProjectInfo: vi.fn(() => Promise.resolve({ id: 'p1', dirty: false })),
  getProjectSettings: vi.fn(() => Promise.resolve({}))
}))

vi.mock('@/services/api/ipcApiService', () => ({
  ipcApiService: {
    onProjectStatusChanged: (cb: (payload: unknown) => void) => {
      mocks.statusCallback = cb
    },
    getProjectInfo: mocks.getProjectInfo,
    getProjectSettings: mocks.getProjectSettings
  }
}))

vi.mock('@/stores/pipelineManual', () => ({
  pipelineManual: { resetAll: vi.fn() }
}))

import { projectStore } from '@/stores/project'

function statusEvent(operation: string | null, stage: string | null, progress: number | null) {
  return {
    dirty: false,
    saving: stage !== 'done',
    lastSavedAt: null,
    revision: 1,
    updatedAt: '2026-12-27T00:00:00+08:00',
    path: '/tmp/p.ddproj',
    temporary: false,
    error: null,
    operation,
    stage,
    progress
  }
}

describe('projectStore 工程操作遮罩收尾', () => {
  beforeEach(async () => {
    vi.useFakeTimers()
    if (!mocks.statusCallback) {
      await projectStore.init()
    }
    projectStore.finishOperation()
  })

  it('done 事件后 600ms 自动收起遮罩', () => {
    mocks.statusCallback!(statusEvent('save', 'pack', 80))
    expect(projectStore.operationActive.value).toBe(true)
    mocks.statusCallback!(statusEvent('save', 'done', 100))
    expect(projectStore.operationActive.value).toBe(true)
    vi.advanceTimersByTime(599)
    expect(projectStore.operationActive.value).toBe(true)
    vi.advanceTimersByTime(1)
    expect(projectStore.operationActive.value).toBe(false)
  })

  it('done 后立刻开始新操作时不误清新遮罩', () => {
    mocks.statusCallback!(statusEvent('save', 'done', 100))
    mocks.statusCallback!(statusEvent('open', 'extract', 30))
    vi.advanceTimersByTime(1000)
    expect(projectStore.operationActive.value).toBe(true)
    expect(projectStore.operation.value?.operation).toBe('open')
  })

  it('无 operation 字段的状态事件不影响遮罩', () => {
    mocks.statusCallback!(statusEvent('save', 'hash', 40))
    expect(projectStore.operationActive.value).toBe(true)
    mocks.statusCallback!(statusEvent(null, null, null))
    vi.advanceTimersByTime(1000)
    expect(projectStore.operationActive.value).toBe(true)
  })

  it('UI 侧 finishOperation 立即收起', () => {
    mocks.statusCallback!(statusEvent('save', 'done', 100))
    projectStore.finishOperation()
    expect(projectStore.operationActive.value).toBe(false)
    vi.advanceTimersByTime(1000)
    expect(projectStore.operationActive.value).toBe(false)
  })
})

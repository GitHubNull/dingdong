/**
 * authzStore 单元测试：mock apiService，验证加载/保存/运行/事件流转。
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mocks, handlers } = vi.hoisted(() => {
  const handlers = {
    progress: [] as Array<(_data: any) => void>,
    finished: [] as Array<(_data: any) => void>
  }
  const mocks = {
    authzListTargets: vi.fn(),
    authzSaveTarget: vi.fn(),
    authzDeleteTarget: vi.fn(),
    authzListRules: vi.fn(),
    authzSaveRule: vi.fn(),
    authzDeleteRule: vi.fn(),
    authzGetConfig: vi.fn(),
    authzSaveConfig: vi.fn(),
    authzStartRun: vi.fn(),
    authzCancelRun: vi.fn(),
    authzListRuns: vi.fn(),
    authzListResults: vi.fn(),
    authzGetResultDetail: vi.fn(),
    authzDeleteRun: vi.fn(),
    onAuthzProgress: vi.fn((callback: (_data: any) => void) => {
      handlers.progress.push(callback)
    }),
    onAuthzFinished: vi.fn((callback: (_data: any) => void) => {
      handlers.finished.push(callback)
    }),
    onAuthzTargetsChanged: vi.fn()
  }
  return { mocks, handlers }
})

vi.mock('@/services/api', () => ({
  apiService: mocks
}))

import { authzStore } from './authz'

function resetMocks(): void {
  vi.clearAllMocks()
  mocks.authzListTargets.mockResolvedValue([
    { id: 1, name: '', method: 'GET', url: 'https://a.test/api', contentType: null, hasBaseline: true, baselineStatus: 200, createdAt: '' }
  ])
  mocks.authzListRules.mockResolvedValue([
    { id: 2, name: '规则组', enabled: true, active: true, conditions: [], createdAt: '' }
  ])
  mocks.authzGetConfig.mockResolvedValue({ threshold: 0.8 })
  mocks.authzListRuns.mockResolvedValue([])
  mocks.authzListResults.mockResolvedValue([])
}

describe('authzStore', () => {
  beforeEach(() => {
    resetMocks()
    authzStore.loaded.value = false
    authzStore.running.value = false
    authzStore.progress.value = null
    authzStore.selectedRunId.value = null
    authzStore.currentResults.value = []
  })

  it('load 聚合四路加载并记录激活规则', async () => {
    await authzStore.load()
    expect(mocks.authzListTargets).toHaveBeenCalledOnce()
    expect(mocks.authzListRules).toHaveBeenCalledOnce()
    expect(authzStore.threshold.value).toBe(0.8)
    expect(authzStore.activeRule.value?.id).toBe(2)
    expect(authzStore.loaded.value).toBe(true)
  })

  it('saveTarget 触发保存并刷新目标列表', async () => {
    mocks.authzSaveTarget.mockResolvedValue(5)
    const id = await authzStore.saveTarget({ method: 'GET', url: 'https://a.test/' })
    expect(id).toBe(5)
    expect(mocks.authzListTargets).toHaveBeenCalledOnce()
  })

  it('startRun 置运行态并登记进度', async () => {
    mocks.authzStartRun.mockResolvedValue(7)
    mocks.authzListRuns.mockResolvedValue([])
    const runId = await authzStore.startRun({
      targetId: 1,
      mode: 'horizontal',
      sessionIds: ['s1'],
      includeAnonymous: false,
      payload: null,
      threshold: null,
      ruleId: null
    })
    expect(runId).toBe(7)
    expect(authzStore.running.value).toBe(true)
    expect(authzStore.progress.value?.runId).toBe(7)
  })

  it('progress 事件刷新选中运行的结果', async () => {
    authzStore.ensureLoaded ? await authzStore.ensureLoaded() : null
    mocks.authzListResults.mockResolvedValue([
      { id: 1, runId: 3, seq: 1, sessionName: '低权', judgment: 'escalated', similarity: 0.9 } as any
    ])
    authzStore.selectedRunId.value = 3
    const callback = handlers.progress[0]
    expect(callback).toBeDefined()
    await callback({ runId: 3, completed: 1, total: 2, escalated: 1 })
    expect(authzStore.progress.value?.escalated).toBe(1)
    expect(authzStore.currentResults.value).toHaveLength(1)
    expect(authzStore.currentResults.value[0].judgment).toBe('escalated')
  })

  it('finished 事件复位运行态并刷新列表', async () => {
    authzStore.ensureLoaded ? await authzStore.ensureLoaded() : null
    authzStore.running.value = true
    mocks.authzListRuns.mockResolvedValue([])
    const callback = handlers.finished[0]
    expect(callback).toBeDefined()
    await callback({ runId: 3, status: 'finished', completed: 2, total: 2, escalated: 0 })
    expect(authzStore.running.value).toBe(false)
    expect(authzStore.progress.value).toBeNull()
    expect(mocks.authzListRuns).toHaveBeenCalled()
  })
})

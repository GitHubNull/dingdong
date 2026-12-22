import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import type { AuthzFinishedPayload, AuthzResultDetail } from '@/services/api/authzTypes'
import type { RequestItem } from '@/services/api'
import { authzTestStore } from '@/stores/authzTest'

const mocks = vi.hoisted(() => ({
  authzListAllResults: vi.fn(),
  authzListResults: vi.fn(),
  authzGetTarget: vi.fn(),
  saveTarget: vi.fn(),
  saveConfig: vi.fn(),
  startRun: vi.fn(),
  loadRuns: vi.fn(),
  getResultDetail: vi.fn(),
  finishedHandlers: [] as Array<(_payload: AuthzFinishedPayload) => Promise<void> | void>
}))

vi.mock('@/services/api', () => ({
  apiService: {
    authzListAllResults: mocks.authzListAllResults,
    authzListResults: mocks.authzListResults,
    authzGetTarget: mocks.authzGetTarget,
    onAuthzProgress: vi.fn(),
    onAuthzFinished: vi.fn((cb: (payload: AuthzFinishedPayload) => Promise<void> | void) => {
      mocks.finishedHandlers.push(cb)
    })
  }
}))

vi.mock('@/stores/authz', () => ({
  authzStore: {
    running: ref(false),
    config: ref({ requestTimeoutSecs: 30 }),
    targets: ref([]),
    ensureLoaded: vi.fn(async () => {}),
    saveTarget: mocks.saveTarget,
    saveConfig: mocks.saveConfig,
    startRun: mocks.startRun,
    loadRuns: mocks.loadRuns,
    getResultDetail: mocks.getResultDetail
  }
}))

function makeDraft(): RequestItem {
  return {
    id: 0,
    method: 'GET',
    url: 'http://127.0.0.1:18099/json',
    host: '127.0.0.1',
    headers: { Host: '127.0.0.1:18099' },
    statusCode: 0
  } as unknown as RequestItem
}

function makeTargetDetail() {
  return {
    id: 5,
    method: 'GET',
    url: 'http://127.0.0.1:18099/json',
    headers: '{"Host":"127.0.0.1:18099"}',
    bodyBase64: '',
    baselineStatus: 200,
    baselineHeaders: 'Content-Type: application/json',
    baselineBodyBase64: 'eyJvbGQiOnRydWV9'
  }
}

function makeResultRow(id: number, seq: number, isBaseline = false) {
  return {
    id,
    runId: 7,
    seq,
    sessionId: null,
    sessionName: '匿名',
    isAnonymous: true,
    isBaseline,
    statusCode: 201,
    responseLen: 14,
    durationMs: 3
  }
}

function makeResultDetail(id: number): AuthzResultDetail {
  return {
    ...makeResultRow(id, 1),
    method: 'GET',
    url: 'http://127.0.0.1:18099/json',
    requestHeaders: 'Host: 127.0.0.1:18099',
    requestBodyBase64: '',
    responseHeaders: 'Content-Type: application/json',
    responseBodyBase64: 'eyJmcmVzaCI6dHJ1ZX0=',
    bodyTruncated: false,
    createdAt: '2026-12-11'
  } as AuthzResultDetail
}

async function emitFinished(runId: number): Promise<void> {
  for (const handler of mocks.finishedHandlers) {
    await handler({ runId, status: 'completed', completed: 1, total: 1, escalated: 0 })
  }
}

describe('authzTestStore 发送后回填真实回放响应', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    mocks.authzListAllResults.mockResolvedValue([])
    mocks.authzGetTarget.mockResolvedValue(makeTargetDetail())
    mocks.saveTarget.mockResolvedValue(5)
    authzTestStore.selectedTargetId.value = null
    authzTestStore.selectedResultId.value = null
    authzTestStore.filterTargetId.value = null
    authzTestStore.loadedTarget.value = makeTargetDetail() as never
    authzTestStore.draftRequest.value = makeDraft()
    authzTestStore.draftResponse.value = {
      ...makeDraft(),
      statusCode: 200,
      responseBody: '{"old":true}'
    }
    authzTestStore.runConfig.mode = 'horizontal'
    authzTestStore.runConfig.includeAnonymous = false
    authzTestStore.runConfig.sessionIds = []
    authzTestStore.runConfig.baselineSessionId = null
    authzTestStore.runConfig.payload = { location: 'query', key: '', values: [] }
    await authzTestStore.ensureLoaded()
  })

  it('默认未选角色时发送按钮可用，并按匿名发送一次', async () => {
    mocks.startRun.mockResolvedValue(7)

    expect(authzTestStore.canSend.value).toBe(true)
    await authzTestStore.sendFromEditor()

    expect(mocks.startRun).toHaveBeenCalledWith(expect.objectContaining({
      targetId: 5,
      sessionIds: [],
      includeAnonymous: true
    }))
  })

  it('已选测试角色时不强制匿名', async () => {
    authzTestStore.runConfig.sessionIds = ['session-a']
    mocks.startRun.mockResolvedValue(7)

    await authzTestStore.sendFromEditor()

    expect(mocks.startRun).toHaveBeenCalledWith(expect.objectContaining({
      sessionIds: ['session-a'],
      includeAnonymous: false
    }))
  })

  it('ID 替换模式缺少参数名或候选值时仍禁用发送', () => {
    authzTestStore.runConfig.mode = 'idReplace'
    expect(authzTestStore.canSend.value).toBe(false)

    authzTestStore.runConfig.payload = { location: 'query', key: 'id', values: ['1001'] }
    expect(authzTestStore.canSend.value).toBe(true)
  })

  it('运行结束后用本次真实回放响应刷新响应面板，且不覆盖请求草稿', async () => {
    mocks.startRun.mockResolvedValue(7)
    mocks.authzListResults.mockResolvedValue([makeResultRow(11, 1)])
    mocks.getResultDetail.mockResolvedValue(makeResultDetail(11))
    const draftBefore = authzTestStore.draftRequest.value

    await authzTestStore.sendFromEditor()
    // 异步运行刚启动时仍保留原响应，等待 finished
    expect(authzTestStore.draftResponse.value?.responseBody).toBe('{"old":true}')

    await emitFinished(7)

    expect(mocks.authzListResults).toHaveBeenCalledWith(7)
    expect(mocks.getResultDetail).toHaveBeenCalledWith(11)
    expect(authzTestStore.draftResponse.value?.statusCode).toBe(201)
    expect(authzTestStore.draftResponse.value?.responseBody).toBe('{"fresh":true}')
    expect(authzTestStore.draftRequest.value).toBe(draftBefore)
  })

  it('finished 事件先于 startRun 返回时也能在发送完成后回填', async () => {
    mocks.startRun.mockImplementation(async () => {
      await emitFinished(7)
      return 7
    })
    mocks.authzListResults.mockResolvedValue([makeResultRow(11, 1)])
    mocks.getResultDetail.mockResolvedValue(makeResultDetail(11))

    await authzTestStore.sendFromEditor()

    expect(authzTestStore.draftResponse.value?.statusCode).toBe(201)
    expect(authzTestStore.draftResponse.value?.responseBody).toBe('{"fresh":true}')
  })

  it('存在基线行时优先取基线行，否则按 seq 取第一条', async () => {
    mocks.startRun.mockResolvedValue(7)
    mocks.getResultDetail.mockImplementation(async (id: number) => makeResultDetail(id))

    mocks.authzListResults.mockResolvedValue([makeResultRow(12, 1), makeResultRow(13, 2, true)])
    await authzTestStore.sendFromEditor()
    await emitFinished(7)
    expect(mocks.getResultDetail).toHaveBeenLastCalledWith(13)

    mocks.getResultDetail.mockClear()
    mocks.authzListResults.mockResolvedValue([makeResultRow(15, 2), makeResultRow(14, 1)])
    await authzTestStore.sendFromEditor()
    await emitFinished(7)
    expect(mocks.getResultDetail).toHaveBeenLastCalledWith(14)
  })

  it('运行期间用户手动切换记录时不抢占响应面板', async () => {
    mocks.startRun.mockResolvedValue(7)
    mocks.authzListResults.mockResolvedValue([makeResultRow(11, 1)])
    mocks.getResultDetail.mockResolvedValue(makeResultDetail(11))

    await authzTestStore.sendFromEditor()
    authzTestStore.selectedResultId.value = 99
    await emitFinished(7)

    expect(mocks.authzListResults).not.toHaveBeenCalled()
    expect(authzTestStore.draftResponse.value?.responseBody).toBe('{"old":true}')
  })

  it('无关 runId 的 finished 不触发回填', async () => {
    mocks.startRun.mockResolvedValue(7)
    mocks.authzListResults.mockResolvedValue([makeResultRow(11, 1)])
    mocks.getResultDetail.mockResolvedValue(makeResultDetail(11))

    await authzTestStore.sendFromEditor()
    await emitFinished(999)
    expect(mocks.getResultDetail).not.toHaveBeenCalled()

    await emitFinished(7)
    expect(authzTestStore.draftResponse.value?.statusCode).toBe(201)
  })
})

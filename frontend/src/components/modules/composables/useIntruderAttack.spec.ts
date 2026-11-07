import { beforeEach, describe, expect, it, vi } from 'vitest'

const memoryStore = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (key: string) => (memoryStore.has(key) ? (memoryStore.get(key) ?? null) : null),
  setItem: (key: string, value: string) => void memoryStore.set(key, String(value)),
  removeItem: (key: string) => void memoryStore.delete(key),
  clear: () => memoryStore.clear()
})

const mocks = vi.hoisted(() => ({
  run: vi.fn(),
  stop: vi.fn(),
  pause: vi.fn(),
  resume: vi.fn(),
  onProgress: vi.fn(),
  onFinished: vi.fn(),
  getRequestDetail: vi.fn()
}))

vi.mock('@/services/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/api')>()
  return {
    ...actual,
    apiService: { ...actual.apiService, getRequestDetail: mocks.getRequestDetail },
    ipcApiService: {
      ...actual.ipcApiService,
      intruderRun: mocks.run,
      intruderStop: mocks.stop,
      intruderPause: mocks.pause,
      intruderResume: mocks.resume,
      onIntruderProgress: mocks.onProgress,
      onIntruderFinished: mocks.onFinished
    }
  }
})

const TEMPLATE = 'GET https://x.test/?a=§1§ HTTP/1.1\nHost: x.test\n\n'

async function setup() {
  vi.resetModules()
  const targets = (await import('@/stores/intruderTargets')).intruderTargetsStore
  const store = (await import('@/stores/intruder')).intruderStore
  const { useIntruderState } = await import('./useIntruderState')
  const { useIntruderSettings } = await import('./useIntruderSettings')
  const { useIntruderAttack } = await import('./useIntruderAttack')
  const state = useIntruderState()
  const settings = useIntruderSettings()
  const attack = useIntruderAttack(state, settings)
  const targetId = targets.selectedTargetId.value!
  return { targets, store, state, settings, attack, targetId }
}

describe('useIntruderAttack', () => {
  beforeEach(() => {
    memoryStore.clear()
    mocks.run.mockReset()
    mocks.onProgress.mockReset()
    mocks.onFinished.mockReset()
  })

  it('先注册 run 再发起 IPC，run 快照目标与估算总数', async () => {
    const { targets, store, state, settings, attack, targetId } = await setup()
    targets.setTemplate(targetId, TEMPLATE)
    state.attackType.value = 'sniper'
    state.payloadSets.value = [
      { kind: 'simpleList', config: { items: ['a', 'b'] }, processing: [] }
    ]
    mocks.run.mockResolvedValue(undefined)
    const error = await attack.start()
    expect(error).toBeNull()
    expect(mocks.run).toHaveBeenCalledTimes(1)
    expect(store.running.value).toBe(true)
    const runId = store.attackId.value!
    const run = store.findRun(runId)!
    expect(store.runsForTarget(targetId)).toHaveLength(1)
    expect(run.targetId).toBe(targetId)
    expect(run.storeRequests).toBe(settings.attackResults.value.storeRequests)
    expect(run.total).toBe(3)
    expect(store.selectedRunId.value).toBe(runId)
    const config = mocks.run.mock.calls[0][0] as {
      attackId: string
      positions: unknown[]
      templateText?: string
    }
    expect(config.attackId).toBe(runId)
    expect(config.positions).toHaveLength(1)
    expect(config.templateText).toContain('a=1')
    expect(config.templateText).not.toContain('§')
  })

  it('IPC 失败时回滚 run 并返回错误', async () => {
    const { targets, store, attack, targetId } = await setup()
    targets.setTemplate(targetId, TEMPLATE)
    mocks.run.mockRejectedValueOnce(new Error('boom'))
    const error = await attack.start()
    expect(error).toBe('boom')
    expect(store.running.value).toBe(false)
    expect(store.runsForTarget(targetId)).toHaveLength(0)
    expect(store.attackId.value).toBeNull()
  })

  it('无 § 位置时拒绝启动', async () => {
    const { targets, attack, targetId } = await setup()
    targets.setTemplate(targetId, 'GET https://x.test/ HTTP/1.1\nHost: x.test\n\n')
    const error = await attack.start()
    expect(error).toContain('§')
    expect(mocks.run).not.toHaveBeenCalled()
  })

  it('payload 集为空时拒绝启动', async () => {
    const { targets, state, attack, targetId } = await setup()
    targets.setTemplate(targetId, TEMPLATE)
    state.payloadSets.value = [
      { kind: 'simpleList', config: { items: [] }, processing: [] }
    ]
    const error = await attack.start()
    expect(error).toContain('空')
    expect(mocks.run).not.toHaveBeenCalled()
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'

const memoryStore = new Map<string, string>()
let failWrites = false

vi.stubGlobal('localStorage', {
  getItem: (key: string) => (memoryStore.has(key) ? (memoryStore.get(key) ?? null) : null),
  setItem: (key: string, value: string) => {
    if (failWrites) throw new Error('QuotaExceededError')
    memoryStore.set(key, String(value))
  },
  removeItem: (key: string) => void memoryStore.delete(key),
  clear: () => memoryStore.clear()
})

const mocks = vi.hoisted(() => ({
  getRequestDetail: vi.fn(),
  warning: vi.fn(),
  success: vi.fn(),
  info: vi.fn(),
  error: vi.fn()
}))

vi.mock('@/services/api', () => ({
  MAX_RESULT_ROWS: 5000,
  apiService: { getRequestDetail: mocks.getRequestDetail }
}))

vi.mock('@/composables/useToast', () => ({
  toast: {
    success: mocks.success,
    warning: mocks.warning,
    info: mocks.info,
    error: mocks.error
  }
}))

const TARGETS_KEY = 'dingdong_intruder_targets_v1'
const LEGACY_V2 = 'dingdong_intruder_state_v2'

function legacyState(templateText: string): string {
  return JSON.stringify({
    attackType: 'clusterBomb',
    templateText,
    payloadSets: [
      { kind: 'simpleList', config: { items: ['a'] }, processing: [] },
      { kind: 'simpleList', config: { items: ['b'] }, processing: [] }
    ],
    resourcePool: { concurrency: 8, delayMs: 100, delayMode: 'fixed' }
  })
}

async function loadStore() {
  vi.resetModules()
  return (await import('./intruderTargets')).intruderTargetsStore
}

const template = (extra = '') => `GET https://example.com/a?x=1 HTTP/1.1\nHost: example.com\n\n${extra}`

describe('intruderTargetsStore', () => {
  beforeEach(() => {
    memoryStore.clear()
    failWrites = false
    mocks.getRequestDetail.mockReset()
    mocks.warning.mockReset()
    mocks.success.mockReset()
    mocks.info.mockReset()
    mocks.error.mockReset()
  })

  it('无存储时生成默认示例目标', async () => {
    const store = await loadStore()
    expect(store.targets.value).toHaveLength(1)
    expect(store.selectedTarget.value?.templateText).toContain('target.example')
    expect(store.selectedTargetId.value).toBe('t-default')
  })

  it('忽略旧 localStorage 且不再写入目标状态', async () => {
    memoryStore.set(LEGACY_V2, legacyState(template()))
    const store = await loadStore()
    expect(store.targets.value).toHaveLength(1)
    expect(store.selectedTarget.value?.templateText).toContain('target.example')
    expect(store.selectedTargetId.value).toBe('t-default')
    expect(memoryStore.has(TARGETS_KEY)).toBe(false)
  })

  it('addTargets 补全详情并生成含 Host 的模板；重复 requestId 只选中不新增', async () => {
    const store = await loadStore()
    const first = store.targets.value.length
    const request = {
      id: 7,
      method: 'POST',
      host: 'api.test',
      url: 'https://api.test/login',
      path: '/login',
      isTLS: true,
      timestamp: new Date('2026-01-01T00:00:00Z')
    }
    mocks.getRequestDetail.mockResolvedValue({
      requestBody: 'user=a',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    })
    const added = await store.addTargets([request as never])
    expect(added).toBe(1)
    expect(store.targets.value).toHaveLength(first + 1)
    const target = store.selectedTarget.value
    expect(target?.templateText).toContain('POST https://api.test/login')
    expect(target?.templateText).toContain('Host: api.test')
    expect(target?.templateText).toContain('user=a')
    expect(target?.meta.host).toBe('api.test')

    const again = await store.addTargets([{ ...request, headers: {}, requestBody: '' } as never])
    expect(again).toBe(0)
    expect(store.targets.value).toHaveLength(first + 1)
    expect(mocks.info).toHaveBeenCalled()
  })

  it('列表行（有 headers、空 requestBody、无 base64）也补全详情正文', async () => {
    const store = await loadStore()
    mocks.getRequestDetail.mockResolvedValue({
      requestBody: 'user=a',
      requestBodyBase64: 'dXNlcj1h'
    })
    await store.addTargets([{
      id: 11,
      method: 'POST',
      host: 'api.test',
      url: 'https://api.test/login',
      path: '/login',
      isTLS: true,
      headers: { Host: 'api.test' },
      requestBody: ''
    } as never])
    expect(mocks.getRequestDetail).toHaveBeenCalledWith(11)
    expect(store.selectedTarget.value?.templateText).toContain('user=a')
  })

  it('每个目标独立保存模板与载荷集，切换不串', async () => {
    const store = await loadStore()
    const firstId = store.selectedTargetId.value!
    store.setTemplate(firstId, template('body1'))
    store.setPayloadSets(firstId, [
      { kind: 'simpleList', config: { items: ['one'] }, processing: [] }
    ])
    mocks.getRequestDetail.mockResolvedValue({ requestBody: '' })
    await store.addTargets([
      { id: 9, method: 'GET', host: 'b.test', url: 'https://b.test/', isTLS: true } as never
    ])
    const secondId = store.selectedTargetId.value!
    expect(secondId).not.toBe(firstId)
    store.setTemplate(secondId, template('body2'))
    const first = store.targets.value.find((target) => target.id === firstId)!
    expect(first.templateText).toContain('body1')
    expect(first.payloadSets[0].config).toEqual({ items: ['one'] })
  })

  it('removeTargets 删除选中项后自动选中剩余目标', async () => {
    const store = await loadStore()
    mocks.getRequestDetail.mockResolvedValue({ requestBody: '' })
    await store.addTargets([
      { id: 1, method: 'GET', host: 'a.test', url: 'https://a.test/', isTLS: true } as never,
      { id: 2, method: 'GET', host: 'b.test', url: 'https://b.test/', isTLS: true } as never
    ])
    const selected = store.selectedTargetId.value!
    store.removeTargets([selected])
    expect(store.targets.value.some((target) => target.id === selected)).toBe(false)
    expect(store.selectedTargetId.value).toBe(store.targets.value[0]?.id ?? null)
  })

  function runInput(targetId: string, attackId = 'r1') {
    return {
      attackId,
      targetId,
      targetTitle: 'GET https://x.test/',
      templateText: 'GET https://x.test/?a=§1§\n\n',
      attackType: 'sniper' as const,
      positionCount: 1,
      payloadSummaries: ['Simple list × 1'],
      matchNames: [],
      extractNames: [],
      showPayloadHits: false,
      total: 1,
      storeRequests: false,
      storeResponses: true,
      baseline: true,
      baseRequest: { method: 'GET', url: 'https://x.test/', headers: {}, body: '' }
    }
  }

  it('删除目标级联删除其攻击记录并清空 run 选择', async () => {
    const store = await loadStore()
    const runs = (await import('./intruderRuns')).intruderRunsStore
    const targetId = store.selectedTargetId.value!
    runs.registerRun(runInput(targetId))
    runs.selectRun('r1')
    expect(runs.selectedRunId.value).toBe('r1')
    runs.finishRun('r1', 'completed', 1, 0)
    expect(store.removeTargets([targetId])).toBe(true)
    expect(runs.runs.value).toHaveLength(0)
    expect(runs.selectedRunId.value).toBeNull()
  })

  it('运行中目标拒绝删除', async () => {
    const store = await loadStore()
    const runs = (await import('./intruderRuns')).intruderRunsStore
    const targetId = store.selectedTargetId.value!
    runs.registerRun(runInput(targetId))
    expect(store.removeTargets([targetId])).toBe(false)
    expect(store.targets.value.some((target) => target.id === targetId)).toBe(true)
  })

  it('编辑模板不写 localStorage', async () => {
    const store = await loadStore()
    store.setTemplate(store.selectedTargetId.value!, template('x'))
    expect(memoryStore.has(TARGETS_KEY)).toBe(false)
  })
})

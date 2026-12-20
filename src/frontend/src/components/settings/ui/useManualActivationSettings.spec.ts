import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getScopedSettings: vi.fn(),
  saveScopedSettings: vi.fn(),
  adoptExternalManualActivation: vi.fn(),
  notifyScopedSettingsChanged: vi.fn()
}))

vi.mock('@/services/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/services/api')>()
  return {
    ...original,
    apiService: {
      getScopedSettings: mocks.getScopedSettings,
      saveScopedSettings: mocks.saveScopedSettings
    }
  }
})

vi.mock('@/stores/pipeline', () => ({
  pipelineStore: { adoptExternalManualActivation: mocks.adoptExternalManualActivation }
}))

vi.mock('@/utils/settingsEvents', () => ({
  notifyScopedSettingsChanged: mocks.notifyScopedSettingsChanged
}))

import {
  normalizeExclusiveManualConfig,
  useManualActivationSettings
} from './useManualActivationSettings'

function config(manualEnabled: boolean[]) {
  return {
    version: 2,
    enabled: false,
    manualActivation: 'multi',
    graphs: [
      ...manualEnabled.map((enabled, index) => ({
        id: `m${index + 1}`,
        name: `手动${index + 1}`,
        hook: 'manual',
        direction: 'request',
        enabled,
        nodes: [],
        edges: []
      })),
      { id: 'a1', name: '自动', hook: 'preSend', direction: 'request', enabled: true, nodes: [], edges: [] }
    ],
    scripts: []
  }
}

describe('useManualActivationSettings', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('normalizeExclusiveManualConfig 保留首张启用的手动图并停用其余', () => {
    const { config: next, disabled } = normalizeExclusiveManualConfig(
      config([true, false, true, true]) as never
    )
    expect(disabled).toBe(2)
    expect(next.manualActivation).toBe('exclusive')
    expect(next.graphs.map((graph) => graph.enabled)).toEqual([true, false, false, false, true])
  })

  it('切到互斥激活时保存前归一化，返回被停用数量并同步 store/事件', async () => {
    const baseline = config([true, true, true])
    mocks.getScopedSettings.mockResolvedValue({
      user: baseline,
      project: null,
      effective: baseline,
      defaults: config([]),
      warnings: []
    })
    mocks.saveScopedSettings.mockResolvedValue({})
    const settings = useManualActivationSettings()
    const disabled = await settings.save('exclusive')
    expect(disabled).toBe(2)
    const payload = mocks.saveScopedSettings.mock.calls[0][2]
    expect(mocks.saveScopedSettings).toHaveBeenCalledWith('pipeline', 'user', expect.anything())
    expect(payload.manualActivation).toBe('exclusive')
    expect(payload.graphs.map((graph: { enabled: boolean }) => graph.enabled)).toEqual([
      true,
      false,
      false,
      true
    ])
    expect(settings.mode.value).toBe('exclusive')
    expect(mocks.adoptExternalManualActivation).toHaveBeenCalledWith('exclusive')
    expect(mocks.notifyScopedSettingsChanged).toHaveBeenCalledWith('pipeline')
  })

  it('切回多选激活不改动任何图', async () => {
    const baseline = { ...config([true, false, true]), manualActivation: 'exclusive' }
    mocks.getScopedSettings.mockResolvedValue({
      user: baseline,
      project: null,
      effective: baseline,
      defaults: config([]),
      warnings: []
    })
    mocks.saveScopedSettings.mockResolvedValue({})
    const settings = useManualActivationSettings()
    const disabled = await settings.save('multi')
    expect(disabled).toBe(0)
    const payload = mocks.saveScopedSettings.mock.calls[0][2]
    expect(payload.manualActivation).toBe('multi')
    expect(payload.graphs.map((graph: { enabled: boolean }) => graph.enabled)).toEqual([
      true,
      false,
      true,
      true
    ])
  })

  it('load 读用户级模式并标记项目覆盖；save 不把项目级配置复制进用户级', async () => {
    const project = { ...config([true, true]), manualActivation: 'exclusive' }
    mocks.getScopedSettings.mockResolvedValue({
      user: null,
      project,
      effective: project,
      defaults: config([]),
      warnings: []
    })
    const settings = useManualActivationSettings()
    await settings.load()
    expect(settings.mode.value).toBe('multi')
    expect(settings.projectOverride.value).toBe(true)

    mocks.saveScopedSettings.mockResolvedValueOnce({
      user: config([]),
      project,
      effective: project,
      defaults: config([]),
      warnings: []
    })
    const disabled = await settings.save('multi')
    expect(disabled).toBe(0)
    const payload = mocks.saveScopedSettings.mock.calls[0][2]
    expect(payload.graphs).toEqual([])
    expect(payload.manualActivation).toBe('multi')
    expect(settings.projectOverride.value).toBe(true)
    expect(mocks.adoptExternalManualActivation).not.toHaveBeenCalled()
  })

  it('无项目覆盖时 load 读用户级模式并在保存后同步 store', async () => {
    const baseline = { ...config([true]), manualActivation: 'exclusive' }
    mocks.getScopedSettings.mockResolvedValue({
      user: baseline,
      project: null,
      effective: baseline,
      defaults: config([]),
      warnings: []
    })
    mocks.saveScopedSettings.mockResolvedValue({
      user: baseline,
      project: null,
      effective: baseline,
      defaults: config([]),
      warnings: []
    })
    const settings = useManualActivationSettings()
    await settings.load()
    expect(settings.mode.value).toBe('exclusive')
    expect(settings.projectOverride.value).toBe(false)
    await settings.save('multi')
    expect(mocks.adoptExternalManualActivation).toHaveBeenCalledWith('multi')
  })
})

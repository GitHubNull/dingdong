import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PipelineConfig, ScopedSettingsDto } from '@/services/api'
import { defaultNode, defaultPipelineConfig } from '@/services/api/pipelineTypes'
import type { PipelineImportOutcome, PipelineTestRunResult } from '@/services/api/pipelineTypes'

const mocks = vi.hoisted(() => ({
  getScopedSettings: vi.fn(),
  saveScopedSettings: vi.fn(),
  clearScopedProject: vi.fn(),
  pipelineValidate: vi.fn(),
  pipelineTestRun: vi.fn(),
  pipelineInjectRun: vi.fn(),
  pipelineExportYaml: vi.fn(),
  pipelineImportYaml: vi.fn(),
  pipelineCompileScript: vi.fn(),
  pipelineGoAvailable: vi.fn()
}))

vi.mock('@/services/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/services/api')>()
  return {
    ...original,
    apiService: {
      getScopedSettings: mocks.getScopedSettings,
      saveScopedSettings: mocks.saveScopedSettings,
      clearScopedProject: mocks.clearScopedProject,
      pipelineValidate: mocks.pipelineValidate,
      pipelineTestRun: mocks.pipelineTestRun,
      pipelineInjectRun: mocks.pipelineInjectRun,
      pipelineExportYaml: mocks.pipelineExportYaml,
      pipelineImportYaml: mocks.pipelineImportYaml,
      pipelineCompileScript: mocks.pipelineCompileScript,
      pipelineGoAvailable: mocks.pipelineGoAvailable
    }
  }
})

vi.mock('@/composables/useToast', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() }
}))

import { pipelineStore } from '@/stores/pipeline'

function dtoFor(user: PipelineConfig | null, project: PipelineConfig | null): ScopedSettingsDto {
  const effective = (project ?? user ?? defaultPipelineConfig()) as unknown as Record<
    string,
    unknown
  >
  return {
    user: user as unknown as Record<string, unknown> | null,
    project: project as unknown as Record<string, unknown> | null,
    effective,
    defaults: defaultPipelineConfig() as unknown as Record<string, unknown>,
    warnings: []
  } as ScopedSettingsDto
}

function configWithGraph(enabled = true): PipelineConfig {
  const config = defaultPipelineConfig()
  config.enabled = enabled
  config.graphs.push({
    id: 'g1',
    name: '图一',
    hook: 'preDisplay',
    direction: 'both',
    enabled: true,
    nodes: [],
    edges: []
  })
  return config
}

describe('pipelineStore', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    pipelineStore.scope.value = 'user'
    pipelineStore.config.value = defaultPipelineConfig()
    pipelineStore.selectedGraphId.value = ''
  })

  it('load 采用有效值并选中第一张图', async () => {
    mocks.getScopedSettings.mockResolvedValueOnce(dtoFor(configWithGraph(), null))
    await pipelineStore.load()
    expect(mocks.getScopedSettings).toHaveBeenCalledWith('pipeline')
    expect(pipelineStore.config.value.graphs).toHaveLength(1)
    expect(pipelineStore.selectedGraphId.value).toBe('g1')
  })

  it('项目级覆盖时草稿以项目级为基线', async () => {
    const project = configWithGraph()
    project.graphs[0].name = '项目图'
    mocks.getScopedSettings.mockResolvedValueOnce(dtoFor(configWithGraph(), project))
    await pipelineStore.setScope('project')
    expect(pipelineStore.config.value.graphs[0].name).toBe('项目图')
    expect(pipelineStore.projectOverride.value).toBe(true)
  })

  it('save 后清除脏标记', async () => {
    mocks.getScopedSettings.mockResolvedValueOnce(dtoFor(configWithGraph(), null))
    await pipelineStore.load()
    pipelineStore.config.value.graphs[0].name = '改名'
    expect(pipelineStore.dirty.value).toBe(true)
    mocks.saveScopedSettings.mockImplementationOnce(async (_kind, _scope, config) =>
      dtoFor(config as PipelineConfig, null)
    )
    await pipelineStore.save()
    expect(pipelineStore.dirty.value).toBe(false)
  })

  it('clearProject 回退用户级', async () => {
    mocks.clearScopedProject.mockResolvedValueOnce(dtoFor(configWithGraph(false), null))
    await pipelineStore.clearProject()
    expect(pipelineStore.config.value.enabled).toBe(false)
  })

  it('validate 透传后端错误', async () => {
    mocks.pipelineValidate.mockRejectedValueOnce(new Error('存在环形连线'))
    expect(await pipelineStore.validate()).toBe('存在环形连线')
    mocks.pipelineValidate.mockResolvedValueOnce(null)
    expect(await pipelineStore.validate()).toBeNull()
  })

  it('goAvailable 只探测一次', async () => {
    mocks.pipelineGoAvailable.mockResolvedValue(true)
    expect(await pipelineStore.ensureGoAvailable()).toBe(true)
    expect(await pipelineStore.ensureGoAvailable()).toBe(true)
    expect(mocks.pipelineGoAvailable).toHaveBeenCalledTimes(1)
  })

  it('graphsByHook 按钩子分组', () => {
    const config = configWithGraph()
    config.graphs.push({
      id: 'g2',
      name: '图二',
      hook: 'preSend',
      direction: 'request',
      enabled: true,
      nodes: [],
      edges: []
    })
    pipelineStore.config.value = config
    expect(pipelineStore.graphsByHook('preDisplay')).toHaveLength(1)
    expect(pipelineStore.graphsByHook('preSend')).toHaveLength(1)
    expect(pipelineStore.graphsByHook('postSend')).toHaveLength(0)
  })

  it('defaultNode 为算法类节点写入可用默认参数', () => {
    expect(defaultNode('decode').params).toMatchObject({ codec: 'base64' })
    expect(defaultNode('decrypt').params).toMatchObject({
      algorithm: 'aes-128-cbc',
      keyEncoding: 'utf8'
    })
    expect(defaultNode('hash').params).toMatchObject({ hash: 'sha256', outputEncoding: 'hex' })
    expect(defaultNode('extract').params).toMatchObject({ source: 'header' })
    expect(defaultNode('goScript').params).toMatchObject({ scriptId: '' })
  })

  it('defaultNode 为 inject/debug/comment 写入默认参数与空备注', () => {
    const inject = defaultNode('inject')
    expect(inject.params).toMatchObject({
      method: 'GET',
      statusCode: '200',
      headers: '',
      vars: '',
      direction: ''
    })
    expect(inject.comment).toBe('')
    expect(defaultNode('debug').params).toMatchObject({
      output: 'all',
      label: '',
      listenLive: false
    })
    expect(defaultNode('comment').params).toEqual({ text: '' })
  })

  it('injectRun 透传 graph、nodeId 与草稿脚本库', async () => {
    const result = { applied: true } as PipelineTestRunResult
    mocks.pipelineInjectRun.mockResolvedValueOnce(result)
    const graph = configWithGraph().graphs[0]
    pipelineStore.config.value.scripts.push({
      id: 's1',
      name: '草稿脚本',
      source: 'func main() {}',
      files: [],
      description: '',
      enabled: true,
      order: 1,
      createdAt: '2026-12-20T00:00:00.000Z',
      updatedAt: '2026-12-20T00:00:00.000Z'
    })
    expect(await pipelineStore.injectRun(graph, 'n1')).toBe(result)
    expect(mocks.pipelineInjectRun).toHaveBeenCalledWith({
      graph,
      nodeId: 'n1',
      scripts: [expect.objectContaining({ id: 's1' })]
    })
  })

  it('setManualActivation 切互斥模式顶替多余启用手动图，切回多选不动图', () => {
    pipelineStore.config.value.manualActivation = 'multi'
    pipelineStore.config.value.graphs = [
      { id: 'm1', name: 'A', hook: 'manual', direction: 'request', enabled: true, nodes: [], edges: [] },
      { id: 'm2', name: 'B', hook: 'manual', direction: 'request', enabled: true, nodes: [], edges: [] }
    ]
    const disabled = pipelineStore.setManualActivation('exclusive')
    expect(disabled).toEqual(['m2'])
    expect(pipelineStore.config.value.manualActivation).toBe('exclusive')
    expect(pipelineStore.config.value.graphs[0].enabled).toBe(true)
    expect(pipelineStore.config.value.graphs[1].enabled).toBe(false)
    expect(pipelineStore.setManualActivation('multi')).toEqual([])
    expect(pipelineStore.config.value.manualActivation).toBe('multi')
    expect(pipelineStore.config.value.graphs[1].enabled).toBe(false)
  })

  it('adoptExternalManualActivation 干净草稿同步值（互斥停用多余手动图）并重置基线；脏草稿不动', async () => {
    const multi = configWithGraph()
    multi.graphs.push(
      { id: 'm1', name: '手动A', hook: 'manual', direction: 'request', enabled: true, nodes: [], edges: [] },
      { id: 'm2', name: '手动B', hook: 'manual', direction: 'request', enabled: true, nodes: [], edges: [] }
    )
    mocks.getScopedSettings.mockResolvedValueOnce(dtoFor(multi, null))
    await pipelineStore.load()
    expect(pipelineStore.dirty.value).toBe(false)

    pipelineStore.adoptExternalManualActivation('exclusive')
    expect(pipelineStore.config.value.manualActivation).toBe('exclusive')
    expect(pipelineStore.config.value.graphs.find((g) => g.id === 'm1')?.enabled).toBe(true)
    expect(pipelineStore.config.value.graphs.find((g) => g.id === 'm2')?.enabled).toBe(false)
    expect(pipelineStore.dirty.value).toBe(false)

    pipelineStore.config.value.graphs[0].name = '改名'
    expect(pipelineStore.dirty.value).toBe(true)
    pipelineStore.adoptExternalManualActivation('multi')
    expect(pipelineStore.config.value.manualActivation).toBe('exclusive')
    expect(pipelineStore.dirty.value).toBe(true)
  })

  it('exportYaml 传递 scope、kind 与 graphId', async () => {
    mocks.getScopedSettings.mockResolvedValueOnce(dtoFor(configWithGraph(), null))
    await pipelineStore.load()
    mocks.pipelineExportYaml.mockResolvedValueOnce('format: dingdong-pipeline-graph')
    const yaml = await pipelineStore.exportYaml('graph', 'g1')
    expect(yaml).toContain('dingdong-pipeline-graph')
    expect(mocks.pipelineExportYaml).toHaveBeenCalledWith(
      expect.objectContaining({ graphs: expect.any(Array) }),
      'graph',
      'g1'
    )
  })

  it('importYaml 用返回配置替换草稿并校正选中', async () => {
    mocks.getScopedSettings.mockResolvedValueOnce(dtoFor(configWithGraph(), null))
    await pipelineStore.load()
    const imported = configWithGraph()
    imported.graphs[0].id = 'g-imported'
    const outcome: PipelineImportOutcome = {
      kind: 'graph',
      config: imported,
      importedGraphs: 1,
      skippedGraphs: 0,
      importedScripts: 0,
      skippedScripts: 0
    }
    mocks.pipelineImportYaml.mockResolvedValueOnce(outcome)
    const result = await pipelineStore.importYaml('graph: {}', 'merge')
    expect(result).toBe(outcome)
    expect(mocks.pipelineImportYaml).toHaveBeenCalledWith(
      'graph: {}',
      expect.objectContaining({ graphs: expect.any(Array) }),
      'merge'
    )
    expect(pipelineStore.config.value.graphs[0].id).toBe('g-imported')
    expect(pipelineStore.selectedGraphId.value).toBe('g-imported')
  })

  it('undo/redo 基于防抖快照恢复草稿', async () => {
    vi.useFakeTimers()
    try {
      mocks.getScopedSettings.mockResolvedValueOnce(dtoFor(configWithGraph(), null))
      await pipelineStore.load()
      pipelineStore.config.value.graphs[0].name = '改名'
      expect(pipelineStore.dirty.value).toBe(true)
      vi.advanceTimersByTime(500)
      expect(pipelineStore.canUndo.value).toBe(true)
      expect(pipelineStore.undo()).toBe(true)
      expect(pipelineStore.config.value.graphs[0].name).toBe('图一')
      expect(pipelineStore.canRedo.value).toBe(true)
      expect(pipelineStore.redo()).toBe(true)
      expect(pipelineStore.config.value.graphs[0].name).toBe('改名')
    } finally {
      vi.useRealTimers()
    }
  })

  it('openHelp 切到帮助页签并触发定位请求', () => {
    pipelineStore.setRightTab('config')
    const before = pipelineStore.helpRequest.value
    pipelineStore.openHelp('node-decrypt')
    expect(pipelineStore.helpTopic.value).toBe('node-decrypt')
    expect(pipelineStore.helpRequest.value).toBe(before + 1)
    expect(pipelineStore.rightTab.value).toBe('help')
  })
})

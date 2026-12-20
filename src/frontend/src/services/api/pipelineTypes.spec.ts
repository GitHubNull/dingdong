import { describe, expect, it } from 'vitest'

import {
  HOOK_POINTS,
  LIFECYCLE_HOOKS,
  LIVE_HOOKS,
  defaultGraph,
  defaultPipelineConfig,
  isManualHook,
  normalizePipelineConfig
} from './pipelineTypes'

describe('pipelineTypes manual hook', () => {
  it('钩子常量：6 个总钩子，5 个生命周期钩子，3 个 live 钩子', () => {
    expect(HOOK_POINTS).toEqual([
      'preSend',
      'postSend',
      'postReceive',
      'preDisplay',
      'postDisplay',
      'manual'
    ])
    expect(LIFECYCLE_HOOKS).toEqual([
      'preSend',
      'postSend',
      'postReceive',
      'preDisplay',
      'postDisplay'
    ])
    expect(LIVE_HOOKS).toEqual(['preSend', 'postReceive', 'preDisplay'])
    expect(isManualHook('manual')).toBe(true)
    expect(isManualHook('preSend')).toBe(false)
  })

  it('normalize 保留多张启用 manual 图，其余钩子仍去重', () => {
    const config = defaultPipelineConfig()
    const manualA = { ...defaultGraph('manual'), name: '手动 A', enabled: true }
    const manualB = { ...defaultGraph('manual'), name: '手动 B', enabled: true }
    const preSendA = { ...defaultGraph('preSend'), name: '自动 A', enabled: true }
    const preSendB = { ...defaultGraph('preSend'), name: '自动 B', enabled: true }
    config.graphs = [manualA, manualB, preSendA, preSendB]

    const normalized = normalizePipelineConfig(config)

    const manual = normalized.graphs.filter((graph) => graph.hook === 'manual')
    expect(manual).toHaveLength(2)
    expect(manual.every((graph) => graph.enabled)).toBe(true)
    const auto = normalized.graphs.filter((graph) => graph.hook === 'preSend')
    expect(auto[0].enabled).toBe(true)
    expect(auto[1].enabled).toBe(false)
  })

  it('normalize 缺省激活模式为 multi，互斥模式下只保留第一张启用手动图', () => {
    const config = defaultPipelineConfig()
    expect(config.manualActivation).toBe('multi')

    config.manualActivation = 'exclusive'
    config.graphs = [
      { ...defaultGraph('manual'), name: '手动 A', enabled: true },
      { ...defaultGraph('manual'), name: '手动 B', enabled: true }
    ]
    const normalized = normalizePipelineConfig(config)
    expect(normalized.manualActivation).toBe('exclusive')
    expect(normalized.graphs[0].enabled).toBe(true)
    expect(normalized.graphs[1].enabled).toBe(false)

    // 未带 manualActivation 的旧配置：回退 multi 且 manual 图不去重
    const legacy = normalizePipelineConfig({
      version: 2,
      enabled: false,
      graphs: [
        { ...defaultGraph('manual'), name: '手动 A', enabled: true },
        { ...defaultGraph('manual'), name: '手动 B', enabled: true }
      ],
      scripts: []
    })
    expect(legacy.manualActivation).toBe('multi')
    expect(legacy.graphs.every((graph) => graph.enabled)).toBe(true)
  })
})

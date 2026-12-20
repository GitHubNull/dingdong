// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { pipelineUi } from '@/stores/pipelineUi'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

const STORAGE_KEY = 'dingdong.pipeline-ui.v1'

describe('pipelineUi', () => {
  beforeEach(() => {
    localStorage.clear()
    pipelineUi.resetForTests()
  })

  it('默认两侧展开、显示导航器、图区与各钩子展开、缩放 1', () => {
    expect(pipelineUi.prefs).toEqual({
      leftCollapsed: false,
      rightCollapsed: false,
      showMinimap: true,
      graphsCollapsed: false,
      collapsedHooks: {}
    })
    expect(pipelineUi.zoom.value).toBe(1)
  })

  it('切换偏好立即写入 localStorage', () => {
    pipelineUi.toggleLeft()
    pipelineUi.toggleRight()
    pipelineUi.toggleMinimap()
    expect(pipelineUi.prefs).toEqual({
      leftCollapsed: true,
      rightCollapsed: true,
      showMinimap: false,
      graphsCollapsed: false,
      collapsedHooks: {}
    })
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')).toEqual({
      leftCollapsed: true,
      rightCollapsed: true,
      showMinimap: false,
      graphsCollapsed: false,
      collapsedHooks: {}
    })
    pipelineUi.toggleLeft()
    expect(pipelineUi.prefs.leftCollapsed).toBe(false)
  })

  it('图区整区收起与单钩子收起互相独立并持久化', () => {
    pipelineUi.toggleGraphs()
    pipelineUi.toggleHook('preSend')
    pipelineUi.toggleHook('preDisplay')
    expect(pipelineUi.prefs.graphsCollapsed).toBe(true)
    expect(pipelineUi.prefs.collapsedHooks).toEqual({ preSend: true, preDisplay: true })
    pipelineUi.toggleHook('preSend')
    expect(pipelineUi.prefs.collapsedHooks).toEqual({ preSend: false, preDisplay: true })
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}')).toMatchObject({
      graphsCollapsed: true,
      collapsedHooks: { preSend: false, preDisplay: true }
    })
  })

  it('setAllHooksCollapsed 一键收起/展开全部分组', () => {
    pipelineUi.toggleHook('preSend')
    pipelineUi.setAllHooksCollapsed(true)
    expect(pipelineUi.prefs.collapsedHooks).toEqual({
      preSend: true,
      postSend: true,
      postReceive: true,
      preDisplay: true,
      postDisplay: true,
      manual: true
    })
    pipelineUi.setAllHooksCollapsed(false)
    expect(pipelineUi.prefs.collapsedHooks).toEqual({})
  })

  it('setZoom 只接受正数', () => {
    pipelineUi.setZoom(1.5)
    expect(pipelineUi.zoom.value).toBe(1.5)
    pipelineUi.setZoom(Number.NaN)
    expect(pipelineUi.zoom.value).toBe(1)
    pipelineUi.setZoom(0)
    expect(pipelineUi.zoom.value).toBe(1)
    pipelineUi.setZoom(-2)
    expect(pipelineUi.zoom.value).toBe(1)
  })

  it('读取持久化偏好并过滤非法值', async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        leftCollapsed: 'yes',
        rightCollapsed: true,
        showMinimap: 0,
        graphsCollapsed: 1,
        collapsedHooks: { preSend: true, unknownHook: true, preDisplay: 'yes' }
      })
    )
    vi.resetModules()
    const mod = await import('@/stores/pipelineUi')
    expect(mod.pipelineUi.prefs).toEqual({
      leftCollapsed: false,
      rightCollapsed: true,
      showMinimap: true,
      graphsCollapsed: false,
      collapsedHooks: { preSend: true }
    })
  })

  it('损坏的 JSON 回退默认值', async () => {
    localStorage.setItem(STORAGE_KEY, '{not-json')
    vi.resetModules()
    const mod = await import('@/stores/pipelineUi')
    expect(mod.pipelineUi.prefs).toEqual({
      leftCollapsed: false,
      rightCollapsed: false,
      showMinimap: true,
      graphsCollapsed: false,
      collapsedHooks: {}
    })
  })
})

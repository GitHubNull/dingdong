// @vitest-environment happy-dom

import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

vi.mock('vue-i18n', () => {
  const t = (key: string, params?: Record<string, unknown>) =>
    params ? `${key}:${JSON.stringify(params)}` : key
  return {
    useI18n: () => ({ t, locale: { value: 'zh-CN' } }),
    createI18n: () => ({ global: { t, locale: { value: 'zh-CN' } }, install: () => {} })
  }
})

vi.mock('@/stores/session', () => ({
  sessionStore: {
    config: ref({ sessions: [] }),
    ensureLoaded: vi.fn()
  }
}))

const { catalogEffective, runManualSpy, toastErrorSpy } = vi.hoisted(() => ({
  catalogEffective: { value: null as unknown },
  runManualSpy: vi.fn(async () => ({ ok: true })),
  toastErrorSpy: vi.fn()
}))

vi.mock('@/components/pipeline/manual/useManualGraphCatalog', () => ({
  useManualGraphCatalog: () => ({
    effective: catalogEffective,
    dirty: { value: false },
    savingDraft: { value: false },
    loading: { value: false },
    error: { value: '' },
    load: vi.fn(),
    saveDraft: vi.fn(),
    sourceOf: () => 'user',
    projectShadowsDraft: () => false
  })
}))

vi.mock('@/stores/pipelineManual', () => ({
  pipelineManual: {
    runManual: runManualSpy
  }
}))

vi.mock('@/composables/useToast', () => ({
  toast: { success: vi.fn(), error: toastErrorSpy, info: vi.fn(), warning: vi.fn() }
}))

import RequestContextMenu from './RequestContextMenu.vue'
import type { PipelineGraph, RequestItem } from '@/services/api'

const stubs = {
  PluginSendMenu: true,
  SessionSendMenu: true,
  ContextColorSubmenu: true,
  SendToComparerSubmenu: true,
  DdIcon: { template: '<span class="dd-icon-stub" />' }
}

const request = {
  id: 12,
  method: 'POST',
  url: 'http://a.test/api',
  statusCode: 200,
  headers: {}
} as RequestItem

function manualGraph(id: string, name: string, direction: PipelineGraph['direction'] = 'request') {
  return {
    id,
    name,
    hook: 'manual',
    direction,
    enabled: true,
    nodes: [],
    edges: []
  } as PipelineGraph
}

function mountMenu(props: Record<string, unknown> = {}) {
  return mount(RequestContextMenu, {
    props: {
      show: true,
      x: 10,
      y: 10,
      request,
      ...props
    },
    global: { stubs }
  })
}

function findItem(wrapper: ReturnType<typeof mountMenu>, text: string) {
  return wrapper.findAll('div').find((node) => node.text() === text)
}

describe('RequestContextMenu 手动流水线入口', () => {
  beforeEach(() => {
    catalogEffective.value = null
    runManualSpy.mockClear()
    toastErrorSpy.mockClear()
  })

  it('无启用手动图：显示「使用流水线处理…」并携带当前请求发事件后关闭菜单', async () => {
    const wrapper = mountMenu()
    const item = findItem(wrapper, 'request.contextMenu.manualPipeline')
    expect(item).toBeTruthy()
    await item!.trigger('click')
    expect(wrapper.emitted('manual-pipeline')?.[0]).toEqual([request])
    expect(wrapper.emitted('close')).toHaveLength(1)
    expect(runManualSpy).not.toHaveBeenCalled()
  })

  it('多张启用手动图：仍弹图选择框（不直跑）', async () => {
    catalogEffective.value = {
      graphs: [manualGraph('g-a', '解密 A'), manualGraph('g-b', '解密 B')],
      scripts: []
    }
    const wrapper = mountMenu()
    const item = findItem(wrapper, 'request.contextMenu.manualPipeline')
    expect(item).toBeTruthy()
    await item!.trigger('click')
    expect(wrapper.emitted('manual-pipeline')?.[0]).toEqual([request])
    expect(runManualSpy).not.toHaveBeenCalled()
  })

  it('恰好一张匹配请求侧启用手动图：条目变为直跑标签并直接执行', async () => {
    catalogEffective.value = {
      graphs: [manualGraph('g-dec', 'AES 解密')],
      scripts: []
    }
    const wrapper = mountMenu()
    const item = findItem(
      wrapper,
      'pipeline.manual.contextMenu.directRequest:{"name":"AES 解密"}'
    )
    expect(item).toBeTruthy()
    expect(findItem(wrapper, 'request.contextMenu.manualPipeline')).toBeFalsy()
    await item!.trigger('click')
    expect(wrapper.emitted('manual-pipeline-run')?.[0]).toEqual([request])
    expect(runManualSpy).toHaveBeenCalledWith(
      { requestId: 12, side: 'request', graphId: 'g-dec' },
      { graphId: 'g-dec', graphName: 'AES 解密' }
    )
    expect(wrapper.emitted('manual-pipeline')).toBeUndefined()
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('响应侧直跑标签与方向过滤：方向不匹配时不直跑', async () => {
    catalogEffective.value = {
      graphs: [manualGraph('g-dec', 'AES 解密', 'both'), manualGraph('g-x', '仅请求', 'request')],
      scripts: []
    }
    const wrapper = mountMenu({ manualSide: 'response' })
    const item = findItem(
      wrapper,
      'pipeline.manual.contextMenu.directResponse:{"name":"AES 解密"}'
    )
    expect(item).toBeTruthy()
    await item!.trigger('click')
    expect(runManualSpy).toHaveBeenCalledWith(
      { requestId: 12, side: 'response', graphId: 'g-dec' },
      { graphId: 'g-dec', graphName: 'AES 解密' }
    )
  })

  it('直跑失败弹出错误提示且不发 manual-pipeline', async () => {
    catalogEffective.value = {
      graphs: [manualGraph('g-dec', 'AES 解密')],
      scripts: []
    }
    runManualSpy.mockResolvedValueOnce({ ok: false, error: '节点失败' } as never)
    const wrapper = mountMenu()
    const item = findItem(
      wrapper,
      'pipeline.manual.contextMenu.directRequest:{"name":"AES 解密"}'
    )
    await item!.trigger('click')
    await vi.waitFor(() => expect(toastErrorSpy).toHaveBeenCalled())
    expect(wrapper.emitted('manual-pipeline')).toBeUndefined()
  })

  it('viewer 精简模式：隐藏 Mock/并发/权限/备注/删除等项，保留重放/攻击/手动流水线/复制', () => {
    const wrapper = mountMenu({ variant: 'viewer' })
    const text = wrapper.text()
    expect(text).toContain('request.batch.sendToRepeater')
    expect(text).toContain('request.contextMenu.sendToIntruder')
    expect(text).toContain('request.contextMenu.manualPipeline')
    expect(text).toContain('request.contextMenu.copyAs')
    expect(text).not.toContain('request.contextMenu.sendToMock')
    expect(text).not.toContain('request.contextMenu.sendToHammer')
    expect(text).not.toContain('request.contextMenu.sendToAuthz')
    expect(text).not.toContain('request.contextMenu.addNote')
    expect(text).not.toContain('request.batch.deleteAction')
    expect(text).not.toContain('comparer.send.sendToComparer')
  })

  it('完整模式（默认）：所有通用项照常渲染', () => {
    const wrapper = mountMenu()
    const text = wrapper.text()
    expect(text).toContain('request.contextMenu.sendToMock')
    expect(text).toContain('request.contextMenu.addNote')
    expect(text).toContain('request.batch.deleteAction')
  })

  it('多选批量操作区不新增批量手动流水线项', () => {
    const wrapper = mountMenu({ isMultiSelection: true, selectedCount: 2 })
    const batchTitle = wrapper.text()
    expect(batchTitle).toContain('request.contextMenu.batchTitle')
    // 右侧菜单只渲染一次「使用流水线处理…」（单选通用项），不存在批量项
    const matches = wrapper
      .findAll('div')
      .filter((node) => node.text() === 'request.contextMenu.manualPipeline')
    expect(matches).toHaveLength(1)
  })
})

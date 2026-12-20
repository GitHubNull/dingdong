// @vitest-environment happy-dom

import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

vi.mock('vue-i18n', () => {
  const t = (key: string, params?: Record<string, unknown>) =>
    params ? `${key}:${JSON.stringify(params)}` : key
  return {
    useI18n: () => ({ t, locale: { value: 'zh-CN' } }),
    createI18n: () => ({
      global: { t, locale: { value: 'zh-CN' } },
      install: () => {}
    })
  }
})

import HttpMessageSection from './HttpMessageSection.vue'
import type { PipelineManualRunResult, RequestItem } from '@/services/api'
import type { ManualResultEntry } from '@/stores/pipelineManual'
import { bytesToBase64 } from '@/utils/encoding'

const stubs = {
  teleport: true,
  HttpRawView: {
    props: ['content', 'editable'],
    template: '<div class="raw-stub" :data-editable="String(editable)">{{ content }}</div>'
  },
  HttpPrettyView: {
    props: ['rawContent', 'editable'],
    template: '<div class="pretty-stub" :data-editable="String(editable)">{{ rawContent }}</div>'
  },
  HttpHexView: {
    props: ['content', 'bytes', 'editable'],
    template: '<div class="hex-stub" :data-editable="String(editable)" />'
  },
  HttpRenderView: {
    props: ['content'],
    template: '<div class="render-stub">{{ content }}</div>'
  },
  HttpMessageFindBar: {
    props: ['modelValue'],
    emits: ['update:modelValue'],
    template: '<div class="find-stub" />'
  },
  HttpMessageSectionHeader: {
    props: [
      'message',
      'type',
      'statusText',
      'requestLineTarget',
      'showSendToRepeater',
      'showSendToIntruder',
      'showSessionApply',
      'textTogglesDisabled',
      'lineNumbersDisabled',
      'shotDisabled',
      'showEol',
      'softWrap',
      'showLineNumbers'
    ],
    emits: ['action', 'update:showEol', 'update:softWrap', 'update:showLineNumbers'],
    template:
      '<div class="header-stub" :data-repeater="String(showSendToRepeater)" :data-intruder="String(showSendToIntruder)" :data-session="String(showSessionApply)" />'
  }
}

function makeMessage(overrides: Partial<RequestItem> = {}): RequestItem {
  return {
    id: 12,
    dataSequence: 1,
    method: 'POST',
    host: 'old.test',
    targetPort: 80,
    url: 'http://old.test/old',
    path: '/old',
    statusCode: 200,
    dateTime: new Date('2026-12-20T00:00:00Z'),
    responseLength: 0,
    contentType: 'text/plain',
    hasParams: false,
    hasBodyParams: false,
    hasResponse: true,
    isModified: false,
    isTLS: false,
    timestamp: new Date('2026-12-20T00:00:00Z'),
    duration: 0,
    headers: { 'Content-Type': 'text/plain' },
    requestBody: 'cipher',
    requestBodyBase64: bytesToBase64(new TextEncoder().encode('cipher')),
    responseHeaders: { 'Content-Type': 'text/plain' },
    responseBody: 'cipher-resp',
    responseBodyBase64: bytesToBase64(new TextEncoder().encode('cipher-resp')),
    ...overrides
  }
}

function makeResult(
  side: 'request' | 'response',
  text: string,
  overrides: Partial<PipelineManualRunResult> = {}
): PipelineManualRunResult {
  return {
    requestId: 12,
    side,
    graphId: 'g-dec',
    graphName: '手动解密',
    ok: true,
    applied: true,
    error: null,
    direction: side,
    method: 'POST',
    url: 'https://new.test/api',
    statusCode: side === 'response' ? 200 : 0,
    headers: { 'X-Out': '1', 'Content-Type': 'text/plain' },
    bodyBase64: bytesToBase64(new TextEncoder().encode(text)),
    durationMs: 4,
    outcomes: [],
    ...overrides
  }
}

function makeEntry(
  side: 'request' | 'response',
  text = side === 'request' ? 'plain' : 'plain-resp',
  overrides: Partial<PipelineManualRunResult> = {}
): ManualResultEntry {
  return {
    requestId: '12',
    side,
    result: makeResult(side, text, overrides),
    graphId: 'g-dec',
    graphName: '手动解密',
    ranAt: 1
  }
}

function mountSection(overrides: Record<string, unknown> = {}) {
  return mount(HttpMessageSection, {
    props: {
      message: makeMessage(),
      type: 'request',
      displayMode: 'raw',
      fontSettings: { family: 'mono', size: 12, lineHeight: 1.4 },
      ...overrides
    },
    global: { stubs }
  })
}

const tabLabels = (wrapper: ReturnType<typeof mountSection>) =>
  wrapper.findAll('.display-tab').map((tab) => tab.text())

describe('HttpMessageSection 手动流水线页签', () => {
  it('默认不显示流水线页签；有成功结果时动态追加到最后', async () => {
    const wrapper = mountSection({ displayMode: 'raw' })
    expect(tabLabels(wrapper)).toEqual([
      'repeater.msgViewer.viewRaw',
      'repeater.msgViewer.viewPretty',
      'repeater.msgViewer.viewHex'
    ])
    expect(wrapper.find('.pipeline-result-banner').exists()).toBe(false)

    await wrapper.setProps({ manualResult: makeEntry('request') })
    expect(tabLabels(wrapper)).toEqual([
      'repeater.msgViewer.viewRaw',
      'repeater.msgViewer.viewPretty',
      'repeater.msgViewer.viewHex',
      'pipeline.manual.tabLabel'
    ])

    await wrapper.setProps({ manualResult: null })
    expect(tabLabels(wrapper)).toHaveLength(3)
  })

  it('响应侧页签顺序：渲染之后才是流水线', async () => {
    const wrapper = mountSection({
      type: 'response',
      message: makeMessage(),
      manualResult: makeEntry('response')
    })
    expect(tabLabels(wrapper)).toEqual([
      'repeater.msgViewer.viewRaw',
      'repeater.msgViewer.viewPretty',
      'repeater.msgViewer.viewHex',
      'repeater.msgViewer.viewRender',
      'pipeline.manual.tabLabel'
    ])
  })

  it('pipeline 模式使用合成报文并强制只读（即使 readonly=false），不走渲染视图', () => {
    const wrapper = mountSection({
      displayMode: 'pipeline',
      readonly: false,
      manualResult: makeEntry('request')
    })
    const raw = wrapper.find('.raw-stub')
    expect(raw.exists()).toBe(true)
    expect(raw.attributes('data-editable')).toBe('false')
    expect(raw.text()).toContain('plain')
    expect(raw.text()).toContain('X-Out: 1')
    expect(raw.text()).not.toContain('cipher')
    expect(wrapper.find('.render-stub').exists()).toBe(false)

    const banner = wrapper.find('.pipeline-result-banner')
    expect(banner.exists()).toBe(true)
    expect(banner.text()).toContain('手动解密')
    expect(banner.text()).toContain('pipeline.manual.banner.applied')
    expect(banner.text()).toContain('pipeline.manual.banner.sendToRepeater')
  })

  it('响应侧 pipeline 模式展示合成响应且无发送到重放按钮', () => {
    const wrapper = mountSection({
      type: 'response',
      displayMode: 'pipeline',
      manualResult: makeEntry('response')
    })
    const raw = wrapper.find('.raw-stub')
    expect(raw.text()).toContain('plain-resp')
    expect(raw.text()).toContain('HTTP/1.1 200')
    const banner = wrapper.find('.pipeline-result-banner')
    expect(banner.text()).not.toContain('pipeline.manual.banner.sendToRepeater')
    expect(banner.text()).toContain('pipeline.manual.banner.clear')
  })

  it('未改动结果（applied=false）横幅标注未改动', () => {
    const wrapper = mountSection({
      displayMode: 'pipeline',
      manualResult: makeEntry('request', 'plain', { applied: false })
    })
    expect(wrapper.find('.pipeline-result-banner').text()).toContain(
      'pipeline.manual.banner.notApplied'
    )
  })

  it('pipeline 模式隐藏通用发送工具（即使父级开启），绑定条目隐藏攻击入口', async () => {
    const wrapper = mountSection({
      displayMode: 'raw',
      showSendToRepeater: true,
      showSendToIntruder: true,
      showSessionApply: true
    })
    expect(wrapper.find('.header-stub').attributes()).toMatchObject({
      'data-repeater': 'true',
      'data-intruder': 'true',
      'data-session': 'true'
    })

    await wrapper.setProps({ message: makeMessage({ manualPipeline: { encryptGraphId: 'g-enc' } }) })
    expect(wrapper.find('.header-stub').attributes()).toMatchObject({
      'data-repeater': 'true',
      'data-intruder': 'false',
      'data-session': 'true'
    })

    await wrapper.setProps({ displayMode: 'pipeline', manualResult: makeEntry('request') })
    expect(wrapper.find('.header-stub').attributes()).toMatchObject({
      'data-repeater': 'false',
      'data-intruder': 'false',
      'data-session': 'false'
    })
  })

  it('结果消失时自动回退 raw 并展示源报文', async () => {
    const wrapper = mountSection({
      displayMode: 'pipeline',
      manualResult: makeEntry('request')
    })
    expect(wrapper.find('.raw-stub').text()).toContain('plain')

    await wrapper.setProps({ manualResult: null })
    expect(wrapper.emitted('update:displayMode')).toContainEqual(['raw'])
    const raw = wrapper.find('.raw-stub')
    expect(raw.text()).toContain('cipher')
    expect(raw.text()).not.toContain('X-Out: 1')
  })

  it('正文右键：开启手动入口时弹菜单项并发出 manual-run；pipeline 模式与关闭时不弹', async () => {
    const wrapper = mountSection({ allowManualPipeline: true })
    await wrapper.find('.message-body').trigger('contextmenu')
    expect(wrapper.find('.manual-body-menu').exists()).toBe(true)
    expect(wrapper.find('.manual-body-menu__item').text()).toContain(
      'pipeline.manual.contextMenu.request'
    )
    await wrapper.find('.manual-body-menu__item').trigger('click')
    expect(wrapper.emitted('manual-run')).toHaveLength(1)
    expect(wrapper.find('.manual-body-menu').exists()).toBe(false)

    const disabled = mountSection({ allowManualPipeline: false })
    await disabled.find('.message-body').trigger('contextmenu')
    expect(disabled.find('.manual-body-menu').exists()).toBe(false)

    const pipeline = mountSection({
      allowManualPipeline: true,
      displayMode: 'pipeline',
      manualResult: makeEntry('request')
    })
    await pipeline.find('.message-body').trigger('contextmenu')
    expect(pipeline.find('.manual-body-menu').exists()).toBe(false)

    const session = mountSection({
      allowManualPipeline: true,
      showSessionApply: true
    })
    await session.find('.message-body').trigger('contextmenu')
    expect(session.emitted('session-menu')).toHaveLength(1)
    expect(session.find('.manual-body-menu').exists()).toBe(false)
  })

  it('横幅清除按钮调用 store 清除结果', async () => {
    const wrapper = mountSection({
      displayMode: 'pipeline',
      manualResult: makeEntry('request')
    })
    const { pipelineManual } = await import('@/stores/pipelineManual')
    const spy = vi.spyOn(pipelineManual, 'clearResult').mockImplementation(() => {})
    const clearButton = wrapper
      .findAll('.pipeline-result-banner__actions button')
      .find((button) => button.text().includes('pipeline.manual.banner.clear'))
    expect(clearButton).toBeTruthy()
    await clearButton!.trigger('click')
    expect(spy).toHaveBeenCalledWith('12', 'request')
    spy.mockRestore()
  })
})

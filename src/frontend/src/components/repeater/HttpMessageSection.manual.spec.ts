// @vitest-environment happy-dom

import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'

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
  GHttpMessagePanel: {
    name: 'GHttpMessagePanel',
    props: [
      'kind', 'message', 'meta', 'view', 'editable', 'extraViews', 'contextMenu',
      'fontSettings', 'emptyTitle', 'emptyHint', 'renderServices', 'wordWrap',
      'showWhitespace', 'showLineNumbers', 'maxUndoSteps'
    ],
    emits: ['view-change', 'update:message', 'context-menu'],
    template:
      '<div class="panel-stub" :data-kind="kind" :data-view="view" :data-editable="String(editable)" :data-context="contextMenu" :data-extra="(extraViews || []).map(v => v.id).join(\',\')" :data-content="message ? message.content : \'\'" :data-bytes="message && message.bytes ? message.bytes.length : 0"><slot name="toolbar" /><slot name="banner" /></div>'
  },
  GHttpMessageToolbar: {
    name: 'GHttpMessageToolbar',
    props: ['sendTargets', 'fontSettings'],
    emits: ['send-to', 'export', 'open-font-settings'],
    template:
      '<div class="toolbar-stub" :data-targets="(sendTargets || []).map(t => t.id).join(\',\')" :data-has-font="String(!!fontSettings)" />'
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

type W = ReturnType<typeof mountSection>
const panelOf = (w: W) => w.get('.panel-stub')
const targetsOf = (w: W) => w.get('.toolbar-stub').attributes('data-targets') ?? ''

describe('HttpMessageSection 手动流水线适配', () => {
  it('有成功结果时下发 pipeline 额外页签，结果消失后移除', async () => {
    const wrapper = mountSection({ displayMode: 'raw' })
    expect(panelOf(wrapper).attributes('data-extra')).toBe('')
    expect(wrapper.find('.pipeline-result-banner').exists()).toBe(false)

    await wrapper.setProps({ manualResult: makeEntry('request') })
    expect(panelOf(wrapper).attributes('data-extra')).toBe('pipeline')

    await wrapper.setProps({ manualResult: null })
    expect(panelOf(wrapper).attributes('data-extra')).toBe('')
  })

  it('pipeline 模式使用合成报文并强制只读，展示结果横幅', () => {
    const wrapper = mountSection({
      displayMode: 'pipeline',
      readonly: false,
      manualResult: makeEntry('request')
    })
    expect(panelOf(wrapper).attributes('data-view')).toBe('pipeline')
    expect(panelOf(wrapper).attributes('data-editable')).toBe('false')
    expect(panelOf(wrapper).attributes('data-content')).toContain('plain')
    expect(panelOf(wrapper).attributes('data-content')).toContain('X-Out: 1')
    expect(panelOf(wrapper).attributes('data-content')).not.toContain('cipher')

    const banner = wrapper.find('.pipeline-result-banner')
    expect(banner.exists()).toBe(true)
    expect(banner.text()).toContain('手动解密')
    expect(banner.text()).toContain('pipeline.manual.banner.applied')
    expect(banner.text()).toContain('pipeline.manual.banner.sendToRepeater')
  })

  it('响应侧 pipeline 展示合成响应且无发送到重放按钮', () => {
    const wrapper = mountSection({
      type: 'response',
      displayMode: 'pipeline',
      manualResult: makeEntry('response')
    })
    expect(panelOf(wrapper).attributes('data-content')).toContain('plain-resp')
    expect(panelOf(wrapper).attributes('data-content')).toContain('HTTP/1.1 200')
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

  it('发送目标按侧与状态过滤：pipeline 抑制通用发送，绑定条目抑制攻击入口', async () => {
    const wrapper = mountSection({
      displayMode: 'raw',
      showSendToRepeater: true,
      showSendToIntruder: true,
      showSessionApply: true
    })
    expect(targetsOf(wrapper)).toBe('repeater,intruder,session,decoder,comparer-left,comparer-right')

    await wrapper.setProps({ message: makeMessage({ manualPipeline: { encryptGraphId: 'g-enc' } }) })
    expect(targetsOf(wrapper)).toBe('repeater,session,decoder,comparer-left,comparer-right')

    await wrapper.setProps({ displayMode: 'pipeline', manualResult: makeEntry('request') })
    expect(targetsOf(wrapper)).toBe('decoder,comparer-left,comparer-right')
  })

  it('结果消失时自动回退 raw 并展示源报文', async () => {
    const wrapper = mountSection({
      displayMode: 'pipeline',
      manualResult: makeEntry('request')
    })
    expect(panelOf(wrapper).attributes('data-content')).toContain('plain')

    await wrapper.setProps({ manualResult: null })
    await nextTick()
    expect(wrapper.emitted('update:displayMode')).toContainEqual(['raw'])
    await wrapper.setProps({ displayMode: 'raw' })
    expect(panelOf(wrapper).attributes('data-content')).toContain('cipher')
    expect(panelOf(wrapper).attributes('data-content')).not.toContain('X-Out: 1')
  })

  it('正文右键：手动入口发 context-menu，会话入口发 session-menu，关闭时均不发', async () => {
    const panel = (w: W) => w.findComponent({ name: 'GHttpMessagePanel' })

    const wrapper = mountSection({ allowManualPipeline: true })
    expect(panelOf(wrapper).attributes('data-context')).toBe('custom')
    panel(wrapper).vm.$emit('context-menu', { x: 120, y: 88, kind: 'request' })
    await nextTick()
    expect(wrapper.emitted('context-menu')).toEqual([[{ x: 120, y: 88 }]])
    expect(wrapper.emitted('session-menu')).toBeUndefined()

    const disabled = mountSection({ allowManualPipeline: false })
    expect(panelOf(disabled).attributes('data-context')).toBe('library')
    panel(disabled).vm.$emit('context-menu', { x: 1, y: 2, kind: 'request' })
    await nextTick()
    expect(disabled.emitted('context-menu')).toBeUndefined()

    const pipeline = mountSection({
      allowManualPipeline: true,
      displayMode: 'pipeline',
      manualResult: makeEntry('request')
    })
    panel(pipeline).vm.$emit('context-menu', { x: 1, y: 2, kind: 'request' })
    await nextTick()
    expect(pipeline.emitted('context-menu')).toBeUndefined()

    const session = mountSection({ allowManualPipeline: true, showSessionApply: true })
    panel(session).vm.$emit('context-menu', { x: 9, y: 8, kind: 'request' })
    await nextTick()
    expect(session.emitted('session-menu')).toEqual([[{ x: 9, y: 8 }]])
    expect(session.emitted('context-menu')).toBeUndefined()
  })

  it('编辑回写与阻断：文本转字节 emit update-bytes，编码体禁止编辑并提示', async () => {
    const wrapper = mountSection()
    wrapper.findComponent({ name: 'GHttpMessagePanel' }).vm.$emit('update:message', {
      content: 'POST /new HTTP/1.1\r\nHost: a.test\r\n\r\nbody'
    }, 'request')
    await nextTick()
    const emitted = wrapper.emitted('update-bytes')?.[0] as [Uint8Array, { textEncoded?: boolean }]
    expect(new TextDecoder().decode(emitted[0])).toContain('POST /new HTTP/1.1')
    expect(emitted[1]).toMatchObject({ textEncoded: true })

    const encoded = mountSection({
      message: makeMessage({ headers: { 'Content-Type': 'text/plain', 'Content-Encoding': 'gzip' } })
    })
    expect(panelOf(encoded).attributes('data-editable')).toBe('false')
    expect(encoded.find('.edit-notice').text()).toContain('repeater.msgSection.editBlockedEncoded')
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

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

const ViewerStub = {
  name: 'GHttpMessageViewer',
  props: [
    'request', 'response', 'requestMeta', 'responseMeta', 'layout',
    'requestView', 'responseView', 'activeTab',
    'editableRequest', 'editableResponse', 'extraViewsByKind',
    'fontSettings', 'sendTargetsByKind', 'contextMenu',
    'emptyRequest', 'emptyResponse', 'renderServices',
    'keepAlive', 'exportDownload', 'maxUndoSteps'
  ],
  emits: [
    'update:requestView', 'update:responseView', 'update:activeTab',
    'update:request', 'update:response', 'send-to', 'export',
    'context-menu', 'open-font-settings'
  ],
  computed: {
    targetsReq(): string {
      const byKind = (this as any).sendTargetsByKind
      return byKind && byKind.request ? byKind.request.map((t: any) => t.id).join(',') : ''
    },
    targetsResp(): string {
      const byKind = (this as any).sendTargetsByKind
      return byKind && byKind.response ? byKind.response.map((t: any) => t.id).join(',') : ''
    },
    requestContent(): string {
      const req = (this as any).request
      return req ? String(req.content) : ''
    },
    reqBytes(): number {
      const req = (this as any).request
      return req && req.bytes ? req.bytes.length : 0
    },
    badges(): string {
      const meta = (this as any).requestMeta
      return meta && meta.badges ? meta.badges.join(',') : ''
    },
    status(): string {
      const meta = (this as any).responseMeta
      return meta ? String(meta.status ?? '') : ''
    }
  },
  template:
    '<div class="viewer-stub" :data-req="requestContent" :data-req-bytes="reqBytes" :data-targets-req="targetsReq" :data-targets-resp="targetsResp" :data-context="contextMenu" :data-editable-req="String(editableRequest)" :data-editable-resp="String(editableResponse)" :data-badges="badges" :data-status="status" :data-keep-alive="String(keepAlive)" />'
}

const stubs = { teleport: true, GHttpMessageViewer: ViewerStub }

import HttpMessageViewer from './HttpMessageViewer.vue'
import type { RequestItem } from '@/services/api'

function makeRequest(id: number | string = 12, overrides: Partial<RequestItem> = {}): RequestItem {
  return {
    id,
    dataSequence: 1,
    method: 'POST',
    host: 'a.test',
    targetPort: 80,
    url: 'http://a.test/api',
    path: '/api',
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
    responseHeaders: { 'Content-Type': 'text/plain' },
    responseBody: 'cipher-resp',
    ...overrides
  }
}

type W = ReturnType<typeof mount>

function mountViewer(props: Record<string, unknown> = {}) {
  return mount(HttpMessageViewer, {
    global: { stubs },
    props: {
      request: makeRequest(),
      response: makeRequest(),
      viewMode: 'tabs',
      fontSettings: { family: 'mono', size: 12, lineHeight: 1.4 },
      allowManualPipeline: true,
      ...props
    }
  })
}

const viewer = (wrapper: W) => wrapper.get('.viewer-stub')
const viewerVm = (wrapper: W) => wrapper.findComponent({ name: 'GHttpMessageViewer' })

describe('HttpMessageViewer 适配层契约', () => {
  it('载荷/元信息/目标映射：原始字节、解码徽标、按侧发送目标与编辑回写', async () => {
    const request = makeRequest(12, {
      decodedBy: ['pluginA'],
      headers: { 'Content-Type': 'text/plain', 'X-Decoded': '1' }
    })
    const wrapper = mountViewer({
      request,
      showSendToRepeater: true,
      showSendToIntruder: true,
      showSessionApply: true
    })
    await nextTick()
    const v = viewer(wrapper)
    expect(v.attributes('data-req')).toContain('POST')
    expect(v.attributes('data-req')).toContain('cipher')
    expect(Number(v.attributes('data-req-bytes'))).toBeGreaterThan(0)
    expect(v.attributes('data-badges')).toContain('repeater.msgViewer.decoded')
    expect(v.attributes('data-status')).toBe('200')
    expect(v.attributes('data-targets-req')).toBe('repeater,intruder,session,decoder,comparer-left,comparer-right')
    expect(v.attributes('data-targets-resp')).toBe('decoder,comparer-left,comparer-right')
    expect(v.attributes('data-editable-req')).toBe('true')
    expect(v.attributes('data-editable-resp')).toBe('true')
    expect(v.attributes('data-keep-alive')).toBe('true')

    viewerVm(wrapper).vm.$emit('update:request', {
      content: 'GET /new HTTP/1.1\r\nHost: a.test\r\n\r\nbody'
    }, 'request')
    await nextTick()
    const textEdit = wrapper.emitted('update-request-bytes')?.[0] as [Uint8Array, { textEncoded?: boolean }]
    expect(new TextDecoder().decode(textEdit[0])).toContain('GET /new HTTP/1.1')
    expect(textEdit[1]).toMatchObject({ textEncoded: true })

    const hexBytes = new TextEncoder().encode('HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\n\r\nhex')
    viewerVm(wrapper).vm.$emit('update:response', { content: hexBytes }, 'response')
    await nextTick()
    const hexEdit = wrapper.emitted('update-response-bytes')?.[0] as [Uint8Array, { textEncoded?: boolean }]
    expect(new TextDecoder().decode(hexEdit[0])).toContain('hex')
    expect(hexEdit[1]).toMatchObject({ textEncoded: false })
  })

  it('右键事件：手动入口携带侧信息；会话入口优先发 session-menu', async () => {
    const manual = mountViewer()
    await nextTick()
    expect(viewer(manual).attributes('data-context')).toBe('custom')
    viewerVm(manual).vm.$emit('context-menu', { x: 30, y: 40, kind: 'request' })
    await nextTick()
    expect(manual.emitted('context-menu')).toEqual([[{ x: 30, y: 40, side: 'request' }]])

    const session = mountViewer({ allowManualPipeline: false, showSessionApply: true })
    await nextTick()
    viewerVm(session).vm.$emit('context-menu', { x: 7, y: 8, kind: 'request' })
    await nextTick()
    expect(session.emitted('session-menu')).toEqual([[{ x: 7, y: 8 }]])
    expect(session.emitted('send-to-repeater')).toBeUndefined()

    const closed = mountViewer({ allowManualPipeline: false })
    await nextTick()
    expect(viewer(closed).attributes('data-context')).toBe('library')
  })

  it('发送到重放与会话动作透传；导出 copy/download 映射为既有事件', async () => {
    const wrapper = mountViewer({ showSessionApply: true, showSendToRepeater: true })
    await nextTick()
    viewerVm(wrapper).vm.$emit('send-to', 'repeater', { kind: 'request', content: 'C' })
    await nextTick()
    expect(wrapper.emitted('send-to-repeater')?.[0]?.[0]).toMatchObject({ id: 12 })
    viewerVm(wrapper).vm.$emit('send-to', 'session', { kind: 'request', content: 'C' })
    await nextTick()
    expect(wrapper.emitted('apply-session')).toHaveLength(1)

    viewerVm(wrapper).vm.$emit('export', 'copy', { kind: 'response', content: 'RESP' })
    await nextTick()
    expect(wrapper.emitted('copy')).toEqual([[{ type: 'response', content: 'RESP' }]])
    viewerVm(wrapper).vm.$emit('export', 'download', { kind: 'request', content: 'REQ' })
    await nextTick()
    const dl = wrapper.emitted('download')?.[0]?.[0] as { type: string; content: string; filename: string }
    expect(dl.type).toBe('request')
    expect(dl.content).toBe('REQ')
    expect(dl.filename).toMatch(/^request-.*\.txt$/)
  })
})

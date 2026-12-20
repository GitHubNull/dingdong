// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'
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
    createI18n: () => ({ global: { t, locale: { value: 'zh-CN' } }, install: () => {} })
  }
})

const mocks = vi.hoisted(() => ({ replayRequestWithConfig: vi.fn() }))

vi.mock('@/services/api/ipcApiService', () => ({
  ipcApiService: { replayRequestWithConfig: mocks.replayRequestWithConfig }
}))

vi.mock('@/composables/useMessageTransfer', () => ({
  useMessageTransfer: () => ({ copyText: vi.fn(), downloadText: vi.fn(), downloadBytes: vi.fn() })
}))

vi.mock('./composables/useReplayStream', () => ({
  useReplayStream: () => ({ start: vi.fn(), cancel: vi.fn() })
}))

import RepeaterContentPanel from './RepeaterContentPanel.vue'
import type { RequestItem } from '@/services/api'
import { MANUAL_PIPELINE_BLOCKED_PREFIX } from '@/services/api/manualPipeline'
import { pipelineManual } from '@/stores/pipelineManual'

const stubs = {
  HttpMessageViewer: {
    name: 'HttpMessageViewer',
    props: [
      'request',
      'response',
      'viewMode',
      'fontSettings',
      'showSendToRepeater',
      'showSendToIntruder',
      'showSessionApply'
    ],
    template:
      '<div class="viewer-stub" :data-binding="request && request.manualPipeline ? request.manualPipeline.encryptGraphId : \'\'" :data-status="response ? response.statusCode : \'\'" :data-body="response ? (response.responseBody || \'\') : \'\'" :data-intruder="String(showSendToIntruder)" />'
  },
  RepeaterBindingBar: {
    props: ['binding'],
    emits: ['change', 'unbind'],
    template:
      '<div v-if="binding" class="binding-bar-stub"><button class="binding-change" @click="$emit(\'change\')" /><button class="binding-unbind" @click="$emit(\'unbind\')" /></div>'
  },
  RepeaterToolbar: { template: '<div class="toolbar-stub" />' },
  FontSettingsDialog: true,
  SessionPickerDialog: true,
  SessionContextMenu: true,
  SessionParseDialog: true,
  SessionUpdateDialog: true,
  GButton: {
    emits: ['click'],
    template: '<button class="g-btn-stub" @click="$emit(\'click\')"><slot /></button>'
  }
}

const binding = {
  encryptGraphId: 'g-enc',
  encryptGraphName: '手动加密',
  decryptGraphId: 'g-dec',
  decryptGraphName: '手动解密',
  sourceRequestId: 12
}

function makeRequest(withBinding = true): RequestItem {
  return {
    id: 'repeater-1',
    dataSequence: 1,
    method: 'POST',
    host: 'a.test',
    targetPort: 80,
    url: 'http://a.test/api',
    path: '/api',
    statusCode: 0,
    dateTime: new Date('2026-12-20T00:00:00Z'),
    responseLength: 0,
    contentType: 'text/plain',
    hasParams: false,
    hasBodyParams: false,
    hasResponse: false,
    isModified: false,
    isTLS: false,
    timestamp: new Date('2026-12-20T00:00:00Z'),
    duration: 0,
    headers: { 'Content-Type': 'text/plain' },
    requestBody: 'plain-secret',
    requestBodyBase64: 'cGxhaW4tc2VjcmV0',
    ...(withBinding ? { manualPipeline: binding } : {})
  }
}

function mountPanel(request: RequestItem | null = makeRequest()) {
  return mount(RepeaterContentPanel, {
    props: { selectedRequest: request, selectedResponse: null, selectionVersion: 0 },
    global: { stubs }
  })
}

describe('RepeaterContentPanel 绑定重放', () => {
  beforeEach(() => {
    pipelineManual.resetForTests()
    mocks.replayRequestWithConfig.mockReset()
  })

  it('绑定条目显示绑定条并隐藏攻击入口；无绑定条目不显示绑定条', async () => {
    const bound = mountPanel()
    expect(bound.find('.binding-bar-stub').exists()).toBe(true)
    expect(bound.find('.viewer-stub').attributes('data-binding')).toBe('g-enc')
    expect(bound.find('.viewer-stub').attributes('data-intruder')).toBe('false')

    const plain = mountPanel(makeRequest(false))
    expect(plain.find('.binding-bar-stub').exists()).toBe(false)
    expect(plain.find('.viewer-stub').attributes('data-intruder')).toBe('true')
  })

  it('更换加密图打开选择弹窗，选中后写回新绑定并保留解密元数据', async () => {
    const wrapper = mountPanel()
    await wrapper.find('.binding-change').trigger('click')
    expect(pipelineManual.bindingDialog.open).toBe(true)
    expect(pipelineManual.bindingDialog.mode).toBe('change')
    expect(pipelineManual.bindingDialog.currentEncryptGraphId).toBe('g-enc')

    pipelineManual.bindingDialog.onPick?.({
      id: 'g-new',
      name: '新加密图'
    } as any)
    await nextTick()
    const emitted = wrapper.emitted('update-request')
    expect(emitted).toHaveLength(1)
    const updated = emitted![0][0] as RequestItem
    expect(updated.manualPipeline).toEqual({
      ...binding,
      encryptGraphId: 'g-new',
      encryptGraphName: '新加密图'
    })
  })

  it('解除绑定显式携带 manualPipeline 自有属性（值为 undefined）供上游识别', async () => {
    const wrapper = mountPanel()
    await wrapper.find('.binding-unbind').trigger('click')
    const updated = wrapper.emitted('update-request')![0][0] as RequestItem
    expect(Object.prototype.hasOwnProperty.call(updated, 'manualPipeline')).toBe(true)
    expect(updated.manualPipeline).toBeUndefined()
  })

  it('更换加密图或解除绑定后清除本地阻止提示', async () => {
    const wrapper = mountPanel()
    mocks.replayRequestWithConfig.mockRejectedValueOnce(
      new Error(`${MANUAL_PIPELINE_BLOCKED_PREFIX}绑定加密图「g-enc」未修改报文（no-op），已阻止发送`)
    )
    await (wrapper.vm as unknown as { replay: () => Promise<void> }).replay()
    await nextTick()
    expect(wrapper.find('.repeater-blocked-notice').exists()).toBe(true)

    await wrapper.find('.binding-change').trigger('click')
    pipelineManual.bindingDialog.onPick?.({
      id: 'g-new',
      name: '新加密图'
    } as any)
    await nextTick()
    expect(wrapper.find('.repeater-blocked-notice').exists()).toBe(false)

    mocks.replayRequestWithConfig.mockRejectedValueOnce(
      new Error(`${MANUAL_PIPELINE_BLOCKED_PREFIX}绑定加密图「g-new」已停用`)
    )
    await (wrapper.vm as unknown as { replay: () => Promise<void> }).replay()
    await nextTick()
    expect(wrapper.find('.repeater-blocked-notice').exists()).toBe(true)

    await wrapper.find('.binding-unbind').trigger('click')
    await nextTick()
    expect(wrapper.find('.repeater-blocked-notice').exists()).toBe(false)
  })

  it('本地阻止错误：显示明确“未发出网络请求”提示，不伪造服务端响应、不 emit replay-completed', async () => {
    const wrapper = mountPanel()
    mocks.replayRequestWithConfig.mockRejectedValueOnce(
      new Error(`${MANUAL_PIPELINE_BLOCKED_PREFIX}绑定加密图「手动加密」已停用`)
    )
    await (wrapper.vm as unknown as { replay: () => Promise<void> }).replay()
    await nextTick()

    const notice = wrapper.find('.repeater-blocked-notice')
    expect(notice.exists()).toBe(true)
    expect(notice.text()).toContain('repeater.blocked.title')
    expect(notice.text()).toContain('绑定加密图「手动加密」已停用')
    expect(wrapper.find('.viewer-stub').attributes('data-status')).toBe('')
    expect(wrapper.emitted('replay-completed')).toBeUndefined()
  })

  it('字符串形态的阻止错误同样识别；无前缀网络失败按普通发送失败展示', async () => {
    const wrapper = mountPanel()
    mocks.replayRequestWithConfig.mockRejectedValueOnce(
      `${MANUAL_PIPELINE_BLOCKED_PREFIX}绑定加密图「g-enc」未修改报文（no-op），已阻止发送`
    )
    await (wrapper.vm as unknown as { replay: () => Promise<void> }).replay()
    await nextTick()
    expect(wrapper.find('.repeater-blocked-notice').text()).toContain(
      '未修改报文（no-op），已阻止发送'
    )
    expect(wrapper.emitted('replay-completed')).toBeUndefined()

    mocks.replayRequestWithConfig.mockRejectedValueOnce(new Error('network unreachable'))
    await (wrapper.vm as unknown as { replay: () => Promise<void> }).replay()
    await nextTick()
    expect(wrapper.find('.repeater-blocked-notice').exists()).toBe(false)
    const viewer = wrapper.find('.viewer-stub')
    expect(viewer.attributes('data-status')).toBe('0')
    expect(viewer.attributes('data-body')).toContain('repeater.sendErr')
    expect(wrapper.emitted('replay-completed')).toBeUndefined()
  })

  it('成功发送（密文）后清空阻止提示并正常 emit replay-completed', async () => {
    const wrapper = mountPanel()
    mocks.replayRequestWithConfig.mockRejectedValueOnce(
      new Error(`${MANUAL_PIPELINE_BLOCKED_PREFIX}已停用`)
    )
    await (wrapper.vm as unknown as { replay: () => Promise<void> }).replay()
    await nextTick()
    expect(wrapper.find('.repeater-blocked-notice').exists()).toBe(true)

    mocks.replayRequestWithConfig.mockResolvedValueOnce({
      success: true,
      response: { statusCode: 200, headers: { 'content-type': 'text/plain' }, body: 'b2s=' },
      record: { id: 1, original_request_id: 12 },
      responseTime: 4
    })
    await (wrapper.vm as unknown as { replay: () => Promise<void> }).replay()
    await nextTick()
    expect(wrapper.find('.repeater-blocked-notice').exists()).toBe(false)
    expect(wrapper.find('.viewer-stub').attributes('data-status')).toBe('200')
    expect(wrapper.emitted('replay-completed')).toHaveLength(1)
  })
})

// @vitest-environment happy-dom

import { describe, expect, it, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'

// 兼容旧版 Vitest 在 Node 24 + happy-dom 下对 Vue CJS 命名导出的加载。
vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

const modifyMock = vi.fn().mockResolvedValue({ success: true })
const forwardMock = vi.fn().mockResolvedValue(undefined)
const dropMock = vi.fn().mockResolvedValue(undefined)

vi.mock('@/services/api/ipcApiService', () => ({
  ipcApiService: {
    modifyInterceptedRequest: (...args: unknown[]) => modifyMock(...args),
    forwardInterceptedRequest: (...args: unknown[]) => forwardMock(...args),
    dropInterceptedRequest: (...args: unknown[]) => dropMock(...args)
  }
}))

// 桩掉 HttpMessageSection：真实点击「模拟编辑」按钮时发出 update-bytes（等价于 CodeMirror 编辑回写）
vi.mock('@/components/repeater/HttpMessageSection.vue', () => ({
  default: {
    name: 'HttpMessageSectionStub',
    props: ['message', 'type', 'displayMode', 'fontSettings'],
    emits: ['update:displayMode', 'update-bytes', 'copy', 'download', 'open-font-settings'],
    template: '<button class="stub-edit" @click="emitEdit">模拟编辑</button>',
    setup(props: { type?: string }, { emit }: { emit: (e: string, v: unknown) => void }) {
      return {
        emitEdit: () => emit('update-bytes', props.type === 'response' ? RESPONSE_EDITED_BYTES : EDITED_BYTES)
      }
    }
  }
}))

vi.mock('./WsFrameEditor.vue', () => ({
  default: { name: 'WsFrameEditorStub', template: '<div class="ws-stub" />' }
}))

vi.mock('@/components/common/FontSettingsDialog.vue', () => ({
  default: { name: 'FontSettingsDialogStub', template: '<div />' }
}))

vi.mock('@/composables/useMessageTransfer', () => ({
  useMessageTransfer: () => ({ copyText: vi.fn(), downloadText: vi.fn(), downloadBytes: vi.fn() })
}))

import InterceptMessageEditor from './InterceptMessageEditor.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import type { InterceptedRequest } from '../panels/composables/useInterceptQueue'
import { textToMessageBytes } from '@/components/repeater/composables/messageBytes'
import { i18n } from '@/i18n'

// GET /edited HTTP/1.1 + 原 headers + host
const EDITED_TEXT = 'GET /edited HTTP/1.1\r\nhost: 127.0.0.1:8899\r\n\r\n'
const EDITED_BYTES = textToMessageBytes(EDITED_TEXT)
// 响应条目按响应报文行格式编辑
const RESPONSE_EDITED_TEXT = 'HTTP/1.1 200 OK\r\ncontent-type: text/plain\r\n\r\nedited'
const RESPONSE_EDITED_BYTES = textToMessageBytes(RESPONSE_EDITED_TEXT)

const entry: InterceptedRequest = {
  id: 'int-1',
  method: 'GET',
  url: 'http://127.0.0.1:8899/original',
  timestamp: new Date('2026-11-16T00:00:00Z'),
  headers: { host: '127.0.0.1:8899' },
  requestBody: '',
  kind: 'http'
}

const mountEditor = (e: InterceptedRequest | null = entry) =>
  mount(InterceptMessageEditor, {
    props: { entry: e },
    global: {
      plugins: [i18n],
      stubs: { 'i18n-t': true },
      mocks: { t: (key: string) => key }
    }
  })

describe('InterceptMessageEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    modifyMock.mockResolvedValue({ success: true })
  })

  it('空条目显示空态', () => {
    const wrapper = mountEditor(null)
    expect(wrapper.findComponent(GEmpty).exists()).toBe(true)
    expect(wrapper.find('.editor-actionbar').exists()).toBe(false)
  })

  it('WS 条目内嵌 WsFrameEditor', () => {
    const wrapper = mountEditor({ ...entry, kind: 'websocket' })
    expect(wrapper.find('.ws-stub').exists()).toBe(true)
    expect(wrapper.find('.editor-actionbar').exists()).toBe(false)
  })

  it('初始无修改：不出现已修改角标，恢复原状不可用', () => {
    const wrapper = mountEditor()
    expect(wrapper.find('.modified-badge').exists()).toBe(false)
    expect(wrapper.find('.reset-btn').attributes('disabled')).toBeDefined()
  })

  it('编辑后出现已修改角标；恢复原状清空修改', async () => {
    const wrapper = mountEditor()
    await wrapper.find('.stub-edit').trigger('click')
    expect(wrapper.find('.modified-badge').exists()).toBe(true)
    expect(wrapper.find('.reset-btn').attributes('disabled')).toBeUndefined()

    await wrapper.find('.reset-btn').trigger('click')
    expect(wrapper.find('.modified-badge').exists()).toBe(false)
    expect(wrapper.find('.reset-btn').attributes('disabled')).toBeDefined()
  })

  it('修改后转发：先 modify 提交 modified_request，再 forward', async () => {
    const wrapper = mountEditor()
    await wrapper.find('.stub-edit').trigger('click')
    await wrapper.find('.forward-btn').trigger('click')
    // 等待 done 事件：modify/forward 均在其之前完成
    await vi.waitFor(() => expect(wrapper.emitted('done')).toHaveLength(1))

    expect(modifyMock).toHaveBeenCalledTimes(1)
    const [modId, modPayload] = modifyMock.mock.calls[0]
    expect(modId).toBe('int-1')
    expect(modPayload.modified_request.method).toBe('GET')
    expect(modPayload.modified_request.url).toBe('http://127.0.0.1:8899/edited')
    expect(modPayload.modified_request.headers).toEqual({ host: '127.0.0.1:8899' })
    expect(modPayload.modified_request.bodyBase64).toBe('')
    expect(modPayload.modified_response).toBeUndefined()

    expect(forwardMock).toHaveBeenCalledTimes(1)
    expect(forwardMock.mock.calls[0][0]).toBe('int-1')

    const emitted = wrapper.emitted('done')
    expect(emitted?.[0]).toEqual(['int-1', 'forward_modified'])
  })

  it('未修改直接转发：不调用 modify', async () => {
    const wrapper = mountEditor()
    await wrapper.find('.forward-btn').trigger('click')
    await vi.waitFor(() => expect(forwardMock).toHaveBeenCalled())

    expect(modifyMock).not.toHaveBeenCalled()
    expect(wrapper.emitted('done')?.[0]).toEqual(['int-1', 'forward'])
  })

  it('响应条目修改后转发只提交 modified_response', async () => {
    const wrapper = mountEditor({
      ...entry,
      kind: 'response',
      statusCode: 200,
      responseHeaders: { 'content-type': 'text/plain' },
      responseBody: 'hello'
    })
    await wrapper.find('.stub-edit').trigger('click')
    await wrapper.find('.forward-btn').trigger('click')
    // 等待 done 事件：modify/forward 均在其之前完成
    await vi.waitFor(() => expect(wrapper.emitted('done')).toHaveLength(1))

    expect(modifyMock).toHaveBeenCalledTimes(1)
    const [, modPayload] = modifyMock.mock.calls[0]
    expect(modPayload.modified_response.statusCode).toBe(200)
    expect(modPayload.modified_response.body).toBe('edited')
    expect(modPayload.modified_request).toBeUndefined()
  })

  it('丢弃调用 drop 并 emit done', async () => {
    const wrapper = mountEditor()
    await wrapper.find('.drop-btn').trigger('click')
    await vi.waitFor(() => expect(dropMock).toHaveBeenCalledWith('int-1'))
    expect(wrapper.emitted('done')?.[0]).toEqual(['int-1', 'drop'])
  })

  it('同 id 队列刷新（modify 广播）不清除编辑状态', async () => {
    const wrapper = mountEditor()
    await wrapper.find('.stub-edit').trigger('click')
    expect(wrapper.find('.modified-badge').exists()).toBe(true)

    // 后端 modify 会广播 queueUpdated，前端以同 id 新对象重放队列
    await wrapper.setProps({ entry: { ...entry, is_modified: true } })
    expect(wrapper.find('.modified-badge').exists()).toBe(true)

    await wrapper.find('.forward-btn').trigger('click')
    await vi.waitFor(() => expect(wrapper.emitted('done')).toHaveLength(1))
    expect(modifyMock).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('done')?.[0]).toEqual(['int-1', 'forward_modified'])
  })

  it('modify 广播同 id 新对象期间转发仍使用捕获的编辑快照', async () => {
    const wrapper = mountEditor()
    await wrapper.find('.stub-edit').trigger('click')

    // modify  await 期间队列被同 id 新对象刷新（对象引用变化，但 id 不变）
    modifyMock.mockImplementation(async () => {
      await wrapper.setProps({ entry: { ...entry, is_modified: true } })
      return { success: true }
    })

    await wrapper.find('.forward-btn').trigger('click')
    await vi.waitFor(() => expect(wrapper.emitted('done')).toHaveLength(1))

    expect(modifyMock).toHaveBeenCalledTimes(1)
    const [modId, modPayload] = modifyMock.mock.calls[0]
    expect(modId).toBe('int-1')
    expect(modPayload.modified_request.url).toBe('http://127.0.0.1:8899/edited')
    expect(forwardMock).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('done')?.[0]).toEqual(['int-1', 'forward_modified'])
  })

  it('条目切换后编辑状态重置', async () => {
    const wrapper = mountEditor()
    await wrapper.find('.stub-edit').trigger('click')
    expect(wrapper.find('.modified-badge').exists()).toBe(true)

    await wrapper.setProps({ entry: { ...entry, id: 'int-2', url: 'http://127.0.0.1:8899/other' } })
    expect(wrapper.find('.modified-badge').exists()).toBe(false)
  })
})

// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent } from 'vue'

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

import { wsStore } from '@/stores/websocket'
import WebSocketSessionList from './WebSocketSessionList.vue'
import WebSocketFrameList from './WebSocketFrameList.vue'

const GInputStub = defineComponent({
  props: { modelValue: { type: String, default: '' } },
  emits: ['update:modelValue'],
  template: '<input class="g-input-stub" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />'
})

const stubs = {
  GButton: {
    emits: ['click'],
    template: '<button class="g-btn-stub" @click="$emit(\'click\')"><slot /></button>'
  },
  GInput: GInputStub,
  GSelect: { template: '<div class="g-select-stub" />' },
  GEmpty: {
    props: { description: { type: String, default: '' } },
    template: '<div class="g-empty-stub">{{ description }}</div>'
  }
}

function session(id: number, patch: Record<string, unknown> = {}) {
  return {
    id,
    url: `ws://a.test/ws/${id}`,
    host: 'a.test',
    path: `/ws/${id}`,
    isTls: false,
    listenPort: 8888,
    status: 'open',
    frameCountC2s: 1,
    frameCountS2c: 2,
    startedAt: '2026-11-02T08:00:00Z',
    ...patch
  } as any
}

function frame(id: number, patch: Record<string, unknown> = {}) {
  return {
    id,
    sessionId: 1,
    direction: 'outgoing',
    type: 'text',
    size: 5,
    timestamp: '2026-11-02T08:00:00Z',
    isIntercepted: false,
    isModified: false,
    isDropped: false,
    truncated: false,
    ...patch
  } as any
}

beforeEach(() => {
  localStorage.clear()
  wsStore.sessions.value = []
  wsStore.selectedSessionId.value = null
  wsStore.frames.value = []
  wsStore.frameTotal.value = 0
  wsStore.framePage.value = 0
  wsStore.framePageSize.value = 100
  wsStore.frameDirection.value = ''
  wsStore.frameFrameType.value = ''
  wsStore.frameSort.value = ''
  wsStore.frameSortOrder.value = null
  wsStore.frameLoading.value = false
  wsStore.sessionsLoading.value = false
  wsStore.selectedMessage.value = null
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('WebSocketSessionList', () => {
  it('renders sessions, filters by search and selects a row', async () => {
    wsStore.sessions.value = [
      session(1, { url: 'ws://alpha.test/ws', host: 'alpha.test' }),
      session(2, { url: 'wss://beta.test/ws', host: 'beta.test', status: 'closed', closeCode: 1000 })
    ]
    const select = vi.spyOn(wsStore, 'selectSession').mockResolvedValue(undefined)
    const wrapper = mount(WebSocketSessionList, { global: { stubs } })

    expect(wrapper.findAll('.session-row')).toHaveLength(2)
    expect(wrapper.get('.session-row .status-open').text()).toBe('request.wsSessions.statusOpen')
    expect(wrapper.get('.session-row .col-frames').text()).toBe('1 / 2')

    await wrapper.findAll('.session-row')[1].trigger('click')
    expect(select).toHaveBeenCalledWith(2)

    await wrapper.get('.g-input-stub').setValue('alpha')
    expect(wrapper.findAll('.session-row')).toHaveLength(1)
    expect(wrapper.text()).not.toContain('wss://beta.test/ws')
  })

  it('shows an empty state when there are no sessions', () => {
    const wrapper = mount(WebSocketSessionList, { global: { stubs } })
    expect(wrapper.get('.g-empty-stub').text()).toBe('request.wsSessions.empty')
  })

  it('cycles session header sorting and persists the state', async () => {
    wsStore.sessions.value = [session(1), session(2)]
    const wrapper = mount(WebSocketSessionList, { global: { stubs } })
    const framesHeader = wrapper.findAll('thead th')[3]

    await framesHeader.trigger('click')
    expect(JSON.parse(localStorage.getItem('websocket.sessions.sort') || '{}'))
      .toEqual({ field: 'frames', order: 'asc' })
    expect(framesHeader.attributes('aria-sort')).toBe('ascending')

    await framesHeader.trigger('click')
    expect(JSON.parse(localStorage.getItem('websocket.sessions.sort') || '{}'))
      .toEqual({ field: 'frames', order: 'desc' })
    expect(framesHeader.attributes('aria-sort')).toBe('descending')

    await framesHeader.trigger('click')
    expect(localStorage.getItem('websocket.sessions.sort')).toBeNull()
    expect(framesHeader.attributes('aria-sort')).toBe('none')
  })
})

describe('WebSocketFrameList', () => {
  it('renders selected-session frames and selects a frame', async () => {
    wsStore.selectedSessionId.value = 1
    wsStore.frames.value = [frame(10), frame(9, { direction: 'incoming', type: 'binary', isModified: true })]
    wsStore.frameTotal.value = 2
    const select = vi.spyOn(wsStore, 'selectMessage').mockResolvedValue(undefined)
    const wrapper = mount(WebSocketFrameList, { global: { stubs } })

    expect(wrapper.findAll('.frame-row')).toHaveLength(2)
    expect(wrapper.get('.frame-row .dir-out').text()).toBe('request.wsTable.dirOutgoing')
    expect(wrapper.findAll('.frame-row')[0].find('.flag.modified').exists()).toBe(false)
    expect(wrapper.findAll('.frame-row')[1].find('.flag.modified').exists()).toBe(true)

    await wrapper.findAll('.frame-row')[1].trigger('click')
    expect(select).toHaveBeenCalledWith(expect.objectContaining({ id: 9 }))
    expect(wrapper.find('.table-footer').exists()).toBe(true)
  })

  it('requests backend sorting when frame headers are clicked', async () => {
    wsStore.selectedSessionId.value = 1
    const setSort = vi.spyOn(wsStore, 'setFrameSort').mockResolvedValue(undefined)
    const wrapper = mount(WebSocketFrameList, { global: { stubs } })
    const headers = wrapper.findAll('thead th')
    expect(headers).toHaveLength(6)

    await headers[3].trigger('click')
    expect(setSort).toHaveBeenLastCalledWith('size', 'asc')

    wsStore.frameSort.value = 'size'
    wsStore.frameSortOrder.value = 'asc'
    await wrapper.vm.$nextTick()
    await headers[3].trigger('click')
    expect(setSort).toHaveBeenLastCalledWith('size', 'desc')

    wsStore.frameSort.value = 'size'
    wsStore.frameSortOrder.value = 'desc'
    await wrapper.vm.$nextTick()
    expect(headers[3].attributes('aria-sort')).toBe('descending')
    await headers[3].trigger('click')
    expect(setSort).toHaveBeenLastCalledWith('', null)
  })

  it('explains why the frame list is empty', () => {
    const noSession = mount(WebSocketFrameList, { global: { stubs } })
    expect(noSession.get('.g-empty-stub').text()).toBe('request.wsFrames.emptyNoSession')
    expect(noSession.find('.table-footer').exists()).toBe(false)

    wsStore.selectedSessionId.value = 1
    const noFrames = mount(WebSocketFrameList, { global: { stubs } })
    expect(noFrames.get('.g-empty-stub').text()).toBe('request.wsFrames.emptySession')

    wsStore.frameDirection.value = 'c2s'
    const filtered = mount(WebSocketFrameList, { global: { stubs } })
    expect(filtered.get('.g-empty-stub').text()).toBe('request.wsFrames.emptyFiltered')
  })
})

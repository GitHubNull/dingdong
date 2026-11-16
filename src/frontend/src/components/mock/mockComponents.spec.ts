// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

vi.mock('@/services/api', () => ({
  apiService: {
    getMockConfig: vi.fn(),
    saveMockConfig: vi.fn(),
    getRequestDetail: vi.fn()
  }
}))

vi.mock('@/composables/useToast', () => ({
  toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() }
}))

vi.mock('@/stores/navigation', () => ({
  navigationStore: { openModule: vi.fn() }
}))

vi.mock('@/components/mock/MockStaticResponseEditor.vue', () => ({
  default: {
    name: 'MockStaticResponseEditorStub',
    props: ['rule'],
    template: '<div class="stub-static" />'
  }
}))

vi.mock('@/components/mock/MockScriptEditor.vue', () => ({
  default: {
    name: 'MockScriptEditorStub',
    props: ['rule', 'timeoutMs'],
    template: '<div class="stub-script" />'
  }
}))

import { i18n } from '@/i18n'
import { defaultMockConfig } from '@/services/api/mockTypes'
import type { MockRule } from '@/services/api'
import { mockStore } from '@/stores/mock'
import MockRuleList from './MockRuleList.vue'
import MockRuleEditor from './MockRuleEditor.vue'

const baseRule = (overrides: Partial<MockRule> = {}): MockRule => ({
  id: 'r1',
  name: 'demo',
  enabled: true,
  priority: 3,
  method: 'POST',
  matchType: 'equals',
  pattern: 'https://example.com/login',
  response: {
    type: 'static',
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    bodyBase64: '',
    delayMs: 0
  },
  ...overrides
})

function resetStore(rules: MockRule[]): void {
  mockStore.config.value = { ...defaultMockConfig(), rules }
  mockStore.selectedId.value = rules[0]?.id ?? null
  mockStore.query.value = ''
}

describe('MockRuleList', () => {
  beforeEach(() => {
    resetStore([baseRule(), baseRule({ id: 'r2', name: 'second', method: '', priority: 9 })])
  })

  it('renders rules with method/priority and selects on click', async () => {
    const wrapper = mount(MockRuleList, { global: { plugins: [i18n] } })
    const rows = wrapper.findAll('.rule-row')
    expect(rows).toHaveLength(2)
    expect(rows[0].find('.method-badge').text()).toBe('POST')
    expect(rows[0].find('.priority').text()).toBe('P3')
    expect(rows[1].find('.method-badge').text()).toBe(i18n.global.t('mock.list.anyMethod'))

    await rows[1].trigger('click')
    expect(mockStore.selectedId.value).toBe('r2')
  })

  it('toggles a rule through the switch without changing selection', async () => {
    const wrapper = mount(MockRuleList, { global: { plugins: [i18n] } })
    const toggle = wrapper.find('.rule-row input[type="checkbox"]')
    expect(toggle.exists()).toBe(true)
    await toggle.setValue(false)
    expect(mockStore.config.value.rules[0].enabled).toBe(false)
    expect(mockStore.selectedId.value).toBe('r1')
  })

  it('asks for confirmation before deleting a rule', async () => {
    const wrapper = mount(MockRuleList, { global: { plugins: [i18n] } })
    await wrapper.findAll('.rule-row')[0].find('.delete-btn').trigger('click')
    await new Promise((resolve) => setTimeout(resolve))
    const confirmButton = document.body.querySelector('.g-confirm__button--confirm')
    expect(confirmButton?.textContent).toContain(i18n.global.t('mock.list.delete'))
    ;(confirmButton as HTMLElement).click()
    await new Promise((resolve) => setTimeout(resolve))
    expect(mockStore.config.value.rules.map((rule) => rule.id)).toEqual(['r2'])
    wrapper.unmount()
  })
})

describe('MockRuleEditor', () => {
  beforeEach(() => {
    resetStore([baseRule()])
  })

  it('edits name and shows static response editor by default', async () => {
    const wrapper = mount(MockRuleEditor, { global: { plugins: [i18n] } })
    expect(wrapper.find('.stub-static').exists()).toBe(true)
    expect((wrapper.find('.name-input input').element as HTMLInputElement).value).toBe('demo')
    await wrapper.find('.name-input input').setValue('renamed')
    expect(mockStore.config.value.rules[0].name).toBe('renamed')
  })

  it('switches response type and edits forward target', async () => {
    const wrapper = mount(MockRuleEditor, { global: { plugins: [i18n] } })
    const buttons = wrapper.findAll('.type-btn')
    expect(buttons).toHaveLength(3)

    await buttons[1].trigger('click')
    expect(wrapper.find('.stub-script').exists()).toBe(true)
    expect(mockStore.config.value.rules[0].response.type).toBe('script')

    await wrapper.findAll('.type-btn')[2].trigger('click')
    expect(wrapper.find('.forward-editor').exists()).toBe(true)
    const response = mockStore.config.value.rules[0].response
    expect(response.type).toBe('forward')
    if (response.type !== 'forward') throw new Error('unreachable')
    expect(response.host).toBe('127.0.0.1')

    await wrapper.find('.forward-host input').setValue('upstream.local')
    const edited = mockStore.config.value.rules[0].response
    if (edited.type !== 'forward') throw new Error('unreachable')
    expect(edited.host).toBe('upstream.local')
  })

  it('renders the empty state when nothing is selected', () => {
    mockStore.selectedId.value = null
    const wrapper = mount(MockRuleEditor, { global: { plugins: [i18n] } })
    expect(wrapper.find('.editor-empty').exists()).toBe(true)
    expect(wrapper.text()).toContain(i18n.global.t('mock.editor.emptyTitle'))
  })
})

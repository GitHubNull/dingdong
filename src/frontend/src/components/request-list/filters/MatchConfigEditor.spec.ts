// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'

const mocks = vi.hoisted(() => ({
  validateFilterMatchConfig: vi.fn(),
  openFileDialog: vi.fn(),
  readTextFile: vi.fn(),
  saveBinaryFile: vi.fn()
}))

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

vi.mock('@/services/api', () => ({ ipcApiService: mocks }))

import MatchConfigEditor from './MatchConfigEditor.vue'
import { getDefaultMatchSimpleTemplate } from '@/composables/matchConfigDefaults'

const initial = { enabled: false, mode: 'simple' as const, simple: 'GET,,/api', yaml: 'rules: []' }

function mountEditor(modelValue = initial) {
  return mount(MatchConfigEditor, { props: { modelValue } })
}

function textareaValue(wrapper: ReturnType<typeof mountEditor>): string {
  return (wrapper.get('#match-config-textarea').element as HTMLTextAreaElement).value
}

beforeEach(() => {
  Object.values(mocks).forEach(fn => fn.mockReset())
})

describe('MatchConfigEditor modes', () => {
  it('edits simple text and emits updates without touching yaml text', async () => {
    const wrapper = mountEditor()
    expect(textareaValue(wrapper)).toBe('GET,,/api')

    await wrapper.get('#match-config-textarea').setValue('GET,,/v2')
    expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([{
      ...initial,
      simple: 'GET,,/v2'
    }])
  })

  it('switches between simple and YAML while preserving both texts', async () => {
    const wrapper = mountEditor()
    const tabs = wrapper.findAll('.match-tabs .g-tabs__nav-item')
    expect(tabs.map(tab => tab.text())).toEqual(['filter.match.subSimple', 'filter.match.subYaml'])

    await tabs[1].trigger('click')
    await nextTick()
    expect(textareaValue(wrapper)).toBe('rules: []')
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toMatchObject({
      mode: 'yaml',
      simple: 'GET,,/api',
      yaml: 'rules: []'
    })

    await wrapper.get('#match-config-textarea').setValue('rules: []\n# note')
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toMatchObject({
      mode: 'yaml',
      simple: 'GET,,/api',
      yaml: 'rules: []\n# note'
    })
    await tabs[0].trigger('click')
    await nextTick()
    expect(textareaValue(wrapper)).toBe('GET,,/api')
  })
})

describe('MatchConfigEditor validation', () => {
  it('maps line and no-rule issues to readable messages', async () => {
    mocks.validateFilterMatchConfig.mockResolvedValue({
      ruleCount: 0,
      errors: [
        { line: 2, message: 'bad expression' },
        { line: 0, message: 'match configuration contains no rules' }
      ]
    })
    const wrapper = mountEditor()
    const vm = wrapper.vm as unknown as { prepareForApply: () => Promise<{ errors: string[]; ruleCount: number | null }> }
    const result = await vm.prepareForApply()
    expect(mocks.validateFilterMatchConfig).toHaveBeenCalledWith({
      enabled: true,
      mode: 'simple',
      simple: 'GET,,/api',
      yaml: 'rules: []'
    })
    expect(result).toEqual({
      errors: [
        'filter.match.lineError:{"line":2,"message":"bad expression"}',
        'filter.match.noRules'
      ],
      ruleCount: null
    })
  })

  it('shows the parsed rule count after successful validation', async () => {
    mocks.validateFilterMatchConfig.mockResolvedValue({ ruleCount: 3, errors: [] })
    const wrapper = mountEditor()
    const vm = wrapper.vm as unknown as { prepareForApply: () => Promise<{ errors: string[]; ruleCount: number | null }> }
    await expect(vm.prepareForApply()).resolves.toEqual({ errors: [], ruleCount: 3 })
    await nextTick()
    expect(wrapper.get('.foot-ok').text()).toBe('filter.match.parsed:{"count":3}')
  })

  it('returns thrown errors as validation failures', async () => {
    mocks.validateFilterMatchConfig.mockRejectedValue(new Error('backend unavailable'))
    const wrapper = mountEditor()
    const vm = wrapper.vm as unknown as { prepareForApply: () => Promise<{ errors: string[]; ruleCount: number | null }> }
    await expect(vm.prepareForApply()).resolves.toEqual({ errors: ['backend unavailable'], ruleCount: null })
  })
})

describe('MatchConfigEditor import and export', () => {
  it('imports base64 text from a selected file into the active editor', async () => {
    mocks.openFileDialog.mockResolvedValue('/tmp/rules.txt')
    mocks.readTextFile.mockResolvedValue(Buffer.from('GET,,/imported').toString('base64'))
    const wrapper = mountEditor()
    await wrapper.findAll('.match-actions button')[0].trigger('click')
    await flushPromises()
    await nextTick()

    expect(mocks.openFileDialog).toHaveBeenCalledWith([
      { name: 'filter.match.fileSimple', extensions: ['txt', 'csv', 'conf'] },
      { name: 'filter.match.allFiles', extensions: ['*'] }
    ])
    expect(mocks.readTextFile).toHaveBeenCalledWith('/tmp/rules.txt')
    expect(textareaValue(wrapper)).toBe('GET,,/imported')
    expect(wrapper.emitted('update:modelValue')?.at(-1)?.[0]).toMatchObject({ simple: 'GET,,/imported' })
    expect(wrapper.get('.foot-notice').text()).toBe('filter.match.imported')
  })

  it('skips reading when the file dialog is cancelled', async () => {
    mocks.openFileDialog.mockResolvedValue(null)
    const wrapper = mountEditor()
    await wrapper.findAll('.match-actions button')[0].trigger('click')
    await flushPromises()
    expect(mocks.readTextFile).not.toHaveBeenCalled()
    expect(textareaValue(wrapper)).toBe('GET,,/api')
  })

  it('exports current text and default templates with expected file names', async () => {
    mocks.saveBinaryFile.mockResolvedValue('/tmp/saved.txt')
    const wrapper = mountEditor()
    const decode = (bytes: unknown) => new TextDecoder().decode(bytes as Uint8Array)
    const buttons = wrapper.findAll('.match-actions button')

    await buttons[1].trigger('click')
    await flushPromises()
    expect(decode(mocks.saveBinaryFile.mock.calls[0][0])).toBe('GET,,/api')
    expect(mocks.saveBinaryFile.mock.calls[0][1]).toMatchObject({ defaultPath: 'dingdong-match-config.txt' })
    expect(wrapper.get('.foot-notice').text()).toBe('filter.match.exported')

    await buttons[2].trigger('click')
    await flushPromises()
    expect(decode(mocks.saveBinaryFile.mock.calls[1][0])).toBe(getDefaultMatchSimpleTemplate())
    expect(mocks.saveBinaryFile.mock.calls[1][1]).toMatchObject({
      defaultPath: 'dingdong-match-config-template.txt'
    })
    await nextTick()
    expect(wrapper.get('.foot-notice').text()).toBe('filter.match.templateExported')
  })
})

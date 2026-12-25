// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'

import EnvironmentVariableDialog from './EnvironmentVariableDialog.vue'
import { DEFAULT_GO_SCRIPT } from './environmentUtils'

vi.mock('vue', async () => {
  const { createRequire } = await import('node:module')
  return createRequire(import.meta.url)('vue') as typeof import('vue')
})

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, string>) =>
      params ? `${key}:${JSON.stringify(params)}` : key,
    locale: { value: 'zh-CN' }
  })
}))

const mocks = vi.hoisted(() => ({
  testScript: vi.fn()
}))

vi.mock('@/stores/environment', () => ({
  environmentStore: {
    testScript: mocks.testScript
  }
}))

function mountDialog(variable = null) {
  return mount(EnvironmentVariableDialog, {
    attachTo: document.body,
    props: { modelValue: true, variable, existingNames: [] },
    global: {
      stubs: { teleport: true, transition: true }
    }
  })
}

async function selectOption(wrapper: ReturnType<typeof mountDialog>, ariaLabel: string, value: string) {
  await wrapper.find(`button[aria-label="${ariaLabel}"]`).trigger('click')
  const option = wrapper.findAll('.g-select__option').find(el => el.text() === value)
  expect(option).toBeTruthy()
  await option!.trigger('click')
}

describe('EnvironmentVariableDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows the Go script editor with the default template after selecting Go script', async () => {
    const wrapper = mountDialog()
    await selectOption(wrapper, 'environment.editor.autoUpdateType', 'environment.autoUpdate.goScript')
    await nextTick()

    expect(wrapper.find('.script-section').exists()).toBe(true)
    const editor = wrapper.find('.script-section textarea')
    expect(editor.exists()).toBe(true)
    expect((editor.element as HTMLTextAreaElement).value).toBe(DEFAULT_GO_SCRIPT)
  })

  it('runs the script test against the backend and displays the result', async () => {
    mocks.testScript.mockResolvedValue({ value: 'HELLO', stderr: '', durationMs: 12 })
    const wrapper = mountDialog()
    await selectOption(wrapper, 'environment.editor.autoUpdateType', 'environment.autoUpdate.goScript')
    await nextTick()

    await wrapper.find('.script-head button').trigger('click')
    await flushPromises()

    expect(mocks.testScript).toHaveBeenCalledTimes(1)
    expect(wrapper.find('.test-result').text()).toContain('HELLO')
  })
})

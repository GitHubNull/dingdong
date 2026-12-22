// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { enableAutoUnmount, mount } from '@vue/test-utils'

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

import RepeaterColumnConfigModal from './RepeaterColumnConfigModal.vue'
import {
  HISTORY_WIDTH_MODE_DESCRIPTIONS,
  REPLAY_HISTORY_COLUMNS,
  REQUIRED_HISTORY_COLUMNS,
  type HistoryWidthMode
} from './replayHistoryColumns'

const columns = REPLAY_HISTORY_COLUMNS.map(col => ({ ...col, label: col.key }))
const modeDescriptions = Object.fromEntries(
  (Object.keys(HISTORY_WIDTH_MODE_DESCRIPTIONS) as HistoryWidthMode[]).map(mode => [
    mode,
    { label: mode, description: mode }
  ])
)

const minimalKeys = REPLAY_HISTORY_COLUMNS
  .filter(col => col.visibility === 'minimal' || REQUIRED_HISTORY_COLUMNS.includes(col.key))
  .map(col => col.key)
const allTrue = Object.fromEntries(REPLAY_HISTORY_COLUMNS.map(col => [col.key, true]))

function minimalVisible() {
  return Object.fromEntries(
    REPLAY_HISTORY_COLUMNS.map(col => [col.key, minimalKeys.includes(col.key)])
  )
}

function mountModal(overrides: Record<string, unknown> = {}) {
  return mount(RepeaterColumnConfigModal, {
    props: {
      show: true,
      listType: 'history',
      visibleColumns: allTrue,
      currentDisplayMode: 'standard',
      columns,
      requiredColumns: REQUIRED_HISTORY_COLUMNS,
      modeDescriptions,
      ...overrides
    }
  })
}

function activeMode(wrapper: ReturnType<typeof mountModal>): string {
  const checked = wrapper.findAll('.mode-option input[type="radio"]')
    .find(input => (input.element as HTMLInputElement).checked)
  return (checked?.element as HTMLInputElement | undefined)?.value ?? ''
}

function checkedKeys(wrapper: ReturnType<typeof mountModal>): string[] {
  return wrapper.findAll('.column-item')
    .filter(item => (item.get('input').element as HTMLInputElement).checked)
    .map(item => item.get('.column-key').text())
}

function presetButton(wrapper: ReturnType<typeof mountModal>, key: string) {
  const button = wrapper.findAll('.preset-btn').find(item => item.text() === key)
  if (!button) throw new Error(`preset not found: ${key}`)
  return button
}

enableAutoUnmount(afterEach)

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('alert', vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('RepeaterColumnConfigModal presets and clear', () => {
  it('syncs display mode with presets and emits both values on save', async () => {
    const wrapper = mountModal()
    expect(wrapper.get('.info-notice').text()).toContain('repeater.colConfig.requiredSeparator')
    expect(wrapper.get('.info-notice').text()).not.toContain('、')

    await presetButton(wrapper, 'repeater.colConfig.presetMinimal').trigger('click')
    await nextTick()
    expect(activeMode(wrapper)).toBe('minimal')
    expect(checkedKeys(wrapper)).toEqual(minimalKeys)
    expect(minimalKeys).toHaveLength(6)

    await presetButton(wrapper, 'repeater.colConfig.presetFull').trigger('click')
    await nextTick()
    expect(activeMode(wrapper)).toBe('full')
    expect(checkedKeys(wrapper)).toHaveLength(10)

    await wrapper.get('.modal-footer .btn-primary').trigger('click')
    expect(wrapper.emitted('update:display-mode')?.at(-1)).toEqual(['full'])
    const emittedVisible = wrapper.emitted('update:visible-columns')?.at(-1)?.[0] as Record<string, boolean>
    expect(emittedVisible).toMatchObject(Object.fromEntries(REPLAY_HISTORY_COLUMNS.map(col => [col.key, true])))
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('clears stored keys, resets the draft and emits reset-columns on clear', async () => {
    const keys = [
      'repeater.history.columnOrder',
      'repeater.history.visibleColumns',
      'repeater.history.columnWidths',
      'repeater.history.displayMode'
    ]
    keys.forEach(key => localStorage.setItem(key, '{"stale":true}'))
    const wrapper = mountModal({
      visibleColumns: minimalVisible(),
      currentDisplayMode: 'minimal'
    })
    expect(activeMode(wrapper)).toBe('minimal')
    expect(checkedKeys(wrapper)).toEqual(minimalKeys)

    await wrapper.get('.modal-footer .btn-warning').trigger('click')
    await nextTick()

    expect(globalThis.alert).toHaveBeenCalledWith('request.toast.colConfigCleared')
    keys.forEach(key => expect(localStorage.getItem(key)).toBeNull())
    expect(activeMode(wrapper)).toBe('standard')
    expect(checkedKeys(wrapper)).toHaveLength(10)
    expect(wrapper.emitted('reset-columns')).toHaveLength(1)
    expect(wrapper.emitted('close')).toHaveLength(1)
  })
})

// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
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

import { useColumnConfigState } from './useColumnConfigState'

const Host = defineComponent({
  setup() {
    const state = useColumnConfigState({
      show: () => true,
      visibleColumns: () => ({ a: true, b: false, c: true }),
      columnOrder: () => ['a', 'b', 'c'],
      currentDisplayMode: () => 'standard',
      columns: () => [
        { key: 'a', label: 'A', visibility: 'minimal' },
        { key: 'b', label: 'B', visibility: 'full' },
        { key: 'c', label: 'C', visibility: 'minimal' }
      ],
      requiredColumns: () => ['a'],
      storageKeys: () => ['cfg.visibleColumns', 'cfg.displayMode']
    })
    return { ...state }
  },
  template: '<div />'
})

enableAutoUnmount(afterEach)

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('alert', vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useColumnConfigState', () => {
  it('syncs currentMode only when applyPreset provides a mode', async () => {
    const wrapper = mount(Host)
    const vm = wrapper.vm as any

    vm.applyPreset({ visibleColumns: { a: false, b: true, c: true }, mode: 'minimal' })
    await nextTick()
    expect(vm.currentMode).toBe('minimal')
    expect(vm.localVisibleColumns).toMatchObject({ a: true, b: true, c: true })

    vm.applyPreset({ visibleColumns: { a: true, b: false, c: false } })
    await nextTick()
    expect(vm.currentMode).toBe('minimal')
    expect(vm.localVisibleColumns).toMatchObject({ a: true, b: false, c: false })
  })

  it('removes storage keys and resets the draft on clearStoredConfig', async () => {
    localStorage.setItem('cfg.visibleColumns', '{}')
    localStorage.setItem('cfg.displayMode', 'minimal')
    const wrapper = mount(Host)
    const vm = wrapper.vm as any
    vm.applyPreset({ visibleColumns: { a: true, b: false, c: false }, mode: 'minimal' })
    await nextTick()

    vm.clearStoredConfig()
    await nextTick()

    expect(localStorage.getItem('cfg.visibleColumns')).toBeNull()
    expect(localStorage.getItem('cfg.displayMode')).toBeNull()
    expect(vm.currentMode).toBe('standard')
    expect(vm.localVisibleColumns).toMatchObject({ a: true, b: true, c: true })
    expect(globalThis.alert).toHaveBeenCalledWith('request.toast.colConfigCleared')
  })
})

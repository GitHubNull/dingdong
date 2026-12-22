// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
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

import { useReplayHistoryColumns } from './useReplayHistoryColumns'
import { REPLAY_HISTORY_COLUMNS } from '../config/replayHistoryColumns'

const Host = defineComponent({
  setup() {
    return { ...useReplayHistoryColumns() }
  },
  template: '<div />'
})

enableAutoUnmount(afterEach)

beforeEach(() => {
  localStorage.clear()
})

describe('useReplayHistoryColumns persistence and reset', () => {
  it('ignores legacy order and width config while loading visible columns and mode', () => {
    const keys = REPLAY_HISTORY_COLUMNS.map(col => col.key)
    localStorage.setItem('repeater.history.columnOrder', JSON.stringify([...keys].reverse()))
    localStorage.setItem('repeater.history.columnWidths', JSON.stringify({ url: 999 }))
    localStorage.setItem('repeater.history.visibleColumns', JSON.stringify({ replayTime: false }))
    localStorage.setItem('repeater.history.displayMode', 'minimal')

    const wrapper = mount(Host)
    const vm = wrapper.vm as any

    expect(vm.currentWidthMode).toBe('minimal')
    expect(vm.localVisibleColumns.replayTime).toBe(false)
    expect(vm.columnOrder).toEqual(keys)
    const list = vm.visibleColumnList as Array<{
      key: string
      width: string
      sortValue?: (_record: any) => unknown
    }>
    expect(list.map(col => col.key)).toEqual(keys.filter(key => key !== 'replayTime'))
    expect(list.find(col => col.key === 'url')?.width).toBe('220px')

    const byKey = new Map(list.map(col => [col.key, col.sortValue]))
    expect(byKey.get('statusCode')?.({ statusCode: 404 })).toBe(404)
    expect(byKey.get('duration')?.({ duration: 35 })).toBe(35)
    expect(byKey.get('responseSize')?.({ responseSize: 128 })).toBe(128)
    expect(byKey.get('success')?.({ success: true })).toBe(1)
    expect(byKey.get('success')?.({ success: false })).toBe(0)
    expect(byKey.get('method')?.({ method: 'POST' })).toBe('POST')
    expect(byKey.get('url')?.({ url: 'ws://a.test/ws' })).toBe('ws://a.test/ws')
  })

  it('resetColumnConfiguration clears all stored keys and restores defaults', () => {
    localStorage.setItem('repeater.history.columnOrder', '["old"]')
    localStorage.setItem('repeater.history.columnWidths', '{"url":999}')
    localStorage.setItem('repeater.history.visibleColumns', '{"replayTime":false}')
    localStorage.setItem('repeater.history.displayMode', 'minimal')

    const wrapper = mount(Host)
    const vm = wrapper.vm as any
    vm.resetColumnConfiguration()

    expect(localStorage.getItem('repeater.history.columnOrder')).toBeNull()
    expect(localStorage.getItem('repeater.history.columnWidths')).toBeNull()
    expect(localStorage.getItem('repeater.history.visibleColumns')).toBeNull()
    expect(localStorage.getItem('repeater.history.displayMode')).toBeNull()
    expect(vm.currentWidthMode).toBe('standard')
    expect(Object.values(vm.localVisibleColumns).every(Boolean)).toBe(true)
    expect(vm.visibleColumnList).toHaveLength(REPLAY_HISTORY_COLUMNS.length)
  })
})

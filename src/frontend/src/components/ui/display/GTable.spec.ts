// @vitest-environment happy-dom

import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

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

import GTable from './GTable.vue'

const columns = [
  { key: 'name', title: 'Name', width: '120px' },
  { key: 'actions', title: 'Actions', width: '80px' }
]

function mountTable(dataSource: any[], activeRowKey: string | number | null = null) {
  return mount(GTable, {
    props: { columns, dataSource, activeRowKey, maxHeight: '200px' }
  })
}

describe('GTable active row highlight', () => {
  it('marks only the active row with the persistent highlight class', () => {
    const wrapper = mountTable([{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }], 'b')
    const rows = wrapper.findAll('tbody .g-table__row')
    expect(rows[0].classes()).not.toContain('g-table__row--active')
    expect(rows[1].classes()).toContain('g-table__row--active')
    expect(rows[0].attributes('style') || '').toBe('')
  })

  it('matches numeric keys and leaves rows unstyled without an active key', () => {
    const numeric = mountTable([{ id: 7, name: 'Seven' }], 7)
    expect(numeric.get('tbody .g-table__row').classes()).toContain('g-table__row--active')
    const empty = mountTable([{ id: 7, name: 'Seven' }], '')
    expect(empty.get('tbody .g-table__row').classes()).not.toContain('g-table__row--active')
  })

  it('drops the custom row background while keeping the color marker border', () => {
    const inactive = mountTable([{ id: 'a', name: 'Alpha', color: '#123456' }], null)
    expect(inactive.get('tbody .g-table__row').attributes('style') || '').toContain('#123456')

    const wrapper = mountTable([{ id: 'a', name: 'Alpha', color: '#123456' }], 'a')
    const row = wrapper.get('tbody .g-table__row')
    const style = row.attributes('style') || ''
    expect(row.classes()).toContain('g-table__row--active')
    expect(style).toContain('#123456')
    expect(style).not.toContain('#12345620')
  })
})

describe('GTable row tooltip cleanup', () => {
  it('does not attach the color debug title to rows', () => {
    const wrapper = mountTable([
      { id: 'a', name: 'Alpha', color: '#123456' },
      { id: 'b', name: 'Beta' }
    ])
    for (const row of wrapper.findAll('tbody .g-table__row')) {
      expect(row.attributes('title')).toBeUndefined()
    }
  })
})

describe('GTable row click guard', () => {
  it('emits row-click for plain cells but ignores interactive controls', async () => {
    const wrapper = mountTable([{ id: 'a', name: 'Alpha' }])
    await wrapper.get('tbody td').trigger('click')
    expect(wrapper.emitted('row-click')).toHaveLength(1)
    expect(wrapper.emitted('row-click')?.[0]?.[0]).toMatchObject({ id: 'a' })
    expect(wrapper.emitted('row-click')?.[0]?.[2]).toBeInstanceOf(MouseEvent)

    const interactive = mount(GTable, {
      props: { columns, dataSource: [{ id: 'a', name: 'Alpha' }], maxHeight: '200px' },
      slots: {
        'cell-actions': '<button class="row-action">Run</button>'
      }
    })
    await interactive.get('.row-action').trigger('click')
    expect(interactive.emitted('row-click')).toBeUndefined()
    await interactive.get('td').trigger('click')
    expect(interactive.emitted('row-click')).toHaveLength(1)
  })

  it('ignores double clicks originating from interactive controls', async () => {
    const wrapper = mount(GTable, {
      props: { columns, dataSource: [{ id: 'a', name: 'Alpha' }], maxHeight: '200px' },
      slots: {
        'cell-actions': '<button class="row-action">Run</button>'
      }
    })
    await wrapper.get('.row-action').trigger('dblclick')
    expect(wrapper.emitted('row-dblclick')).toBeUndefined()
    await wrapper.get('tbody td').trigger('dblclick')
    expect(wrapper.emitted('row-dblclick')).toHaveLength(1)
  })
})

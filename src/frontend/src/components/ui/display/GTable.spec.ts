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

describe('GTable sorting', () => {
  const sortableColumns = [
    { key: 'name', title: 'Name', width: '120px', sortable: true },
    { key: 'rank', title: 'Rank', width: '80px', sortable: true, sortValue: (record: any) => Number(record.rank) },
    { key: 'actions', title: 'Actions', width: '80px' }
  ]
  const dataSource = [
    { id: 'a', name: 'Beta', rank: '100' },
    { id: 'b', name: 'Gamma', rank: '9' },
    { id: 'c', name: 'Alpha', rank: '20' }
  ]
  // happy-dom 在键控行重排后 querySelectorAll 会返回陈旧节点，这里按渲染出的 HTML 读取行名
  const names = (wrapper: ReturnType<typeof mount>) =>
    [...wrapper.html().matchAll(/<tr[^>]*class="[^"]*g-table__row[^"]*"[^>]*>[\s\S]*?<td[^>]*>([^<]*)<\/td>/g)]
      .map(match => match[1])

  it('cycles uncontrolled sorting asc → desc → default and ignores non-sortable columns', async () => {
    const wrapper = mount(GTable, {
      props: { columns: sortableColumns, dataSource, maxHeight: '200px' }
    })
    const header = wrapper.get('th[data-column="name"]')
    await header.trigger('click')
    expect(wrapper.emitted('sort-change')?.[0]).toEqual(['name', 'asc'])
    expect(names(wrapper)).toEqual(['Alpha', 'Beta', 'Gamma'])

    await header.trigger('click')
    expect(wrapper.emitted('sort-change')?.[1]).toEqual(['name', 'desc'])
    expect(names(wrapper)).toEqual(['Gamma', 'Beta', 'Alpha'])

    await header.trigger('click')
    expect(wrapper.emitted('sort-change')?.[2]).toEqual(['', null])
    expect(names(wrapper)).toEqual(['Beta', 'Gamma', 'Alpha'])

    const before = wrapper.emitted('sort-change')?.length
    await wrapper.get('th[data-column="actions"]').trigger('click')
    expect(wrapper.emitted('sort-change')?.length).toBe(before)
  })

  it('sorts by column sortValue instead of raw cell text', async () => {
    const wrapper = mount(GTable, {
      props: { columns: sortableColumns, dataSource, maxHeight: '200px' }
    })
    await wrapper.get('th[data-column="rank"]').trigger('click')
    expect(names(wrapper)).toEqual(['Gamma', 'Alpha', 'Beta'])
  })

  it('emits sort-change only and waits for props in controlled mode', async () => {
    const wrapper = mount(GTable, {
      props: {
        columns: sortableColumns,
        dataSource,
        maxHeight: '200px',
        sortKey: '',
        sortOrder: null
      }
    })
    await wrapper.get('th[data-column="name"]').trigger('click')
    expect(wrapper.emitted('sort-change')?.[0]).toEqual(['name', 'asc'])
    expect(names(wrapper)).toEqual(['Beta', 'Gamma', 'Alpha'])

    await wrapper.setProps({ sortKey: 'name', sortOrder: 'asc' })
    expect(names(wrapper)).toEqual(['Alpha', 'Beta', 'Gamma'])

    await wrapper.get('th[data-column="name"]').trigger('click')
    expect(wrapper.emitted('sort-change')?.[1]).toEqual(['name', 'desc'])
    await wrapper.setProps({ sortKey: '', sortOrder: null })
    expect(names(wrapper)).toEqual(['Beta', 'Gamma', 'Alpha'])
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

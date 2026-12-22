import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import type { RequestItem } from '../services/api'
import { useRequestSelection } from './useRequestSelection'

const requests = ref([
  { id: '1', url: 'http://a.test/1' },
  { id: '2', url: 'http://a.test/2' }
] as unknown as RequestItem[])

describe('useRequestSelection setCurrent', () => {
  it('changes only the active detail row without mutating checked selection', () => {
    const selection = useRequestSelection(requests)
    selection.selectItems(['1'])
    expect(selection.currentSelectedId.value).toBe('1')
    expect([...selection.selectedIds.value]).toEqual(['1'])

    selection.setCurrent('2')
    expect(selection.currentSelectedId.value).toBe('2')
    expect(selection.isCurrent('2')).toBe(true)
    expect(selection.isCurrent('1')).toBe(false)
    expect([...selection.selectedIds.value]).toEqual(['1'])
    expect(selection.selectedItems.value.map(item => item.id)).toEqual(['1'])
  })

  it('supports clearing the active row and keeping it independent from checkbox toggles', () => {
    const selection = useRequestSelection(requests)
    selection.toggleSelection('1')
    selection.toggleSelection('2')
    expect([...selection.selectedIds.value].sort()).toEqual(['1', '2'])
    expect(selection.currentSelectedId.value).toBe('2')

    selection.setCurrent('1')
    expect(selection.currentSelectedId.value).toBe('1')
    expect([...selection.selectedIds.value].sort()).toEqual(['1', '2'])

    selection.setCurrent(null)
    expect(selection.currentSelectedId.value).toBeNull()
    expect(selection.isCurrent('1')).toBe(false)
    expect([...selection.selectedIds.value].sort()).toEqual(['1', '2'])
  })
})

describe('useRequestSelection external state', () => {
  it('shares persisted selection refs across remounts and restores the active row', () => {
    const selectedIds = ref<Set<string>>(new Set())
    const currentSelectedId = ref<string | null>(null)

    const first = useRequestSelection(requests, { selectedIds, currentSelectedId })
    first.selectItems(['2'])
    expect([...selectedIds.value]).toEqual(['2'])
    expect(currentSelectedId.value).toBe('2')

    const restored = useRequestSelection(requests, { selectedIds, currentSelectedId })
    expect(restored.currentSelectedId.value).toBe('2')
    expect(restored.isCurrent('2')).toBe(true)
    expect(restored.selectedItems.value.map(item => item.id)).toEqual(['2'])

    restored.setCurrent('1')
    expect(currentSelectedId.value).toBe('1')
    restored.clearSelection()
    expect(selectedIds.value.size).toBe(0)
    expect(currentSelectedId.value).toBeNull()
  })
})

import { beforeEach, describe, expect, it } from 'vitest'
import { createDefaultFilterConfig } from '@/composables/requestFilterConfig'
import { requestListFilterStore } from './requestListFilters'

describe('requestListFilterStore', () => {
  beforeEach(() => {
    requestListFilterStore.active.value = null
  })

  it('returns undefined before any filter is remembered', () => {
    expect(requestListFilterStore.takeInitial()).toBeUndefined()
  })

  it('restores remembered filters for a remounted request list', () => {
    const filters = createDefaultFilterConfig()
    filters.advancedSearch = {
      ...filters.advancedSearch,
      term: 'FilterNeedle',
      fields: { ...filters.advancedSearch.fields, requestBody: true }
    }
    requestListFilterStore.remember(filters)
    filters.advancedSearch.term = 'changed-after-remember'

    const restored = requestListFilterStore.takeInitial()
    expect(restored?.advancedSearch?.term).toBe('FilterNeedle')
    expect(restored?.advancedSearch?.fields.requestBody).toBe(true)
    expect(restored).not.toBe(filters)
  })
})

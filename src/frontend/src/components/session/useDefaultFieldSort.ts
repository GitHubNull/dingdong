import type { SessionDefaultField } from '@/services/api/sessionTypes'

export type DefaultFieldSortKey = 'name' | 'position' | 'expression' | 'source'
export type DefaultFieldSortDir = 'asc' | 'desc'

export interface DefaultFieldSortState {
  key: DefaultFieldSortKey | null
  dir: DefaultFieldSortDir
}

export const DEFAULT_FIELD_SORT: DefaultFieldSortState = { key: null, dir: 'asc' }

/** 三态循环：点击新列→升序；同列→降序；再点→恢复原始顺序。 */
export function cycleDefaultFieldSort(
  state: DefaultFieldSortState,
  key: DefaultFieldSortKey
): DefaultFieldSortState {
  if (state.key !== key) return { key, dir: 'asc' }
  if (state.dir === 'asc') return { key, dir: 'desc' }
  return { ...DEFAULT_FIELD_SORT }
}

function sortValue(
  field: SessionDefaultField,
  key: DefaultFieldSortKey,
  locationLabel: (field: SessionDefaultField) => string
): string {
  switch (key) {
    case 'name':
      return field.name
    case 'position':
      return locationLabel(field)
    case 'expression':
      return field.expression
    case 'source':
      return field.builtin ? 'builtin' : 'custom'
  }
}

/** 排序副本；未设排序列时保持原始顺序（sortOrder 顺序）。 */
export function sortDefaultFields(
  fields: SessionDefaultField[],
  state: DefaultFieldSortState,
  locationLabel: (field: SessionDefaultField) => string
): SessionDefaultField[] {
  if (!state.key) return fields
  const factor = state.dir === 'asc' ? 1 : -1
  return [...fields].sort(
    (a, b) =>
      sortValue(a, state.key as DefaultFieldSortKey, locationLabel).localeCompare(
        sortValue(b, state.key as DefaultFieldSortKey, locationLabel)
      ) * factor
  )
}

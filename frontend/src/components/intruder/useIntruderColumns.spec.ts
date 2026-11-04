import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref } from 'vue'

import { useIntruderColumns } from './useIntruderColumns'

const STORAGE_KEY = 'dingdong_intruder_columns'

// 测试环境为 node（无 jsdom）：提供内存版 localStorage 桩
const memoryStore = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (key: string) => (memoryStore.has(key) ? (memoryStore.get(key) ?? null) : null),
  setItem: (key: string, value: string) => void memoryStore.set(key, String(value)),
  removeItem: (key: string) => void memoryStore.delete(key),
  clear: () => memoryStore.clear()
})

function makeColumns(matchNames: string[], extractNames: string[], showPayloadHits: boolean) {
  return useIntruderColumns({
    matchNames: computed(() => matchNames),
    extractNames: computed(() => extractNames),
    showPayloadHits: computed(() => showPayloadHits)
  })
}

describe('useIntruderColumns', () => {
  beforeEach(() => {
    memoryStore.clear()
  })

  it('列定义顺序：基础列 + 逐规则 match + hits + extract + error', () => {
    const columns = makeColumns(['not found', 'uid='], ['token'], true)
    const kinds = columns.columns.value.map((column) => column.kind)
    expect(kinds).toEqual([
      'index',
      'payloads',
      'status',
      'length',
      'duration',
      'match',
      'match',
      'hits',
      'extract',
      'error'
    ])
    expect(columns.columns.value[5].label).toBe('not found')
    expect(columns.columns.value[5].matchIndex).toBe(0)
  })

  it('常驻列不可隐藏，其余列可切换', () => {
    const columns = makeColumns([], [], false)
    expect(columns.canToggle('index')).toBe(false)
    expect(columns.canToggle('payloads')).toBe(false)
    expect(columns.canToggle('status')).toBe(false)
    expect(columns.canToggle('duration')).toBe(true)
    expect(columns.canToggle('error')).toBe(true)
    columns.toggle('index')
    expect(columns.isVisible('index')).toBe(true)
  })

  it('toggle 后 gridTemplateColumns 与可见列同步，并持久化', () => {
    const columns = makeColumns(['a'], [], false)
    columns.toggle('duration')
    expect(columns.isVisible('duration')).toBe(false)
    expect(columns.hasHidden.value).toBe(true)
    const visibleKeys = columns.visibleColumns.value.map((column) => column.kind)
    expect(visibleKeys).not.toContain('duration')
    expect(columns.gridTemplateColumns.value).toBe(
      columns.visibleColumns.value.map((column) => column.width).join(' ')
    )
    const stored = JSON.parse(memoryStore.get(STORAGE_KEY) ?? '{}')
    expect(stored.duration).toBe(true)
  })

  it('隐藏持久化在重建后恢复', () => {
    memoryStore.set(STORAGE_KEY, JSON.stringify({ error: true }))
    const columns = makeColumns([], [], false)
    expect(columns.isVisible('error')).toBe(false)
    expect(columns.hasHidden.value).toBe(true)
  })

  it('showPayloadHits=false 时不产出 hits 列', () => {
    const columns = makeColumns([], [], false)
    expect(columns.columns.value.map((column) => column.kind)).not.toContain('hits')
    const withHits = makeColumns([], [], true)
    expect(withHits.columns.value.map((column) => column.kind)).toContain('hits')
  })

  it('match/extract 列跟随规则名动态增减', () => {
    const matchNames = ref(['a'])
    const extractNames = ref<string[]>([])
    const columns = useIntruderColumns({
      matchNames: computed(() => matchNames.value),
      extractNames: computed(() => extractNames.value),
      showPayloadHits: computed(() => false)
    })
    expect(columns.columns.value.filter((column) => column.kind === 'match')).toHaveLength(1)
    matchNames.value = ['a', 'b']
    expect(columns.columns.value.filter((column) => column.kind === 'match')).toHaveLength(2)
    extractNames.value = ['x']
    expect(columns.columns.value.filter((column) => column.kind === 'extract')).toHaveLength(1)
  })
})

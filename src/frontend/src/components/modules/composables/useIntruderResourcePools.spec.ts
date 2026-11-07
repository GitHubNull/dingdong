import { beforeEach, describe, expect, it, vi } from 'vitest'

import { POOL_STORAGE_KEY, defaultPoolPreset } from '@/components/intruder/intruderPoolStorage'

const memoryStore = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (key: string) => (memoryStore.has(key) ? (memoryStore.get(key) ?? null) : null),
  setItem: (key: string, value: string) => void memoryStore.set(key, String(value)),
  removeItem: (key: string) => void memoryStore.delete(key),
  clear: () => memoryStore.clear()
})

async function loadComposable() {
  vi.resetModules()
  const module = await import('./useIntruderResourcePools')
  return module.useIntruderResourcePools()
}

function flushPersistence() {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

describe('useIntruderResourcePools', () => {
  beforeEach(() => {
    memoryStore.clear()
  })

  it('新建预设分配递增 id 并保留字段', async () => {
    const pools = await loadComposable()
    expect(pools.presets.value).toEqual([])
    const first = pools.addPreset({ name: '池 1', concurrency: 8, delayMs: 200 })
    const second = pools.addPreset({ name: '池 2' })
    expect(first.id).toBe('pool-1')
    expect(second.id).toBe('pool-2')
    expect(pools.presets.value.map((preset) => preset.name)).toEqual(['池 1', '池 2'])
    expect(pools.presets.value[0].concurrency).toBe(8)
  })

  it('启用互斥：activeId 指向最新启用的预设', async () => {
    const pools = await loadComposable()
    const first = pools.addPreset({ name: '池 1' })
    const second = pools.addPreset({ name: '池 2' })
    pools.setActive(first.id)
    expect(pools.activeId.value).toBe(first.id)
    expect(pools.activePreset.value?.name).toBe('池 1')
    pools.setActive(second.id)
    expect(pools.activeId.value).toBe(second.id)
    expect(pools.activePreset.value?.name).toBe('池 2')
    pools.setActive('missing')
    expect(pools.activeId.value).toBeNull()
    pools.setActive(second.id)
    pools.setActive(null)
    expect(pools.activeId.value).toBeNull()
  })

  it('删除启用中的预设会取消关联，其余预设保留', async () => {
    const pools = await loadComposable()
    const first = pools.addPreset({ name: '池 1' })
    const second = pools.addPreset({ name: '池 2' })
    pools.setActive(first.id)
    pools.removePreset(first.id)
    expect(pools.activeId.value).toBeNull()
    expect(pools.presets.value.map((preset) => preset.id)).toEqual([second.id])
  })

  it('presetToPool 剥离 id 并保留下发字段', async () => {
    const pools = await loadComposable()
    const preset = pools.addPreset({
      ...defaultPoolPreset('池 3'),
      concurrency: 6,
      delayMs: 150,
      delayMode: 'increment',
      incrementStepMs: 80,
      autoThrottle: true,
      throttleStatuses: [429]
    })
    expect(pools.presetToPool(preset)).toEqual({
      name: '池 3',
      concurrency: 6,
      delayMs: 150,
      delayMode: 'increment',
      incrementStepMs: 80,
      autoThrottle: true,
      throttleStatuses: [429]
    })
  })

  it('持久化为 v2 对象并保留 activeId', async () => {
    const pools = await loadComposable()
    const preset = pools.addPreset({ name: '池 1' })
    pools.setActive(preset.id)
    await flushPersistence()
    const stored = JSON.parse(memoryStore.get(POOL_STORAGE_KEY) ?? '{}') as {
      version?: number
      activeId?: string | null
      presets?: Array<{ id: string }>
    }
    expect(stored.version).toBe(2)
    expect(stored.activeId).toBe(preset.id)
    expect(stored.presets?.[0]?.id).toBe(preset.id)
  })

  it('读取旧版裸数组并迁移为 activeId:null', async () => {
    memoryStore.set(
      POOL_STORAGE_KEY,
      JSON.stringify([{ ...defaultPoolPreset('旧池'), id: 'pool-7', concurrency: 9 }])
    )
    const pools = await loadComposable()
    expect(pools.activeId.value).toBeNull()
    expect(pools.presets.value).toHaveLength(1)
    expect(pools.presets.value[0]).toMatchObject({ id: 'pool-7', name: '旧池', concurrency: 9 })
  })
})

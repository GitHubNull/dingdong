import { describe, expect, it, vi } from 'vitest'

import { defaultPoolPreset } from '@/components/intruder/intruderPoolStorage'

async function loadComposable() {
  vi.resetModules()
  const module = await import('./useIntruderResourcePools')
  return module.useIntruderResourcePools()
}

describe('useIntruderResourcePools', () => {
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

  it('重建后不恢复旧预设（会话态只存内存）', async () => {
    const pools = await loadComposable()
    pools.addPreset({ name: '池 1' })
    const rebuilt = await loadComposable()
    expect(rebuilt.presets.value).toEqual([])
  })
})

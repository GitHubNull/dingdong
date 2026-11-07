import { describe, expect, it } from 'vitest'

import {
  defaultPoolPreset,
  parsePoolStorage,
  sanitizePoolPreset,
  serializePoolStorage,
  type PoolPreset
} from './intruderPoolStorage'

function preset(patch: Partial<PoolPreset> = {}): PoolPreset {
  return {
    ...defaultPoolPreset(),
    id: 'pool-1',
    name: '池 1',
    ...patch
  }
}

describe('intruderPoolStorage', () => {
  it('空值与损坏 JSON 安全回退', () => {
    expect(parsePoolStorage(null)).toEqual({ version: 2, activeId: null, presets: [] })
    expect(parsePoolStorage('{oops')).toEqual({ version: 2, activeId: null, presets: [] })
    expect(parsePoolStorage('{"presets":{}}')).toEqual({ version: 2, activeId: null, presets: [] })
  })

  it('旧版裸数组迁移为 activeId:null', () => {
    const raw = JSON.stringify([preset(), preset({ id: 'pool-2', name: '池 2', concurrency: 8 })])
    const state = parsePoolStorage(raw)
    expect(state.version).toBe(2)
    expect(state.activeId).toBeNull()
    expect(state.presets.map((item) => item.id)).toEqual(['pool-1', 'pool-2'])
  })

  it('v2 往返并保留 activeId', () => {
    const state = {
      version: 2 as const,
      activeId: 'pool-2',
      presets: [preset(), preset({ id: 'pool-2', name: '池 2' })]
    }
    expect(parsePoolStorage(serializePoolStorage(state))).toEqual(state)
  })

  it('悬空 activeId 被丢弃', () => {
    const raw = serializePoolStorage({
      version: 2,
      activeId: 'gone',
      presets: [preset()]
    })
    expect(parsePoolStorage(raw).activeId).toBeNull()
  })

  it('重复 id 只保留首个，非法字段被裁剪', () => {
    const raw = JSON.stringify({
      version: 2,
      activeId: 'pool-1',
      presets: [
        { id: 'pool-1', name: '  A  ', concurrency: 99, delayMs: -5, delayMode: 'bogus', throttleStatuses: [429, 429, 99] },
        { id: 'pool-1', name: 'dup' },
        { id: '', name: 'no id' }
      ]
    })
    const state = parsePoolStorage(raw)
    expect(state.presets).toHaveLength(1)
    expect(state.presets[0]).toMatchObject({
      id: 'pool-1',
      name: 'A',
      concurrency: 32,
      delayMs: 0,
      delayMode: 'fixed',
      throttleStatuses: [429]
    })
  })

  it('sanitize 接受缺省字段并补齐默认值', () => {
    expect(sanitizePoolPreset({ id: 'pool-9' })).toMatchObject({
      id: 'pool-9',
      name: '池',
      concurrency: 4,
      delayMs: 0,
      delayMode: 'fixed',
      incrementStepMs: 100,
      autoThrottle: false,
      throttleStatuses: [429, 503]
    })
    expect(sanitizePoolPreset(null)).toBeNull()
    expect(sanitizePoolPreset({ name: 'no id' })).toBeNull()
  })
})

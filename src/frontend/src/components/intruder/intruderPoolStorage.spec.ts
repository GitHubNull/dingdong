import { describe, expect, it } from 'vitest'

import { defaultPoolPreset } from './intruderPoolStorage'

describe('intruderPoolStorage', () => {
  it('默认资源池预设字段齐全', () => {
    const preset = defaultPoolPreset('池 1')
    expect(preset).toMatchObject({
      id: '',
      name: '池 1',
      concurrency: 4,
      delayMs: 0,
      delayMode: 'fixed',
      incrementStepMs: 100,
      autoThrottle: false
    })
    expect(preset.throttleStatuses).toBeDefined()
    expect(preset.throttleStatuses?.length).toBeGreaterThan(0)
  })
})

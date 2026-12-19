import { describe, expect, it } from 'vitest'

import { HOOK_POINTS, LIVE_HOOKS } from '@/services/api/pipelineTypes'
import { HOOK_MAP_STEPS, hookStep, isStepPassed } from './hookMap'

describe('hookMap', () => {
  it('步骤顺序与 HOOK_POINTS 一致且索引连续', () => {
    expect(HOOK_MAP_STEPS.map((step) => step.hook)).toEqual(HOOK_POINTS)
    expect(HOOK_MAP_STEPS.map((step) => step.index)).toEqual([0, 1, 2, 3, 4])
    expect(HOOK_MAP_STEPS.map((step) => step.phase)).toEqual([
      'send',
      'send',
      'receive',
      'receive',
      'receive'
    ])
  })

  it('live 标记与真实触发钩子一致，留位钩子不标记 live', () => {
    for (const step of HOOK_MAP_STEPS) {
      expect(step.live).toBe(LIVE_HOOKS.includes(step.hook))
    }
    expect(hookStep('postSend').live).toBe(false)
    expect(hookStep('postDisplay').live).toBe(false)
    expect(hookStep('preDisplay').live).toBe(true)
  })

  it('hookStep 返回对应步骤，isStepPassed 仅标记当前位置之前的步骤', () => {
    const current = hookStep('preDisplay')
    expect(HOOK_MAP_STEPS.filter((step) => isStepPassed(step, current.hook)).map((s) => s.hook)).toEqual([
      'preSend',
      'postSend',
      'postReceive'
    ])
    expect(isStepPassed(current, current.hook)).toBe(false)
    expect(isStepPassed(hookStep('postDisplay'), current.hook)).toBe(false)
  })
})

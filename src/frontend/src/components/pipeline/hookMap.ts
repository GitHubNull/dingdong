/**
 * 钩子生命周期地图的纯数据与定位逻辑：
 * 顺序与 pipelineTypes.HOOK_POINTS 一致，live 状态与后端真实挂点保持一致。
 */

import { HOOK_POINTS, LIVE_HOOKS, type HookPoint } from '@/services/api/pipelineTypes'

export type HookPhase = 'send' | 'receive'

export interface HookMapStep {
  hook: HookPoint
  index: number
  phase: HookPhase
  live: boolean
}

export const HOOK_MAP_STEPS: HookMapStep[] = HOOK_POINTS.map((hook, index) => ({
  hook,
  index,
  phase: index < 2 ? 'send' : 'receive',
  live: LIVE_HOOKS.includes(hook)
}))

export function hookStep(hook: HookPoint): HookMapStep {
  return HOOK_MAP_STEPS.find((step) => step.hook === hook) ?? HOOK_MAP_STEPS[0]
}

/** 画布顶部迷你位置条：当前钩子之前的段标为已过，当前段高亮。 */
export function isStepPassed(step: HookMapStep, current: HookPoint): boolean {
  return step.index < hookStep(current).index
}

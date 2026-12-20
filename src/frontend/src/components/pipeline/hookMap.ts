/**
 * 钩子生命周期地图的纯数据与定位逻辑：
 * 只包含 5 个自动生命周期钩子（不含 manual 手动执行），live 状态与后端真实挂点保持一致。
 */

import { LIFECYCLE_HOOKS, LIVE_HOOKS, type LifecycleHook, type HookPoint } from '@/services/api/pipelineTypes'

export type HookPhase = 'send' | 'receive'

export interface HookMapStep {
  hook: LifecycleHook
  index: number
  phase: HookPhase
  live: boolean
}

export const HOOK_MAP_STEPS: HookMapStep[] = LIFECYCLE_HOOKS.map((hook, index) => ({
  hook,
  index,
  phase: index < 2 ? 'send' : 'receive',
  live: LIVE_HOOKS.includes(hook)
}))

export function isLifecycleHook(hook: HookPoint): hook is LifecycleHook {
  return hook !== 'manual'
}

export function hookStep(hook: LifecycleHook): HookMapStep {
  return HOOK_MAP_STEPS.find((step) => step.hook === hook) ?? HOOK_MAP_STEPS[0]
}

/** 画布顶部迷你位置条：当前钩子之前的段标为已过，当前段高亮。 */
export function isStepPassed(step: HookMapStep, current: LifecycleHook): boolean {
  return step.index < hookStep(current).index
}

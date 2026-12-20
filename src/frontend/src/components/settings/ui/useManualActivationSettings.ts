/**
 * 手动流水线激活模式的设置页读写：
 * 与流水线模块「手动执行」分组共享同一份分层配置；
 * 保存只改 manualActivation 字段（基线仅取用户级，缺失用默认空配置，不复制项目级覆盖），不触碰图与脚本；
 * 切到互斥激活时保留第一张启用的手动图、停用其余启用手动图（与流水线侧栏语义一致）；
 * 项目级存在覆盖时通过 projectOverride 提示设置页仅影响用户级。
 */

import { ref } from 'vue'

import { apiService } from '@/services/api'
import {
  defaultPipelineConfig,
  type ManualActivationMode,
  type PipelineConfig
} from '@/services/api/pipelineTypes'
import { pipelineStore } from '@/stores/pipeline'
import { notifyScopedSettingsChanged } from '@/utils/settingsEvents'

/** 互斥激活归一：保留第一张启用的手动图，其余停用；返回规范化配置与被停用数量。 */
export function normalizeExclusiveManualConfig(baseline: PipelineConfig): {
  config: PipelineConfig
  disabled: number
} {
  const graphs = Array.isArray(baseline.graphs) ? baseline.graphs : []
  let seen = false
  let disabled = 0
  const nextGraphs = graphs.map((graph) => {
    if (graph.hook !== 'manual' || !graph.enabled) return graph
    if (seen) {
      disabled += 1
      return { ...graph, enabled: false }
    }
    seen = true
    return graph
  })
  return {
    config: { ...baseline, manualActivation: 'exclusive', graphs: nextGraphs },
    disabled
  }
}

export function useManualActivationSettings() {
  const mode = ref<ManualActivationMode>('multi')
  const loaded = ref(false)
  const projectOverride = ref(false)

  async function load(): Promise<void> {
    try {
      const dto = await apiService.getScopedSettings('pipeline')
      const user = dto?.user as PipelineConfig | null | undefined
      projectOverride.value = dto?.project !== null && dto?.project !== undefined
      mode.value = user?.manualActivation === 'exclusive' ? 'exclusive' : 'multi'
    } catch {
      mode.value = 'multi'
      projectOverride.value = false
    } finally {
      loaded.value = true
    }
  }

  async function save(next: ManualActivationMode): Promise<number> {
    const dto = await apiService.getScopedSettings('pipeline')
    // 设置页只写用户级：基线仅取用户级（缺失用默认空配置），绝不把项目级覆盖复制成用户级。
    const baseline = (dto?.user ?? defaultPipelineConfig()) as PipelineConfig
    let payload: PipelineConfig = { ...baseline, manualActivation: next }
    let disabled = 0
    if (next === 'exclusive') {
      const normalized = normalizeExclusiveManualConfig(baseline)
      payload = normalized.config
      disabled = normalized.disabled
    }
    const saved = await apiService.saveScopedSettings('pipeline', 'user', payload)
    projectOverride.value = saved?.project !== null && saved?.project !== undefined
    mode.value = next
    if (!projectOverride.value) pipelineStore.adoptExternalManualActivation(next)
    notifyScopedSettingsChanged('pipeline')
    return disabled
  }

  return { mode, loaded, projectOverride, load, save }
}

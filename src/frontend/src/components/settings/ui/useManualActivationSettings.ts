/**
 * 手动流水线激活模式（pipeline.yaml 的 manualActivation）的设置页读写：
 * 与流水线模块「手动执行」分组共享同一份分层配置；
 * 保存只改 manualActivation 字段（基线取最新用户级，缺失回退生效值），不触碰图与脚本。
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

export function useManualActivationSettings() {
  const mode = ref<ManualActivationMode>('multi')
  const loaded = ref(false)

  async function load(): Promise<void> {
    try {
      const dto = await apiService.getScopedSettings('pipeline')
      const effective = dto?.effective as PipelineConfig | undefined
      mode.value = effective?.manualActivation === 'exclusive' ? 'exclusive' : 'multi'
    } catch {
      mode.value = 'multi'
    } finally {
      loaded.value = true
    }
  }

  async function save(next: ManualActivationMode): Promise<void> {
    const dto = await apiService.getScopedSettings('pipeline')
    const baseline = (dto?.user ?? dto?.effective ?? defaultPipelineConfig()) as PipelineConfig
    await apiService.saveScopedSettings('pipeline', 'user', {
      ...baseline,
      manualActivation: next
    })
    mode.value = next
    pipelineStore.adoptExternalManualActivation(next)
    notifyScopedSettingsChanged('pipeline')
  }

  return { mode, loaded, load, save }
}

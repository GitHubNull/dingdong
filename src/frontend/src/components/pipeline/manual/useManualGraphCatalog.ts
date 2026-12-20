/**
 * 手动图选择公共逻辑：打开弹窗时拉取最新 `getScopedSettings('pipeline')` 的
 * effective 配置（不用 pipelineStore 草稿），并提供 dirty 警告与保存草稿动作。
 */

import { ref, watch, type Ref } from 'vue'

import { apiService, normalizePipelineConfig } from '@/services/api'
import type { PipelineConfig, ScopedSettingsDto } from '@/services/api'
import { pipelineStore } from '@/stores/pipeline'

export type ManualGraphScopeSource = 'project' | 'user' | 'default'

export function useManualGraphCatalog(active: () => boolean) {
  const loading = ref(false)
  const loaded = ref(false)
  const error = ref('')
  const dto = ref<ScopedSettingsDto | null>(null)
  const effective = ref<PipelineConfig | null>(null)
  const savingDraft = ref(false)
  let loadToken = 0

  const dirty = pipelineStore.dirty
  const scope = pipelineStore.scope as Ref<'user' | 'project'>

  const messageOf = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause))

  async function load(): Promise<void> {
    const token = ++loadToken
    loading.value = true
    error.value = ''
    try {
      const next = await apiService.getScopedSettings('pipeline')
      if (token !== loadToken) return
      dto.value = next
      effective.value = normalizePipelineConfig((next?.effective ?? {}) as PipelineConfig)
      loaded.value = true
    } catch (cause) {
      if (token !== loadToken) return
      error.value = messageOf(cause)
      effective.value = null
    } finally {
      if (token === loadToken) loading.value = false
    }
  }

  async function saveDraft(): Promise<boolean> {
    if (savingDraft.value) return false
    savingDraft.value = true
    try {
      const saved = await pipelineStore.save()
      if (saved) await load()
      return saved
    } finally {
      savingDraft.value = false
    }
  }

  function sourceOf(): ManualGraphScopeSource {
    const value = dto.value
    if (!value) return 'default'
    if (value.project !== null && value.project !== undefined) return 'project'
    if (value.user !== null && value.user !== undefined) return 'user'
    return 'default'
  }

  /** 当前草稿保存作用域为 user，但项目级存在覆盖（保存用户级不会改变生效值）。 */
  function projectShadowsDraft(): boolean {
    const value = dto.value
    return (
      dirty.value &&
      scope.value === 'user' &&
      value?.project !== null &&
      value?.project !== undefined
    )
  }

  watch(active, (open) => {
    if (open) void load()
  })

  return { loading, loaded, error, dto, effective, dirty, scope, savingDraft, load, saveDraft, sourceOf, projectShadowsDraft }
}

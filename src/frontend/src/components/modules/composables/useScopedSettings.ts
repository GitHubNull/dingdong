/**
 * 双作用域设置页通用逻辑：目标层级（用户全局 / 当前项目）草稿基线与保存、清除项目覆盖。
 * 保存后置目标模块的内存快照失效并广播事件，使已挂载的模块面板读到新有效配置。
 */

import { computed, inject, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { SETTINGS_DEFAULT_SCOPE } from '@/components/modules/settings/settingsContext'
import { toast } from '@/composables/useToast'
import type { ScopedKind, ScopedSettingsDto, SettingsScope, TrafficConfig } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'
import { trafficStore } from '@/stores/traffic'
import { mockStore } from '@/stores/mock'
import { scopeStore } from '@/stores/scope'
import { notifyScopedSettingsChanged } from '@/utils/settingsEvents'

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function useScopedSettings(kind: ScopedKind) {
  const { t } = useI18n()
  const defaultScope = inject(SETTINGS_DEFAULT_SCOPE, null)
  const scope = ref<SettingsScope>(defaultScope?.value ?? 'user')
  const dto = ref<ScopedSettingsDto | null>(null)
  const loading = ref(true)
  const saving = ref(false)
  const clearing = ref(false)

  const projectOverride = computed(() => !!dto.value?.project)

  /** 当前选中层级的原始配置；该层缺失时回退有效值，作为保存时的草稿基线。 */
  const levelConfig = computed<unknown>(() => {
    const data = dto.value
    if (!data) return null
    const level = scope.value === 'user' ? data.user : data.project
    return level ?? data.effective
  })

  async function refreshModules(next: ScopedSettingsDto): Promise<void> {
    if (kind === 'traffic') trafficStore.syncConfig(next.effective as TrafficConfig)
    else if (kind === 'mock') await mockStore.load()
    else if (kind === 'scope') await scopeStore.reload()
    notifyScopedSettingsChanged(kind)
  }

  async function load(): Promise<void> {
    loading.value = true
    try {
      dto.value = await ipcApiService.getScopedSettings(kind)
      if (dto.value.warnings.length) toast.warning(dto.value.warnings.join('；'))
    } catch (cause) {
      toast.error(t('settings.scope.loadFailed', { message: messageOf(cause) }))
    } finally {
      loading.value = false
    }
  }

  async function save(config: unknown): Promise<boolean> {
    if (saving.value) return false
    saving.value = true
    try {
      const next = await ipcApiService.saveScopedSettings(kind, scope.value, config)
      dto.value = next
      await refreshModules(next)
      toast.success(t('settings.scope.saved'))
      return true
    } catch (cause) {
      toast.error(t('settings.scope.saveFailed', { message: messageOf(cause) }))
      return false
    } finally {
      saving.value = false
    }
  }

  async function clearProject(): Promise<boolean> {
    if (clearing.value) return false
    clearing.value = true
    try {
      const next = await ipcApiService.clearScopedProject(kind)
      dto.value = next
      await refreshModules(next)
      toast.success(t('settings.scope.projectCleared'))
      return true
    } catch (cause) {
      toast.error(t('settings.scope.clearFailed', { message: messageOf(cause) }))
      return false
    } finally {
      clearing.value = false
    }
  }

  onMounted(() => {
    void load()
  })

  return {
    scope,
    dto,
    loading,
    saving,
    clearing,
    projectOverride,
    levelConfig,
    load,
    save,
    clearProject
  }
}
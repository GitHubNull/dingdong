import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { FilterScript } from '@/services/api'
import { ipcApiService } from '@/services/api'

export function useFilterScriptLibrary() {
  const { t } = useI18n()
  const scripts = ref<FilterScript[]>([])
  const busy = ref(false)

  async function run<T>(operation: () => Promise<T>): Promise<T> {
    if (busy.value) throw new Error(t('request.toast.scriptBusy'))
    busy.value = true
    try {
      return await operation()
    } finally {
      busy.value = false
    }
  }

  async function refreshLibrary(): Promise<void> {
    scripts.value = await run(() => ipcApiService.getFilterScriptLibrary())
  }

  async function saveScript(script: FilterScript): Promise<FilterScript> {
    const saved = await run(() => ipcApiService.upsertFilterScript(script))
    scripts.value = [...scripts.value.filter(item => item.id !== saved.id), saved]
    return saved
  }

  async function setScriptEnabled(id: string, enabled: boolean): Promise<void> {
    scripts.value = await run(() => ipcApiService.setFilterScriptEnabled(id, enabled))
  }

  async function deleteScript(id: string): Promise<void> {
    await run(() => ipcApiService.deleteFilterScript(id))
    scripts.value = scripts.value.filter(item => item.id !== id)
  }

  async function clearEnabledScript(): Promise<void> {
    const active = scripts.value.find(item => item.enabled)
    if (active) await setScriptEnabled(active.id, false)
  }

  async function prepareLibraryForApply(id: string, dirty: boolean, enabled: boolean): Promise<void> {
    if (!enabled || dirty || !id) {
      await clearEnabledScript()
      return
    }
    const selected = scripts.value.find(item => item.id === id)
    if (selected && !selected.enabled) await setScriptEnabled(id, true)
  }

  return { scripts, busy, refreshLibrary, saveScript, setScriptEnabled, deleteScript,
    clearEnabledScript, prepareLibraryForApply }
}

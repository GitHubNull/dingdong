import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { toast } from '@/composables/useToast'
import { projectStore } from '@/stores/project'

export const MIN_BACKUP_MINUTES = 1
export const MAX_BACKUP_MINUTES = 90
const DEFAULT_BACKUP_MINUTES = 15

export interface ProjectBackupForm {
  enabled: boolean
  intervalMinutes: number
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function useProjectBackupSettings() {
  const { t } = useI18n()
  const loading = ref(true)
  const saving = ref(false)
  const form = reactive<ProjectBackupForm>({
    enabled: true,
    intervalMinutes: DEFAULT_BACKUP_MINUTES
  })

  const temporary = computed(() => projectStore.info.value?.temporary === true)

  const backupPath = computed(() => {
    const path = projectStore.info.value?.path
    if (!path || temporary.value) return ''
    return `${path}.backup`
  })

  function syncFromStore(): void {
    const settings = projectStore.settings.value
    if (!settings) return
    form.enabled = settings.backupEnabled
    form.intervalMinutes = Math.round(settings.backupIntervalSeconds / 60)
  }

  async function load(): Promise<void> {
    loading.value = true
    try {
      await projectStore.init()
      syncFromStore()
    } catch (cause) {
      toast.error(t('settings.projectBackup.loadFailed', { msg: messageOf(cause) }))
    } finally {
      loading.value = false
    }
  }

  async function save(): Promise<void> {
    const minutes = Math.round(Number(form.intervalMinutes))
    if (!Number.isFinite(minutes) || minutes < MIN_BACKUP_MINUTES || minutes > MAX_BACKUP_MINUTES) {
      toast.warning(t('settings.projectBackup.invalidRange'))
      return
    }
    saving.value = true
    try {
      const saved = await projectStore.saveSettings({
        backupEnabled: form.enabled,
        backupIntervalSeconds: minutes * 60
      })
      form.enabled = saved.backupEnabled
      form.intervalMinutes = Math.round(saved.backupIntervalSeconds / 60)
      toast.success(t('settings.projectBackup.saved'))
    } catch (cause) {
      toast.error(t('settings.projectBackup.saveFailed', { msg: messageOf(cause) }))
    } finally {
      saving.value = false
    }
  }

  onMounted(() => {
    void load()
  })

  return {
    loading,
    saving,
    form,
    temporary,
    backupPath,
    load,
    save
  }
}

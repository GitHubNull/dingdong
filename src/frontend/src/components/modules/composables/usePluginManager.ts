import { useI18n } from 'vue-i18n'

import { apiService } from '@/services/api'
import { pluginsStore } from '@/stores/plugins'
import { toast } from '@/composables/useToast'

export function usePluginManager() {
  const { t } = useI18n()
  async function addPlugin(): Promise<void> {
    try {
      const path = await apiService.openFileDialog([
        {
          name: t('plugins.manager.fileFilter'),
          extensions: ['go', 'yaml', 'yml', 'json']
        }
      ])
      if (!path) return
      const added = await pluginsStore.add(path)
      toast.success(t('plugins.manager.added', { name: added.name }))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
  }

  async function removePlugin(id: string): Promise<void> {
    try {
      await pluginsStore.remove(id)
      toast.success(t('plugins.manager.removed'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
  }

  async function toggleEnabled(id: string, enabled: boolean): Promise<void> {
    try {
      await pluginsStore.setEnabled(id, enabled)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
  }

  async function changePriority(id: string, priority: number): Promise<void> {
    try {
      await pluginsStore.setPriority(id, priority)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
      await pluginsStore.load()
    }
  }

  async function reloadPlugin(id: string): Promise<void> {
    try {
      await pluginsStore.reload(id)
      toast.success(t('plugins.manager.reloaded'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
  }

  return { addPlugin, removePlugin, toggleEnabled, changePriority, reloadPlugin }
}

import { apiService } from '@/services/api'
import { pluginsStore } from '@/stores/plugins'
import { toast } from '@/composables/useToast'

export function usePluginManager() {
  async function addPlugin(): Promise<void> {
    try {
      const path = await apiService.openFileDialog([
        { name: '叮咚插件', extensions: ['go', 'json'] }
      ])
      if (!path) return
      const added = await pluginsStore.add(path)
      toast.success(`插件 ${added.name} 已添加`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
  }

  async function removePlugin(id: string): Promise<void> {
    try {
      await pluginsStore.remove(id)
      toast.success('插件已移除')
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
      toast.success('插件已重载')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
  }

  return { addPlugin, removePlugin, toggleEnabled, changePriority, reloadPlugin }
}

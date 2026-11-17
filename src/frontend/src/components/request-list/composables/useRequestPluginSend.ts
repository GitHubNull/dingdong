import { computed, type Ref } from 'vue'
import type { RequestItem } from '@/services/api'
import {
  sendRequestsToPlugin,
  usePluginSendTargets,
  type PluginSendTarget
} from '@/composables/pluginSendTargets'

interface RequestPluginSendOptions {
  selectedIds: Ref<Set<string>>
  selectedItems: Ref<RequestItem[]>
  contextMenu: Ref<{ request: RequestItem | null }>
  closeContextMenu: () => void
}

/** 右键菜单「发送到插件」接线：多选时发送全部选中请求，否则发送右键请求。 */
export function useRequestPluginSend(options: RequestPluginSendOptions) {
  const { pluginTargets: allTargets } = usePluginSendTargets()
  const pluginTargets = computed(() =>
    allTargets.value.filter(
      (target) => !target.singleSelectionOnly || options.selectedIds.value.size <= 1
    )
  )
  const handleSendToPlugin = (target: PluginSendTarget) => {
    const requests =
      options.selectedIds.value.size > 1
        ? options.selectedItems.value
        : options.contextMenu.value.request
          ? [options.contextMenu.value.request]
          : []
    void sendRequestsToPlugin(target, requests)
    options.closeContextMenu()
  }
  return { pluginTargets, handleSendToPlugin }
}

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
  const pluginTargets = computed(() => {
    const selectionCount = options.selectedIds.value.size
    const hint =
      selectionCount > 1
        ? ` [${options.selectedItems.value.filter(isScanableRequest).length}/${
            options.selectedItems.value.length
          } 可扫描]`
        : ''
    return allTargets.value
      .filter((target) => !target.singleSelectionOnly || selectionCount <= 1)
      .map((target) => ({ ...target, hint }))
  })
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

const TEXT_CONTENT_TYPES = new Set([
  'application/json',
  'application/ld+json',
  'application/hal+json',
  'application/problem+json',
  'application/x-ndjson',
  'application/graphql',
  'application/x-www-form-urlencoded',
  'application/xml',
  'application/javascript'
])

function isScanableRequest(request: RequestItem): boolean {
  const mediaType = (request.contentType || '').toLowerCase().split(';')[0].trim()
  if (!mediaType) return true
  if (mediaType.startsWith('text/') || TEXT_CONTENT_TYPES.has(mediaType)) return true
  if (mediaType.endsWith('+json') || mediaType.endsWith('+xml')) return true
  return false
}

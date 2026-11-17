import { computed } from 'vue'
import { i18n } from '@/i18n'
import { apiService, type RequestItem } from '@/services/api'
import { pluginsStore } from '@/stores/plugins'
import { useToast } from './useToast'

/** 「发送到插件」目标：来自已启用且运行中、声明了可触发动作的插件。 */
export interface PluginSendTarget {
  pluginId: string
  actionId: string
  name: string
  icon?: string | null
}

/** 发送契约：优先用插件声明的 submitTask 动作，未声明则退回首个动作。 */
export function pluginSendActionOf(plugin: {
  actions: { id: string; title: string }[]
}): string | null {
  if (!plugin.actions.length) return null
  return plugin.actions.find((action) => action.id === 'submitTask')?.id ?? plugin.actions[0].id
}

export function usePluginSendTargets() {
  pluginsStore.ensureLoaded()
  pluginsStore.subscribe()
  const pluginTargets = computed<PluginSendTarget[]>(() =>
    pluginsStore.plugins.value
      .filter((plugin) => plugin.enabled && plugin.status === 'running' && plugin.actions.length > 0)
      .map((plugin) => ({
        pluginId: plugin.id,
        actionId: pluginSendActionOf(plugin) as string,
        name: plugin.name,
        icon: plugin.icon
      }))
  )
  return { pluginTargets }
}

interface PluginSendSummary {
  sent: number
  failed: number
}

/** 逐条发送（每条独立 5s action 预算），汇总 toast；返回计数供调用方使用。 */
export async function sendRequestsToPlugin(
  target: PluginSendTarget,
  requests: RequestItem[]
): Promise<PluginSendSummary> {
  if (!requests.length) return { sent: 0, failed: 0 }
  const results = await Promise.allSettled(
    requests.map((request) =>
      apiService.sendRequestToPlugin(target.pluginId, target.actionId, Number(request.id))
    )
  )
  const summary: PluginSendSummary = { sent: 0, failed: 0 }
  for (const result of results) {
    const value = result.status === 'fulfilled' ? (result.value as { ok?: boolean }) : undefined
    if (value && value.ok !== false) summary.sent += 1
    else summary.failed += 1
  }
  notifyPluginSendResult(target, summary)
  return summary
}

function notifyPluginSendResult(target: PluginSendTarget, summary: PluginSendSummary): void {
  const { t } = i18n.global
  const toast = useToast()
  const message = t('traffic.send.pluginResult', {
    plugin: target.name,
    sent: summary.sent,
    failed: summary.failed
  })
  if (summary.failed === 0) toast.success(message)
  else if (summary.sent === 0) toast.error(message)
  else toast.warning(message)
}

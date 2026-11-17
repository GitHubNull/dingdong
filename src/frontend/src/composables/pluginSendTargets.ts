import { computed } from 'vue'
import { i18n } from '@/i18n'
import { apiService, type RequestItem } from '@/services/api'
import { copyTextToClipboard } from '@/services/pluginBridge'
import { navigationStore } from '@/stores/navigation'
import { pluginsStore } from '@/stores/plugins'
import { useToast } from './useToast'

/** 「发送到插件」目标：来自已启用且运行中、声明了可触发动作的插件。 */
export interface PluginSendTarget {
  pluginId: string
  actionId: string
  name: string
  icon?: string | null
  singleSelectionOnly: boolean
  openWorkspace: boolean
  /** 多选时的可扫描统计提示（宿主按内容类型启发式）。 */
  hint?: string
}

interface PluginActionShape {
  id: string
  title: string
  sendTarget?: boolean
  singleSelectionOnly?: boolean
  openWorkspace?: boolean
}

/** 发送契约：优先用插件声明的 submitTask 动作，未声明则退回首个动作。 */
export function pluginSendActionOf(plugin: { actions: PluginActionShape[] }): string | null {
  if (!plugin.actions.length) return null
  return plugin.actions.find((action) => action.id === 'submitTask')?.id ?? plugin.actions[0].id
}

export function usePluginSendTargets() {
  pluginsStore.ensureLoaded()
  pluginsStore.subscribe()
  const pluginTargets = computed<PluginSendTarget[]>(() =>
    pluginsStore.plugins.value
      .filter((plugin) => plugin.enabled && plugin.status === 'running' && plugin.actions.length > 0)
      .flatMap((plugin) => {
        const sendActions = plugin.actions.filter((action) => action.sendTarget)
        if (sendActions.length > 0) {
          return sendActions.map((action) => ({
            pluginId: plugin.id,
            actionId: action.id,
            name: `${plugin.name} · ${action.title}`,
            icon: plugin.icon,
            singleSelectionOnly: action.singleSelectionOnly === true,
            openWorkspace: action.openWorkspace === true
          }))
        }
        const fallback = pluginSendActionOf(plugin)
        return fallback
          ? [
              {
                pluginId: plugin.id,
                actionId: fallback,
                name: plugin.name,
                icon: plugin.icon,
                singleSelectionOnly: false,
                openWorkspace: false
              }
            ]
          : []
      })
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
  let copyText = ''
  for (const result of results) {
    const value = result.status === 'fulfilled' ? (result.value as PluginActionValue) : undefined
    if (value && value.ok !== false) {
      summary.sent += 1
      if (!copyText && typeof value.data?.copyText === 'string') copyText = value.data.copyText
    } else {
      summary.failed += 1
    }
  }
  if (copyText) void copyTextToClipboard(copyText).catch(() => {})
  if (target.openWorkspace && summary.sent > 0) {
    navigationStore.openModule('plugins')
    navigationStore.openPluginTab(target.pluginId)
  }
  notifyPluginSendResult(target, summary)
  return summary
}

interface PluginActionValue {
  ok?: boolean
  data?: { copyText?: unknown }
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

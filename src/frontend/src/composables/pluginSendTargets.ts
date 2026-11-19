import { computed } from 'vue'
import { i18n } from '@/i18n'
import { apiService, type RequestItem } from '@/services/api'
import { copyTextToClipboard } from '@/services/pluginBridge'
import { navigationStore } from '@/stores/navigation'
import { openPluginDialog, type PluginDialogDirective } from '@/stores/pluginDialog'
import { pluginsStore } from '@/stores/plugins'
import { useToast } from './useToast'

/** 「发送到插件」目标：来自已启用且运行中、声明了可触发动作的插件。 */
export interface PluginSendTarget {
  pluginId: string
  pluginName: string
  actionId: string
  /** 菜单展示用短标题（动作标题）。 */
  label: string
  /** 完整 `插件 · 动作`，toast 等场景使用。 */
  name: string
  /** 右键菜单分组名；空表示不分组。 */
  group?: string | null
  icon?: string | null
  singleSelectionOnly: boolean
  openWorkspace: boolean
  /** 插件是否有自定义 UI（弹窗指令仅在 hasUi 时生效）。 */
  hasUi: boolean
  /** 多选时的可扫描统计；由菜单模型填充。 */
  hint?: { scanable: number; total: number }
}

interface PluginActionShape {
  id: string
  title: string
  group?: string | null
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
            pluginName: plugin.name,
            actionId: action.id,
            label: action.title,
            name: `${plugin.name} · ${action.title}`,
            group: action.group ?? null,
            icon: plugin.icon,
            singleSelectionOnly: action.singleSelectionOnly === true,
            openWorkspace: action.openWorkspace === true,
            hasUi: plugin.hasUi
          }))
        }
        const fallback = pluginSendActionOf(plugin)
        const fallbackAction = fallback
          ? plugin.actions.find((action) => action.id === fallback)
          : undefined
        return fallback
          ? [
              {
                pluginId: plugin.id,
                pluginName: plugin.name,
                actionId: fallback,
                label: fallbackAction?.title ?? plugin.name,
                name: plugin.name,
                group: null,
                icon: plugin.icon,
                singleSelectionOnly: false,
                openWorkspace: false,
                hasUi: plugin.hasUi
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

/** 提取插件 action 返回值中的弹窗指令（`data.ddDialog`）；无指令返回 null。 */
export function extractDialogDirective(value: unknown): PluginDialogDirective | null {
  if (!value || typeof value !== 'object') return null
  const outcome = value as { ok?: unknown; data?: unknown }
  if (outcome.ok === false) return null
  const directive = (outcome.data as { ddDialog?: unknown } | null | undefined)?.ddDialog
  if (!directive || typeof directive !== 'object' || Array.isArray(directive)) return null
  return directive as PluginDialogDirective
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
  let dialogDirective: PluginDialogDirective | null = null
  const dialogRequestIds: number[] = []
  for (const [index, result] of results.entries()) {
    const value = result.status === 'fulfilled' ? (result.value as PluginActionValue) : undefined
    if (value && value.ok !== false) {
      summary.sent += 1
      dialogRequestIds.push(Number(requests[index].id))
      if (!copyText && typeof value.data?.copyText === 'string') copyText = value.data.copyText
      if (!dialogDirective) dialogDirective = extractDialogDirective(value)
    } else {
      summary.failed += 1
    }
  }
  if (copyText) void copyTextToClipboard(copyText).catch(() => {})
  if (dialogDirective && target.hasUi) {
    openPluginDialog({
      pluginId: target.pluginId,
      pluginName: target.pluginName,
      actionId: target.actionId,
      actionTitle: target.label,
      requestIds: dialogRequestIds,
      directive: dialogDirective
    })
  } else if (target.openWorkspace && summary.sent > 0) {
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

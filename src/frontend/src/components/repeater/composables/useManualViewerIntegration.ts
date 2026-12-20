/**
 * HttpMessageViewer 的手动流水线集成逻辑（拆出控制 SFC 行数）：
 * 当前请求各侧 ephemeral 结果、可见性登记、一次性激活令牌消费与右键打开执行弹窗。
 */

import { computed, onBeforeUnmount, watch, type Ref } from 'vue'

import type { RequestItem } from '@/services/api'
import { pipelineManual, type ManualResultEntry } from '@/stores/pipelineManual'

export type ViewerManualSide = 'request' | 'response'
export type ViewerDisplayMode = 'raw' | 'pretty' | 'hex' | 'render' | 'pipeline'

export function useManualViewerIntegration(options: {
  allowManualPipeline: () => boolean
  request: () => RequestItem | null | undefined
  response: () => RequestItem | null | undefined
  activeTab: Ref<'request' | 'response'>
  requestDisplayMode: Ref<ViewerDisplayMode>
  responseDisplayMode: Ref<ViewerDisplayMode>
}) {
  const requestManualEntry = computed<ManualResultEntry | null>(() => {
    const request = options.request()
    if (!options.allowManualPipeline() || !request) return null
    return pipelineManual.getResult(request.id, 'request')
  })
  const responseManualEntry = computed<ManualResultEntry | null>(() => {
    const request = options.request()
    if (!options.allowManualPipeline() || !request || !options.response()) return null
    return pipelineManual.getResult(request.id, 'response')
  })

  // 可见性登记：同一请求多查看器引用计数不误注销；切走/卸载注销并作废未消费令牌
  const manualVisibleKey = computed(() => {
    const request = options.request()
    return options.allowManualPipeline() && request ? String(request.id) : ''
  })
  watch(
    manualVisibleKey,
    (next, previous) => {
      if (previous) pipelineManual.unregisterVisible(previous)
      if (next) pipelineManual.registerVisible(next)
    },
    { immediate: true }
  )
  onBeforeUnmount(() => {
    if (manualVisibleKey.value) pipelineManual.unregisterVisible(manualVisibleKey.value)
  })

  // 一次性激活令牌消费：运行成功且该请求仍可见时切到对应侧并选中 pipeline 页签
  watch(
    () =>
      manualVisibleKey.value ? pipelineManual.pendingActivationFor(manualVisibleKey.value) : null,
    (pending) => {
      if (!pending || !manualVisibleKey.value) return
      const consumed = pipelineManual.consumeActivation(manualVisibleKey.value)
      if (!consumed) return
      if (consumed.side === 'request') {
        options.activeTab.value = 'request'
        options.requestDisplayMode.value = 'pipeline'
      } else {
        options.activeTab.value = 'response'
        options.responseDisplayMode.value = 'pipeline'
      }
    },
    { immediate: true }
  )

  function openManualRun(side: ViewerManualSide): void {
    const request = options.request()
    if (!options.allowManualPipeline() || !request) return
    pipelineManual.openRunDialog(request, side)
  }

  return { requestManualEntry, responseManualEntry, manualVisibleKey, openManualRun }
}

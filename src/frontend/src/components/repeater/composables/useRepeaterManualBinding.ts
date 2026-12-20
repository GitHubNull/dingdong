/**
 * 重放器手动绑定逻辑（拆出控制 RepeaterContentPanel 行数）：
 * 绑定条状态、更换/解除绑定、绑定本地阻止错误识别与提示文本。
 */

import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import type { ManualPipelineBinding, PipelineGraph, RequestItem } from '@/services/api'
import { parseManualPipelineBlockedError } from '@/services/api/manualPipeline'
import { pipelineManual } from '@/stores/pipelineManual'

export function useRepeaterManualBinding(options: {
  request: () => RequestItem | null | undefined
  emitUpdateRequest: (request: RequestItem) => void
}) {
  const { t } = useI18n()
  const blockedNotice = ref<{ reason: string; graph: string } | null>(null)
  const manualBinding = computed<ManualPipelineBinding | null>(
    () => options.request()?.manualPipeline ?? null
  )
  const hasManualBinding = computed(() => Boolean(manualBinding.value))

  const blockedText = computed(() => {
    const notice = blockedNotice.value
    if (!notice) return ''
    const graph = notice.graph.trim()
    const reason = notice.reason.trim()
    return graph && !reason.includes(graph)
      ? t('repeater.blocked.withGraph', { graph, reason })
      : reason
  })

  function clearBlockedNotice(): void {
    blockedNotice.value = null
  }

  /** 识别后端本地阻止错误（带 MANUAL_PIPELINE_BLOCKED: 前缀）；非阻止错误返回 false。 */
  function handleReplayError(error: unknown): boolean {
    const blockedReason = parseManualPipelineBlockedError(error)
    if (blockedReason === null) return false
    const binding = manualBinding.value
    blockedNotice.value = {
      reason: blockedReason,
      graph: binding?.encryptGraphName || binding?.encryptGraphId || ''
    }
    return true
  }

  function changeManualBinding(): void {
    const request = options.request()
    const binding = manualBinding.value
    if (!request || !binding) return
    pipelineManual.openBindingDialog({
      mode: 'change',
      sourceRequest: request,
      result: null,
      currentEncryptGraphId: binding.encryptGraphId,
      onPick: (graph: PipelineGraph) => applyNewEncryptGraph(graph)
    })
  }

  function applyNewEncryptGraph(graph: PipelineGraph): void {
    const request = options.request()
    const binding = manualBinding.value
    if (!request || !binding) return
    clearBlockedNotice()
    options.emitUpdateRequest({
      ...request,
      manualPipeline: {
        ...binding,
        encryptGraphId: graph.id,
        encryptGraphName: graph.name || graph.id
      }
    })
  }

  function unbindManualRequest(): void {
    const request = options.request()
    if (!request) return
    clearBlockedNotice()
    // 显式携带 manualPipeline 键（值为 undefined）：handleUpdateRequest 据此识别为主动解除。
    options.emitUpdateRequest({ ...request, manualPipeline: undefined })
  }

  return {
    manualBinding,
    hasManualBinding,
    blockedNotice,
    blockedText,
    clearBlockedNotice,
    handleReplayError,
    changeManualBinding,
    unbindManualRequest
  }
}

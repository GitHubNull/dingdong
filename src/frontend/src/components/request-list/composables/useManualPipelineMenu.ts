/**
 * 右键菜单手动流水线条目逻辑（拆出控制 RequestContextMenu 行数）：
 * 打开菜单时拉取生效配置；恰好一张匹配侧启用手动图时条目变为直接执行（不弹图选择框），
 * 否则保持「使用流水线处理…」交给父级打开全局执行弹窗。
 */

import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import type { PipelineManualSide, RequestItem } from '@/services/api'
import { pipelineManual } from '@/stores/pipelineManual'
import { toast } from '@/composables/useToast'
import { useManualGraphCatalog } from '@/components/pipeline/manual/useManualGraphCatalog'
import { eligibleManualGraphs } from '@/components/pipeline/manual/manualPipelineUtils'

export function useManualPipelineMenu(options: {
  show: () => boolean
  side: () => PipelineManualSide
  emitPicker: (request: RequestItem) => void
  beforeDirectRun?: (request: RequestItem) => void
}) {
  const { t } = useI18n()
  const catalog = useManualGraphCatalog(options.show)

  const directGraph = computed(() => {
    const graphs = eligibleManualGraphs(catalog.effective.value, options.side())
    return graphs.length === 1 ? graphs[0] : null
  })

  const label = computed(() => {
    const graph = directGraph.value
    if (!graph) return t('request.contextMenu.manualPipeline')
    const key =
      options.side() === 'request'
        ? 'pipeline.manual.contextMenu.directRequest'
        : 'pipeline.manual.contextMenu.directResponse'
    return t(key, { name: graph.name || graph.id })
  })

  const busy = ref(false)

  function run(request: RequestItem): void {
    const graph = directGraph.value
    if (!graph) {
      options.emitPicker(request)
      return
    }
    if (busy.value) return
    busy.value = true
    options.beforeDirectRun?.(request)
    void pipelineManual
      .runManual(
        { requestId: request.id, side: options.side(), graphId: graph.id },
        { graphId: graph.id, graphName: graph.name || graph.id }
      )
      .then((result) => {
        if (result.ok) return
        toast.error(
          result.error
            ? t('pipeline.manual.run.failedNode', { error: result.error })
            : t('pipeline.manual.run.failedGeneric')
        )
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error)
        toast.error(t('pipeline.manual.run.failedIpc', { message }))
      })
      .finally(() => {
        busy.value = false
      })
  }

  return { label, run }
}

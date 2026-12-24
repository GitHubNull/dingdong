/**
 * 流水线 YAML 导入导出：识别单图/整份配置、文件选择与保存、导入只进草稿。
 * 导出/导入内容可能含明文密钥，弹窗内必须展示明文警告。
 */

import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { ipcApiService } from '@/services/api/ipcApiService'
import { buildTimestampedFileName } from '@/stores/datetimeFormat'
import { pipelineStore } from '@/stores/pipeline'
import { toast } from '@/composables/useToast'

export type PipelineTransferKind = 'graph' | 'config'
export type PipelineImportMode = 'merge' | 'replace'
export type PipelineTransferTab = 'export' | 'import'

const YAML_FILTERS = [{ name: 'YAML', extensions: ['yaml', 'yml'] }]

export function detectTransferKind(text: string): PipelineTransferKind | null {
  if (/^\s*format:\s*dingdong-pipeline-graph\b/m.test(text)) return 'graph'
  if (/^\s*format:\s*dingdong-pipeline-config\b/m.test(text)) return 'config'
  const hasGraphs = /^graphs:/m.test(text)
  const hasGraph = /^graph:/m.test(text)
  if (hasGraphs) return 'config'
  if (hasGraph) return 'graph'
  return null
}

function decodeBase64Text(base64: string): string {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

function fileNameOf(path: string): string {
  const parts = path.split(/[\\/]/)
  return parts[parts.length - 1] || path
}

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

export function usePipelineTransfer() {
  const { t } = useI18n()
  const visible = ref(false)
  const tab = ref<PipelineTransferTab>('export')
  const exportKind = ref<PipelineTransferKind>('graph')
  const importMode = ref<PipelineImportMode>('merge')
  const importYaml = ref('')
  const importFileName = ref('')
  const detectedKind = ref<PipelineTransferKind | null>(null)
  const busy = ref(false)

  function openExport(): void {
    exportKind.value = pipelineStore.selectedGraph.value ? 'graph' : 'config'
    tab.value = 'export'
    visible.value = true
  }

  function openImport(): void {
    importYaml.value = ''
    importFileName.value = ''
    detectedKind.value = null
    importMode.value = 'merge'
    tab.value = 'import'
    visible.value = true
  }

  async function pickFile(): Promise<void> {
    try {
      const path = await ipcApiService.openFileDialog(YAML_FILTERS)
      if (!path) return
      const text = decodeBase64Text(await ipcApiService.readTextFile(path))
      const kind = detectTransferKind(text)
      if (!kind) {
        toast.error(t('pipeline.transfer.invalidFile'))
        return
      }
      importYaml.value = text
      importFileName.value = fileNameOf(path)
      detectedKind.value = kind
      importMode.value = 'merge'
    } catch (cause) {
      toast.error(t('pipeline.transfer.fileFailed', { message: messageOf(cause) }))
    }
  }

  async function confirmExport(): Promise<void> {
    if (busy.value) return
    const kind = exportKind.value
    const graphId = kind === 'graph' ? pipelineStore.selectedGraphId.value : undefined
    if (kind === 'graph' && !graphId) return
    busy.value = true
    try {
      const yaml = await pipelineStore.exportYaml(kind, graphId)
      const path = await ipcApiService.saveBinaryFile(new TextEncoder().encode(yaml), {
        defaultPath:
          kind === 'graph'
            ? buildTimestampedFileName('dingdong-pipeline-graph', 'yaml')
            : buildTimestampedFileName('dingdong-pipeline-config', 'yaml'),
        filters: YAML_FILTERS
      })
      if (!path) return
      toast.success(t('pipeline.transfer.exportSuccess'))
      visible.value = false
    } catch (cause) {
      toast.error(t('pipeline.transfer.exportFailed', { message: messageOf(cause) }))
    } finally {
      busy.value = false
    }
  }

  async function confirmImport(): Promise<void> {
    if (busy.value) return
    const yaml = importYaml.value
    const kind = detectedKind.value
    if (!yaml || !kind) return
    busy.value = true
    try {
      const mode = kind === 'config' ? importMode.value : 'merge'
      const outcome = await pipelineStore.importYaml(yaml, mode)
      const disabled = outcome.disabledGraphs ?? 0
      toast.success(
        disabled > 0
          ? t('pipeline.transfer.importSuccessDisabled', {
              graphs: outcome.importedGraphs,
              scripts: outcome.importedScripts,
              skippedGraphs: outcome.skippedGraphs,
              skippedScripts: outcome.skippedScripts,
              disabledGraphs: disabled
            })
          : t('pipeline.transfer.importSuccess', {
              graphs: outcome.importedGraphs,
              scripts: outcome.importedScripts,
              skippedGraphs: outcome.skippedGraphs,
              skippedScripts: outcome.skippedScripts
            })
      )
      visible.value = false
    } catch (cause) {
      toast.error(t('pipeline.transfer.importFailed', { message: messageOf(cause) }))
    } finally {
      busy.value = false
    }
  }

  return {
    visible,
    tab,
    exportKind,
    importMode,
    importYaml,
    importFileName,
    detectedKind,
    busy,
    openExport,
    openImport,
    pickFile,
    confirmExport,
    confirmImport
  }
}

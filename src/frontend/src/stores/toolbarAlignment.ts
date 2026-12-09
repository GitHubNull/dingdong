/**
 * 底部工具栏模块入口组对齐（左/中/右）。权威源为后端 config/ui.yaml 的
 * toolbarAlignment 字段；本模块是运行时单例：底栏拖拽与设置页读写同一 ref。
 */

import { ref } from 'vue'

import { i18n } from '@/i18n'
import { toast } from '@/composables/useToast'
import type { ToolbarAlignment } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'

export const toolbarAlignment = ref<ToolbarAlignment>('center')

export function normalizeToolbarAlignment(value: unknown): ToolbarAlignment {
  return value === 'left' || value === 'right' ? value : 'center'
}

/** 应用对齐到运行时（不持久化）。 */
export function applyToolbarAlignment(value: unknown): void {
  toolbarAlignment.value = normalizeToolbarAlignment(value)
}

/** 底栏拖拽入口：立即应用并整份持久化到 ui.yaml，失败回退。 */
export async function setToolbarAlignment(next: ToolbarAlignment): Promise<void> {
  const prev = toolbarAlignment.value
  if (next === prev) return
  toolbarAlignment.value = next
  try {
    const settings = await ipcApiService.getUiSettings()
    await ipcApiService.saveUiSettings({ ...settings, toolbarAlignment: next })
  } catch (error) {
    toolbarAlignment.value = prev
    const message = error instanceof Error ? error.message : String(error)
    toast.error(i18n.global.t('layout.toolbarAlign.saveFailed', { message }))
  }
}

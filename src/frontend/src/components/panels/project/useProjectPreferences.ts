/**
 * 工程偏好（临时目录、名称模板、最近工程显示数量）的表单逻辑：
 * 工程设置弹窗与「套件 → 工程与临时文件」设置页共用。
 */

import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { projectStore } from '@/stores/project'
import type { ProjectSettings, ProjectSettingsInput } from '@/services/api/projectTypes'

export const DEFAULT_TEMP_NAME_TEMPLATE = '%Y-%m%d-%H%M%S'
export const RECENT_LIMIT_MIN = 1
export const RECENT_LIMIT_MAX = 50

export function useProjectPreferences() {
  const { t } = useI18n()
  const tempDir = ref('')
  const template = ref(DEFAULT_TEMP_NAME_TEMPLATE)
  const recentLimit = ref<number | undefined>(9)
  const preview = ref('')
  const previewError = ref('')
  const dirError = ref('')
  const active = ref(false)
  let previewTimer: ReturnType<typeof setTimeout> | null = null
  let previewSeq = 0

  watch(template, () => {
    if (!active.value) return
    if (previewTimer) clearTimeout(previewTimer)
    previewTimer = setTimeout(() => void updatePreview(), 300)
  })

  function applySettings(settings: ProjectSettings | null): void {
    tempDir.value = settings?.temporaryProjectDir ?? ''
    template.value = settings?.temporaryProjectNameTemplate ?? DEFAULT_TEMP_NAME_TEMPLATE
    recentLimit.value = settings?.recentProjectsDisplayLimit ?? 9
    previewError.value = ''
    dirError.value = ''
    active.value = true
    void updatePreview()
  }

  async function updatePreview(): Promise<void> {
    const seq = ++previewSeq
    try {
      const name = await projectStore.previewTempName(template.value)
      if (seq !== previewSeq) return
      preview.value = name
      previewError.value = ''
    } catch (cause) {
      if (seq !== previewSeq) return
      preview.value = ''
      const message = cause instanceof Error ? cause.message : String(cause)
      previewError.value = t('common.project.settingsDialog.invalidTemplate') + message
    }
  }

  async function chooseDirectory(): Promise<void> {
    try {
      const path = await projectStore.pickDirectory()
      if (path) tempDir.value = path
      dirError.value = ''
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause)
      dirError.value = t('common.project.errors.pickDirFail') + message
    }
  }

  function resetDefaultDir(): void {
    tempDir.value = ''
  }

  function resetDefaultTemplate(): void {
    template.value = DEFAULT_TEMP_NAME_TEMPLATE
    void updatePreview()
  }

  function buildInput(): ProjectSettingsInput {
    const limit = Math.round(recentLimit.value ?? 9)
    return {
      temporaryProjectDir: tempDir.value.trim(),
      temporaryProjectNameTemplate: template.value.trim(),
      recentProjectsDisplayLimit: Math.min(RECENT_LIMIT_MAX, Math.max(RECENT_LIMIT_MIN, limit))
    }
  }

  function deactivate(): void {
    active.value = false
    if (previewTimer) clearTimeout(previewTimer)
  }

  return {
    tempDir,
    template,
    recentLimit,
    preview,
    previewError,
    dirError,
    applySettings,
    updatePreview,
    chooseDirectory,
    resetDefaultDir,
    resetDefaultTemplate,
    buildInput,
    deactivate
  }
}
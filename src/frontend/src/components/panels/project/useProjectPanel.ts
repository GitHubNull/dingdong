import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { apiService } from '@/services/api'
import { useToast } from '@/composables/useToast'
import { filenameStamp, formatDateTime } from '@/stores/datetimeFormat'
import { projectStore } from '@/stores/project'
import type { CreateProjectInput, ProjectSettingsInput } from '@/services/api/projectTypes'

const FILTERS = [{ name: '叮咚工程', extensions: ['ddproj'] }]

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

function safeBaseName(name: string): string {
  const base = name.trim().replace(/[\\/:*?"<>|]/g, '-')
  return base || 'project'
}

export function useProjectPanel() {
  const { t } = useI18n()
  const toast = useToast()
  const info = projectStore.info
  const settings = projectStore.settings
  const busy = ref(false)
  const newVisible = ref(false)
  const settingsVisible = ref(false)
  const openConfirmVisible = ref(false)
  const pendingOpenPath = ref('')

  const isTemporary = computed(() => Boolean(info.value?.temporary))
  const configOverrides = computed(() => info.value?.configFiles ?? [])
  const lastSavedText = computed(() => {
    const value = info.value?.lastSavedAt ?? info.value?.updatedAt ?? ''
    return value ? formatDate(value) : '-'
  })

  function formatDate(value: string): string {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? value : formatDateTime(date)
  }

  function shortPath(value: string): string {
    if (value.length <= 46) return value
    return `...${value.slice(-45)}`
  }

  async function refresh(): Promise<void> {
    try {
      await projectStore.refresh()
    } catch (cause) {
      toast.error(t('common.project.errors.loadFail') + messageOf(cause))
    }
  }

  function openNewDialog(): void {
    newVisible.value = true
  }

  function openSettingsDialog(): void {
    settingsVisible.value = true
  }

  async function pickOpenPath(): Promise<void> {
    try {
      const path = await apiService.openFileDialog(FILTERS)
      if (!path) return
      pendingOpenPath.value = path
      openConfirmVisible.value = true
    } catch (cause) {
      toast.error(t('common.project.confirm.openFail') + messageOf(cause))
    }
  }

  async function confirmOpen(): Promise<void> {
    if (!pendingOpenPath.value) return
    busy.value = true
    projectStore.beginOperation('open')
    try {
      await projectStore.openProject(pendingOpenPath.value)
      openConfirmVisible.value = false
      projectStore.finishOperation()
      window.location.reload()
    } catch (cause) {
      projectStore.finishOperation()
      toast.error(t('common.project.confirm.openFail') + messageOf(cause))
    } finally {
      busy.value = false
    }
  }

  async function chooseSavePath(): Promise<string> {
    return apiService.chooseSavePath(
      `${safeBaseName(info.value?.name ?? 'project')}-${filenameStamp()}.ddproj`,
      FILTERS
    )
  }

  async function save(): Promise<void> {
    if (isTemporary.value) {
      await saveAs()
      return
    }
    busy.value = true
    projectStore.beginOperation('save')
    try {
      await projectStore.save()
      toast.success(t('common.project.saveOk'))
    } catch (cause) {
      toast.error(t('common.project.errors.saveFail') + messageOf(cause))
    } finally {
      projectStore.finishOperation()
      busy.value = false
    }
  }

  async function saveAs(): Promise<void> {
    try {
      const path = await chooseSavePath()
      if (!path) return
      busy.value = true
      projectStore.beginOperation('saveAs')
      await projectStore.saveAs(path)
      toast.success(t('common.project.saveOk'))
    } catch (cause) {
      toast.error(t('common.project.errors.saveAsFail') + messageOf(cause))
    } finally {
      projectStore.finishOperation()
      busy.value = false
    }
  }

  async function createProject(input: CreateProjectInput): Promise<void> {
    busy.value = true
    projectStore.beginOperation('create')
    try {
      await projectStore.newProject(input)
      newVisible.value = false
      projectStore.finishOperation()
      window.location.reload()
    } catch (cause) {
      projectStore.finishOperation()
      toast.error(t('common.project.newDialog.createFail') + messageOf(cause))
    } finally {
      busy.value = false
    }
  }

  async function saveSettings(input: ProjectSettingsInput): Promise<void> {
    busy.value = true
    try {
      await projectStore.saveSettings(input)
      toast.success(t('common.project.settingsDialog.saved'))
    } catch (cause) {
      toast.error(t('common.project.settingsDialog.saveFail') + messageOf(cause))
    } finally {
      busy.value = false
    }
  }

  async function pinConfigs(): Promise<void> {
    busy.value = true
    try {
      await projectStore.pinConfigs()
      toast.success(t('common.project.settingsDialog.pinDone'))
    } catch (cause) {
      toast.error(t('common.project.errors.pinFail') + messageOf(cause))
    } finally {
      busy.value = false
    }
  }

  async function clearRecent(): Promise<void> {
    try {
      await projectStore.clearRecent()
      toast.success(t('common.project.settingsDialog.clearRecentDone'))
    } catch (cause) {
      toast.error(t('common.project.settingsDialog.saveFail') + messageOf(cause))
    }
  }

  async function pickDirectory(): Promise<string> {
    try {
      return await projectStore.pickDirectory()
    } catch (cause) {
      toast.error(t('common.project.errors.pickDirFail') + messageOf(cause))
      return ''
    }
  }

  async function previewName(template: string): Promise<string> {
    return projectStore.previewTempName(template)
  }

  async function openRecent(path: string): Promise<void> {
    pendingOpenPath.value = path
    openConfirmVisible.value = true
  }

  return {
    info,
    settings,
    busy,
    newVisible,
    settingsVisible,
    openConfirmVisible,
    pendingOpenPath,
    isTemporary,
    configOverrides,
    lastSavedText,
    formatDate,
    shortPath,
    refresh,
    openNewDialog,
    openSettingsDialog,
    pickOpenPath,
    confirmOpen,
    save,
    saveAs,
    createProject,
    saveSettings,
    pinConfigs,
    clearRecent,
    pickDirectory,
    previewName,
    openRecent
  }
}

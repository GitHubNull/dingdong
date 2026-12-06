<template>
  <div class="project-panel">
    <section class="project-summary">
      <div class="panel-header">
        <div class="panel-title">
          <RiProjectorLine size="16" />
          <span>{{ t('common.project.title') }}</span>
        </div>
        <div class="header-actions">
          <button
            type="button"
            class="icon-btn"
            :title="t('common.project.actions.refresh')"
            :aria-label="t('common.project.actions.refresh')"
            @click="refresh"
          >
            <RiRefreshLine size="15" />
          </button>
          <button
            type="button"
            class="icon-btn"
            :title="t('common.project.actions.settings')"
            :aria-label="t('common.project.actions.settings')"
            @click="openSettingsDialog"
          >
            <RiSettings3Line size="15" />
          </button>
        </div>
      </div>

      <div v-if="info" class="project-card">
        <div class="name-row">
          <span class="project-name" :title="info.name">{{ info.name }}</span>
          <span v-if="isTemporary" class="badge temp">{{ t('common.project.status.temporary') }}</span>
          <span class="save-state" :class="saveStateClass">{{ saveStateText }}</span>
        </div>
        <div class="project-path" :title="info.path">{{ shortPath(info.path) }}</div>
        <div class="meta-grid">
          <div class="meta-item wide">
            <span class="meta-label">{{ t('common.project.createdAt') }}</span>
            <span class="meta-value">{{ formatDate(info.startTime) }}</span>
          </div>
          <div class="meta-item wide">
            <span class="meta-label">{{ t('common.project.lastSavedAt') }}</span>
            <span class="meta-value">{{ lastSavedText }}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">{{ t('common.project.revision') }}</span>
            <span class="meta-value">{{ info.revision }}</span>
          </div>
          <div class="meta-item">
            <span class="meta-label">{{ t('common.project.formatVersion') }}</span>
            <span class="meta-value">{{ info.formatVersion }}</span>
          </div>
        </div>
        <div class="config-line">
          <span class="meta-label">{{ t('common.project.infoFields.configOverrides') }}</span>
          <template v-if="configOverrides.length">
            <span v-for="file in configOverrides" :key="file" class="config-chip">{{ file }}</span>
          </template>
          <span v-else class="muted">{{ t('common.project.infoFields.noConfigOverrides') }}</span>
        </div>
        <div v-if="info.warning" class="warning">
          <RiErrorWarningLine size="14" />
          <span class="warning-text">{{ info.warning }}</span>
        </div>
      </div>

      <GEmpty v-else size="small" :description="t('common.project.empty')" />

      <div class="action-grid">
        <button type="button" class="action-btn primary" :disabled="busy" @click="openNewDialog">
          <RiAddLine size="15" />
          <span>{{ t('common.project.newProject') }}</span>
        </button>
        <button type="button" class="action-btn" :disabled="busy" @click="pickOpenPath">
          <RiFolderOpenLine size="15" />
          <span>{{ t('common.project.openProject') }}</span>
        </button>
        <button type="button" class="action-btn" :disabled="busy" @click="save">
          <RiSaveLine size="15" />
          <span>{{ t('common.project.saveProject') }}</span>
        </button>
        <button type="button" class="action-btn" :disabled="busy" @click="saveAs">
          <RiFileCopyLine size="15" />
          <span>{{ t('common.project.saveAs') }}</span>
        </button>
      </div>
    </section>

    <ProjectRecentList
      :projects="settings?.recentProjects ?? []"
      :limit="settings?.recentProjectsDisplayLimit ?? 9"
      :busy="busy"
      @open="openRecent"
      @new="openNewDialog"
      @open-picker="pickOpenPath"
    />

    <NewProjectDialog
      v-model="newVisible"
      :busy="busy"
      @create="createProject"
    />
    <ProjectSettingsDialog
      v-model="settingsVisible"
      :busy="busy"
      :settings="settings"
      @save="saveSettings"
      @pin="pinConfigs"
      @clear-recent="clearRecent"
    />
    <ProjectConfirmDialog
      v-model="openConfirmVisible"
      :busy="busy"
      :path="pendingOpenPath"
      @confirm="confirmOpen"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  RiAddLine,
  RiErrorWarningLine,
  RiFileCopyLine,
  RiFolderOpenLine,
  RiProjectorLine,
  RiRefreshLine,
  RiSaveLine,
  RiSettings3Line
} from '@remixicon/vue'

import NewProjectDialog from './project/NewProjectDialog.vue'
import ProjectConfirmDialog from './project/ProjectConfirmDialog.vue'
import ProjectRecentList from './project/ProjectRecentList.vue'
import ProjectSettingsDialog from './project/ProjectSettingsDialog.vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'
import { useProjectPanel } from './project/useProjectPanel'

const { t } = useI18n()
const {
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
  openRecent
} = useProjectPanel()

const saveStateText = computed(() => {
  if (info.value?.saving) return t('common.project.status.saving')
  if (info.value?.dirty) return t('common.project.status.unsaved')
  return t('common.project.status.saved')
})

const saveStateClass = computed(() => ({
  saving: Boolean(info.value?.saving),
  dirty: Boolean(info.value?.dirty) && !info.value?.saving
}))
</script>

<style scoped>
.project-panel {
  @apply flex h-full w-full flex-col gap-2 overflow-y-auto scrollbar-thin border-r border-gray-200 bg-gray-100 p-2;
}

.project-summary {
  @apply flex flex-none flex-col gap-2 rounded-lg border border-gray-200 bg-white p-2.5;
}

.panel-header {
  @apply flex items-center justify-between border-b border-gray-100 pb-2;
}

.panel-title {
  @apply flex items-center gap-1.5 text-sm font-semibold text-gray-800;
}

.header-actions {
  @apply flex items-center gap-1;
}

.icon-btn {
  @apply flex h-7 w-7 items-center justify-center rounded text-gray-500 hover:bg-gray-100 hover:text-gray-800;
}

.project-card {
  @apply flex flex-col gap-2 rounded border border-gray-200 bg-gray-50/70 p-2.5;
}

.name-row {
  @apply flex items-center gap-1.5;
}

.project-name {
  @apply min-w-0 flex-1 truncate text-sm font-semibold text-gray-900;
}

.badge {
  @apply shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium;
}

.badge.temp {
  @apply bg-amber-100 text-amber-700;
}

.save-state {
  @apply shrink-0 text-[11px] text-green-600;
}

.save-state.dirty {
  @apply text-amber-600;
}

.save-state.saving {
  @apply text-blue-600;
}

.project-path {
  @apply truncate text-[11px] text-gray-500;
}

.meta-grid {
  @apply grid grid-cols-2 gap-x-2 gap-y-1;
}

.meta-item {
  @apply flex min-w-0 flex-col;
}

.meta-item.wide {
  @apply col-span-2;
}

.meta-label {
  @apply text-[10px] text-gray-400;
}

.meta-value {
  @apply truncate text-[11px] text-gray-700;
}

.config-line {
  @apply flex flex-wrap items-center gap-1 border-t border-gray-200 pt-1.5;
}

.config-chip {
  @apply rounded bg-blue-50 px-1 py-0.5 text-[10px] text-blue-700;
}

.warning {
  @apply flex min-w-0 items-start gap-1 rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-700;
}

.warning-text {
  @apply min-w-0 break-all;
}

.muted {
  @apply text-[11px] text-gray-400;
}

.action-grid {
  @apply grid grid-cols-2 gap-1.5;
}

.action-btn {
  @apply flex items-center justify-center gap-1 rounded border border-gray-200 bg-white px-2 py-1.5 text-xs text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50;
}

.action-btn.primary {
  @apply border-blue-600 bg-blue-600 text-on-accent hover:bg-blue-700;
}
</style>

<template>
  <div v-if="info" class="project-status" :title="tooltip">
    <span class="project-dot" :class="dotClass"></span>
    <span class="project-name">{{ info.name }}</span>
    <span v-if="info.temporary" class="project-badge">{{ t('common.project.status.temporary') }}</span>
    <span class="project-state">{{ stateText }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { projectStore } from '@/stores/project'

const { t } = useI18n()
const info = projectStore.info

const stateText = computed(() => {
  if (!info.value) return ''
  if (info.value.saving) return t('common.project.status.saving')
  if (info.value.dirty) return t('common.project.status.unsaved')
  return t('common.project.status.saved')
})

const dotClass = computed(() => {
  if (!info.value) return ''
  if (info.value.saving) return 'saving'
  if (info.value.dirty) return 'dirty'
  return 'saved'
})

const tooltip = computed(() => {
  const project = info.value
  if (!project) return ''
  const parts = [project.path]
  if (project.lastSavedAt) parts.push(project.lastSavedAt)
  if (project.warning) parts.push(project.warning)
  return parts.join('\n')
})
</script>

<style scoped>
.project-status {
  @apply flex min-w-0 max-w-[320px] items-center gap-1.5 rounded px-2 py-1 text-xs text-gray-600;
}

.project-dot {
  @apply h-1.5 w-1.5 shrink-0 rounded-full bg-gray-400;
}

.project-dot.saved {
  @apply bg-green-500;
}

.project-dot.dirty {
  @apply bg-amber-500;
}

.project-dot.saving {
  @apply bg-blue-500;
}

.project-name {
  @apply truncate font-medium text-gray-700;
}

.project-badge {
  @apply shrink-0 rounded bg-amber-100 px-1 py-0.5 text-[10px] text-amber-700;
}

.project-state {
  @apply shrink-0 text-[11px] text-gray-400;
}
</style>

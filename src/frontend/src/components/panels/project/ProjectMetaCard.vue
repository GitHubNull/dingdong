<template>
  <div class="meta-card" :class="{ 'meta-card--dark': dark }">
    <div v-if="loading" class="meta-loading">
      <span class="skeleton skeleton-title" />
      <span class="skeleton skeleton-line" />
      <span class="skeleton skeleton-line short" />
    </div>

    <template v-else-if="peek">
      <div class="meta-name-row">
        <span class="meta-name" :title="displayName">{{ displayName }}</span>
        <span v-if="peek.temporary" class="badge tiny">
          {{ t('common.project.temporary') }}
        </span>
      </div>
      <div v-if="peek.description" class="meta-desc" :title="peek.description">
        {{ peek.description }}
      </div>

      <div class="meta-grid">
        <div v-if="peek.startTime" class="meta-item">
          <span class="meta-label">{{ t('common.project.createdAt') }}</span>
          <span class="meta-value">{{ formatTime(peek.startTime) }}</span>
        </div>
        <div v-if="peek.updatedAt" class="meta-item">
          <span class="meta-label">{{ t('common.project.updatedAt') }}</span>
          <span class="meta-value">{{ formatTime(peek.updatedAt) }}</span>
        </div>
        <div v-if="peek.lastOpenedAt" class="meta-item">
          <span class="meta-label">{{ t('common.project.lastOpenedAt') }}</span>
          <span class="meta-value">{{ formatTime(peek.lastOpenedAt) }}</span>
        </div>
        <div v-if="hasManifest" class="meta-item">
          <span class="meta-label">{{ t('common.project.revision') }}</span>
          <span class="meta-value">{{ peek.revision }}</span>
        </div>
        <div v-if="hasManifest" class="meta-item">
          <span class="meta-label">{{ t('common.project.formatVersion') }}</span>
          <span class="meta-value">{{ peek.formatVersion }}</span>
        </div>
        <div v-if="peek.appVersion" class="meta-item">
          <span class="meta-label">{{ t('common.project.appVersion') }}</span>
          <span class="meta-value">{{ peek.appVersion }}</span>
        </div>
        <div v-if="peek.fileSizeBytes !== null" class="meta-item">
          <span class="meta-label">{{ t('common.project.fileSize') }}</span>
          <span class="meta-value">{{ formatSize(peek.fileSizeBytes) }}</span>
        </div>
        <div v-if="peek.fileModifiedAt" class="meta-item">
          <span class="meta-label">{{ t('common.project.fileModifiedAt') }}</span>
          <span class="meta-value">{{ formatTime(peek.fileModifiedAt) }}</span>
        </div>
      </div>

      <div v-if="peek.client || peek.operator" class="meta-parties">
        <span v-if="peek.client" class="meta-party">
          {{ t('common.project.client') }}: {{ peek.client }}
        </span>
        <span v-if="peek.operator" class="meta-party">
          {{ t('common.project.operator') }}: {{ peek.operator }}
        </span>
      </div>

      <div v-if="peek.error" class="meta-error">
        <DdWarning size="12" />
        <span class="break-all">{{ peek.error }}</span>
      </div>

      <div class="meta-path-block">
        <span class="meta-label">{{ t('common.project.path') }}</span>
        <code class="meta-path break-all">{{ peek.path }}</code>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { formatDateTime } from '@/stores/datetimeFormat'
import { useI18n } from 'vue-i18n'
import { DdWarning } from '@/components/ui/icon/ddCompatIcons'
import type { ProjectFilePeek } from '@/services/api/projectTypes'

const props = defineProps<{
  peek: ProjectFilePeek | null
  loading: boolean
  dark?: boolean
}>()

const { t } = useI18n()

const hasManifest = computed(() => Boolean(props.peek && !props.peek.error))

const displayName = computed(() => {
  const peek = props.peek
  if (!peek) return ''
  if (peek.name) return peek.name
  const segments = peek.path.split(/[\\/]/).filter(Boolean)
  return segments.length ? segments[segments.length - 1] : peek.path
})

function formatTime(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : formatDateTime(date)
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KiB', 'MiB', 'GiB']
  let size = bytes
  let unit = 'B'
  for (const next of units) {
    if (size < 1024) break
    size /= 1024
    unit = next
  }
  return `${size.toFixed(size >= 100 ? 0 : 1)} ${unit}`
}
</script>

<style scoped>
.meta-card {
  @apply flex min-w-0 flex-col gap-1.5 text-xs;
}

.meta-card--dark {
  @apply text-gray-200;
}

.meta-name-row {
  @apply flex items-center gap-1.5;
}

.meta-name {
  @apply min-w-0 flex-1 truncate text-[13px] font-semibold text-gray-900;
}

.meta-card--dark .meta-name {
  @apply text-gray-50;
}

.badge {
  @apply shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium;
}

.badge.tiny {
  @apply bg-amber-100 text-amber-700;
}

.meta-desc {
  @apply truncate text-[11px] text-gray-500;
}

.meta-card--dark .meta-desc {
  @apply text-gray-400;
}

.meta-grid {
  @apply grid grid-cols-2 gap-x-3 gap-y-1;
}

.meta-item {
  @apply flex min-w-0 flex-col;
}

.meta-label {
  @apply text-[10px] text-gray-400;
}

.meta-card--dark .meta-label {
  @apply text-gray-500;
}

.meta-value {
  @apply truncate text-[11px] text-gray-700;
}

.meta-card--dark .meta-value {
  @apply text-gray-200;
}

.meta-parties {
  @apply flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-gray-500;
}

.meta-card--dark .meta-party {
  @apply text-gray-400;
}

.meta-error {
  @apply flex min-w-0 items-start gap-1 rounded bg-amber-50 px-1.5 py-1 text-[11px] text-amber-700;
}

.meta-card--dark .meta-error {
  @apply bg-amber-500/15 text-amber-300;
}

.meta-path-block {
  @apply flex min-w-0 flex-col gap-0.5 border-t pt-1.5;
  border-color: rgb(var(--c-gray-200));
}

.meta-card--dark .meta-path-block {
  border-color: rgb(var(--c-gray-700));
}

.meta-path {
  @apply rounded bg-gray-100 px-1.5 py-1 font-mono text-[11px] text-gray-600;
}

.meta-card--dark .meta-path {
  @apply bg-gray-800 text-gray-300;
}

.meta-loading {
  @apply flex flex-col gap-1.5;
}

.skeleton {
  @apply animate-pulse rounded bg-gray-200;
}

.meta-card--dark .skeleton {
  @apply bg-gray-700;
}

.skeleton-title {
  @apply h-3.5 w-1/2;
}

.skeleton-line {
  @apply h-3 w-full;
}

.skeleton-line.short {
  @apply w-2/3;
}
</style>

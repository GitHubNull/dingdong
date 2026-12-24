<template>
  <div class="recent-section">
    <div class="recent-header">
      <div class="section-title">
        <DdHistory size="14" />
        <span>{{ t('common.project.recent') }}</span>
      </div>
      <GSelect
        v-if="projects.length > 1"
        class="recent-sort"
        :model-value="sort"
        size="small"
        :disabled="busy"
        :title="t('common.project.recentSortTitle')"
        :options="sortOptions"
        @update:model-value="updateSort"
      />
    </div>

    <template v-if="projects.length > 1">
      <GSearchInput
        v-model="query"
        class="recent-search"
        size="sm"
        :show-settings="false"
        :disabled="busy"
        :placeholder="t('common.project.recentSearchPlaceholder')"
      />
      <div v-if="showCount" class="recent-count">
        {{ t('common.project.recentShowing', { count: visible.length, total: projects.length }) }}
      </div>
    </template>

    <div v-if="visible.length" class="recent-list">
      <GTooltip
        v-for="recent in visible"
        :key="recent.path"
        placement="right"
        :arrow="false"
        :width="340"
        class="recent-tip"
      >
        <button
          type="button"
          class="recent-item"
          :disabled="busy"
          @mouseenter="ensurePeek(recent.path)"
          @click="emit('open', recent.path)"
        >
          <DdFile size="13" class="recent-icon" />
          <span class="recent-body">
            <span class="recent-name">
              <span
                v-for="segment in segmentsOf(recent.name)"
                :key="segment.key"
                :class="{ 'recent-match': segment.match }"
              >{{ segment.text }}</span>
              <span v-if="recent.temporary" class="badge tiny">
                {{ t('common.project.status.temporary') }}
              </span>
            </span>
            <span class="recent-meta">{{ formatDate(recent.lastOpenedAt) }}</span>
          </span>
        </button>
        <template #content>
          <ProjectMetaCard
            :peek="peekCache.get(recent.path) ?? null"
            :loading="peekLoading.has(recent.path)"
            dark
          />
        </template>
      </GTooltip>
    </div>

    <div v-else-if="projects.length" class="recent-empty">
      <GEmpty size="small" :description="t('common.project.recentNoMatch')">
        <template #actions>
          <button type="button" class="recent-clear-search" @click="query = ''">
            {{ t('common.project.recentClearSearch') }}
          </button>
        </template>
      </GEmpty>
    </div>

    <div v-else class="recent-empty">
      <GEmpty size="small" :description="t('common.project.empty')">
        <template #actions>
          <GEmptyAction
            :icon="DdPlus"
            :label="t('common.project.newProject')"
            @click="!busy && emit('new')"
          />
          <GEmptyAction
            :icon="DdFolderOpen"
            :label="t('common.project.openProject')"
            @click="!busy && emit('openPicker')"
          />
        </template>
      </GEmpty>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { formatDateTime } from '@/stores/datetimeFormat'
import { useI18n } from 'vue-i18n'
import { DdFile, DdFolderOpen, DdHistory, DdPlus } from '@/components/ui/icon/ddCompatIcons'
import GSearchInput from 'dingdong-ui/components/form/GSearchInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GTooltip from 'dingdong-ui/components/feedback/GTooltip.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GEmptyAction from '@/components/common/ui/GEmptyAction.vue'
import { apiService } from '@/services/api'
import type { ProjectFilePeek, RecentProject } from '@/services/api/projectTypes'

import ProjectMetaCard from './ProjectMetaCard.vue'
import {
  filterAndSortRecentProjects,
  highlightSegments,
  type HighlightSegment,
  type RecentProjectSort
} from './recentProjects'

const props = defineProps<{
  projects: RecentProject[]
  limit: number
  busy: boolean
}>()

const emit = defineEmits<{
  open: [path: string]
  new: []
  openPicker: []
}>()

const { t } = useI18n()
const query = ref('')
const sort = ref<RecentProjectSort>('recent')
const peekCache = reactive(new Map<string, ProjectFilePeek>())
const peekLoading = reactive(new Set<string>())

function ensurePeek(path: string): void {
  if (peekCache.has(path) || peekLoading.has(path)) return
  peekLoading.add(path)
  apiService
    .peekProjectFile(path)
    .then((result) => peekCache.set(path, result))
    .catch(() => undefined)
    .finally(() => peekLoading.delete(path))
}

const sortOptions = computed(() => [
  { value: 'recent', label: t('common.project.recentSort.recent') },
  { value: 'oldest', label: t('common.project.recentSort.oldest') },
  { value: 'nameAsc', label: t('common.project.recentSort.nameAsc') },
  { value: 'nameDesc', label: t('common.project.recentSort.nameDesc') }
])

const visible = computed(() =>
  filterAndSortRecentProjects(props.projects, query.value, sort.value, props.limit)
)

const showCount = computed(
  () => Boolean(query.value.trim()) || props.projects.length > Math.max(1, props.limit)
)

function updateSort(value: string | number): void {
  sort.value = String(value) as RecentProjectSort
}

function segmentsOf(name: string): Array<HighlightSegment & { key: number }> {
  let offset = 0
  return highlightSegments(name, query.value).map((segment) => {
    const key = offset
    offset += segment.text.length
    return { ...segment, key }
  })
}

function formatDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : formatDateTime(date)
}
</script>

<style scoped>
.recent-section {
  @apply flex min-h-[180px] flex-1 flex-col gap-1 rounded-lg border border-gray-200 bg-white p-2.5;
}

.recent-header {
  @apply flex items-center justify-between gap-1;
}

.section-title {
  @apply flex min-w-0 items-center gap-1 text-[11px] font-medium text-gray-500;
}

.recent-sort {
  @apply w-[92px] shrink-0;
}

.recent-sort :deep(.g-select) {
  @apply rounded-md py-1 text-xs;
}

.recent-search {
  @apply shrink-0;
}

.recent-search :deep(input) {
  @apply rounded-md py-1 text-xs;
}

.recent-count {
  @apply shrink-0 text-right text-[10px] text-gray-400;
}

.recent-list {
  @apply flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto scrollbar-thin pr-0.5;
}

.recent-tip {
  @apply flex w-full min-w-0 flex-col;
}

.recent-item {
  @apply flex w-full items-start gap-1.5 rounded-md px-1.5 py-1.5 text-left transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 disabled:cursor-not-allowed disabled:opacity-50;
}

.recent-icon {
  @apply mt-0.5 shrink-0 text-gray-400;
}

.recent-body {
  @apply flex min-w-0 flex-1 flex-col;
}

.recent-name {
  @apply truncate text-[11px] text-gray-700;
}

.recent-match {
  @apply rounded-sm bg-amber-100 px-0.5 text-amber-800;
}

.badge {
  @apply shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium;
}

.badge.tiny {
  @apply ml-1 bg-amber-100 text-amber-700;
}

.recent-meta {
  @apply text-[10px] text-gray-400;
}

.recent-empty {
  @apply flex flex-1 flex-col items-center justify-center text-center text-[11px] text-gray-400;
}

.recent-clear-search {
  @apply text-[11px] text-blue-600 hover:underline;
}
</style>

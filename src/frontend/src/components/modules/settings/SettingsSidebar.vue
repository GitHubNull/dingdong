<template>
  <div class="settings-menu-panel">
    <div class="menu-tabs">
      <div class="scope-segments" role="tablist" :aria-label="t('settings.scope.filterAria')">
        <button
          v-for="tab in scopeTabs"
          :key="tab.value"
          type="button"
          role="tab"
          :aria-selected="scopeFilter === tab.value"
          class="scope-segment"
          :class="{ active: scopeFilter === tab.value }"
          @click="emit('update:scopeFilter', tab.value)"
        >
          {{ tab.label }}
        </button>
      </div>
      <div class="tab-actions">
        <button
          type="button"
          class="tab-icon-btn"
          :title="t('settings.expandAll')"
          :aria-label="t('settings.expandAll')"
          @click="emit('expandAll')"
        >
          <DdChevronDoubleDown size="15" />
        </button>
        <button
          type="button"
          class="tab-icon-btn"
          :title="t('settings.collapseAll')"
          :aria-label="t('settings.collapseAll')"
          @click="emit('collapseAll')"
        >
          <DdChevronDoubleUp size="15" />
        </button>
      </div>
    </div>

    <div class="menu-search">
      <GSearchInput
        :model-value="searchQuery"
        size="sm"
        :show-settings="false"
        :placeholder="t('settings.searchPlaceholder')"
        @update:model-value="emit('update:query', $event)"
        @enter="emit('submitFirst')"
      />
    </div>

    <div class="menu-content">
      <div v-for="group in groups" :key="group.name" class="menu-group">
        <button
          type="button"
          class="group-title"
          :aria-expanded="!isCollapsed(group.name)"
          @click="emit('toggleGroup', group.name)"
        >
          <component
            :is="isCollapsed(group.name) ? DdChevronRight : DdChevronDown"
            size="14"
            class="group-chevron"
          />
          <span>
            <span
              v-for="(segment, index) in highlightSegments(group.title, searchQuery)"
              :key="index"
              :class="{ highlight: segment.match }"
            >{{ segment.text }}</span>
          </span>
        </button>
        <div v-if="!isCollapsed(group.name)" class="group-items">
          <button
            v-for="item in group.items"
            :key="item.name"
            class="menu-item"
            :class="{ active: current === item.name }"
            @click="emit('select', item.name)"
          >
            <component :is="getIconComponent(item.icon)" size="16" class="mr-2" />
            <span>
              <span
                v-for="(segment, index) in highlightSegments(item.title, searchQuery)"
                :key="index"
                :class="{ highlight: segment.match }"
              >{{ segment.text }}</span>
            </span>
          </button>
        </div>
      </div>

      <div v-if="searchQuery.trim() && !groups.length" class="menu-empty">
        <GEmpty size="small" :description="t('settings.searchEmpty')">
          <template #actions>
            <button type="button" class="menu-empty-clear" @click="emit('update:query', '')">
              {{ t('settings.searchClear') }}
            </button>
          </template>
        </GEmpty>
      </div>

      <div v-else-if="!groups.length" class="menu-empty">
        <GEmpty size="small" :description="t('settings.scope.emptyFilter')" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdChevronDoubleDown, DdChevronDoubleUp, DdChevronDown, DdChevronRight } from '@/components/ui/icon/ddCompatIcons'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'

import GSearchInput from 'dingdong-ui/components/form/GSearchInput.vue'
import { getIconComponent } from '../settingsRegistry'
import { highlightSegments } from '../settingsSearch'
import type { ScopeFilter } from '../settingsConfig'

export interface SidebarItem {
  name: string
  title: string
  icon: string
  scopes: readonly string[]
  keywords: string[]
}

export interface SidebarGroup {
  name: string
  title: string
  items: SidebarItem[]
}

const props = defineProps<{
  groups: SidebarGroup[]
  current: string
  scopeFilter: ScopeFilter
  searchQuery: string
  collapsedGroups: string[]
}>()

const emit = defineEmits<{
  select: [name: string]
  'update:scopeFilter': [filter: ScopeFilter]
  'update:query': [query: string]
  expandAll: []
  collapseAll: []
  toggleGroup: [name: string]
  submitFirst: []
}>()

const { t } = useI18n()

const scopeTabs = computed<Array<{ value: ScopeFilter; label: string }>>(() => [
  { value: 'all', label: t('settings.scope.all') },
  { value: 'user', label: t('settings.scope.user') },
  { value: 'project', label: t('settings.scope.project') }
])

function isCollapsed(name: string): boolean {
  return !props.searchQuery.trim() && props.collapsedGroups.includes(name)
}
</script>

<style scoped>
.settings-menu-panel {
  @apply h-full flex flex-col bg-white border border-gray-200 rounded-lg overflow-hidden;
}
.menu-tabs {
  @apply flex items-center justify-between gap-2 px-3 py-2 border-b border-gray-100;
}
.scope-segments {
  @apply inline-flex overflow-hidden rounded border border-gray-300 bg-white;
}
.scope-segment {
  @apply px-2.5 py-1 text-xs text-gray-600 hover:bg-gray-50;
}
.scope-segment.active {
  @apply bg-blue-600 text-on-accent hover:bg-blue-600;
}
.tab-actions {
  @apply flex items-center gap-0.5;
}
.tab-icon-btn {
  @apply rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-700;
}
.menu-search {
  @apply px-4 py-3 border-b border-gray-100;
}
.menu-content {
  @apply flex-1 min-h-0 p-4 overflow-y-auto;
}
.menu-empty {
  @apply flex flex-col items-center text-xs text-gray-400;
}
.menu-empty-clear {
  @apply text-xs text-blue-600 hover:text-blue-700;
}
.highlight {
  @apply text-blue-600 font-semibold;
}
.menu-group {
  @apply mb-4;
}
.group-title {
  @apply mb-2 flex w-full items-center gap-1 text-left text-xs font-semibold uppercase tracking-wider text-gray-500 hover:text-gray-700;
}
.group-chevron {
  @apply shrink-0;
}
.group-items {
  @apply space-y-1;
}
.menu-item {
  @apply w-full flex items-center px-3 py-2 text-sm text-gray-700
         bg-transparent rounded hover:bg-gray-50 transition-colors text-left;
}
.menu-item.active {
  @apply text-blue-600 bg-blue-50;
}
</style>
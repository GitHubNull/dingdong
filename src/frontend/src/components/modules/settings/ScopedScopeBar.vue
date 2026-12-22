<template>
  <div class="scope-bar">
    <div class="scope-segments" role="tablist" :aria-label="t('settings.scope.switchAria')">
      <button
        type="button"
        role="tab"
        :aria-selected="scope === 'user'"
        class="scope-segment"
        :class="{ active: scope === 'user' }"
        @click="emit('update:scope', 'user')"
      >
        {{ t('settings.scope.user') }}
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="scope === 'project'"
        class="scope-segment"
        :class="{ active: scope === 'project' }"
        @click="emit('update:scope', 'project')"
      >
        {{ t('settings.scope.project') }}
      </button>
    </div>

    <span v-if="scope === 'project'" class="scope-badge info">
      {{ t('settings.scope.projectSaveHint') }}
    </span>
    <template v-else-if="projectOverride">
      <span class="scope-badge warning">{{ t('settings.scope.projectActive') }}</span>
      <button
        type="button"
        class="scope-clear"
        :disabled="clearing"
        @click="emit('clear')"
      >
        <DdEraser size="14" />
        {{ clearing ? t('settings.scope.clearing') : t('settings.scope.clearProject') }}
      </button>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { DdEraser } from '@/components/ui/icon/ddCompatIcons'
import type { SettingsScope } from '@/services/api'

defineProps<{
  scope: SettingsScope
  projectOverride: boolean
  clearing: boolean
}>()

const emit = defineEmits<{
  'update:scope': [scope: SettingsScope]
  clear: []
}>()

const { t } = useI18n()
</script>

<style scoped>
.scope-bar {
  @apply flex flex-wrap items-center gap-2;
}

.scope-segments {
  @apply inline-flex overflow-hidden rounded border border-gray-300 bg-white;
}

.scope-segment {
  @apply px-3 py-1 text-xs text-gray-600 hover:bg-gray-50;
}

.scope-segment.active {
  @apply bg-blue-600 text-on-accent hover:bg-blue-600;
}

.scope-badge {
  @apply rounded px-2 py-0.5 text-xs;
}

.scope-badge.info {
  @apply bg-blue-50 text-blue-700;
}

.scope-badge.warning {
  @apply bg-amber-50 text-amber-700;
}

.scope-clear {
  @apply inline-flex items-center gap-1 rounded border border-gray-300 px-2 py-0.5 text-xs text-gray-600
    hover:border-red-300 hover:bg-red-50 hover:text-red-600 disabled:opacity-40;
}
</style>
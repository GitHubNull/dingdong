<template>
  <div class="shortcut-settings">
    <div v-if="!globalSupported" class="banner banner--info">
      {{ t('settings.shortcuts.globalUnsupported') }}
    </div>
    <div v-if="conflicts.length" class="banner banner--warn">
      {{ t('settings.shortcuts.conflictBanner') }}
    </div>
    <p class="page-hint">{{ t('settings.shortcuts.pageHint') }}</p>

    <section v-for="group in allGroups" :key="group.key" class="card">
      <header class="card-title">{{ group.title }}</header>
      <div
        v-for="row in group.rows"
        :key="row.key"
        class="row"
        :class="{ 'row--conflict': !!conflictNames(row.key) }"
      >
        <div class="row-main">
          <span class="row-title">{{ row.title }}</span>
          <span v-if="row.description" class="row-hint">{{ row.description }}</span>
          <span v-if="conflictNames(row.key)" class="row-error">{{ conflictNames(row.key) }}</span>
          <span v-if="globalErrorOf(row.key)" class="row-error">{{ globalErrorOf(row.key) }}</span>
        </div>
        <div class="row-controls">
          <label class="global-toggle" :title="t('settings.shortcuts.globalHint')">
            <span class="global-label">{{ t('settings.shortcuts.globalToggle') }}</span>
            <GSwitch
              :model-value="row.global"
              size="small"
              :disabled="!globalSupported || !row.combo"
              @update:model-value="setGlobal(row.key, $event === true)"
            />
          </label>
          <ShortcutRecorder
            :combo="row.combo"
            :conflict="!!conflictNames(row.key)"
            @record="setCombo(row.key, $event)"
          />
        </div>
      </div>
    </section>

    <section v-if="orphanRows.length" class="card">
      <header class="card-title">{{ t('settings.shortcuts.groups.orphans') }}</header>
      <p class="row-hint">{{ t('settings.shortcuts.orphanHint') }}</p>
      <div v-for="row in orphanRows" :key="row.key" class="row">
        <span class="row-title row-title--mono">{{ row.key }}</span>
        <div class="row-controls">
          <span v-if="row.combo" class="row-hint">{{ displayCombo(row.combo) }}</span>
        </div>
      </div>
      <div class="actions actions--inline">
        <GButton @click="cleanOrphans">{{ t('settings.shortcuts.cleanOrphans') }}</GButton>
      </div>
    </section>

    <p v-if="noPluginActionsHint" class="row-hint page-hint--footer">
      {{ noPluginActionsHint }}
    </p>

    <div class="actions">
      <GButton :disabled="!dirty" @click="resetAll">
        {{ t('settings.shortcuts.reset') }}
      </GButton>
      <GButton variant="primary" :disabled="conflicts.length > 0 || !dirty" @click="save">
        {{ t('settings.shortcuts.save') }}
      </GButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from '@/components/ui/basic/GButton.vue'
import GSwitch from '@/components/ui/basic/GSwitch.vue'
import { displayCombo } from '@/utils/shortcutCombo'
import ShortcutRecorder from './ShortcutRecorder.vue'
import { useShortcutSettings } from './useShortcutSettings'

const { t } = useI18n()

const {
  dirty,
  globalSupported,
  builtinGroups,
  pluginGroups,
  noPluginActionsHint,
  orphanRows,
  conflicts,
  conflictNames,
  globalErrorOf,
  setCombo,
  setGlobal,
  cleanOrphans,
  resetAll,
  save,
} = useShortcutSettings()

const allGroups = computed(() => [...builtinGroups.value, ...pluginGroups.value])
</script>

<style scoped>
.shortcut-settings {
  @apply max-w-[860px] mx-auto space-y-3 p-2;
}
.banner {
  @apply text-xs rounded border px-3 py-2;
}
.banner--info {
  @apply bg-blue-50 border-blue-200 text-blue-700;
}
.banner--warn {
  @apply bg-amber-50 border-amber-200 text-amber-700;
}
.page-hint {
  @apply text-xs text-gray-400 px-1;
}
.page-hint--footer {
  @apply px-1;
}
.card {
  @apply bg-white border border-gray-200 rounded-lg p-3;
}
.card-title {
  @apply text-sm font-semibold text-gray-800 mb-2;
}
.row {
  @apply flex items-center justify-between gap-3 py-1.5 border-b border-dashed border-gray-100 last:border-b-0;
}
.row--conflict {
  @apply bg-red-50/50 rounded;
}
.row-main {
  @apply flex flex-col gap-0.5 min-w-0;
}
.row-title {
  @apply text-xs font-medium text-gray-700;
}
.row-title--mono {
  @apply font-mono break-all;
}
.row-hint {
  @apply text-xs text-gray-400;
}
.row-error {
  @apply text-xs text-red-500;
}
.row-controls {
  @apply flex items-center gap-3 shrink-0;
}
.global-toggle {
  @apply flex items-center gap-1.5 cursor-pointer select-none;
}
.global-label {
  @apply text-xs text-gray-500;
}
.actions {
  @apply flex justify-end gap-2;
}
.actions--inline {
  @apply justify-start mt-2;
}
</style>

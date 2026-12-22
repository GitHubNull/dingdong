<template>
  <header class="env-toolbar">
    <div class="mode-group">
      <span class="toolbar-label">{{ t('environment.panel.modeLabel') }}</span>
      <div class="mode-segments" role="tablist" :aria-label="t('environment.panel.modeLabel')">
        <button
          v-for="item in ENVIRONMENT_MODES"
          :key="item"
          type="button"
          role="tab"
          :aria-selected="config.mode === item"
          class="mode-segment"
          :class="{ active: config.mode === item }"
          @click="config.mode = item"
        >
          {{ modeLabel(item) }}
        </button>
      </div>
    </div>

    <div class="toolbar-right">
      <ScopedScopeBar
        :scope="scope"
        :project-override="projectOverride"
        :clearing="clearing"
        @update:scope="handleScopeChange"
        @clear="environmentStore.clearProject()"
      />
      <span v-if="dirty" class="dirty-note">{{ t('environment.panel.saveHint') }}</span>
      <GButton
        variant="secondary"
        size="sm"
        :disabled="!dirty || saving"
        @click="environmentStore.load()"
      >
        {{ t('environment.panel.discard') }}
      </GButton>
      <GButton
        variant="primary"
        size="sm"
        :loading="saving"
        :disabled="!dirty || saving"
        @click="environmentStore.save()"
      >
        {{ dirty ? t('environment.panel.save') : t('environment.panel.saved') }}
      </GButton>
    </div>

    <GConfirm
      :model-value="pendingScope !== null"
      :title="t('environment.panel.scopeSwitchTitle')"
      :content="t('environment.panel.scopeSwitchContent')"
      type="warning"
      :confirm-text="t('environment.panel.scopeSwitchConfirm')"
      :cancel-text="t('common.cancel')"
      @update:model-value="pendingScope === null || (pendingScope = null)"
      @confirm="confirmScopeSwitch"
    />
  </header>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GConfirm from 'dingdong-ui/components/feedback/GConfirm.vue'
import ScopedScopeBar from '@/components/modules/settings/ScopedScopeBar.vue'
import type { SettingsScope } from '@/services/api'
import { ENVIRONMENT_MODES, type EnvironmentMode } from '@/services/api/environmentTypes'
import { environmentStore } from '@/stores/environment'

const { t } = useI18n()

const config = environmentStore.config
const scope = environmentStore.scope
const saving = environmentStore.saving
const clearing = environmentStore.clearing
const dirty = environmentStore.dirty
const projectOverride = environmentStore.projectOverride

const pendingScope = ref<SettingsScope | null>(null)

function modeLabel(mode: EnvironmentMode): string {
  return mode === 'simple'
    ? t('environment.panel.modeSimple')
    : t('environment.panel.modeAdvanced')
}

function handleScopeChange(next: SettingsScope): void {
  if (next === scope.value) return
  if (dirty.value) {
    pendingScope.value = next
    return
  }
  void environmentStore.setScope(next)
}

async function confirmScopeSwitch(): Promise<void> {
  const next = pendingScope.value
  pendingScope.value = null
  if (next) await environmentStore.setScope(next)
}
</script>

<style scoped>
.env-toolbar {
  @apply flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-gray-200 bg-white px-3 py-1.5;
}

.mode-group {
  @apply flex flex-wrap items-center gap-2;
}

.toolbar-label {
  @apply text-xs font-medium text-gray-700;
}

.mode-segments {
  @apply inline-flex overflow-hidden rounded border border-gray-300 bg-white;
}

.mode-segment {
  @apply px-3 py-1 text-xs text-gray-600 hover:bg-gray-50;
}

.mode-segment.active {
  @apply bg-emerald-600 text-on-accent hover:bg-emerald-600;
}

.toolbar-right {
  @apply ml-auto flex flex-wrap items-center gap-2;
}

.dirty-note {
  @apply text-[10px] text-amber-600;
}
</style>

<template>
  <div class="traffic-settings">
    <div class="page-toolbar">
      <ScopedScopeBar
        v-model:scope="scope"
        :project-override="projectOverride"
        :clearing="clearing"
        @clear="handleClearProject"
      />
      <div class="toolbar-actions">
        <GButton size="sm" variant="secondary" :disabled="!dirty || saving" @click="resetDraft">
          {{ t('settings.scope.undo') }}
        </GButton>
        <GButton size="sm" variant="primary" :loading="saving" :disabled="!dirty" @click="handleSave">
          {{ t('settings.scope.save') }}
        </GButton>
      </div>
    </div>

    <p v-if="loading" class="page-loading">{{ t('settings.page.loading') }}</p>

    <section v-else class="card">
      <div class="recording-row">
        <span class="field-label">{{ t('settings.trafficPage.recording') }}</span>
        <span class="recording-state" :class="{ on: base.recording }">
          {{ base.recording ? t('settings.trafficPage.recordingOn') : t('settings.trafficPage.recordingOff') }}
        </span>
        <span class="field-hint">{{ t('settings.trafficPage.recordingHint') }}</span>
      </div>

      <TrafficCaptureFilterForm :filter="filter" @update:filter="filter = $event" />
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import TrafficCaptureFilterForm from '@/components/traffic/TrafficCaptureFilterForm.vue'
import {
  defaultTrafficConfig,
  normalizeTrafficConfig,
  type CaptureFilter,
  type TrafficConfig
} from '@/services/api'
import ScopedScopeBar from '@/components/modules/settings/ScopedScopeBar.vue'
import { useScopedSettings } from '@/components/modules/composables/useScopedSettings'

const { t } = useI18n()
const {
  scope,
  loading,
  saving,
  clearing,
  projectOverride,
  levelConfig,
  save: persistScoped,
  clearProject
} = useScopedSettings('traffic')

const base = ref<TrafficConfig>(defaultTrafficConfig())
const filter = ref<CaptureFilter>(defaultTrafficConfig().filter)

const dirty = computed(
  () => JSON.stringify(filter.value) !== JSON.stringify(base.value.filter)
)

watch(
  levelConfig,
  (value) => {
    base.value = normalizeTrafficConfig(value)
    resetDraft()
  },
  { immediate: true }
)

function resetDraft(): void {
  filter.value = JSON.parse(JSON.stringify(base.value.filter)) as CaptureFilter
}

async function handleSave(): Promise<void> {
  const next: TrafficConfig = { ...base.value, filter: filter.value }
  if (await persistScoped(next)) {
    base.value = next
    resetDraft()
  }
}

async function handleClearProject(): Promise<void> {
  await clearProject()
  resetDraft()
}
</script>

<style scoped>
.traffic-settings {
  @apply flex flex-col gap-3;
}
.page-toolbar {
  @apply flex flex-wrap items-center justify-between gap-2;
}
.toolbar-actions {
  @apply flex items-center gap-2;
}
.page-loading {
  @apply text-xs text-gray-500;
}
.card {
  @apply flex flex-col gap-3 rounded-lg border border-gray-200 bg-white px-4 py-4;
}
.recording-row {
  @apply flex flex-wrap items-center gap-2 border-b border-gray-100 pb-3;
}
.field-label {
  @apply text-sm font-medium text-gray-700;
}
.field-hint {
  @apply text-xs text-gray-500;
}
.recording-state {
  @apply rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600;
}
.recording-state.on {
  @apply bg-emerald-50 text-emerald-700;
}
</style>
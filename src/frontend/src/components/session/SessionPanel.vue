<template>
  <div class="session-panel">
    <header class="session-toolbar">
      <div class="title-area">
        <DdIcon name="dd-session" size="18" class="title-icon" />
        <div class="title-text">
          <h3 class="title">{{ t('session.panel.title') }}</h3>
          <p class="subtitle">{{ t('session.panel.subtitle') }}</p>
        </div>
      </div>

      <div class="toolbar-right">
        <span class="active-chip" :class="{ off: !activeSession }">
          {{ activeSession ? t('session.panel.active', { name: activeSession.name }) : t('session.panel.noActive') }}
        </span>

        <ScopedScopeBar
          :scope="scope"
          :project-override="projectOverride"
          :clearing="clearing"
          @update:scope="handleScopeChange"
          @clear="sessionStore.clearProject()"
        />

        <span v-if="dirty" class="dirty-note">{{ t('session.panel.saveHint') }}</span>
        <GButton
          variant="secondary"
          size="sm"
          :disabled="!dirty || saving"
          @click="sessionStore.load()"
        >
          {{ t('session.panel.discard') }}
        </GButton>
        <GButton
          variant="primary"
          size="sm"
          :loading="saving"
          :disabled="!dirty || saving"
          @click="sessionStore.save()"
        >
          {{ dirty ? t('session.panel.save') : t('session.panel.saved') }}
        </GButton>
      </div>
    </header>

    <div v-if="!loaded && loading" class="panel-loading">
      <GLoading size="small" />
      <span>{{ t('session.panel.loading') }}</span>
    </div>

    <GTabs v-else v-model="tab" :tabs="tabs" compact class="session-tabs">
      <SessionListTab v-if="tab === 'sessions'" />
      <FieldDefsTab v-else-if="tab === 'fields'" />
      <PlansTab v-else-if="tab === 'plans'" />
      <DefaultFieldsTab v-else-if="tab === 'defaults'" />
      <SessionConfigTab v-else />
    </GTabs>

    <GConfirm
      :model-value="pendingScope !== null"
      :title="t('session.panel.scopeSwitchTitle')"
      :content="t('session.panel.scopeSwitchContent')"
      type="warning"
      :confirm-text="t('session.panel.scopeSwitchConfirm')"
      :cancel-text="t('common.cancel')"
      @update:model-value="pendingScope === null || (pendingScope = null)"
      @confirm="confirmScopeSwitch"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from '@/components/ui/basic/GButton.vue'
import GConfirm from '@/components/ui/feedback/GConfirm.vue'
import GLoading from '@/components/ui/feedback/GLoading.vue'
import GTabs from '@/components/ui/navigation/GTabs.vue'
import { DdIcon } from '@/components/ui/icon'
import ScopedScopeBar from '@/components/modules/settings/ScopedScopeBar.vue'
import SessionListTab from '@/components/session/SessionListTab.vue'
import FieldDefsTab from '@/components/session/FieldDefsTab.vue'
import PlansTab from '@/components/session/PlansTab.vue'
import DefaultFieldsTab from '@/components/session/DefaultFieldsTab.vue'
import SessionConfigTab from '@/components/session/SessionConfigTab.vue'
import type { SettingsScope } from '@/services/api'
import { sessionStore } from '@/stores/session'

const { t } = useI18n()

const scope = sessionStore.scope
const dirty = sessionStore.dirty
const loading = sessionStore.loading
const saving = sessionStore.saving
const clearing = sessionStore.clearing
const loaded = sessionStore.loaded
const projectOverride = sessionStore.projectOverride
const activeSession = sessionStore.activeSession

const tab = ref('sessions')
const pendingScope = ref<SettingsScope | null>(null)

const tabs = computed(() => [
  { name: 'sessions', label: t('session.panel.tabSessions') },
  { name: 'fields', label: t('session.panel.tabFields') },
  { name: 'plans', label: t('session.panel.tabPlans') },
  { name: 'defaults', label: t('session.panel.tabDefaults') },
  { name: 'config', label: t('session.panel.tabConfig') }
])

onMounted(() => {
  if (!sessionStore.loaded.value) void sessionStore.load()
})

function handleScopeChange(next: SettingsScope): void {
  if (next === scope.value) return
  if (dirty.value) {
    pendingScope.value = next
    return
  }
  void sessionStore.setScope(next)
}

async function confirmScopeSwitch(): Promise<void> {
  const next = pendingScope.value
  pendingScope.value = null
  if (next) await sessionStore.setScope(next)
}
</script>

<style scoped>
.session-panel {
  @apply flex h-full min-h-0 w-full flex-col;
  background: #f8f9fa;
}

.session-toolbar {
  @apply flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-gray-200 bg-white px-3 py-1.5;
}

.title-area {
  @apply flex min-w-0 items-center gap-2;
}

.title-icon {
  @apply shrink-0 text-blue-600;
}

.title-text {
  @apply min-w-0;
}

.title {
  @apply text-sm font-semibold leading-5 text-gray-800;
}

.subtitle {
  @apply truncate text-[10px] leading-4 text-gray-400;
}

.toolbar-right {
  @apply ml-auto flex flex-wrap items-center gap-2;
}

.active-chip {
  @apply rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700;
}

.active-chip.off {
  @apply bg-gray-100 text-gray-500;
}

.dirty-note {
  @apply text-[10px] text-amber-600;
}

.panel-loading {
  @apply flex flex-1 items-center justify-center gap-2 text-xs text-gray-400;
}

.session-tabs {
  @apply min-h-0 flex-1;
}

.session-tabs :deep(.g-tabs__content) {
  overflow: hidden;
}
</style>

<template>
  <div class="tab-scroll">
    <section class="config-card">
      <div class="card-head">
        <h4 class="card-title">{{ t('session.config.autoReplaceTitle') }}</h4>
        <GSwitch
          :model-value="config.autoReplace"
          @update:model-value="config.autoReplace = $event"
        />
      </div>
      <p class="card-hint">{{ t('session.config.autoReplaceHint') }}</p>
    </section>

    <section class="config-card">
      <div class="card-head">
        <h4 class="card-title">{{ t('session.config.modulesTitle') }}</h4>
      </div>
      <p class="card-hint">{{ t('session.config.modulesHint') }}</p>
      <div class="switch-rows">
        <label class="switch-row">
          <GSwitch
            :model-value="config.modules.repeater"
            size="small"
            @update:model-value="config.modules.repeater = $event"
          />
          <span class="switch-label">{{ t('session.config.moduleRepeater') }}</span>
        </label>
        <label class="switch-row">
          <GSwitch
            :model-value="config.modules.intruder"
            size="small"
            @update:model-value="config.modules.intruder = $event"
          />
          <span class="switch-label">{{ t('session.config.moduleIntruder') }}</span>
        </label>
        <label class="switch-row">
          <GSwitch
            :model-value="config.modules.proxy"
            size="small"
            @update:model-value="config.modules.proxy = $event"
          />
          <span class="switch-label">{{ t('session.config.moduleProxy') }}</span>
        </label>
        <label class="switch-row">
          <GSwitch
            :model-value="config.modules.authz"
            size="small"
            @update:model-value="config.modules.authz = $event"
          />
          <span class="switch-label">{{ t('session.config.moduleAuthz') }}</span>
        </label>
      </div>
    </section>

    <section class="config-card">
      <div class="card-head">
        <h4 class="card-title">{{ t('session.config.scopeTitle') }}</h4>
      </div>
      <p class="card-hint">{{ t('session.config.scopeHint') }}</p>
      <div class="scope-segments" role="tablist">
        <button
          v-for="mode in scopeModes"
          :key="mode"
          type="button"
          role="tab"
          :aria-selected="config.scope.mode === mode"
          class="scope-segment"
          :class="{ active: config.scope.mode === mode }"
          @click="config.scope.mode = mode"
        >
          {{ scopeLabel(mode) }}
        </button>
      </div>

      <div v-if="config.scope.mode === 'custom'" class="prefix-editor">
        <div class="prefix-add">
          <GInput
            v-model="prefixDraft"
            size="sm"
            :placeholder="t('session.config.prefixPlaceholder')"
            @enter="addPrefix"
          />
          <GButton variant="action" size="sm" @click="addPrefix">
            <template #icon><DdPlus size="14" /></template>
            {{ t('session.config.addPrefix') }}
          </GButton>
        </div>
        <ul v-if="config.scope.customPrefixes.length" class="prefix-list">
          <li v-for="(prefix, index) in config.scope.customPrefixes" :key="index" class="prefix-item">
            <span class="prefix-text">{{ prefix }}</span>
            <button
              type="button"
              class="prefix-remove"
              :title="t('session.list.delete')"
              :aria-label="t('session.list.delete')"
              @click="config.scope.customPrefixes.splice(index, 1)"
            >
              <DdDelete size="13" />
            </button>
          </li>
        </ul>
        <GEmpty v-else size="small" :description="t('session.config.customEmpty')" />
      </div>
    </section>

    <section class="config-card">
      <div class="card-head">
        <h4 class="card-title">{{ t('session.config.activeTitle') }}</h4>
      </div>
      <p v-if="activeSession" class="active-line">
        <DdUser size="14" class="active-icon" />
        <span class="active-name">{{ activeSession.name }}</span>
        <span v-if="activeSession.group" class="active-group">· {{ activeSession.group }}</span>
        <span class="active-count">{{ t('session.config.fieldCount', { count: activeSession.fields.length }) }}</span>
      </p>
      <p v-else class="card-hint warn">{{ t('session.config.activeNone') }}</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdDelete, DdPlus, DdUser } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import type { SessionScopeMode } from '@/services/api/sessionTypes'
import { sessionStore } from '@/stores/session'

const { t } = useI18n()
const config = sessionStore.config
const activeSession = sessionStore.activeSession

const scopeModes: SessionScopeMode[] = ['none', 'targetScope', 'custom']
const prefixDraft = ref('')

function scopeLabel(mode: SessionScopeMode): string {
  if (mode === 'targetScope') return t('session.config.scopeTarget')
  if (mode === 'custom') return t('session.config.scopeCustom')
  return t('session.config.scopeNone')
}

function addPrefix(): void {
  const prefix = prefixDraft.value.trim()
  if (!prefix) return
  if (!config.value.scope.customPrefixes.includes(prefix)) {
    config.value.scope.customPrefixes.push(prefix)
  }
  prefixDraft.value = ''
}
</script>

<style scoped>
.tab-scroll {
  @apply flex h-full min-h-0 flex-col gap-3 overflow-auto p-3;
}

.config-card {
  @apply rounded border border-gray-200 bg-white px-3 py-2.5;
}

.card-head {
  @apply flex flex-wrap items-center justify-between gap-2;
}

.card-title {
  @apply text-xs font-semibold text-gray-700;
}

.card-hint {
  @apply mt-1 text-[11px] leading-4 text-gray-400;
}

.card-hint.warn {
  @apply text-amber-600;
}

.switch-rows {
  @apply mt-2 flex flex-wrap items-center gap-x-6 gap-y-2;
}

.switch-row {
  @apply flex items-center gap-2;
}

.switch-label {
  @apply text-xs text-gray-700;
}

.scope-segments {
  @apply mt-2 inline-flex overflow-hidden rounded border border-gray-300 bg-white;
}

.scope-segment {
  @apply px-3 py-1 text-xs text-gray-600 hover:bg-gray-50;
}

.scope-segment.active {
  @apply bg-blue-600 text-on-accent hover:bg-blue-600;
}

.prefix-editor {
  @apply mt-2;
}

.prefix-add {
  @apply flex items-center gap-2;
}

.prefix-add :deep(.g-input-wrapper) {
  @apply w-80 max-w-full;
}

.prefix-list {
  @apply mt-2 flex max-h-40 flex-col gap-1 overflow-auto rounded border border-gray-200 bg-gray-50 p-1.5;
}

.prefix-item {
  @apply flex items-center gap-2 rounded bg-white px-2 py-1;
}

.prefix-text {
  @apply min-w-0 flex-1 truncate font-mono text-[11px] text-gray-600;
}

.prefix-remove {
  @apply inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-gray-400 hover:bg-red-50 hover:text-red-500;
}

.active-line {
  @apply mt-2 flex flex-wrap items-center gap-1.5 text-xs text-gray-700;
}

.active-icon {
  @apply text-emerald-500;
}

.active-name {
  @apply font-medium;
}

.active-group {
  @apply text-gray-400;
}

.active-count {
  @apply ml-auto rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] text-gray-500;
}
</style>

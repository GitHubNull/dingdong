<template>
  <div class="replay-tab">
    <section class="card">
      <h4 class="card-title">{{ t('authz.replay.title') }}</h4>
      <div class="row">
        <label class="field-label">{{ t('authz.threshold') }}</label>
        <GInput
          :model-value="String(draft.threshold)"
          type="number"
          :min="0"
          :max="1"
          size="sm"
          class="num-input"
          @update:model-value="draft.threshold = Number($event) || 0"
        />
        <span class="hint">{{ t('authz.thresholdHint') }}</span>
      </div>
      <div class="row">
        <label class="field-label">{{ t('authz.replay.mode') }}</label>
        <label class="radio-option">
          <input v-model="draft.realtimeMode" type="radio" :value="true" />
          <span>{{ t('authz.replay.realtime') }}</span>
        </label>
        <label class="radio-option">
          <input v-model="draft.realtimeMode" type="radio" :value="false" />
          <span>{{ t('authz.replay.batch') }}</span>
        </label>
      </div>
      <div class="row">
        <label class="field-label">{{ t('authz.replay.timeout') }}</label>
        <GInput
          :model-value="String(draft.requestTimeoutSecs)"
          type="number"
          :min="1"
          :max="120"
          size="sm"
          class="num-input"
          @update:model-value="draft.requestTimeoutSecs = Number($event) || 0"
        />
        <span class="hint">{{ t('authz.replay.timeoutUnit') }}</span>
      </div>
      <div class="row">
        <label class="field-label">{{ t('authz.replay.concurrent') }}</label>
        <GInput
          :model-value="String(draft.maxConcurrent)"
          type="number"
          :min="1"
          :max="10"
          size="sm"
          class="num-input"
          @update:model-value="draft.maxConcurrent = Number($event) || 0"
        />
        <span class="hint">{{ t('authz.replay.concurrentHint') }}</span>
      </div>
      <div class="row">
        <label class="field-label">{{ t('authz.replay.retryCount') }}</label>
        <GInput
          :model-value="String(draft.retryCount)"
          type="number"
          :min="0"
          :max="5"
          size="sm"
          class="num-input"
          @update:model-value="draft.retryCount = Number($event) || 0"
        />
        <span class="hint">{{ t('authz.replay.retryCountHint') }}</span>
      </div>
      <div class="row">
        <label class="field-label">{{ t('authz.replay.retryDelay') }}</label>
        <GInput
          :model-value="String(draft.retryDelayMs)"
          type="number"
          :min="100"
          :max="10000"
          size="sm"
          class="num-input"
          @update:model-value="draft.retryDelayMs = Number($event) || 0"
        />
        <span class="hint">{{ t('authz.replay.retryDelayUnit') }}</span>
      </div>
      <div class="row">
        <label class="field-label">{{ t('authz.replay.replayDelay') }}</label>
        <GInput
          :model-value="String(draft.replayDelayMs)"
          type="number"
          :min="0"
          :max="30000"
          size="sm"
          class="num-input"
          @update:model-value="draft.replayDelayMs = Number($event) || 0"
        />
        <span class="hint">{{ t('authz.replay.replayDelayHint') }}</span>
      </div>
    </section>

    <div class="action-row">
      <GButton variant="primary" size="sm" :loading="saving" @click="save">
        {{ t('authz.replay.save') }}
      </GButton>
      <GButton variant="secondary" size="sm" @click="restoreDefaults">
        {{ t('authz.replay.reset') }}
      </GButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import { useToast } from '@/composables/useToast'
import { authzStore } from '@/stores/authz'

interface ReplayDraft {
  threshold: number
  realtimeMode: boolean
  requestTimeoutSecs: number
  maxConcurrent: number
  retryCount: number
  retryDelayMs: number
  replayDelayMs: number
}

const DEFAULTS: ReplayDraft = {
  threshold: 0.7,
  realtimeMode: true,
  requestTimeoutSecs: 30,
  maxConcurrent: 1,
  retryCount: 0,
  retryDelayMs: 1000,
  replayDelayMs: 0
}

const { t } = useI18n()
const { success } = useToast()

const draft = reactive<ReplayDraft>({ ...DEFAULTS })
const saving = ref(false)

function syncFromConfig(): void {
  const config = authzStore.config.value
  draft.threshold = config.threshold
  draft.realtimeMode = config.realtimeMode
  draft.requestTimeoutSecs = config.requestTimeoutSecs
  draft.maxConcurrent = config.maxConcurrent
  draft.retryCount = config.retryCount
  draft.retryDelayMs = config.retryDelayMs
  draft.replayDelayMs = config.replayDelayMs
}

function restoreDefaults(): void {
  Object.assign(draft, DEFAULTS)
}

async function save(): Promise<void> {
  saving.value = true
  try {
    await authzStore.saveConfig({ ...authzStore.config.value, ...draft })
    success(t('authz.replay.saved'))
  } finally {
    saving.value = false
  }
}

onMounted(async () => {
  await authzStore.ensureLoaded()
  syncFromConfig()
})
</script>

<style scoped>
.replay-tab {
  @apply flex h-full min-h-0 flex-col gap-2 overflow-y-auto p-3;
}

.card {
  @apply shrink-0 rounded-lg border border-gray-200 bg-white p-3;
}

.card-title {
  @apply mb-2 text-xs font-semibold text-gray-700;
}

.row {
  @apply mb-2 flex items-center gap-2;
}

.field-label {
  @apply w-32 shrink-0 text-[11px] text-gray-500;
}

.num-input {
  @apply w-28;
}

.hint {
  @apply text-[10px] text-gray-400;
}

.radio-option {
  @apply flex cursor-pointer items-center gap-1 text-[11px] text-gray-600;
}

.action-row {
  @apply flex shrink-0 items-center gap-2;
}
</style>

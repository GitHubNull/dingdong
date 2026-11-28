<template>
  <div class="scope-panel">
    <header class="scope-header">
      <div>
        <h2 class="scope-title"><DdIcon name="dd-scope" size="18" />{{ t('target.scope.title') }}</h2>
        <p class="scope-description">{{ t('target.scope.description') }}</p>
      </div>
      <div class="scope-header-actions">
        <button type="button" class="header-btn" :disabled="busy || !dirty" @click="cancelDraft">
          <RiArrowGoBackLine size="15" />{{ t('target.scope.cancel') }}
        </button>
        <button type="button" class="header-btn primary" :disabled="busy || !dirty" @click="saveDraft">
          <RiSaveLine size="15" />{{ saving ? t('target.scope.saving') : t('target.scope.save') }}
        </button>
      </div>
    </header>

    <div class="scope-status">
      <span v-if="scopeStore.loading.value" class="status-loading"><RiLoader4Line size="14" class="animate-spin" />{{ t('target.scope.loading') }}</span>
      <span v-else-if="dirty" class="status-dirty">{{ t('target.scope.dirty') }}</span>
      <span v-else>{{ t('target.scope.saved') }}</span>
      <span v-if="notice" class="status-notice" aria-live="polite">{{ notice }}</span>
    </div>

    <p v-if="errorText" class="scope-error" role="alert">{{ errorText }}</p>

    <main class="scope-content">
      <ScopeRulesEditor v-model="draft" :busy="busy" @notice="notice = $event" />
    </main>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, onMounted, ref } from 'vue'
import { RiArrowGoBackLine, RiLoader4Line, RiSaveLine } from '@remixicon/vue'
import { DdIcon } from '@/components/ui/icon'
import { scopeStore } from '@/stores/scope'
import ScopeRulesEditor from './ScopeRulesEditor.vue'
import { validateScopeConfig } from './scopeRules'

const { t } = useI18n()

const draft = scopeStore.draft
const busy = scopeStore.busy
const dirty = scopeStore.dirty
const saving = scopeStore.saving
const localError = ref<string | null>(null)
const notice = ref('')
const errorText = computed(() => localError.value || scopeStore.lastError.value)

onMounted(() => {
  if (!scopeStore.initialized.value) void scopeStore.load()
})

async function saveDraft() {
  notice.value = ''
  localError.value = validateScopeConfig(draft.value)
  if (localError.value) return
  if (await scopeStore.save()) notice.value = t('target.scope.noticeSaved')
}

function cancelDraft() {
  scopeStore.cancel()
  localError.value = null
  notice.value = t('target.scope.noticeDiscarded')
}
</script>

<style scoped>
.scope-panel {
  @apply flex h-full w-full flex-col overflow-hidden bg-gray-50;
}

.scope-header {
  @apply flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-white px-4 py-3;
}

.scope-title {
  @apply m-0 flex items-center gap-2 text-base font-semibold text-gray-900;
}

.scope-description {
  @apply mb-0 mt-1 text-xs text-gray-500;
}

.scope-header-actions {
  @apply flex flex-wrap items-center gap-2;
}

.header-btn {
  @apply inline-flex h-8 items-center gap-1 rounded border border-gray-300 bg-white px-3 text-sm text-gray-700
    hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40;
}

.header-btn.primary {
  @apply border-blue-600 bg-blue-600 text-white hover:bg-blue-700;
}

.scope-status {
  @apply flex min-h-8 flex-wrap items-center gap-3 px-4 text-xs text-gray-500;
}

.status-loading {
  @apply inline-flex items-center gap-1;
}

.status-dirty {
  @apply text-amber-600;
}

.status-notice {
  @apply text-green-600;
}

.scope-error {
  @apply mx-4 mb-2 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs leading-5 text-red-700;
}

.scope-content {
  @apply flex flex-1 flex-col gap-3 overflow-auto px-4 pb-4;
}
</style>
<template>
  <div class="scope-panel">
    <header class="scope-header">
      <button
        type="button"
        class="scope-desc-toggle"
        :title="descCollapsed ? t('ui.panel.expand') : t('ui.panel.collapse')"
        :aria-label="descCollapsed ? t('ui.panel.expand') : t('ui.panel.collapse')"
        @click="descCollapsed = !descCollapsed"
      >
        <RiArrowDownSLine v-if="descCollapsed" size="14" />
        <RiArrowUpSLine v-else size="14" />
      </button>
      <p v-show="!descCollapsed" class="scope-description">{{ t('target.scope.description') }}</p>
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
import { computed, onMounted, ref, watch } from 'vue'
import { RiArrowDownSLine, RiArrowUpSLine, RiLoader4Line } from '@remixicon/vue'
import { scopeStore } from '@/stores/scope'
import ScopeRulesEditor from './ScopeRulesEditor.vue'
import { validateScopeConfig } from './scopeRules'

const { t } = useI18n()

const draft = scopeStore.draft
const busy = scopeStore.busy
const dirty = scopeStore.dirty
const localError = ref<string | null>(null)
const notice = ref('')
const errorText = computed(() => localError.value || scopeStore.lastError.value)
// 简介默认收起，只留一个伸缩图标，省出显示空间
const descCollapsed = ref(true)

onMounted(() => {
  if (!scopeStore.initialized.value) void scopeStore.load()
})

async function saveDraft() {
  notice.value = ''
  localError.value = validateScopeConfig(draft.value)
  if (localError.value) return
  if (await scopeStore.save()) {
    notice.value = t('target.scope.noticeSaved')
    // 保存期间又有新改动时补一轮，避免停在脏状态
    if (dirty.value) void saveDraft()
  }
}

// 增删改即保存：草稿任何变化且通过校验时自动落盘
watch(draft, () => {
  if (dirty.value && !busy.value && !scopeStore.loading.value) void saveDraft()
}, { deep: true })
</script>

<style scoped>
.scope-panel {
  @apply flex h-full w-full flex-col overflow-hidden bg-gray-50;
}

.scope-header {
  @apply flex items-center gap-1 border-b border-gray-200 bg-white px-2 py-1;
}

.scope-desc-toggle {
  @apply inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-gray-400
    hover:bg-gray-100 hover:text-gray-600 transition-colors;
}

.scope-description {
  @apply m-0 min-w-0 text-xs text-gray-500;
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
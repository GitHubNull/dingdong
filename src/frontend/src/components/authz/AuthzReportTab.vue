<template>
  <div class="report-tab">
    <h4 class="report-title">{{ t('authz.report.title') }}</h4>
    <p class="hint-text">{{ t('authz.report.hint') }}</p>
    <div class="warning-bar">{{ t('authz.report.warning') }}</div>

    <section class="card">
      <h4 class="card-title">{{ t('authz.report.format') }}</h4>
      <div class="radio-group">
        <label class="radio-option">
          <input v-model="format" type="radio" value="html" />
          <span>{{ t('authz.report.formatHtml') }}</span>
        </label>
        <label class="radio-option">
          <input v-model="format" type="radio" value="md" />
          <span>{{ t('authz.report.formatMd') }}</span>
        </label>
      </div>
    </section>

    <section class="card">
      <h4 class="card-title">{{ t('authz.report.scope') }}</h4>
      <div class="radio-group">
        <label class="radio-option">
          <input v-model="scope" type="radio" value="latest" />
          <span>{{ t('authz.report.scopeLatest') }}</span>
        </label>
        <label class="radio-option" :class="{ disabled: !hasRun }">
          <input v-model="scope" type="radio" value="run" :disabled="!hasRun" />
          <span>{{ t('authz.report.scopeRun') }}</span>
        </label>
      </div>
    </section>

    <div class="action-row">
      <GButton variant="primary" size="sm" :loading="generating" @click="confirmOpen = true">
        {{ t('authz.report.generate') }}
      </GButton>
    </div>

    <GConfirm
      v-model="confirmOpen"
      :title="t('authz.report.generate')"
      :content="t('authz.report.confirmSensitive')"
      type="warning"
      :confirm-text="t('common.confirm')"
      :cancel-text="t('common.cancel')"
      @confirm="generate"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GConfirm from 'dingdong-ui/components/feedback/GConfirm.vue'
import { messageOf } from '@/components/authz/authzYaml'
import { useToast } from '@/composables/useToast'
import { apiService } from '@/services/api'
import { buildTimestampedFileName } from '@/stores/datetimeFormat'
import { authzStore } from '@/stores/authz'
import { authzExtStore } from '@/stores/authzExt'

const { t } = useI18n()
const { success, error: toastError } = useToast()

const format = ref<'html' | 'md'>('html')
const scope = ref<'latest' | 'run'>('latest')
const confirmOpen = ref(false)
const generating = ref(false)

const hasRun = computed(() => authzStore.selectedRunId.value !== null)

async function generate(): Promise<void> {
  if (scope.value === 'run' && authzStore.selectedRunId.value === null) {
    toastError(t('authz.report.noRunSelected'))
    return
  }
  generating.value = true
  try {
    const runId = scope.value === 'run' ? authzStore.selectedRunId.value : null
    const output = await apiService.authzExportReport(format.value, runId)
    const extension = format.value === 'html' ? 'html' : 'md'
    const fileName = buildTimestampedFileName('dingdong-privilege-test-report', extension)
    const path = await apiService.saveBinaryFile(new TextEncoder().encode(output.content), {
      defaultPath: fileName,
      filters: [{ name: format.value.toUpperCase(), extensions: [extension] }]
    })
    if (path) {
      success(
        t('authz.report.success', {
          name: fileName,
          endpoints: output.endpoints,
          tests: output.tests,
          escalated: output.escalated
        })
      )
    }
  } catch (cause) {
    toastError(messageOf(cause))
  } finally {
    generating.value = false
  }
}

onMounted(() => {
  void authzStore.ensureLoaded()
  void authzExtStore.ensureLoaded()
})
</script>

<style scoped>
.report-tab {
  @apply flex h-full min-h-0 flex-col gap-2 overflow-y-auto p-3;
}

.report-title {
  @apply shrink-0 text-sm font-semibold text-gray-700;
}

.hint-text {
  @apply shrink-0 text-[11px] text-gray-400;
}

.warning-bar {
  @apply shrink-0 rounded border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-600;
}

.card {
  @apply shrink-0 rounded-lg border border-gray-200 bg-white p-3;
}

.card-title {
  @apply mb-2 text-xs font-semibold text-gray-700;
}

.radio-group {
  @apply flex flex-col gap-1.5;
}

.radio-option {
  @apply flex cursor-pointer items-center gap-2 text-[11px] text-gray-600;
}

.radio-option.disabled {
  @apply cursor-not-allowed text-gray-300;
}

.action-row {
  @apply flex shrink-0 items-center gap-2;
}
</style>

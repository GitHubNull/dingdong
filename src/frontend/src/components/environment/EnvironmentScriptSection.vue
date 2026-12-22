<template>
  <div class="script-section">
    <div class="script-head">
      <div class="script-title">
        <span class="field-label">{{ t('environment.editor.script') }}</span>
        <span v-if="invalid" class="field-error">
          {{ t('environment.editor.scriptRequired') }}
        </span>
      </div>
      <GButton
        variant="action"
        size="sm"
        :loading="testing"
        :title="t('environment.editor.scriptTest')"
        @click="runTest"
      >
        <template #icon><DdFlask size="14" /></template>
        {{ testing ? t('environment.editor.scriptTesting') : t('environment.editor.scriptTest') }}
      </GButton>
    </div>
    <p class="field-hint script-hint">{{ t('environment.editor.scriptHint') }}</p>
    <GCodeEditor
      :model-value="script"
      language="go"
      :show-line-numbers="true"
      :auto-resize="false"
      :tab-size="4"
      min-height="150px"
      :placeholder="t('environment.editor.scriptPlaceholder')"
      class="script-editor"
      @update:model-value="emit('update:script', $event)"
    />
    <div v-if="testError" class="test-result error">
      <span class="test-error-text">{{ testError }}</span>
    </div>
    <div v-else-if="testResult" class="test-result">
      <div class="test-line">
        <span class="test-label">{{ t('environment.editor.testResultLabel') }}</span>
        <code class="test-value">{{ testResult.value || t('environment.editor.testEmpty') }}</code>
      </div>
      <div class="test-meta">
        {{ t('environment.editor.testDuration', { ms: testResult.durationMs }) }}
        <span v-if="testResult.stderr">
          · {{ t('environment.editor.testStderr', { stderr: testResult.stderr }) }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdFlask } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GCodeEditor from 'dingdong-ui/components/form/GCodeEditor.vue'
import type { EnvironmentScriptTestResult, EnvVariable } from '@/services/api/environmentTypes'
import { environmentStore } from '@/stores/environment'

const props = defineProps<{
  script: string
  variable: EnvVariable
  invalid: boolean
}>()

const emit = defineEmits<{
  'update:script': [value: string]
}>()

const { t } = useI18n()

const testing = ref(false)
const testResult = ref<EnvironmentScriptTestResult | null>(null)
const testError = ref('')

watch(
  () => [
    props.variable.name,
    props.variable.value,
    props.variable.defaultValue,
    props.variable.length,
    props.script
  ],
  () => {
    testResult.value = null
    testError.value = ''
  }
)

async function runTest(): Promise<void> {
  testError.value = ''
  testResult.value = null
  if (!props.script.trim()) {
    testError.value = t('environment.editor.scriptRequired')
    return
  }
  testing.value = true
  try {
    testResult.value = await environmentStore.testScript(props.script, { ...props.variable })
  } catch (cause) {
    testError.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    testing.value = false
  }
}
</script>

<style scoped>
.field-label {
  @apply text-xs font-medium text-gray-700;
}

.field-hint {
  @apply text-[11px] leading-4 text-gray-500;
}

.field-error {
  @apply text-[11px] leading-4 text-red-600;
}

.script-section {
  @apply flex min-h-0 flex-col gap-1.5 rounded-lg border border-gray-200 bg-gray-50/60 p-3;
}

.script-head {
  @apply flex items-center justify-between gap-2;
}

.script-title {
  @apply flex items-center gap-2;
}

.script-hint {
  @apply leading-4;
}

.script-editor {
  @apply w-full;
}

.test-result {
  @apply rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[11px] text-emerald-800;
}

.test-result.error {
  @apply whitespace-pre-wrap break-all border-red-200 bg-red-50 text-red-700;
}

.test-line {
  @apply flex flex-wrap items-baseline gap-1.5;
}

.test-label {
  @apply shrink-0 text-[10px] text-emerald-700;
}

.test-value {
  @apply break-all font-mono text-[12px] text-emerald-900;
}

.test-meta {
  @apply mt-1 text-[10px] text-emerald-700/80;
}

.test-error-text {
  @apply break-all font-mono;
}
</style>

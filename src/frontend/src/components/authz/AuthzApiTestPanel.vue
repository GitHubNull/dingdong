<template>
  <div class="test-panel">
    <div class="cols">
      <div class="col">
        <div class="row">
          <span class="field-label">{{ t('authz.api.testCurrentRule') }}</span>
          <span class="rule-name" :class="{ miss: rule === null }">
            {{ rule === null ? t('authz.api.testNoRule') : rule.name || '-' }}
          </span>
        </div>
        <div class="row">
          <label class="field-label">{{ t('authz.api.source') }}</label>
          <GSelect
            :model-value="trial.source"
            :options="sourceOptions"
            class="flex-1"
            @update:model-value="updateSource(String($event))"
          />
        </div>
        <div class="row">
          <label class="field-label">{{ t('authz.api.method') }}</label>
          <GSelect
            :model-value="trial.method"
            :options="methodOptions"
            class="flex-1"
            @update:model-value="trial.method = $event as AuthzApiRule['method']"
          />
        </div>
        <div class="row">
          <label class="field-label">{{ t('authz.api.expression') }}</label>
          <div class="expr-field">
            <GInput v-model="trial.expression" class="w-full" />
            <span class="expr-hint">{{ t('authz.api.expressionHints.' + trial.method) }}</span>
          </div>
        </div>
      </div>
      <div class="col col-divider">
        <div class="row">
          <label class="field-label">{{ t('authz.api.testPath') }}</label>
          <GInput v-model="sample.path" size="sm" class="flex-1" />
        </div>
        <div class="row">
          <label class="field-label">{{ t('authz.api.testQuery') }}</label>
          <GInput v-model="sample.query" size="sm" class="flex-1" />
        </div>
        <div class="row">
          <label class="field-label">{{ t('authz.api.testHeaders') }}</label>
          <GTextarea v-model="sample.headers" class="text-input" :rows="3" />
        </div>
        <div class="row">
          <label class="field-label">{{ t('authz.api.testBody') }}</label>
          <GTextarea v-model="sample.body" class="text-input" :rows="4" />
        </div>
        <div class="row">
          <label class="field-label">{{ t('authz.api.testContentType') }}</label>
          <GInput v-model="sample.contentType" size="sm" class="flex-1" />
        </div>
      </div>
    </div>
    <div class="run-row">
      <GButton
        variant="primary"
        size="sm"
        :disabled="trial.expression.trim() === ''"
        :loading="testing"
        @click="run"
      >
        {{ t('authz.api.testRun') }}
      </GButton>
      <template v-if="result !== null">
        <span class="field-label">{{ t('authz.api.testResult') }}</span>
        <span class="result-text" :class="{ miss: result === '' }">
          {{ result === '' ? t('authz.api.testMiss') : result }}
        </span>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GTextarea from 'dingdong-ui/components/basic/GTextarea.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import { messageOf } from '@/components/authz/authzYaml'
import { useToast } from '@/composables/useToast'
import { apiService } from '@/services/api'
import type { AuthzApiRule } from '@/services/api'

const props = defineProps<{ rule: AuthzApiRule | null }>()

const { t } = useI18n()
const { error: toastError } = useToast()

const SOURCES = ['URL_PATH', 'URL_QUERY', 'HEADER', 'BODY'] as const
const BODY_METHODS = ['REGEX', 'SUBSTR', 'JSON_PATH', 'XPATH'] as const

// 试算规则：以选中/首条规则为种子，可自由改动，仅用于预演表达式效果，不落库
const trial = reactive({
  source: (props.rule?.source ?? 'URL_PATH') as AuthzApiRule['source'],
  method: (props.rule?.method ?? 'REGEX') as AuthzApiRule['method'],
  expression: props.rule?.expression ?? ''
})

const sourceOptions = computed(() =>
  SOURCES.map((source) => ({ value: source, label: t('authz.api.sources.' + source) }))
)
const methodOptions = computed(() => {
  const methods = trial.source === 'BODY' ? BODY_METHODS : (['REGEX', 'SUBSTR'] as const)
  return methods.map((method) => ({ value: method, label: t('authz.api.methods.' + method) }))
})

function updateSource(source: string): void {
  trial.source = source as AuthzApiRule['source']
  if (trial.source !== 'BODY' && trial.method !== 'REGEX' && trial.method !== 'SUBSTR') {
    trial.method = 'REGEX'
  }
}

const sample = reactive({
  path: '/api/v1/users',
  query: 'action=getUser&id=1',
  headers: 'Host: example.com\nContent-Type: application/json',
  body: '{"api": "login"}',
  contentType: 'application/json'
})
const testing = ref(false)
const result = ref<string | null>(null)

watch(
  () => [trial.source, trial.method, trial.expression],
  () => {
    result.value = null
  }
)

async function run(): Promise<void> {
  testing.value = true
  try {
    const rule: AuthzApiRule = {
      name: props.rule?.name ?? '',
      source: trial.source,
      method: trial.method,
      expression: trial.expression,
      enabled: true,
      priority: 1,
      remark: '',
      global: false
    }
    result.value = await apiService.authzTestApiRule(rule, { ...sample })
  } catch (cause) {
    result.value = null
    toastError(messageOf(cause))
  } finally {
    testing.value = false
  }
}
</script>

<style scoped>
.test-panel {
  @apply flex flex-col;
}

.cols {
  @apply flex gap-4;
}

.col {
  @apply flex min-w-0 flex-1 flex-col;
}

.col-divider {
  @apply border-l border-gray-100 pl-4;
}

.row {
  @apply mb-3 flex items-start gap-3;
}

.field-label {
  @apply w-20 shrink-0 pt-1.5 text-xs text-gray-500;
}

.rule-name {
  @apply pt-1.5 font-mono text-xs text-gray-700;
}

.rule-name.miss {
  @apply text-gray-400;
}

.expr-field {
  @apply flex min-w-0 flex-1 flex-col gap-0.5;
}

.expr-hint {
  @apply text-[10px] text-gray-400;
}

.text-input {
  @apply flex-1 rounded border border-gray-200 px-2 py-1.5 font-mono text-xs text-gray-700;
}

.run-row {
  @apply flex items-center gap-3 border-t border-gray-100 pt-3;
}

.result-text {
  @apply font-mono text-xs text-green-600;
}

.result-text.miss {
  @apply text-gray-400;
}
</style>

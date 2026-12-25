<template>
  <div class="mock-rule-editor">
    <div v-if="!rule" class="editor-empty">
      <GEmpty>
        <template #description>
          <p class="empty-title">{{ t('mock.editor.emptyTitle') }}</p>
          <p class="empty-hint">{{ t('mock.editor.emptyHint') }}</p>
        </template>
      </GEmpty>
    </div>

    <template v-else>
      <div class="editor-header">
        <GInput
          :model-value="rule.name"
          :label="t('mock.editor.name')"
          :placeholder="t('mock.editor.namePlaceholder')"
          size="sm"
          class="name-input"
          @update:model-value="patch({ name: $event })"
        />
        <label class="enabled-field">
          <GSwitch
            :model-value="rule.enabled"
            size="small"
            @update:model-value="patch({ enabled: $event })"
          />
          <span>{{ t('mock.editor.enabled') }}</span>
        </label>
      </div>

      <div class="editor-fields">
        <label class="field priority-field">
          <span class="field-label">{{ t('mock.editor.priority') }}</span>
          <GNumberInput
            :model-value="rule.priority"
            size="small"
            :min="0"
            :max="9999"
            :title="t('mock.editor.priorityHint')"
            @update:model-value="patch({ priority: toPriority($event) })"
          />
        </label>

        <GSelect
          :model-value="rule.method"
          :label="t('mock.editor.method')"
          :options="methodOptions"
          size="small"
          class="method-field"
          @update:model-value="patch({ method: String($event) })"
        />

        <GSelect
          :model-value="rule.matchType"
          :label="t('mock.editor.matchType')"
          :options="matchTypeOptions"
          size="small"
          class="match-field"
          @update:model-value="patch({ matchType: $event as MockMatchType })"
        />

        <GInput
          :model-value="rule.pattern"
          :label="t('mock.editor.pattern')"
          :placeholder="t('mock.editor.patternPlaceholder')"
          size="sm"
          class="pattern-field"
          @update:model-value="patch({ pattern: $event })"
        />
      </div>

      <p v-if="rule.matchType === 'regex'" class="regex-hint">{{ t('mock.editor.regexHint') }}</p>
      <p v-if="!rule.enabled" class="disabled-hint">{{ t('mock.editor.disabledHint') }}</p>

      <div class="response-type-bar">
        <span class="field-label">{{ t('mock.editor.responseType') }}</span>
        <div class="type-switch" role="tablist">
          <button
            v-for="type in responseTypes"
            :key="type"
            type="button"
            role="tab"
            class="type-btn"
            :class="{ active: rule.response.type === type }"
            :aria-selected="rule.response.type === type"
            @click="setResponseType(type)"
          >
            {{ t(`mock.responseTypes.${type}`) }}
          </button>
        </div>
      </div>

      <div class="response-body">
        <MockStaticResponseEditor
          v-if="rule.response.type === 'static'"
          :key="`static-${rule.id}`"
          :rule="rule"
          @update:rule="updateRule"
        />
        <MockScriptEditor
          v-else-if="rule.response.type === 'script'"
          :key="`script-${rule.id}`"
          :rule="rule"
          :timeout-ms="config.scriptTimeoutMs"
          @update:rule="updateRule"
        />
        <div v-else class="forward-editor">
          <div class="forward-fields">
            <GInput
              :model-value="rule.response.host"
              :label="t('mock.forward.host')"
              :placeholder="t('mock.forward.hostPlaceholder')"
              size="sm"
              class="forward-host"
              @update:model-value="patchForward({ host: $event })"
            />
            <label class="field forward-port">
              <span class="field-label">{{ t('mock.forward.port') }}</span>
              <GNumberInput
                :model-value="rule.response.port"
                size="small"
                :min="1"
                :max="65535"
                @update:model-value="patchForward({ port: toPort($event) })"
              />
            </label>
            <label class="ssl-field">
              <GSwitch
                :model-value="rule.response.useSsl"
                size="small"
                @update:model-value="patchForward({ useSsl: $event })"
              />
              <span>{{ t('mock.forward.useSsl') }}</span>
            </label>
          </div>
          <p class="forward-hint">{{ t('mock.forward.hint') }}</p>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GNumberInput from 'dingdong-ui/components/basic/GNumberInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import MockScriptEditor from '@/components/mock/MockScriptEditor.vue'
import MockStaticResponseEditor from '@/components/mock/MockStaticResponseEditor.vue'
import type { MockMatchType, MockResponse, MockRule } from '@/services/api'
import { mockStore } from '@/stores/mock'

const { t } = useI18n()

const config = mockStore.config
const rule = mockStore.selectedRule

const responseTypes = ['static', 'script', 'forward'] as const
const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']

const methodOptions = computed(() => [
  { label: t('mock.editor.methodAny'), value: '' },
  ...methods.map((value) => ({ label: value, value }))
])

const matchTypeOptions = computed(() =>
  (['equals', 'contains', 'regex', 'startsWith', 'endsWith'] as MockMatchType[]).map((value) => ({
    label: t(`mock.matchTypes.${value}`),
    value
  }))
)

function patch(update: Partial<MockRule>): void {
  if (rule.value) updateRule({ ...rule.value, ...update })
}

function patchForward(update: Partial<Extract<MockResponse, { type: 'forward' }>>): void {
  const current = rule.value
  if (!current || current.response.type !== 'forward') return
  updateRule({ ...current, response: { ...current.response, ...update } })
}

function updateRule(next: MockRule): void {
  mockStore.replaceRule(next)
}

function setResponseType(type: MockRule['response']['type']): void {
  const current = rule.value
  if (!current || current.response.type === type) return
  updateRule({ ...current, response: createResponse(type) })
}

function createResponse(type: MockRule['response']['type']): MockResponse {
  if (type === 'script') return { type: 'script', source: '', delayMs: 0 }
  if (type === 'forward') return { type: 'forward', host: '127.0.0.1', port: 8080, useSsl: false }
  return {
    type: 'static',
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    bodyBase64: '',
    delayMs: 0
  }
}

function toPriority(value: number | string | undefined): number {
  return Math.max(0, Math.min(9999, Math.trunc(Number(value) || 0)))
}

function toPort(value: number | string | undefined): number {
  return Math.max(1, Math.min(65535, Math.trunc(Number(value) || 1)))
}
</script>

<style scoped>
.mock-rule-editor {
  @apply flex h-full min-h-0 flex-col gap-2 overflow-hidden p-2;
}

.editor-empty {
  @apply flex h-full flex-col items-center justify-center gap-2 text-center text-gray-400;
}

.empty-title {
  @apply text-sm font-medium text-gray-600;
}

.empty-hint {
  @apply text-xs;
}

.editor-header {
  @apply flex shrink-0 items-end gap-3;
}

.name-input {
  @apply min-w-0 flex-1;
}

.enabled-field {
  @apply mb-1 flex shrink-0 items-center gap-1.5 text-xs text-gray-600;
}

.editor-fields {
  @apply flex shrink-0 flex-wrap items-end gap-2;
}

.field {
  @apply flex flex-col gap-0.5;
}

.field-label {
  @apply text-xs text-gray-600;
}

.priority-field :deep(.g-number-input) {
  @apply w-24;
}

.method-field {
  @apply w-32;
}

.match-field {
  @apply w-32;
}

.pattern-field {
  @apply min-w-[220px] flex-1;
}

.regex-hint,
.disabled-hint,
.forward-hint {
  @apply shrink-0 rounded bg-gray-50 px-2 py-1 text-[10px] text-gray-500;
}

.disabled-hint {
  @apply bg-amber-50 text-amber-700;
}

.response-type-bar {
  @apply flex shrink-0 items-center gap-2;
}

.type-switch {
  @apply inline-flex overflow-hidden rounded border border-gray-300 bg-white;
}

.type-btn {
  @apply px-2.5 py-1 text-xs text-gray-600 transition-colors hover:bg-gray-50;
}

.type-btn.active {
  @apply bg-blue-50 font-medium text-blue-700;
}

.response-body {
  @apply min-h-0 flex-1;
}

.forward-editor {
  @apply flex h-full flex-col gap-2;
}

.forward-fields {
  @apply flex flex-wrap items-end gap-2;
}

.forward-host {
  @apply min-w-[220px] flex-1;
}

.forward-port :deep(.g-number-input) {
  @apply w-28;
}

.ssl-field {
  @apply mb-1 flex items-center gap-1.5 text-xs text-gray-600;
}
</style>

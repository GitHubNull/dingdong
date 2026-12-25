<template>
  <div
    class="debug-entry"
    :class="{
      'debug-entry--error': !entry.ok,
      'debug-entry--final': entry.final,
      'debug-entry--expanded': expanded
    }"
    role="listitem"
    tabindex="0"
    @click="emit('activate')"
    @keydown.enter.prevent="emit('activate')"
  >
    <div class="entry-head">
      <span class="entry-seq">#{{ entry.id }}</span>
      <span class="entry-name" :title="entry.nodeName">{{ entry.nodeName }}</span>
      <span class="entry-status" :class="statusClass">{{ statusLabel }}</span>
    </div>
    <div class="entry-badges">
      <span v-if="entry.final" class="badge badge--final">{{ t('pipeline.debug.finalOutput') }}</span>
      <span class="badge" :class="`badge--${entry.source}`">{{ sourceLabel }}</span>
      <span v-if="entry.kind" class="badge badge--kind">{{ kindLabel }}</span>
      <span v-if="entry.label" class="badge badge--label">{{ entry.label }}</span>
    </div>
    <div class="entry-meta">
      <span class="entry-url" :title="entry.message.url">
        {{ entry.message.method }} {{ entry.message.url }}
      </span>
      <span v-if="entry.message.statusCode" class="entry-code">{{ entry.message.statusCode }}</span>
    </div>

    <div v-if="expanded" class="entry-detail" @click.stop>
      <div v-if="entry.error" class="detail-error">{{ entry.error }}</div>
      <template v-if="liveOutputText">
        <div class="detail-label">
          {{ t('pipeline.debug.fields.output') }} · {{ outputLabel }}
        </div>
        <pre class="detail-pre">{{ liveOutputText }}</pre>
      </template>
      <div class="detail-grid">
        <span class="detail-key">{{ t('pipeline.debug.fields.method') }}</span>
        <span class="detail-val">{{ entry.message.method }}</span>
        <span class="detail-key">{{ t('pipeline.debug.fields.status') }}</span>
        <span class="detail-val">{{ entry.message.statusCode || '—' }}</span>
        <span class="detail-key">{{ t('pipeline.debug.fields.duration') }}</span>
        <span class="detail-val">{{ entry.durationMs }} ms</span>
      </div>
      <div class="detail-label">{{ t('pipeline.debug.fields.url') }}</div>
      <div class="detail-url">{{ entry.message.url }}</div>
      <div class="detail-label">{{ t('pipeline.debug.fields.headers') }}</div>
      <pre class="detail-pre">{{ headerText || '—' }}</pre>
      <div class="detail-label">{{ t('pipeline.debug.fields.body') }}</div>
      <GCodeEditor
        v-if="bodyText"
        :model-value="bodyText"
        :language="bodyLanguage"
        :show-toolbar="false"
        :show-minimap="false"
        readonly
        :font-family="codeFontSettings.family"
        :font-size="codeFontSettings.size"
        :line-height="editorLineHeight"
        min-height="0"
        :auto-resize="false"
        class="detail-editor"
      />
      <pre v-else class="detail-pre">{{ t('pipeline.debug.noBody') }}</pre>
      <template v-if="varsText">
        <div class="detail-label">{{ t('pipeline.debug.fields.vars') }}</div>
        <pre class="detail-pre">{{ varsText }}</pre>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import GCodeEditor from 'dingdong-ui/components/form/GCodeEditor.vue'
import { codeFontSettings } from '@/stores/codeFont'
import { decodeDebugBody, type PipelineDebugEntry } from '@/stores/pipelineDebug'

const props = defineProps<{
  entry: PipelineDebugEntry
  expanded: boolean
}>()
const emit = defineEmits<{ activate: [] }>()
const { t } = useI18n()

const sourceLabel = computed(() => t(`pipeline.debug.sources.${props.entry.source}`))
const kindLabel = computed(() =>
  props.entry.kind ? t(`pipeline.node.kinds.${props.entry.kind}`) : ''
)
const outputLabel = computed(() => t(`pipeline.params.outputs.${props.entry.output}`))
const statusLabel = computed(() => {
  if (!props.entry.ok) return t('pipeline.debug.failed')
  if (props.entry.skipped) return t('pipeline.debug.skipped')
  return `${props.entry.durationMs}ms`
})
const statusClass = computed(() => {
  if (!props.entry.ok) return 'entry-status--error'
  if (props.entry.skipped) return 'entry-status--skipped'
  return ''
})
const headerText = computed(() =>
  Object.entries(props.entry.message.headers)
    .map(([name, value]) => `${name}: ${value}`)
    .join('\n')
)
const bodyText = computed(() => decodeDebugBody(props.entry.message.bodyBase64))
// GCodeEditor 行高是 px；应用报文字体设置的 lineHeight 是倍率
const editorLineHeight = computed(() =>
  Math.round(codeFontSettings.size * codeFontSettings.lineHeight)
)
/** 按内容粗判高亮语言：JSON / XML·HTML / 纯文本。 */
const bodyLanguage = computed(() => {
  const text = bodyText.value.trim()
  if (text.startsWith('{') || text.startsWith('[')) return 'json'
  if (/^<\?xml|^<[a-zA-Z]/.test(text)) return 'xml'
  return 'text'
})
const varsText = computed(() =>
  Object.entries(props.entry.vars)
    .map(([name, value]) => `${name} = ${value}`)
    .join('\n')
)
const liveOutputText = computed(() => {
  const entry = props.entry
  if (entry.source !== 'live' || entry.kind !== 'debug') return ''
  if (entry.output === 'body') return bodyText.value
  if (entry.output === 'headers') return headerText.value
  if (entry.output === 'vars') return varsText.value
  return [
    `[headers]\n${headerText.value || '-'}`,
    `[vars]\n${varsText.value || '-'}`,
    `[body]\n${bodyText.value || '-'}`
  ].join('\n\n')
})
</script>

<style scoped>
.debug-entry {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 7px 8px;
  border: 1px solid rgb(var(--c-gray-200));
  border-radius: 6px;
  background: rgb(var(--c-page));
  cursor: pointer;
  transition: border-color 0.12s ease;
}

.debug-entry:hover {
  border-color: rgb(var(--c-gray-300));
}

.debug-entry--error {
  border-color: rgb(var(--c-red-200, 254 202 202));
}

.debug-entry--expanded {
  border-color: rgb(var(--c-blue-400, 96 165 250));
}

.debug-entry--final {
  background: rgb(var(--c-blue-50, 239 246 255));
}

.entry-head {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.entry-seq {
  flex-shrink: 0;
  font-size: 11px;
  font-weight: 700;
  color: rgb(var(--c-gray-500));
  font-family: var(--font-mono);
}

.entry-name {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  font-weight: 600;
  color: rgb(var(--c-gray-900));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.entry-status {
  flex-shrink: 0;
  font-size: 10px;
  color: rgb(var(--c-green-700));
  font-family: var(--font-mono);
}

.entry-status--error {
  color: rgb(var(--c-red-700));
}

.entry-status--skipped {
  color: rgb(var(--c-gray-500));
}

.entry-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.badge {
  display: inline-flex;
  align-items: center;
  padding: 0 5px;
  height: 16px;
  border-radius: 4px;
  font-size: 10px;
  background: rgb(var(--c-gray-200));
  color: rgb(var(--c-gray-700));
}

.badge--final,
.badge--test {
  background: rgb(var(--c-blue-100, 219 234 254));
  color: rgb(var(--c-blue-700, 29 78 216));
}

.badge--inject {
  background: rgb(var(--c-indigo-100, 224 231 255));
  color: rgb(var(--c-indigo-700, 67 56 202));
}

.badge--live {
  background: rgb(var(--c-green-100, 220 252 231));
  color: rgb(var(--c-green-700));
}

.badge--label {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.entry-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: rgb(var(--c-gray-500));
}

.entry-url {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: var(--font-mono);
}

.entry-code {
  flex-shrink: 0;
  font-family: var(--font-mono);
}

.entry-detail {
  margin-top: 4px;
  padding-top: 6px;
  border-top: 1px dashed rgb(var(--c-gray-300));
  display: flex;
  flex-direction: column;
  gap: 4px;
  cursor: default;
}

.detail-error {
  font-size: 11px;
  color: rgb(var(--c-red-700));
  word-break: break-all;
}

.detail-grid {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 2px 8px;
  font-size: 11px;
}

.detail-key {
  color: rgb(var(--c-gray-500));
}

.detail-val {
  color: rgb(var(--c-gray-900));
  word-break: break-all;
  font-family: var(--font-mono);
}

.detail-label {
  margin-top: 2px;
  font-size: 11px;
  font-weight: 600;
  color: rgb(var(--c-gray-700));
}

.detail-url {
  font-size: 11px;
  color: rgb(var(--c-gray-900));
  word-break: break-all;
  font-family: var(--font-mono);
}

.detail-pre {
  margin: 0;
  padding: 5px 6px;
  border-radius: 4px;
  background: rgb(var(--c-white));
  border: 1px solid rgb(var(--c-gray-200));
  font-size: 11px;
  font-family: var(--font-mono);
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 160px;
  overflow-y: auto;
}

.detail-editor {
  max-height: 220px;
  overflow-y: auto;
  border: 1px solid rgb(var(--c-gray-200));
  border-radius: 4px;
}
</style>

<template>
  <div class="test-panel">
    <div class="test-title">{{ t('proxyAuto.http.editor.test.title') }}</div>
    <div class="test-inputs">
      <label class="field full">
        <span>{{ t(sampleLabelKey) }}</span>
        <GCodeEditor
          v-model="sample"
          :language="editorLanguage"
          :font-family="codeFontSettings.family"
          :font-size="codeFontSettings.size"
          :line-height="editorLineHeight"
          :show-toolbar="false"
          :show-minimap="false"
          :placeholder="t(samplePlaceholderKey)"
          min-height="110px"
        />
      </label>
      <label v-if="kind !== 'ws'" class="field full">
        <span>{{ t('proxyAuto.http.editor.test.url') }}</span>
        <input v-model="url" type="text" spellcheck="false" :placeholder="t('proxyAuto.http.editor.test.urlPlaceholder')" />
      </label>
      <div class="test-flags">
        <GCheckbox v-if="kind !== 'ws'" v-model="inScope">
          {{ t('proxyAuto.http.editor.test.inScope') }}
        </GCheckbox>
        <GCheckbox v-else v-model="clientToServer">
          {{ t('proxyAuto.ws.editor.test.clientToServer') }}
        </GCheckbox>
        <button type="button" class="test-run" :disabled="running || !sample.trim()" @click="run">
          {{ running ? t('proxyAuto.http.editor.test.running') : t('proxyAuto.http.editor.test.run') }}
        </button>
      </div>
    </div>

    <p v-if="error" class="test-error">{{ t(errorKey, { error }) }}</p>
    <div v-if="tested" class="test-compare">
      <div class="compare-col">
        <div class="compare-label">{{ t('proxyAuto.http.editor.test.original') }}</div>
        <GCodeEditor
          :model-value="originalText"
          :language="editorLanguage"
          :font-family="codeFontSettings.family"
          :font-size="codeFontSettings.size"
          :line-height="editorLineHeight"
          :show-toolbar="false"
          :show-minimap="false"
          readonly
          fill
          min-height="0"
          :auto-resize="false"
          class="compare-editor"
        />
      </div>
      <div class="compare-col">
        <div class="compare-label">{{ t('proxyAuto.http.editor.test.result') }}</div>
        <GCodeEditor
          :model-value="resultText"
          :language="editorLanguage"
          :font-family="codeFontSettings.family"
          :font-size="codeFontSettings.size"
          :line-height="editorLineHeight"
          :show-toolbar="false"
          :show-minimap="false"
          readonly
          fill
          min-height="0"
          :auto-resize="false"
          class="compare-editor"
        />
      </div>
    </div>
    <p v-if="tested && !error && !changed" class="test-unchanged">
      {{ t('proxyAuto.http.editor.test.unchanged') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import GCheckbox from 'dingdong-ui/components/basic/GCheckbox.vue'
import GCodeEditor from 'dingdong-ui/components/form/GCodeEditor.vue'
import type {
  ProxyAutoHttpRule,
  ProxyAutoTestKind,
  ProxyAutoWsRule
} from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'
import { codeFontSettings } from '@/stores/codeFont'
import { base64ToBytes, bytesToBase64 } from '@/utils/encoding'

const props = defineProps<{
  kind: ProxyAutoTestKind
  rule: ProxyAutoHttpRule | ProxyAutoWsRule
}>()

const { t } = useI18n()

const sample = ref('')
const url = ref('')
const inScope = ref(true)
const clientToServer = ref(true)
const running = ref(false)
const tested = ref(false)
const changed = ref(false)
const error = ref('')
const resultText = ref('')
const originalText = ref('')

const sampleLabelKey = computed(() =>
  props.kind === 'ws' ? 'proxyAuto.ws.editor.test.sample' : 'proxyAuto.http.editor.test.sample'
)
const samplePlaceholderKey = computed(() =>
  props.kind === 'ws'
    ? 'proxyAuto.ws.editor.test.samplePlaceholder'
    : 'proxyAuto.http.editor.test.samplePlaceholder'
)
const errorKey = computed(() =>
  props.kind === 'ws' ? 'proxyAuto.ws.editor.test.error' : 'proxyAuto.http.editor.test.error'
)

// GCodeEditor 行高是 px；应用报文字体设置的 lineHeight 是倍率
const editorLineHeight = computed(() =>
  Math.round(codeFontSettings.size * codeFontSettings.lineHeight)
)
const editorLanguage = computed(() => (props.kind === 'ws' ? 'text' : 'http'))

const toText = (base64: string): string => {
  const bytes = base64ToBytes(base64)
  if (!bytes) return ''
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return `(binary ${bytes.length}B)`
  }
}

const run = async () => {
  running.value = true
  tested.value = false
  error.value = ''
  try {
    const payload = {
      kind: props.kind,
      rule: props.rule,
      sampleBase64: bytesToBase64(new TextEncoder().encode(sample.value)),
      url: url.value,
      inScope: inScope.value,
      clientToServer: clientToServer.value
    }
    const output = await ipcApiService.proxyAutoTestRule(payload)
    originalText.value = sample.value
    resultText.value = toText(output.resultBase64)
    changed.value = output.changed
    tested.value = true
    if (output.error) {
      error.value = output.error
    }
  } catch (cause) {
    tested.value = true
    originalText.value = sample.value
    resultText.value = sample.value
    changed.value = false
    error.value = cause instanceof Error ? cause.message : String(cause)
  } finally {
    running.value = false
  }
}
</script>

<style scoped>
.test-panel {
  @apply mt-3 pt-3 border-t border-gray-200;
}
.test-title {
  @apply text-xs font-semibold text-gray-600 mb-2;
}
.test-inputs .field {
  @apply flex flex-col gap-1 mb-2;
}
.test-inputs .field span {
  @apply text-xs text-gray-500;
}
.test-inputs input {
  @apply w-full px-2 py-1.5 text-xs font-mono border border-gray-300 rounded bg-white;
}

.compare-editor {
  @apply h-40 overflow-hidden rounded border border-gray-200;
}
.test-flags {
  @apply flex items-center gap-4;
}
.test-run {
  @apply px-3 py-1 text-xs border border-gray-300 rounded bg-white hover:bg-gray-50 disabled:opacity-50;
}
.test-error {
  @apply mt-2 text-xs text-red-600 break-all;
}
.test-compare {
  @apply mt-2 grid grid-cols-2 gap-2;
}
.compare-label {
  @apply text-xs text-gray-500 mb-1;
}
.test-unchanged {
  @apply mt-1 text-xs text-gray-400;
}
</style>

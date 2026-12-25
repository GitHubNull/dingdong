<template>
  <div class="mock-script-editor">
    <div class="script-toolbar">
      <button type="button" class="tool-btn" @click="insertTemplate">
        <DdCode size="14" />
        {{ t('mock.script.insertTemplate') }}
      </button>
      <button type="button" class="tool-btn" :disabled="importing" @click="importFile">
        <DdUpload size="14" />
        {{ t('mock.script.import') }}
      </button>
      <button type="button" class="tool-btn" :disabled="!source.trim()" @click="showTest = true">
        <DdPlay size="14" />
        {{ t('mock.script.test') }}
      </button>
      <span class="timeout-hint">{{ t('mock.script.timeout', { seconds: timeoutSeconds }) }}</span>
    </div>

    <div class="script-body">
      <GCodeEditor
        v-model="source"
        language="go"
        :tab-size="4"
        :font-family="codeFontSettings.family"
        :font-size="codeFontSettings.size"
        :line-height="editorLineHeight"
        :show-minimap="false"
        fill
        min-height="0"
        :auto-resize="false"
      />
    </div>

    <p class="script-hint">{{ t('mock.script.hint') }}</p>

    <MockTestDialog
      v-model="showTest"
      :source="source"
      :initial-method="rule.method"
      :initial-url="rule.pattern"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdCode, DdPlay, DdUpload } from '@/components/ui/icon/ddCompatIcons'
import GCodeEditor from 'dingdong-ui/components/form/GCodeEditor.vue'
import MockTestDialog from '@/components/mock/MockTestDialog.vue'
import { MOCK_SCRIPT_TEMPLATE } from '@/components/mock/scriptTemplate'
import type { MockRule } from '@/services/api'
import { apiService } from '@/services/api'
import { ipcApiService } from '@/services/api/ipcApiService'
import { useToast } from '@/composables/useToast'
import { codeFontSettings } from '@/stores/codeFont'

const props = defineProps<{ rule: MockRule; timeoutMs: number }>()
const emit = defineEmits<{ 'update:rule': [rule: MockRule] }>()

const { t } = useI18n()
const { success, error: toastError } = useToast()
const showTest = ref(false)
const importing = ref(false)

const timeoutSeconds = computed(() => Math.max(1, Math.round(props.timeoutMs / 1000)))
// GCodeEditor 行高是 px；应用报文字体设置的 lineHeight 是倍率
const editorLineHeight = computed(() =>
  Math.round(codeFontSettings.size * codeFontSettings.lineHeight)
)
const source = computed({
  get: () => (props.rule.response.type === 'script' ? props.rule.response.source : ''),
  set: (value: string) => {
    if (props.rule.response.type !== 'script') return
    emit('update:rule', {
      ...props.rule,
      response: { ...props.rule.response, source: value }
    })
  }
})

function insertTemplate(): void {
  const current = source.value
  const joined = current.trim() ? `${current.replace(/\s*$/, '')}\n\n${MOCK_SCRIPT_TEMPLATE}` : MOCK_SCRIPT_TEMPLATE
  source.value = joined
  success(t('mock.script.templateInserted'))
}

async function importFile(): Promise<void> {
  importing.value = true
  try {
    const path = await ipcApiService.openFileDialog([
      { name: 'Go', extensions: ['go'] },
      { name: t('mock.script.import'), extensions: ['*'] }
    ])
    if (!path) return
    source.value = await apiService.loadMockScriptFile(path)
    success(t('mock.toast.scriptImported'))
  } catch (cause) {
    toastError(t('mock.toast.scriptImportFailed', { msg: messageOf(cause) }))
  } finally {
    importing.value = false
  }
}

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}
</script>

<style scoped>
.mock-script-editor {
  @apply flex h-full min-h-0 flex-col gap-1;
}

.script-toolbar {
  @apply flex shrink-0 flex-wrap items-center gap-1;
}

.tool-btn {
  @apply inline-flex items-center gap-1 rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50;
}

.timeout-hint {
  @apply ml-auto truncate text-[10px] text-gray-400;
}

.script-body {
  @apply min-h-0 flex-1;
}

.script-hint {
  @apply shrink-0 rounded bg-gray-50 px-2 py-1 text-[10px] leading-4 text-gray-500;
}
</style>

<template>
  <GModal
    :model-value="modelValue"
    :title="t('session.parse.title')"
    size="large"
    :width="860"
    compact
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="parse-body">
      <div class="raw-head">
        <span class="section-label">{{ t('session.parse.raw') }}</span>
        <div class="raw-actions">
          <GButton variant="action" size="sm" @click="pasteClipboard">
            <template #icon><DdClipboard size="14" /></template>
            {{ t('session.parse.pasteClipboard') }}
          </GButton>
          <GButton variant="primary" size="sm" :loading="parsing" :disabled="!raw.trim()" @click="parse">
            <template #icon><DdFlash size="14" /></template>
            {{ parsing ? t('session.parse.parsing') : t('session.parse.parse') }}
          </GButton>
        </div>
      </div>
      <GCodeEditor
        v-model="raw"
        language="http"
        :show-toolbar="false"
        :show-minimap="false"
        :placeholder="t('session.parse.rawPlaceholder')"
        min-height="140px"
        class="raw-input"
      />

      <template v-if="result">
        <p class="match-hint">{{ matchHint }}</p>

        <div class="candidates-head">
          <span class="section-label">{{ t('session.parse.candidates') }}</span>
          <span class="candidate-count">{{ selectedCount }}/{{ result.candidates.length }}</span>
        </div>

        <div class="candidates-wrap">
          <table class="candidates-table">
            <thead>
              <tr>
                <th class="col-check">
                  <input
                    type="checkbox"
                    :checked="allSelected"
                    :aria-label="t('session.parse.candidates')"
                    @change="toggleAll(($event.target as HTMLInputElement).checked)"
                  />
                </th>
                <th class="col-cand-name">{{ t('session.parse.colName') }}</th>
                <th class="col-cand-location">{{ t('session.parse.colLocation') }}</th>
                <th class="col-cand-expression">{{ t('session.parse.colExpression') }}</th>
                <th class="col-cand-value">{{ t('session.parse.colValue') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(candidate, index) in result.candidates" :key="index">
                <td class="col-check">
                  <input v-model="checked[index]" type="checkbox" :aria-label="candidate.name" />
                </td>
                <td class="col-cand-name" :title="candidate.name">{{ candidate.name }}</td>
                <td class="col-cand-location">{{ t(`session.locations.${candidate.location}`) }}</td>
                <td class="col-cand-expression" :title="candidate.expression">{{ candidate.expression }}</td>
                <td class="col-cand-value" :title="candidate.value">{{ candidate.value }}</td>
              </tr>
            </tbody>
          </table>
          <GEmpty
            v-if="!result.candidates.length"
            size="small"
            :description="t('session.parse.emptyCandidates')"
          />
        </div>

        <div class="import-row">
          <label class="field name-field">
            <span class="field-label">{{ t('session.parse.sessionName') }}</span>
            <input
              v-model="sessionName"
              type="text"
              class="g-input"
              :placeholder="t('session.parse.sessionNamePlaceholder')"
            />
          </label>
          <label class="save-defs">
            <input v-model="saveAsDefs" type="checkbox" />
            <span>{{ t('session.parse.saveAsFieldDefs') }}</span>
          </label>
        </div>
      </template>
    </div>

    <template #footer>
      <GButton variant="secondary" size="sm" @click="emit('update:modelValue', false)">
        {{ t('session.parse.cancel') }}
      </GButton>
      <GButton variant="primary" size="sm" :disabled="!result || !selectedCount" @click="doImport">
        {{ t('session.parse.import') }}
      </GButton>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdClipboard, DdFlash } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GCodeEditor from 'dingdong-ui/components/form/GCodeEditor.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import type { SessionParseResult, UserSession } from '@/services/api/sessionTypes'
import { ipcApiService } from '@/services/api/ipcApiService'
import { bytesToBase64 } from '@/utils/encoding'
import { useToast } from '@/composables/useToast'
import { sessionStore } from '@/stores/session'

const props = defineProps<{
  modelValue: boolean
  /** 打开时预填的原始报文（右键「从报文导入会话」）；为空则保持输入框现状 */
  initialRaw?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const { t } = useI18n()
const { success, error: toastError } = useToast()
const config = sessionStore.config

const raw = ref('')
const parsing = ref(false)
const result = ref<SessionParseResult | null>(null)
const checked = ref<boolean[]>([])
const sessionName = ref('')
const saveAsDefs = ref(true)

const selectedCount = computed(() => checked.value.filter(Boolean).length)
const allSelected = computed(
  () => checked.value.length > 0 && checked.value.every(Boolean)
)

const matchHint = computed(() => {
  const current = result.value
  if (!current) return ''
  if (current.fallbackToAll) return t('session.parse.matchAll')
  switch (current.matchSource) {
    case 'enabledPlan':
      return t('session.parse.matchPlan', { name: current.planName ?? '' })
    case 'disabledPlan':
      return t('session.parse.matchPlanDisabled', { name: current.planName ?? '' })
    case 'enabledField':
      return t('session.parse.matchField')
    case 'disabledField':
      return t('session.parse.matchFieldDisabled')
    case 'defaultField':
      return t('session.parse.matchDefault')
    default:
      return t('session.parse.matchAll')
  }
})

watch(
  () => props.modelValue,
  async (open) => {
    if (!open) {
      result.value = null
      return
    }
    const preset = props.initialRaw?.trim()
    if (preset) {
      raw.value = preset
      result.value = null
      await parse()
    }
  }
)

async function parse(): Promise<void> {
  if (!raw.value.trim() || parsing.value) return
  parsing.value = true
  try {
    const base64 = bytesToBase64(new TextEncoder().encode(raw.value))
    result.value = await sessionStore.parseMessage(base64)
    checked.value = result.value.candidates.map((candidate) => candidate.autoSelected)
    if (!sessionName.value.trim()) {
      sessionName.value = t('session.list.defaultName', {
        index: config.value.sessions.length + 1
      })
    }
  } catch (cause) {
    toastError(t('session.parse.parseFailed', { message: messageOf(cause) }))
  } finally {
    parsing.value = false
  }
}

async function pasteClipboard(): Promise<void> {
  try {
    const text = await ipcApiService.readClipboardText()
    if (!text.trim()) {
      toastError(t('session.parse.clipboardEmpty'))
      return
    }
    raw.value = text
  } catch {
    toastError(t('session.parse.clipboardEmpty'))
  }
}

function toggleAll(value: boolean): void {
  checked.value = checked.value.map(() => value)
}

function doImport(): void {
  const current = result.value
  if (!current) return
  const picked = current.candidates.filter((_, index) => checked.value[index])
  if (!picked.length) {
    toastError(t('session.parse.noSelection'))
    return
  }
  const name =
    sessionName.value.trim() ||
    t('session.list.defaultName', { index: config.value.sessions.length + 1 })
  const session: UserSession = {
    id: sessionStore.newId(),
    name,
    description: '',
    group: '',
    enabled: true,
    active: false,
    fields: picked.map((candidate) => ({
      name: candidate.name,
      value: candidate.value,
      location: candidate.location,
      path: candidate.expression
    }))
  }
  config.value.sessions.push(session)

  if (saveAsDefs.value) {
    for (const candidate of picked) {
      const exists = config.value.fieldDefs.some(
        (def) => def.fieldName === candidate.name && def.position === candidate.location
      )
      if (!exists) {
        config.value.fieldDefs.push({
          id: sessionStore.newId(),
          fieldName: candidate.name,
          position: candidate.location,
          expression: candidate.expression,
          remark: '',
          enabled: true
        })
      }
    }
  }

  success(t('session.parse.imported', { name, count: picked.length }))
  emit('update:modelValue', false)
}

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}
</script>

<style scoped>
.parse-body {
  @apply flex flex-col gap-2 px-4 py-3;
}

.raw-head {
  @apply flex items-center justify-between;
}

.raw-actions {
  @apply flex items-center gap-1.5;
}

.section-label {
  @apply text-xs font-medium text-gray-700;
}

.raw-input {
  @apply w-full resize-y rounded border border-gray-300 bg-gray-50 p-2 font-mono text-[11px] leading-5 text-gray-800 focus:border-blue-400 focus:outline-none;
}

.match-hint {
  @apply rounded bg-blue-50 px-2 py-1 text-[11px] text-blue-700;
}

.candidates-head {
  @apply mt-1 flex items-center justify-between;
}

.candidate-count {
  @apply font-mono text-[10px] text-gray-400;
}

.candidates-wrap {
  @apply overflow-auto rounded border border-gray-200;
  max-height: 240px;
}

.candidates-table {
  @apply w-full border-collapse text-xs;
}

.candidates-table th {
  @apply sticky top-0 z-10 border-b border-gray-200 bg-gray-50 px-2 py-1.5 text-left font-medium text-gray-500;
}

.candidates-table td {
  @apply border-b border-gray-100 px-2 py-1 text-gray-700;
}

.col-check {
  @apply w-8 text-center;
}

.col-cand-name {
  @apply max-w-[150px] truncate;
}

.col-cand-location {
  @apply w-28 whitespace-nowrap text-gray-500;
}

.col-cand-expression {
  @apply max-w-[200px] truncate font-mono text-[11px];
}

.col-cand-value {
  @apply max-w-[220px] truncate text-gray-500;
}

.import-row {
  @apply mt-1 flex flex-wrap items-end gap-3;
}

.name-field {
  @apply flex w-72 flex-col gap-1;
}

.field-label {
  @apply text-xs font-medium text-gray-700;
}

.g-input {
  @apply w-full rounded border border-gray-300 px-2 py-1 text-xs text-gray-800 focus:border-blue-400 focus:outline-none;
}

.save-defs {
  @apply flex items-center gap-1.5 pb-1.5 text-[11px] text-gray-600;
}
</style>

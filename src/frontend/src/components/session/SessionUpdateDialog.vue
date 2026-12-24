<template>
  <GModal
    :model-value="modelValue"
    :title="t('session.update.title')"
    size="large"
    :width="900"
    compact
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="update-body">
      <div class="top-row">
        <label class="field session-field">
          <span class="field-label">{{ t('session.update.session') }}</span>
          <GSelect
            class="field-select"
            :model-value="chosenId"
            :options="sessionOptions"
            :placeholder="t('session.update.noSession')"
            :aria-label="t('session.update.session')"
            @update:model-value="chosenId = String($event)"
          />
        </label>
        <div class="raw-block">
          <div class="raw-head">
            <span class="field-label">{{ t('session.update.raw') }}</span>
            <div class="raw-actions">
              <GButton variant="action" size="sm" @click="pasteClipboard">
                <template #icon><DdClipboard size="14" /></template>
                {{ t('session.parse.pasteClipboard') }}
              </GButton>
              <GButton
                variant="primary"
                size="sm"
                :loading="diffing"
                :disabled="!raw.trim() || !chosenId"
                @click="runDiff"
              >
                <template #icon><DdMerge size="14" /></template>
                {{ diffing ? t('session.parse.parsing') : t('session.update.parse') }}
              </GButton>
            </div>
          </div>
          <GCodeEditor
            v-model="raw"
            language="http"
            :show-toolbar="false"
            :show-minimap="false"
            :placeholder="t('session.update.rawPlaceholder')"
            min-height="140px"
            class="raw-input"
          />
        </div>
      </div>

      <template v-if="diff">
        <div class="diff-head">
          <span class="section-label">{{ t('session.update.diff') }}</span>
          <span class="diff-hint">{{ t('session.update.applyHint') }}</span>
        </div>

        <div class="diff-wrap">
          <table class="diff-table">
            <thead>
              <tr>
                <th class="col-check"></th>
                <th class="col-status">{{ t('session.update.status') }}</th>
                <th class="col-name">{{ t('session.parse.colName') }}</th>
                <th class="col-location">{{ t('session.parse.colLocation') }}</th>
                <th class="col-expression">{{ t('session.parse.colExpression') }}</th>
                <th class="col-values">{{ t('session.parse.colValue') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(item, index) in diff.diffs" :key="index">
                <td class="col-check">
                  <input
                    v-model="checked[index]"
                    type="checkbox"
                    :disabled="!isApplicable(item.status)"
                    :aria-label="item.name"
                  />
                </td>
                <td class="col-status">
                  <span class="status-badge" :class="item.status">{{ statusLabel(item.status) }}</span>
                </td>
                <td class="col-name" :title="item.name">{{ item.name }}</td>
                <td class="col-location">{{ t(`session.locations.${item.location}`) }}</td>
                <td class="col-expression" :title="item.expression">{{ item.expression }}</td>
                <td class="col-values">
                  <span class="value-old" :title="item.oldValue ?? ''">
                    {{ item.oldValue ?? t('session.update.none') }}
                  </span>
                  <span class="value-arrow" aria-hidden="true">→</span>
                  <span class="value-new" :title="item.newValue ?? ''">
                    {{ item.newValue ?? t('session.update.none') }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </div>

    <template #footer>
      <GButton variant="secondary" size="sm" @click="emit('update:modelValue', false)">
        {{ t('session.update.cancel') }}
      </GButton>
      <GButton variant="primary" size="sm" :disabled="!diff || !selectedCount" @click="applyChanges">
        {{ t('session.update.apply') }}
      </GButton>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdClipboard, DdMerge } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GCodeEditor from 'dingdong-ui/components/form/GCodeEditor.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import type { SessionDiffResult, SessionDiffStatus } from '@/services/api/sessionTypes'
import { ipcApiService } from '@/services/api/ipcApiService'
import { bytesToBase64 } from '@/utils/encoding'
import { useToast } from '@/composables/useToast'
import { sessionStore } from '@/stores/session'

const props = defineProps<{
  modelValue: boolean
  sessionId: string | null
  /** 打开时预填的原始报文（右键「从报文更新会话」）；有值时自动比对 */
  initialRaw?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const { t } = useI18n()
const { success, error: toastError } = useToast()
const config = sessionStore.config

const sessions = computed(() => config.value.sessions)
const sessionOptions = computed(() =>
  sessions.value.map(item => ({ value: item.id, label: item.name }))
)
const raw = ref('')
const diffing = ref(false)
const diff = ref<SessionDiffResult | null>(null)
const checked = ref<boolean[]>([])
const chosenId = ref('')

const selectedCount = computed(
  () => diff.value?.diffs.filter((item, index) => checked.value[index] && isApplicable(item.status)).length ?? 0
)

watch(
  () => props.modelValue,
  async (open) => {
    if (!open) {
      diff.value = null
      return
    }
    chosenId.value = props.sessionId ?? config.value.sessions[0]?.id ?? ''
    diff.value = null
    const preset = props.initialRaw?.trim()
    if (preset) {
      raw.value = preset
      if (chosenId.value) await runDiff()
    }
  }
)

function isApplicable(status: SessionDiffStatus): boolean {
  return status === 'updated' || status === 'new'
}

function statusLabel(status: SessionDiffStatus): string {
  switch (status) {
    case 'updated':
      return t('session.update.statusUpdated')
    case 'unchanged':
      return t('session.update.statusUnchanged')
    case 'new':
      return t('session.update.statusNew')
    default:
      return t('session.update.statusMissing')
  }
}

async function runDiff(): Promise<void> {
  if (!chosenId.value || !raw.value.trim() || diffing.value) return
  diffing.value = true
  try {
    const base64 = bytesToBase64(new TextEncoder().encode(raw.value))
    diff.value = await sessionStore.diffMessage(chosenId.value, base64)
    checked.value = diff.value.diffs.map((item) => item.selected && isApplicable(item.status))
  } catch (cause) {
    toastError(t('session.update.diffFailed', { message: messageOf(cause) }))
  } finally {
    diffing.value = false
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

function applyChanges(): void {
  const current = diff.value
  if (!current) return
  const session = config.value.sessions.find((item) => item.id === current.sessionId)
  if (!session) return
  let changes = 0
  current.diffs.forEach((item, index) => {
    if (!checked.value[index] || !isApplicable(item.status) || item.newValue === null) return
    const field = {
      name: item.name,
      value: item.newValue,
      location: item.location,
      path: item.expression
    }
    if (item.status === 'updated' && item.fieldIndex !== null && item.fieldIndex < session.fields.length) {
      session.fields[item.fieldIndex] = field
      changes += 1
    } else if (item.status === 'new') {
      session.fields.push(field)
      changes += 1
    }
  })
  if (!changes) {
    toastError(t('session.update.noSelection'))
    return
  }
  success(t('session.update.applied', { name: session.name, count: changes }))
  emit('update:modelValue', false)
}

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}
</script>

<style scoped>
.update-body {
  @apply flex flex-col gap-2 px-4 py-3;
}

.top-row {
  @apply flex flex-col gap-2;
}

.field {
  @apply flex flex-col gap-1;
}

.session-field {
  @apply w-72 max-w-full;
}

.field-label {
  @apply text-xs font-medium text-gray-700;
}

.field-select :deep(.g-select) {
  @apply w-full rounded border border-gray-300 bg-white text-xs text-gray-800 focus:border-blue-400 focus:outline-none;
  padding: 0.25rem 1.75rem 0.25rem 0.5rem;
}

.field-select :deep(.g-select__arrow) {
  right: 0.375rem;
}

.raw-block {
  @apply flex flex-col gap-1;
}

.raw-head {
  @apply flex items-center justify-between;
}

.raw-actions {
  @apply flex items-center gap-1.5;
}

.raw-input {
  @apply w-full resize-y rounded border border-gray-300 bg-gray-50 p-2 font-mono text-[11px] leading-5 text-gray-800 focus:border-blue-400 focus:outline-none;
}

.diff-head {
  @apply mt-1 flex flex-wrap items-center gap-2;
}

.section-label {
  @apply text-xs font-medium text-gray-700;
}

.diff-hint {
  @apply text-[10px] text-gray-400;
}

.diff-wrap {
  @apply overflow-auto rounded border border-gray-200;
  max-height: 260px;
}

.diff-table {
  @apply w-full border-collapse text-xs;
}

.diff-table th {
  @apply sticky top-0 z-10 border-b border-gray-200 bg-gray-50 px-2 py-1.5 text-left font-medium text-gray-500;
}

.diff-table td {
  @apply border-b border-gray-100 px-2 py-1 text-gray-700;
}

.col-check {
  @apply w-8 text-center;
}

.col-status {
  @apply w-16 whitespace-nowrap;
}

.col-name {
  @apply max-w-[120px] truncate;
}

.col-location {
  @apply w-28 whitespace-nowrap text-gray-500;
}

.col-expression {
  @apply max-w-[160px] truncate font-mono text-[11px];
}

.col-values {
  @apply max-w-[280px];
}

.value-old {
  @apply inline-block max-w-[100px] truncate align-bottom text-gray-400;
}

.value-arrow {
  @apply mx-1 text-gray-300;
}

.value-new {
  @apply inline-block max-w-[120px] truncate align-bottom text-emerald-700;
}

.status-badge {
  @apply rounded px-1.5 py-0.5 text-[10px];
}

.status-badge.updated {
  @apply bg-amber-50 text-amber-700;
}

.status-badge.unchanged {
  @apply bg-gray-100 text-gray-500;
}

.status-badge.new {
  @apply bg-emerald-50 text-emerald-700;
}

.status-badge.missing {
  @apply bg-red-50 text-red-600;
}
</style>

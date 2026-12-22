<template>
  <div class="tls-tab">
    <div class="section-header">
      <div class="section-heading">
        <h4>{{ t('proxyAuto.tls.sectionTitle') }}</h4>
        <p>{{ t('proxyAuto.tls.sectionHint') }}</p>
      </div>
    </div>

    <div class="paste-row">
      <input
        v-model="pasteUrl"
        type="text"
        spellcheck="false"
        :placeholder="t('proxyAuto.tls.pastePlaceholder')"
        @keyup.enter="pasteEntry"
      />
      <button type="button" class="tool-btn" @click="pasteEntry">
        {{ t('proxyAuto.tls.paste') }}
      </button>
      <span v-if="pasteErrorKey" class="paste-error">{{ t(pasteErrorKey) }}</span>
    </div>

    <div class="switch-rows">
      <div class="switch-row">
        <div class="switch-text">
          <h4>{{ t('proxyAuto.tls.autoAdd') }}</h4>
          <p>{{ t('proxyAuto.tls.autoAddHint') }}</p>
        </div>
        <GSwitch :model-value="tlsAutoAddOnFailure" @update:model-value="emit('update:autoAdd', $event)" />
      </div>
      <div class="switch-row">
        <div class="switch-text">
          <h4>{{ t('proxyAuto.tls.applyOutOfScope') }}</h4>
          <p>{{ t('proxyAuto.tls.applyOutOfScopeHint') }}</p>
        </div>
        <GSwitch :model-value="tlsApplyToOutOfScope" @update:model-value="emit('update:applyOutOfScope', $event)" />
      </div>
    </div>

    <div class="rule-toolbar">
      <button class="tool-btn" type="button" @click="openAdd">
        <DdPlus size="14" />
        {{ t('proxyAuto.common.add') }}
      </button>
      <button class="tool-btn" type="button" :disabled="!selectedId" @click="openEdit">
        <DdEdit size="14" />
        {{ t('proxyAuto.common.edit') }}
      </button>
      <button class="tool-btn" type="button" :disabled="!selectedId" @click="removeSelected">
        <DdDelete size="14" />
        {{ t('proxyAuto.common.remove') }}
      </button>
    </div>

    <div class="table-scroll">
      <table class="rule-table">
        <thead>
          <tr>
            <th class="col-enabled">{{ t('proxyAuto.tls.table.enabled') }}</th>
            <th>{{ t('proxyAuto.tls.table.host') }}</th>
            <th class="col-port">{{ t('proxyAuto.tls.table.port') }}</th>
            <th class="col-regex">{{ t('proxyAuto.tls.table.regex') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="entry in entries"
            :key="entry.id"
            :class="['rule-row', { selected: entry.id === selectedId, disabled: !entry.enabled }]"
            @click="emit('update:selectedId', entry.id)"
            @dblclick="openEdit"
          >
            <td class="cell-enabled" @click.stop>
              <GSwitch
                :model-value="entry.enabled"
                size="small"
                @update:model-value="toggleEntry(entry.id, $event)"
              />
            </td>
            <td class="cell-code" :title="entry.host">
              <code>{{ entry.host }}</code>
            </td>
            <td>{{ entry.port || t('proxyAuto.common.allPorts') }}</td>
            <td>{{ entry.isRegex ? t('proxyAuto.common.regex') : '—' }}</td>
          </tr>
        </tbody>
      </table>
      <div v-if="entries.length === 0" class="empty-rules">
        <GEmpty :description="t('proxyAuto.tls.table.empty')">
          <template #actions>
            <GEmptyAction :icon="DdPlus" :label="t('proxyAuto.common.add')" @click="openAdd" />
          </template>
        </GEmpty>
      </div>
    </div>

    <TlsEntryModal
      v-model="editorOpen"
      :entry="editingEntry"
      :editing-existing="editingExisting"
      @save="saveEntry"
    />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GEmptyAction from '@/components/common/ui/GEmptyAction.vue'
import { DdDelete, DdEdit, DdPlus } from '@/components/ui/icon/ddCompatIcons'
import TlsEntryModal from './TlsEntryModal.vue'
import type { ProxyAutoTlsEntry } from '@/services/api'
import { newTlsEntry, tlsEntryFromUrl } from './proxyAutoFormats'

const props = defineProps<{
  entries: ProxyAutoTlsEntry[]
  selectedId: string
  tlsAutoAddOnFailure: boolean
  tlsApplyToOutOfScope: boolean
}>()

const emit = defineEmits<{
  'update:entries': [value: ProxyAutoTlsEntry[]]
  'update:selectedId': [value: string]
  'update:autoAdd': [value: boolean]
  'update:applyOutOfScope': [value: boolean]
}>()

const { t } = useI18n()

const pasteUrl = ref('')
const pasteErrorKey = ref('')
const editorOpen = ref(false)
const editingEntry = ref<ProxyAutoTlsEntry | null>(null)
const editingExisting = ref(false)

const isDuplicate = (entry: ProxyAutoTlsEntry): boolean =>
  props.entries.some(
    item => item.id !== entry.id && item.host === entry.host && item.port === entry.port
  )

const pasteEntry = () => {
  const entry = tlsEntryFromUrl(pasteUrl.value)
  pasteErrorKey.value = entry ? '' : 'proxyAuto.tls.pasteInvalid'
  if (!entry) return
  if (isDuplicate(entry)) {
    pasteErrorKey.value = 'proxyAuto.common.duplicate'
    return
  }
  emit('update:entries', [...props.entries, entry])
  emit('update:selectedId', entry.id)
  pasteUrl.value = ''
}

const openAdd = () => {
  editingEntry.value = newTlsEntry()
  editingExisting.value = false
  editorOpen.value = true
}

const openEdit = () => {
  const selected = props.entries.find(entry => entry.id === props.selectedId)
  if (!selected) return
  editingEntry.value = { ...selected }
  editingExisting.value = true
  editorOpen.value = true
}

const saveEntry = (entry: ProxyAutoTlsEntry) => {
  const list = [...props.entries]
  const index = list.findIndex(item => item.id === entry.id)
  if (index >= 0) {
    list.splice(index, 1, entry)
  } else {
    const id = entry.id || crypto.randomUUID()
    list.push({ ...entry, id })
    emit('update:selectedId', id)
  }
  emit('update:entries', list)
  editorOpen.value = false
}

const removeSelected = () => {
  if (!props.selectedId) return
  emit(
    'update:entries',
    props.entries.filter(entry => entry.id !== props.selectedId)
  )
  emit('update:selectedId', '')
}

const toggleEntry = (id: string, enabled: boolean) => {
  emit(
    'update:entries',
    props.entries.map(entry => (entry.id === id ? { ...entry, enabled } : entry))
  )
}
</script>

<style scoped src="./ProxyAutoRuleTable.styles.css"></style>
<style scoped>
.tls-tab {
  @apply flex flex-col min-h-0 flex-1;
}
.section-header {
  @apply px-4 py-3 border-b border-gray-200 shrink-0;
}
.section-heading h4 {
  @apply text-sm font-semibold text-gray-800;
}
.section-heading p {
  @apply text-xs text-gray-500 mt-1;
}
.paste-row {
  @apply flex items-center gap-2 px-3 py-2 border-b border-gray-200 bg-gray-50 shrink-0;
}
.paste-row input {
  @apply flex-1 px-2 py-1.5 text-xs font-mono border border-gray-300 rounded bg-white
         focus:outline-none focus:ring-1 focus:ring-blue-400;
}
.paste-error {
  @apply text-xs text-red-600;
}
.switch-rows {
  @apply divide-y divide-gray-100 border-b border-gray-200 shrink-0;
}
.switch-row {
  @apply flex items-start justify-between gap-4 px-4 py-2;
}
.switch-text h4 {
  @apply text-sm font-medium text-gray-700;
}
.switch-text p {
  @apply text-xs text-gray-500 mt-0.5;
}
</style>

<template>
  <GModal
    :model-value="modelValue"
    :title="isNew ? t('session.editor.addTitle') : t('session.editor.editTitle', { name: session?.name ?? '' })"
    size="medium"
    :width="780"
    compact
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="draft" class="editor-body">
      <div class="basic-grid">
        <label class="field">
          <span class="field-label">{{ t('session.editor.name') }}</span>
          <input
            v-model="draft.name"
            type="text"
            class="g-input"
            :class="{ invalid: nameInvalid }"
            :placeholder="t('session.editor.namePlaceholder')"
          />
        </label>
        <label class="field">
          <span class="field-label">{{ t('session.editor.group') }}</span>
          <input
            v-model="draft.group"
            type="text"
            class="g-input"
            :placeholder="t('session.editor.groupPlaceholder')"
            list="session-group-options"
          />
          <datalist id="session-group-options">
            <option v-for="group in groupOptions" :key="group" :value="group" />
          </datalist>
        </label>
        <label class="field field-enabled">
          <span class="field-label">{{ t('session.editor.enabled') }}</span>
          <GSwitch v-model="draft.enabled" size="small" />
        </label>
      </div>

      <label class="field">
        <span class="field-label">{{ t('session.editor.description') }}</span>
        <input
          v-model="draft.description"
          type="text"
          class="g-input"
          :placeholder="t('session.editor.descriptionPlaceholder')"
        />
      </label>

      <div class="fields-head">
        <span class="fields-title">{{ t('session.editor.fields') }}</span>
        <GButton variant="secondary" size="sm" @click="addField">
          <template #icon><DdPlus size="14" /></template>
          {{ t('session.editor.addField') }}
        </GButton>
      </div>

      <div class="fields-table-wrap">
        <table class="fields-table">
          <thead>
            <tr>
              <th class="col-field-name">{{ t('session.editor.fieldName') }}</th>
              <th class="col-field-location">{{ t('session.editor.fieldLocation') }}</th>
              <th class="col-field-expression">{{ t('session.editor.fieldExpression') }}</th>
              <th class="col-field-value">{{ t('session.editor.fieldValue') }}</th>
              <th class="col-field-remove"></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(field, index) in draft.fields" :key="index">
              <td>
                <input v-model="field.name" type="text" class="cell-input" :placeholder="t('session.editor.fieldName')" />
              </td>
              <td>
                <GSelect
                  class="cell-select"
                  :model-value="field.location"
                  :options="locationOptions"
                  @update:model-value="setFieldLocation(index, $event)"
                />
              </td>
              <td>
                <input
                  v-model="field.path"
                  type="text"
                  class="cell-input"
                  :placeholder="expressionHint(field.location)"
                />
              </td>
              <td>
                <input v-model="field.value" type="text" class="cell-input" :placeholder="t('session.editor.fieldValue')" />
              </td>
              <td class="col-field-remove">
                <button
                  type="button"
                  class="remove-btn"
                  :title="t('session.editor.removeField')"
                  :aria-label="t('session.editor.removeField')"
                  @click="draft.fields.splice(index, 1)"
                >
                  <DdDelete size="14" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="!draft.fields.length" class="fields-empty">
          <GEmpty size="small" :description="t('session.editor.emptyFields')">
            <template #actions>
              <GEmptyAction :icon="DdPlus" :label="t('session.editor.addField')" @click="addField" />
            </template>
          </GEmpty>
        </div>
      </div>
    </div>

    <template #footer>
      <span v-if="nameInvalid" class="name-error">{{ t('session.editor.nameRequired') }}</span>
      <GButton variant="secondary" size="sm" @click="emit('update:modelValue', false)">
        {{ t('session.editor.cancel') }}
      </GButton>
      <GButton variant="primary" size="sm" @click="handleSave">
        {{ t('session.editor.save') }}
      </GButton>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdDelete, DdPlus } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GEmptyAction from '@/components/common/ui/GEmptyAction.vue'
import { SESSION_LOCATIONS, type SessionLocation, type UserSession } from '@/services/api/sessionTypes'
import { sessionStore } from '@/stores/session'

const props = defineProps<{
  modelValue: boolean
  session: UserSession | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  save: [session: UserSession]
}>()

const { t } = useI18n()
const config = sessionStore.config

const draft = ref<UserSession | null>(null)
const nameInvalid = ref(false)

const isNew = computed(() => !props.session)
const groupOptions = computed(() => {
  const groups = new Set<string>()
  for (const item of config.value.sessions) {
    const group = item.group.trim()
    if (group) groups.add(group)
  }
  return Array.from(groups)
})
const locationOptions = computed(() =>
  SESSION_LOCATIONS.map(location => ({ value: location, label: t(`session.locations.${location}`) }))
)

function setFieldLocation(index: number, value: string | number): void {
  const field = draft.value?.fields[index]
  if (field) field.location = value as SessionLocation
}

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    nameInvalid.value = false
    draft.value = props.session
      ? (JSON.parse(JSON.stringify(props.session)) as UserSession)
      : {
          id: sessionStore.newId(),
          name: t('session.list.defaultName', { index: config.value.sessions.length + 1 }),
          description: '',
          group: '',
          enabled: true,
          active: false,
          fields: []
        }
  }
)

function addField(): void {
  draft.value?.fields.push({ name: '', value: '', location: 'header', path: '' })
}

function expressionHint(location: SessionLocation): string {
  if (location === 'header') return t('session.editor.fieldExpressionHeaderHint')
  if (location === 'bodyXml') return t('session.editor.fieldExpressionXmlHint')
  return t('session.editor.fieldExpressionBodyHint')
}

function handleSave(): void {
  const current = draft.value
  if (!current) return
  const name = current.name.trim()
  if (!name) {
    nameInvalid.value = true
    return
  }
  const normalized: UserSession = {
    ...current,
    name,
    fields: current.fields
      .map((field) => ({
        ...field,
        name: field.name.trim(),
        path: field.path.trim()
      }))
      .filter((field) => field.name !== '' || field.path !== '')
  }
  emit('save', normalized)
}
</script>

<style scoped>
.editor-body {
  @apply flex flex-col gap-3 px-4 py-3;
}

.basic-grid {
  @apply grid gap-3;
  grid-template-columns: 1fr 1fr auto;
}

.field {
  @apply flex min-w-0 flex-col gap-1;
}

.field-enabled {
  @apply items-start;
}

.field-label {
  @apply text-xs font-medium text-gray-700;
}

.g-input {
  @apply w-full rounded border border-gray-300 px-2 py-1 text-xs text-gray-800 focus:border-blue-400 focus:outline-none;
}

.g-input.invalid {
  @apply border-red-400;
}

.fields-head {
  @apply mt-1 flex items-center justify-between;
}

.fields-title {
  @apply text-xs font-medium text-gray-700;
}

.fields-table-wrap {
  @apply min-h-0 overflow-auto rounded border border-gray-200;
  max-height: 320px;
}

.fields-table {
  @apply w-full border-collapse text-xs;
}

.fields-table th {
  @apply sticky top-0 z-10 border-b border-gray-200 bg-gray-50 px-2 py-1.5 text-left font-medium text-gray-500;
}

.fields-table td {
  @apply border-b border-gray-100 px-2 py-1;
}

.cell-input {
  @apply w-full rounded border border-transparent px-1 py-0.5 text-xs text-gray-800 hover:border-gray-200 focus:border-blue-400 focus:outline-none;
}

.cell-select {
  @apply w-full;
}

.cell-select :deep(.g-select) {
  @apply h-6 rounded border-transparent px-1 py-0 text-xs text-gray-800 hover:border-gray-200 focus:border-blue-400 focus:outline-none;
  padding-right: 1.25rem;
}

.cell-select :deep(.g-select__arrow) {
  right: 0.125rem;
}

.col-field-name {
  width: 20%;
}

.col-field-location {
  width: 18%;
}

.col-field-expression {
  width: 26%;
}

.col-field-remove {
  width: 36px;
  @apply text-center;
}

.remove-btn {
  @apply inline-flex h-6 w-6 items-center justify-center rounded text-gray-400 hover:bg-red-50 hover:text-red-500;
}

.fields-empty {
  @apply flex items-center justify-center px-2 py-2;
}

.name-error {
  @apply mr-auto text-[11px] text-red-500;
}
</style>

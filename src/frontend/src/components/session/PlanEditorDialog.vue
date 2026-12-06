<template>
  <GModal
    :model-value="modelValue"
    :title="isNew ? t('session.plans.addTitle') : t('session.plans.editTitle', { name: plan?.name ?? '' })"
    size="medium"
    :width="760"
    compact
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="draft" class="editor-body">
      <div class="basic-grid">
        <label class="field">
          <span class="field-label">{{ t('session.plans.name') }}</span>
          <input
            v-model="draft.name"
            type="text"
            class="g-input"
            :class="{ invalid: nameInvalid }"
            :placeholder="t('session.plans.namePlaceholder')"
          />
        </label>
        <label class="field">
          <span class="field-label">{{ t('session.plans.description') }}</span>
          <input
            v-model="draft.description"
            type="text"
            class="g-input"
            :placeholder="t('session.plans.descriptionPlaceholder')"
          />
        </label>
        <label class="field row-enabled">
          <span class="field-label">{{ t('session.plans.enabled') }}</span>
          <GSwitch v-model="draft.enabled" size="small" />
        </label>
      </div>

      <div class="section-head">
        <span class="section-title">{{ t('session.plans.domainPatterns') }}</span>
        <GButton variant="secondary" size="sm" @click="draft.domainPatterns.push('')">
          <template #icon><RiAddLine size="14" /></template>
          {{ t('session.plans.addPattern') }}
        </GButton>
      </div>
      <div class="pattern-list" :class="{ empty: !draft.domainPatterns.length }">
        <div v-for="(_, index) in draft.domainPatterns" :key="index" class="pattern-row">
          <input
            v-model="draft.domainPatterns[index]"
            type="text"
            class="g-input mono"
            :class="{ invalid: !isValidRegex(draft.domainPatterns[index]) }"
            :placeholder="t('session.plans.patternPlaceholder')"
          />
          <span v-if="!isValidRegex(draft.domainPatterns[index])" class="pattern-error">
            {{ t('session.plans.invalidPattern', { pattern: draft.domainPatterns[index] }) }}
          </span>
          <button
            type="button"
            class="remove-btn"
            :title="t('session.list.delete')"
            :aria-label="t('session.list.delete')"
            @click="draft.domainPatterns.splice(index, 1)"
          >
            <RiDeleteBin6Line size="14" />
          </button>
        </div>
        <div v-if="!draft.domainPatterns.length" class="section-empty">
          <GEmpty size="small" :description="t('session.plans.patternPlaceholder')">
            <template #actions>
              <GEmptyAction
                :icon="RiAddLine"
                :label="t('session.plans.addPattern')"
                @click="draft.domainPatterns.push('')"
              />
            </template>
          </GEmpty>
        </div>
      </div>

      <div class="section-head">
        <span class="section-title">{{ t('session.plans.fields') }}</span>
        <span class="section-hint">{{ t('session.plans.fieldsHint') }}</span>
      </div>
      <div class="fields-columns">
        <div class="fields-column">
          <div class="column-title">{{ t('session.plans.fields') }}</div>
          <div class="column-body">
            <label v-for="def in fieldDefs" :key="def.id" class="def-row">
              <input
                type="checkbox"
                class="def-check"
                :checked="draft.fieldIds.includes(def.id)"
                @change="toggleField(def.id, ($event.target as HTMLInputElement).checked)"
              />
              <span class="def-name">{{ def.fieldName }}</span>
              <span class="location-chip">{{ t(`session.locations.${def.position}`) }}</span>
              <span class="def-expr" :title="def.expression">{{ def.expression }}</span>
            </label>
            <GEmpty v-if="!fieldDefs.length" size="small" :description="t('session.plans.fieldsEmpty')" />
          </div>
        </div>
        <div class="fields-column">
          <div class="column-title">{{ t('session.plans.fields') }} · {{ draft.fieldIds.length }}</div>
          <div class="column-body">
            <div v-for="(fieldId, index) in draft.fieldIds" :key="fieldId" class="ordered-row">
              <span class="order-index">{{ index + 1 }}</span>
              <span class="def-name">{{ fieldNameOf(fieldId) }}</span>
              <button
                type="button"
                class="order-btn"
                :disabled="index === 0"
                :title="t('session.plans.moveUp')"
                :aria-label="t('session.plans.moveUp')"
                @click="moveField(index, -1)"
              >
                <RiArrowUpLine size="13" />
              </button>
              <button
                type="button"
                class="order-btn"
                :disabled="index === draft.fieldIds.length - 1"
                :title="t('session.plans.moveDown')"
                :aria-label="t('session.plans.moveDown')"
                @click="moveField(index, 1)"
              >
                <RiArrowDownLine size="13" />
              </button>
            </div>
            <GEmpty v-if="!draft.fieldIds.length" size="small" :description="t('session.plans.fieldsEmpty')" />
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <span v-if="nameInvalid" class="form-error">{{ t('session.plans.nameRequired') }}</span>
      <GButton variant="secondary" size="sm" @click="emit('update:modelValue', false)">
        {{ t('common.cancel') }}
      </GButton>
      <GButton variant="primary" size="sm" @click="handleSave">
        {{ t('common.save') }}
      </GButton>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RiAddLine, RiArrowDownLine, RiArrowUpLine, RiDeleteBin6Line } from '@remixicon/vue'

import GButton from '@/components/ui/basic/GButton.vue'
import GSwitch from '@/components/ui/basic/GSwitch.vue'
import GModal from '@/components/ui/feedback/GModal.vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'
import GEmptyAction from '@/components/ui/display/GEmptyAction.vue'
import { isValidRegex } from '@/components/session/sessionSearch'
import type { SessionPlan } from '@/services/api/sessionTypes'
import { sessionStore } from '@/stores/session'

const props = defineProps<{
  modelValue: boolean
  plan: SessionPlan | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  save: [plan: SessionPlan]
}>()

const { t } = useI18n()
const config = sessionStore.config
const fieldDefs = computed(() => config.value.fieldDefs)

const draft = ref<SessionPlan | null>(null)
const nameInvalid = ref(false)

const isNew = computed(() => !props.plan)

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    nameInvalid.value = false
    draft.value = props.plan
      ? (JSON.parse(JSON.stringify(props.plan)) as SessionPlan)
      : {
          id: sessionStore.newId(),
          name: t('session.plans.defaultName', { index: config.value.plans.length + 1 }),
          description: '',
          enabled: true,
          domainPatterns: [],
          fieldIds: []
        }
  }
)

function toggleField(fieldId: string, checked: boolean): void {
  const current = draft.value
  if (!current) return
  current.fieldIds = checked
    ? [...current.fieldIds.filter((id) => id !== fieldId), fieldId]
    : current.fieldIds.filter((id) => id !== fieldId)
}

function moveField(index: number, delta: number): void {
  const current = draft.value
  if (!current) return
  const target = index + delta
  if (target < 0 || target >= current.fieldIds.length) return
  const ids = current.fieldIds
  ;[ids[index], ids[target]] = [ids[target], ids[index]]
}

function fieldNameOf(fieldId: string): string {
  return fieldDefs.value.find((def) => def.id === fieldId)?.fieldName ?? fieldId
}

function handleSave(): void {
  const current = draft.value
  if (!current) return
  const name = current.name.trim()
  nameInvalid.value = !name
  if (nameInvalid.value) return
  const patterns = current.domainPatterns.map((item) => item.trim()).filter(Boolean)
  if (patterns.some((pattern) => !isValidRegex(pattern))) return
  emit('save', {
    ...current,
    name,
    description: current.description.trim(),
    domainPatterns: patterns
  })
}
</script>

<style scoped>
.editor-body {
  @apply flex flex-col gap-3 px-4 py-3;
}

.basic-grid {
  @apply grid items-end gap-3;
  grid-template-columns: 1fr 1fr auto;
}

.field {
  @apply flex min-w-0 flex-col gap-1;
}

.row-enabled {
  @apply items-start;
}

.field-label {
  @apply text-xs font-medium text-gray-700;
}

.g-input {
  @apply w-full rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-800 focus:border-blue-400 focus:outline-none;
}

.g-input.mono {
  @apply font-mono;
}

.g-input.invalid {
  @apply border-red-400;
}

.section-head {
  @apply mt-1 flex flex-wrap items-center justify-between gap-2;
}

.section-title {
  @apply text-xs font-medium text-gray-700;
}

.section-hint {
  @apply text-[10px] text-gray-400;
}

.section-empty {
  @apply flex items-center justify-center;
}

.pattern-list {
  @apply flex max-h-32 flex-col gap-1.5 overflow-auto rounded border border-gray-200 bg-gray-50 p-2;
}

.pattern-list.empty {
  @apply max-h-none;
}

.pattern-row {
  @apply flex items-center gap-2;
}

.pattern-error {
  @apply shrink-0 text-[10px] text-red-500;
}

.remove-btn {
  @apply inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-gray-400 hover:bg-red-50 hover:text-red-500;
}

.fields-columns {
  @apply grid gap-2;
  grid-template-columns: 1fr 1fr;
}

.fields-column {
  @apply flex min-h-0 flex-col overflow-hidden rounded border border-gray-200;
}

.column-title {
  @apply border-b border-gray-200 bg-gray-50 px-2 py-1 text-[11px] font-medium text-gray-500;
}

.column-body {
  @apply min-h-0 flex-1 overflow-auto bg-white p-1;
  max-height: 180px;
}

.def-row {
  @apply flex cursor-pointer items-center gap-1.5 rounded px-1.5 py-1 hover:bg-gray-50;
}

.def-check {
  @apply h-3.5 w-3.5 shrink-0 accent-blue-600;
}

.def-name {
  @apply min-w-0 truncate text-xs text-gray-700;
}

.def-expr {
  @apply min-w-0 flex-1 truncate font-mono text-[10px] text-gray-400;
}

.location-chip {
  @apply shrink-0 rounded bg-gray-100 px-1 py-0.5 text-[9px] text-gray-500;
}

.ordered-row {
  @apply flex items-center gap-1.5 rounded px-1.5 py-1 hover:bg-gray-50;
}

.order-index {
  @apply w-4 shrink-0 text-center font-mono text-[10px] text-gray-400;
}

.order-btn {
  @apply inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-gray-400 hover:bg-gray-100 hover:text-gray-600 disabled:pointer-events-none disabled:opacity-30;
}

.form-error {
  @apply mr-auto text-[11px] text-red-500;
}
</style>

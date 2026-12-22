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
          <template #icon><DdPlus size="14" /></template>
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
            <DdDelete size="14" />
          </button>
        </div>
        <div v-if="!draft.domainPatterns.length" class="section-empty">
          <GEmpty size="small" :description="t('session.plans.patternPlaceholder')">
            <template #actions>
              <GEmptyAction
                :icon="DdPlus"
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
      <GPickList
        :model-value="pickValue"
        data-key="id"
        :show-source-controls="false"
        :show-target-controls="true"
        show-source-filter
        show-target-filter
        filter-by="searchText"
        scroll-height="11rem"
        :empty-message="pickEmptyText"
        :empty-filter-message="t('session.plans.pickNoMatch')"
        @update:model-value="onPickUpdate"
      >
        <template #sourceheader>
          <span class="pane-title">{{ t('session.plans.pickAvailable') }} · {{ pickValue[0].length }}</span>
        </template>
        <template #targetheader>
          <span class="pane-title">{{ t('session.plans.pickSelected') }} · {{ pickValue[1].length }}</span>
        </template>
        <template #option="{ option: field }">
          <span v-if="field.kind === 'default'" class="kind-chip">{{ t('session.plans.badgeDefault') }}</span>
          <span class="def-name">{{ field.name }}</span>
          <span class="location-chip">{{ t(`session.locations.${field.location}`) }}</span>
          <span class="def-expr" :title="field.expression">{{ field.expression }}</span>
        </template>
      </GPickList>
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
import { DdDelete, DdPlus } from '@/components/ui/icon/ddCompatIcons'
import GPickList from 'dingdong-ui/components/display/GPickList.vue'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GEmptyAction from '@/components/common/ui/GEmptyAction.vue'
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
const defaultFields = computed(() => config.value.defaultFields)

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

/** 关联字段候选项：字段定义与默认字段合并为单一来源，默认字段带徽标区分 */
interface PlanFieldItem {
  id: string
  name: string
  location: string
  expression: string
  kind: 'def' | 'default'
  searchText: string
}

const allFieldItems = computed<PlanFieldItem[]>(() =>
  [
    ...fieldDefs.value.map((def) => ({
      id: def.id,
      name: def.fieldName,
      location: def.position as string,
      expression: def.expression,
      kind: 'def' as const
    })),
    ...defaultFields.value.map((field) => ({
      id: field.id,
      name: field.name,
      location: field.location as string,
      expression: field.expression,
      kind: 'default' as const
    }))
  ].map((item) => ({
    ...item,
    searchText: `${item.name} ${t(`session.locations.${item.location}`)} ${item.expression}`
  }))
)

/** [可选字段, 已选字段（按优先级排序）]，与 GPickList 的 modelValue 同构 */
const pickValue = computed<[PlanFieldItem[], PlanFieldItem[]]>(() => {
  const byId = new Map(allFieldItems.value.map((item) => [item.id, item]))
  const selected: PlanFieldItem[] = []
  for (const id of draft.value?.fieldIds ?? []) {
    const item = byId.get(id)
    if (item) selected.push(item)
  }
  const selectedIds = new Set(selected.map((item) => item.id))
  return [allFieldItems.value.filter((item) => !selectedIds.has(item.id)), selected]
})

const pickEmptyText = computed(() =>
  allFieldItems.value.length === 0 ? t('session.plans.fieldsEmpty') : t('session.plans.pickEmpty')
)

function onPickUpdate(value: any[][]): void {
  if (!draft.value) return
  draft.value.fieldIds = (value[1] ?? [])
    .map((item: any) => String(item?.id ?? ''))
    .filter(Boolean)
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

.pane-title {
  @apply text-xs font-medium text-gray-600;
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

.kind-chip {
  @apply shrink-0 rounded bg-amber-50 px-1 py-0.5 text-[9px] text-amber-600;
}

.form-error {
  @apply mr-auto text-[11px] text-red-500;
}
</style>

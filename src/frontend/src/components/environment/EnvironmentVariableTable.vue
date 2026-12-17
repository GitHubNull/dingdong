<template>
  <div class="env-table-wrap">
    <table v-if="filtered.length" class="env-table">
      <thead>
        <tr>
          <th class="col-enabled">{{ t('environment.table.enabled') }}</th>
          <th class="col-name">{{ t('environment.table.name') }}</th>
          <th class="col-auto">{{ t('environment.table.autoUpdate') }}</th>
          <th class="col-value">{{ t('environment.table.value') }}</th>
          <th class="col-default">{{ t('environment.table.defaultValue') }}</th>
          <th class="col-persistent">{{ t('environment.table.persistent') }}</th>
          <th class="col-desc">{{ t('environment.table.description') }}</th>
          <th class="col-actions">{{ t('environment.table.actions') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="(variable, index) in filtered"
          :key="variable.id"
          class="var-row"
          :class="{ 'var-row--disabled': !variable.enabled }"
          @dblclick="emit('edit', variable)"
        >
          <td class="col-enabled">
            <GSwitch
              :model-value="variable.enabled"
              size="small"
              @update:model-value="emit('toggle', variable.id, $event)"
            />
          </td>
          <td class="col-name">
            <div class="name-cell">
              <code class="var-name">{{ marker(variable.name) }}</code>
              <span v-if="!variable.enabled" class="disabled-tag">
                {{ t('environment.table.disabledBadge') }}
              </span>
            </div>
            <div v-if="variable.type !== 'all'" class="type-tag">
              {{ t(`environment.varType.${variable.type}`) }}
            </div>
          </td>
          <td class="col-auto">
            <span :class="variable.autoUpdateType === 'none' ? 'muted' : 'auto-label'">
              {{ autoUpdateLabel(variable) }}
            </span>
          </td>
          <td class="col-value" :title="variable.value">
            <code v-if="variable.value" class="mono-cell">{{ variable.value }}</code>
            <span v-else class="muted">{{ t('environment.table.empty') }}</span>
          </td>
          <td class="col-default" :title="variable.defaultValue">
            <code v-if="variable.defaultValue" class="mono-cell">{{ variable.defaultValue }}</code>
            <span v-else class="muted">{{ t('environment.table.empty') }}</span>
          </td>
          <td class="col-persistent">
            <span class="persist-tag" :class="{ off: !variable.persistent }">
              {{
                variable.persistent
                  ? t('environment.table.persistentOn')
                  : t('environment.table.persistentOff')
              }}
            </span>
          </td>
          <td class="col-desc" :title="variable.description">
            <span v-if="variable.description">{{ variable.description }}</span>
            <span v-else class="muted">{{ t('environment.table.empty') }}</span>
          </td>
          <td class="col-actions">
            <button
              type="button"
              class="row-btn"
              :disabled="searchActive || index === 0"
              :title="t('environment.panel.moveUp')"
              :aria-label="t('environment.panel.moveUp')"
              @click="emit('move', variable.id, -1)"
            >
              <RiArrowUpLine size="14" />
            </button>
            <button
              type="button"
              class="row-btn"
              :disabled="searchActive || index === filtered.length - 1"
              :title="t('environment.panel.moveDown')"
              :aria-label="t('environment.panel.moveDown')"
              @click="emit('move', variable.id, 1)"
            >
              <RiArrowDownLine size="14" />
            </button>
            <button
              type="button"
              class="row-btn"
              :title="t('environment.panel.edit')"
              :aria-label="t('environment.panel.edit')"
              @click="emit('edit', variable)"
            >
              <RiEditLine size="14" />
            </button>
            <button
              type="button"
              class="row-btn danger"
              :title="t('environment.panel.delete')"
              :aria-label="t('environment.panel.delete')"
              @click="emit('delete', variable)"
            >
              <RiDeleteBin6Line size="14" />
            </button>
          </td>
        </tr>
      </tbody>
    </table>

    <div v-else class="empty-wrap">
      <GEmpty :description="emptyDescription" size="large" />
      <p v-if="emptyHint" class="empty-hint">{{ emptyHint }}</p>
      <div v-if="!searchActive" class="empty-actions">
        <GEmptyAction
          :icon="RiAddLine"
          :label="t('environment.panel.addVariable')"
          @click="emit('add')"
        />
        <GEmptyAction
          :icon="RiUploadLine"
          :label="t('environment.panel.import')"
          @click="emit('import')"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  RiAddLine,
  RiArrowDownLine,
  RiArrowUpLine,
  RiDeleteBin6Line,
  RiEditLine,
  RiUploadLine
} from '@remixicon/vue'

import GEmpty from '@/components/ui/display/GEmpty.vue'
import GEmptyAction from '@/components/ui/display/GEmptyAction.vue'
import GSwitch from '@/components/ui/basic/GSwitch.vue'
import { autoUpdateNeedsLength, type EnvVariable } from '@/services/api/environmentTypes'
import { filterEnvironmentVariables } from './environmentUtils'

const props = defineProps<{
  variables: EnvVariable[]
  query: string
  /** 高级模式当前环境名；简洁模式不传 */
  environmentName?: string
}>()

const emit = defineEmits<{
  add: []
  import: []
  edit: [variable: EnvVariable]
  delete: [variable: EnvVariable]
  move: [id: string, delta: -1 | 1]
  toggle: [id: string, value: boolean]
}>()

const { t } = useI18n()

const filtered = computed(() => filterEnvironmentVariables(props.variables, props.query))
const searchActive = computed(() => props.query.trim() !== '')

const emptyDescription = computed(() => {
  if (props.variables.length === 0 && props.environmentName !== undefined) {
    return t('environment.panel.emptyEnvironmentVars')
  }
  if (props.variables.length === 0) return t('environment.panel.emptySimple')
  return t('environment.panel.searchEmpty')
})

const emptyHint = computed(() => {
  if (props.variables.length === 0 && props.environmentName !== undefined) {
    return t('environment.panel.emptyEnvironmentVarsHint', { name: props.environmentName })
  }
  if (props.variables.length === 0) return t('environment.panel.emptySimpleHint')
  return t('environment.panel.searchEmptyHint')
})

function marker(name: string): string {
  return `{{${name}}}`
}

function autoUpdateLabel(variable: EnvVariable): string {
  if (variable.autoUpdateType === 'none') return t('environment.table.none')
  const base = t(`environment.autoUpdate.${variable.autoUpdateType}`)
  if (!autoUpdateNeedsLength(variable.autoUpdateType)) return base
  return base + t('environment.table.lengthSuffix', { length: variable.length })
}
</script>

<style scoped>
.env-table-wrap {
  @apply flex h-full min-h-0 w-full flex-col overflow-auto bg-white;
}

.env-table {
  @apply w-full min-w-[980px] border-collapse text-left text-xs;
}

.env-table thead th {
  @apply sticky top-0 z-10 border-b border-gray-200 bg-gray-50 px-2.5 py-2 text-[11px] font-semibold text-gray-500;
}

.env-table tbody tr {
  @apply border-b border-gray-100 align-middle;
}

.var-row:hover {
  @apply bg-blue-50/40;
}

.var-row--disabled .var-name {
  @apply text-gray-400;
}

.col-enabled {
  @apply w-[58px] px-2.5;
}

.col-name {
  @apply w-[170px] px-2.5 py-1.5;
}

.col-auto {
  @apply w-[150px] px-2.5;
}

.col-value {
  @apply max-w-[220px] px-2.5;
}

.col-default {
  @apply max-w-[180px] px-2.5;
}

.col-persistent {
  @apply w-[72px] px-2.5;
}

.col-desc {
  @apply max-w-[220px] px-2.5;
}

.col-actions {
  @apply w-[128px] whitespace-nowrap px-2 text-right;
}

.name-cell {
  @apply flex min-w-0 items-center gap-1.5;
}

.var-name {
  @apply truncate font-mono text-[12px] font-semibold text-gray-800;
}

.disabled-tag {
  @apply shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-500;
}

.type-tag {
  @apply mt-0.5 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600;
}

.auto-label {
  @apply rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] text-indigo-700;
}

.muted {
  @apply text-gray-400;
}

.mono-cell {
  @apply block truncate font-mono text-[11px] text-gray-700;
}

.persist-tag {
  @apply inline-block rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-700;
}

.persist-tag.off {
  @apply bg-amber-50 text-amber-700;
}

.row-btn {
  @apply inline-flex h-6 w-6 items-center justify-center rounded text-gray-500 hover:bg-gray-100 hover:text-gray-700 disabled:cursor-not-allowed disabled:text-gray-300 disabled:hover:bg-transparent;
}

.row-btn.danger:hover {
  @apply bg-red-50 text-red-600;
}

.empty-wrap {
  @apply flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-4 py-10;
}

.empty-hint {
  @apply max-w-md text-center text-xs text-gray-500;
}

.empty-actions {
  @apply mt-2 flex items-center;
}
</style>

<template>
  <div class="role-matrix">
    <GEmpty v-if="sessions.length === 0" size="small" :description="t('authz.role.empty')" />
    <table v-else class="role-table">
      <thead>
        <tr>
          <th class="col-test">{{ t('authz.role.test') }}</th>
          <th class="col-baseline">{{ t('authz.role.baseline') }}</th>
          <th class="col-name">{{ t('session.list.colName') }}</th>
          <th class="col-summary">{{ t('session.list.colFields') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="session in sessions" :key="session.id">
          <td class="col-test">
            <input
              type="checkbox"
              :checked="sessionIds.includes(session.id)"
              @change="toggleTest(session.id, $event)"
            />
          </td>
          <td class="col-baseline">
            <input
              type="radio"
              name="authz-baseline"
              :checked="baselineId === session.id"
              @change="selectBaseline(session.id)"
            />
          </td>
          <td class="col-name">
            <span class="role-name">{{ session.name }}</span>
            <span v-if="allEmpty(session)" class="empty-badge">{{ t('authz.role.allEmpty') }}</span>
          </td>
          <td class="col-summary">{{ fieldSummary(session) }}</td>
        </tr>
      </tbody>
    </table>

    <label class="anonymous-row">
      <input
        type="checkbox"
        :checked="anonymous"
        @change="emit('update:anonymous', ($event.target as HTMLInputElement).checked)"
      />
      <span class="anonymous-text">
        {{ t('authz.role.anonymous') }}<span class="anonymous-hint">{{ t('authz.role.anonymousHint') }}</span>
      </span>
    </label>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'

import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import { sessionStore } from '@/stores/session'
import type { UserSession } from '@/services/api/sessionTypes'

const props = defineProps<{
  sessionIds: string[]
  baselineId: string | null
  anonymous: boolean
}>()
const emit = defineEmits<{
  'update:sessionIds': [value: string[]]
  'update:baselineId': [value: string | null]
  'update:anonymous': [value: boolean]
}>()

const { t } = useI18n()
const sessions = computed(() => sessionStore.config.value.sessions.filter((item) => item.enabled))
const sessionIds = computed(() => props.sessionIds)
const baselineId = computed(() => props.baselineId)

onMounted(() => {
  void sessionStore.ensureLoaded()
})

function allEmpty(session: UserSession): boolean {
  return session.fields.length > 0 && session.fields.every((field: import('@/services/api/sessionTypes').SessionField) => field.value === '')
}

function fieldSummary(session: UserSession): string {
  if (session.fields.length === 0) return '-'
  return session.fields.map((field: import('@/services/api/sessionTypes').SessionField) => field.name || field.path).join(', ')
}

function toggleTest(id: string, event: Event): void {
  const checked = (event.target as HTMLInputElement).checked
  const next = checked
    ? [...props.sessionIds, id]
    : props.sessionIds.filter((item) => item !== id)
  emit('update:sessionIds', next)
  if (!checked && props.baselineId === id) {
    emit('update:baselineId', null)
  }
}

function selectBaseline(id: string): void {
  emit('update:baselineId', id)
  if (!props.sessionIds.includes(id)) {
    emit('update:sessionIds', [...props.sessionIds, id])
  }
}
</script>

<style scoped>
.role-matrix {
  @apply flex flex-col gap-2;
}

.role-table {
  @apply w-full border-collapse text-left text-[11px];
}

.role-table th {
  @apply border-b border-gray-200 pb-1 font-medium text-gray-500;
}

.role-table td {
  @apply border-b border-gray-50 py-1;
}

.col-test,
.col-baseline {
  @apply w-10 text-center;
}

.col-name {
  @apply w-40 truncate;
}

.col-summary {
  @apply truncate text-gray-400;
}

.role-name {
  @apply text-gray-700;
}

.empty-badge {
  @apply ml-1 rounded bg-amber-50 px-1 text-[9px] text-amber-600;
}

.anonymous-row {
  @apply flex cursor-pointer items-start gap-2;
}

.anonymous-text {
  @apply flex flex-col text-[11px] text-gray-700;
}

.anonymous-hint {
  @apply text-[9px] text-gray-400;
}
</style>

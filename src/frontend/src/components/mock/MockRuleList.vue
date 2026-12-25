<template>
  <div class="mock-rule-list">
    <div class="list-header">
      <span class="list-title">{{ t('mock.list.title') }}</span>
      <span class="list-count">{{ rules.length }} / {{ config.rules.length }}</span>
    </div>

    <div class="list-body">
      <div v-if="config.rules.length === 0" class="list-empty">
        <GEmpty>
          <template #description>
            <p>{{ t('mock.list.empty') }}</p>
            <p class="empty-hint">{{ t('mock.list.emptyHint') }}</p>
          </template>
          <template #actions>
            <GEmptyAction :icon="DdPlus" :label="t('mock.panel.add')" @click="emit('add')" />
            <GEmptyAction :icon="DdUpload" :label="t('mock.panel.import')" @click="emit('import')" />
          </template>
        </GEmpty>
      </div>

      <div v-else-if="rules.length === 0" class="list-empty compact">
        <GEmpty size="small" :description="t('mock.list.noMatch')" />
      </div>

      <div
        v-for="rule in rules"
        :key="rule.id"
        role="button"
        tabindex="0"
        class="rule-row"
        :class="{ selected: rule.id === selectedId, disabled: !rule.enabled }"
        @click="select(rule.id)"
        @keydown.enter.prevent="select(rule.id)"
        @keydown.space.prevent="select(rule.id)"
      >
        <GSwitch
          :model-value="rule.enabled"
          size="small"
          :title="t('mock.list.enable')"
          @update:model-value="toggle(rule, $event)"
          @click.stop
        />

        <div class="rule-main">
          <div class="rule-title-line">
            <span class="rule-name" :title="rule.name">{{ rule.name || t('mock.list.unnamed') }}</span>
            <span class="method-badge">{{ rule.method || t('mock.list.anyMethod') }}</span>
            <span class="match-badge">{{ t(`mock.matchTypes.${rule.matchType}`) }}</span>
          </div>
          <div class="rule-url" :title="rule.pattern">{{ rule.pattern || '—' }}</div>
          <div class="rule-meta">
            <span class="response-type">{{ t(`mock.responseTypes.${rule.response.type}`) }}</span>
            <span class="priority" :title="t('mock.list.priority')">P{{ rule.priority }}</span>
          </div>
        </div>

        <button
          type="button"
          class="delete-btn"
          :title="t('mock.list.delete')"
          :aria-label="t('mock.list.delete')"
          @click.stop="requestDelete(rule)"
        >
          <DdDelete size="14" />
        </button>
      </div>
    </div>

    <GConfirm
      v-model="confirmOpen"
      :title="t('mock.list.confirmTitle')"
      :content="t('mock.list.confirmContent', { name: pendingName })"
      type="warning"
      confirm-button-type="danger"
      :confirm-text="t('mock.list.delete')"
      @confirm="confirmDelete"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdDelete, DdPlus, DdUpload } from '@/components/ui/icon/ddCompatIcons'
import GConfirm from 'dingdong-ui/components/feedback/GConfirm.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GEmptyAction from '@/components/common/ui/GEmptyAction.vue'
import type { MockRule } from '@/services/api'
import { mockStore } from '@/stores/mock'

const { t } = useI18n()
const config = mockStore.config
const rules = mockStore.filteredRules
const selectedId = mockStore.selectedId

const emit = defineEmits<{
  add: []
  import: []
}>()

const confirmOpen = ref(false)
const pendingId = ref<string | null>(null)
const pendingName = computed(
  () => mockStore.config.value.rules.find((rule) => rule.id === pendingId.value)?.name || t('mock.list.unnamed')
)

function select(id: string): void {
  mockStore.select(id)
}

function toggle(rule: MockRule, enabled: boolean): void {
  mockStore.replaceRule({ ...rule, enabled })
}

function requestDelete(rule: MockRule): void {
  pendingId.value = rule.id
  confirmOpen.value = true
}

function confirmDelete(): void {
  if (pendingId.value) mockStore.removeRule(pendingId.value)
  confirmOpen.value = false
}
</script>

<style scoped>
.mock-rule-list {
  @apply flex h-full min-h-0 flex-col bg-white overflow-hidden;
}

.list-header {
  @apply flex shrink-0 items-center justify-between border-b border-gray-200 bg-gray-50 px-2 py-1;
}

.list-title {
  @apply text-xs font-semibold text-gray-700;
}

.list-count {
  @apply text-xs text-gray-500;
}

.list-body {
  @apply flex min-h-0 flex-1 flex-col overflow-y-auto;
}

.list-empty {
  @apply flex flex-1 items-center justify-center px-2;
}

.list-empty.compact {
  @apply flex-none;
}

.empty-hint {
  @apply mt-1 text-xs leading-5 text-gray-400;
}

.rule-row {
  @apply flex w-full shrink-0 cursor-pointer items-start gap-2 border-b border-gray-100 px-2 py-2 text-left transition-colors hover:bg-gray-50;
}

.rule-row.selected {
  @apply bg-blue-50 hover:bg-blue-50;
}

.rule-row.disabled .rule-main {
  @apply opacity-60;
}

.rule-main {
  @apply min-w-0 flex-1;
}

.rule-title-line {
  @apply flex min-w-0 items-center gap-1.5;
}

.rule-name {
  @apply truncate text-sm font-medium text-gray-800;
}

.method-badge {
  @apply shrink-0 rounded border border-blue-200 bg-blue-50 px-1 text-[10px] font-semibold uppercase text-blue-700;
}

.match-badge {
  @apply shrink-0 rounded border border-gray-200 bg-gray-50 px-1 text-[10px] text-gray-500;
}

.rule-url {
  @apply mt-0.5 truncate font-mono text-xs text-gray-500;
}

.rule-meta {
  @apply mt-1 flex items-center gap-2 text-[10px] text-gray-400;
}

.response-type {
  @apply rounded bg-gray-100 px-1 py-px text-gray-500;
}

.delete-btn {
  @apply shrink-0 rounded p-1 text-gray-400 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-600;
}

.rule-row:hover .delete-btn,
.rule-row.selected .delete-btn {
  @apply opacity-100;
}
</style>

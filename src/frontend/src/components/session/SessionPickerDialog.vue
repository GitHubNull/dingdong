<!--
  重放器「替换请求」会话选择弹窗：列出启用会话（分组徽标），点击即应用；
  当前激活会话高亮「（当前激活）」不可重复选择（对齐参照插件替换菜单语义）。
-->
<template>
  <GModal
    :model-value="modelValue"
    :title="t('session.apply.title')"
    size="small"
    :width="440"
    compact
    @update:model-value="emit('update:modelValue', $event)"
  >
    <p class="picker-hint">{{ t('session.apply.hint') }}</p>
    <GEmpty v-if="!sessions.length" size="small" :description="t('session.apply.noSessions')" />
    <div v-else class="picker-list" role="listbox">
      <button
        v-for="item in sessions"
        :key="item.id"
        type="button"
        role="option"
        :aria-selected="item.active"
        class="picker-row"
        :class="{ 'picker-row-active': item.active }"
        :disabled="item.active"
        :title="item.name"
        @click="emit('pick', item.id)"
      >
        <span class="picker-name">{{ item.name }}</span>
        <span v-if="item.group" class="picker-group">{{ item.group }}</span>
        <span v-if="item.active" class="picker-active-label">
          {{ t('session.menu.activeSuffix') }}
        </span>
        <DdCheck v-if="item.active" size="14" class="picker-active" />
      </button>
    </div>
  </GModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { DdCheck } from '@/components/ui/icon/ddCompatIcons'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import type { SessionMenuEntry } from '@/components/request-list/sessionSendMenuModel'

defineProps<{
  modelValue: boolean
  sessions: SessionMenuEntry[]
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  pick: [sessionId: string]
}>()

const { t } = useI18n()
</script>

<style scoped>
.picker-hint {
  margin-bottom: 8px;
  font-size: 12px;
  color: rgb(var(--c-gray-500));
}
.picker-list {
  max-height: 320px;
  overflow-y: auto;
  border: 1px solid rgb(var(--c-gray-200));
  border-radius: 8px;
}
.picker-list > * + * {
  border-top: 1px solid rgb(var(--c-gray-100));
}
.picker-row {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  text-align: left;
  font-size: 13px;
  color: rgb(var(--c-gray-700));
  transition: background-color 0.15s;
}
.picker-row:hover:not(:disabled) {
  background-color: rgb(var(--c-gray-50));
}
.picker-row-active {
  cursor: default;
  background-color: rgb(var(--c-emerald-50));
  color: rgb(var(--c-emerald-700));
}
.picker-name {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.picker-group {
  flex-shrink: 0;
  border-radius: 4px;
  background-color: rgb(var(--c-gray-100));
  padding: 1px 6px;
  font-size: 10px;
  color: rgb(var(--c-gray-500));
}
.picker-active-label {
  flex-shrink: 0;
  font-size: 10px;
  color: rgb(var(--c-emerald-600));
}
.picker-active {
  flex-shrink: 0;
  color: rgb(var(--c-emerald-600));
}
</style>

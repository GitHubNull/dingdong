<template>
  <div class="item-list">
    <div class="item-list-head">
      <span class="head-idx">#</span>
      <span class="head-value">{{ t('intruder.cols.payload') }}</span>
      <span class="head-hint">{{ t('intruder.itemList.headHint', { count: items.length.toLocaleString() }) }}</span>
    </div>

    <GVirtualList
      v-if="items.length"
      ref="listRef"
      class="item-list-body"
      :items="items"
      :item-key="payloadKey"
      :height="bodyHeight"
    >
      <template #row="{ item: value, index }">
        <div
          class="item-row"
          :class="{ selected: index === selectedIndex }"
          role="row"
          tabindex="0"
          :aria-selected="index === selectedIndex"
          @click="emit('select', index)"
          @dblclick="emit('edit', index)"
          @keydown.enter.prevent="emit('edit', index)"
        >
          <span class="cell idx">{{ index + 1 }}</span>
          <span class="cell value" :title="value">{{ value === '' ? t('intruder.itemList.emptyValue') : value }}</span>
          <button
            type="button"
            class="row-btn"
            :title="t('intruder.itemList.edit')"
            :disabled="running"
            @click.stop="emit('edit', index)"
          >
            <RiEditLine size="12" />
          </button>
          <button
            type="button"
            class="row-btn danger"
            :title="t('intruder.itemList.del')"
            :disabled="running"
            @click.stop="emit('remove', index)"
          >
            <RiDeleteBinLine size="12" />
          </button>
        </div>
      </template>
    </GVirtualList>

    <div v-else class="item-list-empty" :style="{ height: bodyHeight + 'px' }">
      <GEmpty size="small" :description="t('intruder.itemList.emptyList')">
        <template #actions>
          <GEmptyAction :icon="RiClipboardLine" :label="t('intruder.payloadOps.paste')" @click="!running && emit('paste')" />
          <GEmptyAction :icon="RiFolderOpenLine" :label="t('intruder.payloadOps.load')" @click="!running && emit('load')" />
        </template>
      </GEmpty>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { computed, nextTick, ref, watch } from 'vue'
import { RiClipboardLine, RiDeleteBinLine, RiEditLine, RiFolderOpenLine } from '@remixicon/vue'

import GEmpty from '@/components/ui/display/GEmpty.vue'
import GEmptyAction from '@/components/ui/display/GEmptyAction.vue'
import GVirtualList from '@/components/ui/display/GVirtualList.vue'

const props = defineProps<{
  items: string[]
  running: boolean
  selectedIndex: number | null
}>()

const emit = defineEmits<{
  select: [index: number]
  edit: [index: number]
  remove: [index: number]
  paste: []
  load: []
}>()

interface VirtualListHandle {
  scrollToIndex: (index: number) => void
  measure: () => void
}

const listRef = ref<VirtualListHandle>()
const bodyHeight = computed(() => Math.min(170, Math.max(104, props.items.length * 26 + 8)))

function payloadKey(_item: string, index: number): number {
  return index
}

function scrollToIndex(index: number): void {
  listRef.value?.scrollToIndex(index)
}

function measure(): void {
  listRef.value?.measure()
}

watch(
  () => props.items.length,
  () => nextTick(measure)
)

defineExpose({ scrollToIndex, measure })
</script>

<style scoped>
.item-list {
  @apply border border-gray-200 rounded overflow-hidden;
}

.item-list-head {
  @apply flex items-center h-6 px-2 bg-gray-50 border-b border-gray-200 text-[11px] text-gray-500;
}

.head-idx {
  @apply w-9 shrink-0;
}

.head-value {
  @apply flex-1;
}

.head-hint {
  @apply shrink-0 text-gray-400;
}

.item-list-body {
  @apply relative overflow-auto;
}

.item-row {
  @apply grid items-center border-b border-gray-100 text-xs cursor-pointer;
  height: 26px;
  grid-template-columns: 36px minmax(0, 1fr) 24px 24px;
}

.item-row:hover {
  @apply bg-blue-50;
}

.item-row.selected {
  @apply bg-blue-100;
}

.cell {
  @apply px-1 truncate;
}

.cell.idx {
  @apply text-gray-400 text-center;
}

.cell.value {
  @apply font-mono text-gray-700;
}

.row-btn {
  @apply p-0.5 rounded text-gray-400 hover:text-blue-600 hover:bg-blue-100 disabled:opacity-40;
}

.row-btn.danger {
  @apply hover:text-red-600 hover:bg-red-100;
}

.item-list-empty {
  @apply flex items-center justify-center text-xs text-gray-400;
}
</style>

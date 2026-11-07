<template>
  <div class="item-list">
    <div class="item-list-head">
      <span class="head-idx">#</span>
      <span class="head-value">Payload</span>
      <span class="head-hint">双击编辑 · 共 {{ items.length.toLocaleString() }} 条</span>
    </div>

    <div
      v-if="items.length"
      ref="containerRef"
      class="item-list-body"
      :style="{ height: bodyHeight + 'px' }"
      @scroll="onScroll"
    >
      <div class="spacer" :style="{ height: totalHeight + 'px' }">
        <div class="window" :style="{ transform: `translateY(${offsetY}px)` }">
          <div
            v-for="row in visibleRows"
            :key="row.index"
            class="item-row"
            :class="{ selected: row.index === selectedIndex }"
            role="row"
            tabindex="0"
            :aria-selected="row.index === selectedIndex"
            @click="emit('select', row.index)"
            @dblclick="emit('edit', row.index)"
            @keydown.enter.prevent="emit('edit', row.index)"
          >
            <span class="cell idx">{{ row.index + 1 }}</span>
            <span class="cell value" :title="row.value">{{ row.value === '' ? '（空）' : row.value }}</span>
            <button
              type="button"
              class="row-btn"
              title="编辑"
              :disabled="running"
              @click.stop="emit('edit', row.index)"
            >
              <RiEditLine size="12" />
            </button>
            <button
              type="button"
              class="row-btn danger"
              title="删除"
              :disabled="running"
              @click.stop="emit('remove', row.index)"
            >
              <RiDeleteBinLine size="12" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="item-list-empty" :style="{ height: bodyHeight + 'px' }">
      暂无 payload，点击「添加」或「粘贴」
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { RiDeleteBinLine, RiEditLine } from '@remixicon/vue'

import { useVirtualRows } from './useVirtualRows'

const props = defineProps<{
  items: string[]
  running: boolean
  selectedIndex: number | null
}>()

const emit = defineEmits<{
  select: [index: number]
  edit: [index: number]
  remove: [index: number]
}>()

const containerRef = ref<HTMLElement>()
const count = computed(() => props.items.length)
const { startIndex, endIndex, totalHeight, offsetY, onScroll, scrollToIndex, measure } =
  useVirtualRows(count, containerRef)

const visibleRows = computed(() => {
  const rows: Array<{ index: number; value: string }> = []
  const end = Math.min(endIndex.value, props.items.length)
  for (let index = startIndex.value; index < end; index++) {
    rows.push({ index, value: props.items[index] ?? '' })
  }
  return rows
})

const bodyHeight = computed(() => Math.min(170, Math.max(104, props.items.length * 26 + 8)))

watch(
  () => props.items.length,
  () => nextTick(() => measure())
)

onMounted(() => nextTick(() => measure()))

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

.spacer {
  @apply relative w-full;
}

.window {
  @apply absolute inset-x-0 top-0;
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

<template>
  <div
    ref="containerRef"
    class="g-virtual-list"
    :style="containerStyle"
    @scroll="onScroll"
  >
    <div class="spacer" :style="{ height: totalHeight + 'px' }">
      <div class="window" :style="{ transform: `translateY(${offsetY}px)` }">
        <template v-for="row in visibleSlots" :key="row.key">
          <slot name="row" :item="row.item" :index="row.index" />
        </template>
      </div>
    </div>
    <slot />
  </div>
</template>

<script setup lang="ts" generic="T">
import { computed, onMounted, readonly, ref } from 'vue'

import { useVirtualRows } from '@/composables/useVirtualRows'

interface Props {
  items: T[]
  itemKey: string | ((item: T, index: number) => string | number)
  rowHeight?: number
  height?: number | string
}

const props = withDefaults(defineProps<Props>(), {
  rowHeight: 26
})

const containerRef = ref<HTMLElement>()
const rowHeight = computed(() => props.rowHeight)
const {
  startIndex,
  endIndex,
  totalHeight,
  offsetY,
  onScroll,
  following,
  scrollToBottom,
  scrollToIndex,
  measure
} = useVirtualRows(computed(() => props.items.length), containerRef, rowHeight)

const containerStyle = computed(() => {
  if (props.height === undefined) return undefined
  return { height: typeof props.height === 'number' ? `${props.height}px` : props.height }
})

const visibleRows = computed(() => {
  const rows: Array<{ item: T; index: number }> = []
  const end = Math.min(endIndex.value, props.items.length)
  for (let index = startIndex.value; index < end; index++) {
    rows.push({ item: props.items[index], index })
  }
  return rows
})

const visibleSlots = computed(() =>
  visibleRows.value.map((row, index) => {
    let key: string | number = index
    if (typeof props.itemKey === 'function') {
      key = props.itemKey(row.item, row.index)
    } else if (row.item !== null && typeof row.item === 'object') {
      const value = (row.item as Record<string, unknown>)[props.itemKey]
      if (typeof value === 'string' || typeof value === 'number') key = value
    }
    return { ...row, key }
  })
)

onMounted(measure)

function isFollowing(): boolean {
  return following.value
}

defineExpose({ scrollToIndex, scrollToBottom, measure, isFollowing, following: readonly(following) })
</script>

<style scoped>
.g-virtual-list {
  @apply relative overflow-auto;
}

.spacer {
  @apply relative w-full;
}

.window {
  @apply absolute inset-x-0 top-0;
}
</style>

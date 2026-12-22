<!--
  报文比较：字节档单侧 hex 渲染（offset / hex / ascii 三列，差异字节高亮）
-->
<template>
  <div class="byte-hex">
    <div class="byte-hex-title">{{ title }}</div>
    <div ref="bodyRef" class="byte-hex-body">
      <div v-for="row in rows" :key="row.offset" class="hex-line" :data-offset="row.offset">
        <span class="hex-offset">{{ (baseOffset + row.offset).toString(16).padStart(8, '0') }}</span>
        <span class="hex-cells">
          <span
            v-for="(cell, idx) in row.cells"
            :key="row.offset + idx"
            class="hex-cell"
            :class="{ changed: cell.changed }"
          >{{ cell.byte.toString(16).padStart(2, '0') }}</span>
        </span>
        <span class="hex-ascii">{{ row.ascii }}</span>
      </div>
      <GEmpty v-if="!rows.length" size="small" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import { bytesToHexRows, type ByteRange } from '@/utils/compare/byteDiff'

const props = defineProps<{
  title: string
  bytes: Uint8Array
  baseOffset: number
  ranges: ByteRange[]
  focusOffset?: number
}>()

const rows = computed(() => bytesToHexRows(props.bytes, props.ranges))

const bodyRef = ref<HTMLElement | null>(null)

watch(() => props.focusOffset, offset => {
  if (offset === undefined || offset < 0 || !bodyRef.value) return
  const line = bodyRef.value.querySelector(`[data-offset="${offset}"]`)
  line?.scrollIntoView({ block: 'nearest' })
})
</script>

<style scoped>
.byte-hex {
  @apply flex flex-col min-h-0 flex-1 border border-gray-200 rounded overflow-hidden;
}

.byte-hex-title {
  @apply px-3 py-1.5 text-xs font-semibold text-gray-700 bg-gray-50 border-b border-gray-200;
}

.byte-hex-body {
  @apply flex-1 min-h-0 overflow-auto p-2 font-mono text-xs leading-5 bg-white;
}

.hex-line {
  @apply flex items-center gap-3 whitespace-nowrap;
}

.hex-offset {
  @apply text-gray-400 select-none;
}

.hex-cells {
  @apply flex gap-1;
}

.hex-cell {
  @apply px-0.5 rounded-sm text-gray-700;
}

.hex-cell:nth-child(8n) {
  @apply mr-2;
}

.hex-cell.changed {
  @apply bg-red-200 text-red-800;
}

.hex-ascii {
  @apply text-gray-500 select-none;
}
</style>

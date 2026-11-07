<template>
  <div class="resizable-intruder-layout" ref="containerRef">
    <div class="left-panel" :style="{ width: leftWidth + '%' }">
      <div class="targets-section" :style="{ height: topHeight + '%' }">
        <slot name="targets" />
      </div>

      <ResizableSplitter
        direction="vertical"
        @resize-start="verticalStart"
        @resize="verticalResize"
        @resize-end="verticalEnd"
      />

      <div class="records-section">
        <slot name="records" />
      </div>
    </div>

    <ResizableSplitter
      direction="horizontal"
      @resize-start="horizontalStart"
      @resize="horizontalResize"
      @resize-end="horizontalEnd"
    />

    <div class="right-panel" :style="{ width: (100 - leftWidth) + '%' }">
      <slot name="content" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

import ResizableSplitter from './ResizableSplitter.vue'
import { useResizableLayout } from './composables/useResizableLayout'

const containerRef = ref<HTMLElement>()

const {
  leftWidth,
  topHeight,
  horizontalStart,
  horizontalResize,
  horizontalEnd,
  verticalStart,
  verticalResize,
  verticalEnd
} = useResizableLayout(containerRef, {
  storageKey: 'dingdong_intruder_layout_v2',
  legacy: { key: 'dingdong_intruder_layout', topField: 'editorHeight' },
  defaultLeftWidth: 56,
  defaultTopHeight: 38,
  minLeftWidth: 35,
  maxLeftWidth: 75,
  minTopHeight: 20,
  maxTopHeight: 70
})
</script>

<style scoped>
.resizable-intruder-layout {
  @apply h-full w-full flex;
  background: #f8f9fa;
}

.left-panel {
  @apply flex flex-col overflow-hidden;
  min-width: 320px;
  min-height: 0;
}

.right-panel {
  @apply flex-1 overflow-hidden;
  min-width: 340px;
  min-height: 0;
}

.targets-section {
  @apply overflow-hidden shrink-0 flex flex-col;
  min-height: 120px;
}

.records-section {
  @apply overflow-hidden flex flex-col flex-1;
  min-height: 160px;
}
</style>

<template>
  <div class="resizable-intruder-layout" ref="containerRef">
    <!-- 左侧：请求编辑器（上）+ 攻击结果（下） -->
    <div class="left-panel" :style="{ width: leftWidth + '%' }">
      <div class="editor-section" :style="{ height: editorHeight + '%' }">
        <slot name="editor" />
      </div>

      <ResizableSplitter direction="vertical" @resize="handleVerticalResize" />

      <div class="results-section">
        <slot name="results" />
      </div>
    </div>

    <ResizableSplitter direction="horizontal" @resize="handleHorizontalResize" />

    <!-- 右侧：竖排 tab 面板（Payloads / Resource pool / Settings） -->
    <div class="right-panel" :style="{ width: (100 - leftWidth) + '%' }">
      <slot name="side" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import ResizableSplitter from './ResizableSplitter.vue'

const LAYOUT_STORAGE_KEY = 'dingdong_intruder_layout'

const DEFAULT_LEFT_WIDTH = 62
const DEFAULT_EDITOR_HEIGHT = 52

const MIN_LEFT_WIDTH = 40
const MAX_LEFT_WIDTH = 80
const MIN_EDITOR_HEIGHT = 25
const MAX_EDITOR_HEIGHT = 75

const containerRef = ref<HTMLElement>()
const leftWidth = ref(DEFAULT_LEFT_WIDTH)
const editorHeight = ref(DEFAULT_EDITOR_HEIGHT)

const handleHorizontalResize = (delta: number) => {
  if (!containerRef.value) return
  const containerWidth = containerRef.value.clientWidth
  const next = leftWidth.value + (delta / containerWidth) * 100
  if (next >= MIN_LEFT_WIDTH && next <= MAX_LEFT_WIDTH) {
    leftWidth.value = next
  }
}

const handleVerticalResize = (delta: number) => {
  if (!containerRef.value) return
  const containerHeight = containerRef.value.clientHeight
  const next = editorHeight.value + (delta / containerHeight) * 100
  if (next >= MIN_EDITOR_HEIGHT && next <= MAX_EDITOR_HEIGHT) {
    editorHeight.value = next
  }
}

const saveLayoutState = () => {
  localStorage.setItem(
    LAYOUT_STORAGE_KEY,
    JSON.stringify({ leftWidth: leftWidth.value, editorHeight: editorHeight.value })
  )
}

const loadLayoutState = () => {
  try {
    const stored = localStorage.getItem(LAYOUT_STORAGE_KEY)
    if (!stored) return
    // 旧格式（positions/payloads 时代）的 topHeight 直接忽略
    const layoutState = JSON.parse(stored) as {
      leftWidth?: number
      editorHeight?: number
    }
    if (
      typeof layoutState.leftWidth === 'number' &&
      layoutState.leftWidth >= MIN_LEFT_WIDTH &&
      layoutState.leftWidth <= MAX_LEFT_WIDTH
    ) {
      leftWidth.value = layoutState.leftWidth
    }
    if (
      typeof layoutState.editorHeight === 'number' &&
      layoutState.editorHeight >= MIN_EDITOR_HEIGHT &&
      layoutState.editorHeight <= MAX_EDITOR_HEIGHT
    ) {
      editorHeight.value = layoutState.editorHeight
    }
  } catch {
    leftWidth.value = DEFAULT_LEFT_WIDTH
    editorHeight.value = DEFAULT_EDITOR_HEIGHT
  }
}

onMounted(() => {
  loadLayoutState()
})

watch([leftWidth, editorHeight], () => {
  saveLayoutState()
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
  min-width: 300px;
  min-height: 0;
}

.editor-section {
  @apply overflow-hidden shrink-0 flex flex-col;
  min-height: 160px;
}

.results-section {
  @apply overflow-hidden flex flex-col flex-1;
  min-height: 140px;
}
</style>

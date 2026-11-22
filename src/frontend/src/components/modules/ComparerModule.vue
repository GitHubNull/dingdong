<!--
  报文比较模块：上侧候选条目区（左右/上下布局可切、可拖拽调高分区），下侧实时对比结果
-->
<template>
  <div class="comparer-module">
    <div class="comparer-header">
      <span class="comparer-title">
        <RiScalesLine size="16" />
        {{ t('comparer.module.title') }}
      </span>
      <div class="layout-toggle" role="group" :aria-label="t('comparer.layout.group')">
        <button
          v-for="l in layoutList"
          :key="l.value"
          type="button"
          class="layout-btn"
          :class="{ active: comparerStore.layout.value === l.value }"
          :title="t(l.titleKey)"
          :aria-label="t(l.titleKey)"
          :aria-pressed="comparerStore.layout.value === l.value"
          @click="comparerStore.setLayout(l.value)"
        >
          <component :is="l.icon" size="14" />
        </button>
      </div>
      <div class="comparer-header-actions">
        <div class="mode-tabs">
          <button
            v-for="m in modeList"
            :key="m.value"
            type="button"
            class="mode-tab"
            :class="{ active: comparerStore.mode.value === m.value }"
            @click="comparerStore.setMode(m.value)"
          >
            {{ t(m.labelKey) }}
          </button>
        </div>
        <span v-if="similarity !== null" class="similarity-badge" :class="similarityClass">
          {{ t('comparer.stats.similarity') }} {{ similarity.toFixed(1) }}%
        </span>
      </div>
    </div>

    <div ref="containerRef" class="comparer-main">
      <div
        class="comparer-body"
        :class="{ stacked: comparerStore.layout.value === 'top-bottom' }"
        :style="{ height: topHeight + '%' }"
      >
        <ItemListPanel side="left" class="comparer-col" />
        <ItemListPanel side="right" class="comparer-col" />
      </div>

      <ResizableSplitter
        direction="vertical"
        @resize-start="verticalStart"
        @resize="verticalResize"
        @resize-end="verticalEnd"
      />

      <ResultPanel class="comparer-result" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref } from 'vue'
import { RiLayoutColumnLine, RiLayoutRowLine, RiScalesLine } from '@remixicon/vue'
import ResizableSplitter from '@/components/layout/ResizableSplitter.vue'
import { useResizableLayout } from '@/components/layout/composables/useResizableLayout'
import { comparerStore } from '@/stores/comparer'
import ItemListPanel from './comparer/ItemListPanel.vue'
import ResultPanel from './comparer/ResultPanel.vue'

const { t } = useI18n()

const modeList = [
  { value: 'words' as const, labelKey: 'comparer.modes.words' },
  { value: 'lines' as const, labelKey: 'comparer.modes.lines' },
  { value: 'bytes' as const, labelKey: 'comparer.modes.bytes' },
]

const layoutList = [
  { value: 'left-right' as const, titleKey: 'comparer.layout.leftRight', icon: RiLayoutColumnLine },
  { value: 'top-bottom' as const, titleKey: 'comparer.layout.topBottom', icon: RiLayoutRowLine },
]

const containerRef = ref<HTMLElement | undefined>(undefined)
const { topHeight, verticalStart, verticalResize, verticalEnd } = useResizableLayout(containerRef, {
  storageKey: 'dingdong_comparer_split',
  defaultTopHeight: 35,
  minTopHeight: 15,
  maxTopHeight: 70,
})

const similarity = computed(() => comparerStore.similarity.value)

const similarityClass = computed(() => {
  const s = similarity.value ?? 0
  if (s >= 80) return 'text-green-600 bg-green-50 border-green-200'
  if (s >= 50) return 'text-yellow-600 bg-yellow-50 border-yellow-200'
  return 'text-red-600 bg-red-50 border-red-200'
})
</script>

<style scoped>
.comparer-module {
  @apply flex h-full flex-col bg-gray-50;
}

.comparer-header {
  @apply flex items-center gap-3 px-4 py-2 border-b border-gray-200 bg-white;
}

.comparer-title {
  @apply flex items-center gap-1.5 text-sm font-semibold text-gray-800;
}

/* 标题后布局切换组（白底灰边紧凑组，与 ViewModeToggle compact 同款） */
.layout-toggle {
  @apply flex bg-white border border-gray-300 rounded-lg overflow-hidden shadow-sm;
}

.layout-btn {
  @apply flex items-center px-2 py-1.5 text-gray-600 bg-transparent border-none cursor-pointer transition-colors
         hover:text-gray-900 hover:bg-gray-100;
}

.layout-btn + .layout-btn {
  @apply border-l border-gray-300;
}

.layout-btn.active {
  @apply text-blue-700 bg-blue-100;
}

.comparer-header-actions {
  @apply flex items-center gap-3 ml-auto;
}

.mode-tabs {
  @apply flex items-center border border-gray-200 rounded overflow-hidden;
}

.mode-tab {
  @apply px-3 py-1 text-xs text-gray-600 bg-white hover:bg-gray-50 transition-colors;
}

.mode-tab + .mode-tab {
  @apply border-l border-gray-200;
}

.mode-tab.active {
  @apply text-blue-600 bg-blue-50;
}

.similarity-badge {
  @apply px-2 py-1 text-xs font-semibold border rounded;
}

.comparer-main {
  @apply flex-1 min-h-0 flex flex-col;
}

/* 条目区占满上方分区（拖拽可调），双列在 stacked 模式改为上下两行 */
.comparer-body {
  @apply grid gap-2 p-2 pb-0 shrink-0 min-h-0;
  grid-template-columns: 1fr 1fr;
}

.comparer-body.stacked {
  grid-template-columns: none;
  grid-template-rows: 1fr 1fr;
}

.comparer-col {
  @apply min-h-0 min-w-0;
}

.comparer-result {
  @apply flex-1 min-h-0 mx-2 mb-2 mt-0;
}
</style>

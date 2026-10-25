<template>
  <div class="view-mode-toggle">
    <div class="toggle-group">
      <button
        v-for="mode in modes"
        :key="mode.value"
        :class="[
          'toggle-btn',
          { 'active': modelValue === mode.value }
        ]"
        @click="changeMode(mode.value)"
        :title="mode.label"
      >
        <component :is="mode.icon" size="14" />
        <span class="toggle-label">{{ mode.label }}</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Component } from 'vue'
import { RiLayoutColumnLine, RiLayoutRowLine, RiWindowLine } from '@remixicon/vue'

type ViewMode = 'left-right' | 'top-bottom' | 'tabs'

interface Props {
  modelValue: ViewMode
  showLabels?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  showLabels: true
})

const emit = defineEmits<{
  'update:modelValue': [value: ViewMode]
  'mode-change': [mode: ViewMode]
}>()

// 模式配置
interface ModeOption {
  value: ViewMode
  label: string
  icon: Component
}

const modes = computed<ModeOption[]>(() => [
  {
    value: 'left-right',
    label: '左右布局',
    icon: RiLayoutColumnLine
  },
  {
    value: 'top-bottom',
    label: '上下布局',
    icon: RiLayoutRowLine
  },
  {
    value: 'tabs',
    label: '标签页',
    icon: RiWindowLine
  }
])

// 模式切换处理
const changeMode = (mode: ViewMode) => {
  if (mode !== props.modelValue) {
    emit('update:modelValue', mode)
    emit('mode-change', mode)
    console.log('视图模式切换:', mode)
  }
}
</script>

<style scoped>
.view-mode-toggle {
  @apply inline-flex;
}

.toggle-group {
  @apply flex bg-gray-100 rounded-lg p-1 gap-1;
}

.toggle-btn {
  @apply flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-600
         bg-transparent border-none rounded-md cursor-pointer transition-all duration-200
         hover:text-gray-900 hover:bg-gray-200;
}

.toggle-btn.active {
  @apply text-blue-600 bg-white shadow-sm;
}

.toggle-label {
  @apply whitespace-nowrap;
}

/* 紧凑模式 - 不显示标签 */
.view-mode-toggle.compact .toggle-label {
  @apply hidden;
}

.view-mode-toggle.compact .toggle-btn {
  @apply px-2 py-2;
}

/* 响应式设计 */
@media (max-width: 640px) {
  .toggle-label {
    @apply hidden;
  }
  
  .toggle-btn {
    @apply px-2 py-2;
  }
}
</style>
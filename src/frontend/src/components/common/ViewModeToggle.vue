<template>
  <div
    :class="['view-mode-toggle', { compact: !showLabels, accent: variant === 'accent' }]"
    :role="groupLabel ? 'group' : undefined"
    :aria-label="groupLabel || undefined"
    :title="groupTitle"
  >
    <div class="toggle-group">
      <button
        v-for="mode in modes"
        :key="mode.value"
        type="button"
        :class="[
          'toggle-btn',
          { 'active': modelValue === mode.value }
        ]"
        @click="changeMode(mode.value)"
        :title="modeTitle(mode)"
        :aria-label="modeTitle(mode)"
        :aria-pressed="modelValue === mode.value"
      >
        <component :is="mode.icon" size="14" />
        <span v-if="showLabels" class="toggle-label">{{ mode.label }}</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'
import type { Component } from 'vue'
import { RiLayoutColumnLine, RiLayoutRowLine, RiWindowLine } from '@remixicon/vue'

type ViewMode = 'left-right' | 'top-bottom' | 'tabs'

interface Props {
  modelValue: ViewMode
  showLabels?: boolean
  /** 组名（用于整组提示与按钮提示前缀，如「页面布局 · 左右布局」） */
  groupLabel?: string
  /** 整组功能说明（悬停组面板时显示） */
  groupDescription?: string
  /** 视觉变体：accent 为浅蓝底，用于与相邻切换组区分 */
  variant?: 'default' | 'accent'
}

const { t } = useI18n()

const props = withDefaults(defineProps<Props>(), {
  showLabels: false,
  groupLabel: '',
  groupDescription: '',
  variant: 'default'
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
    label: t('proxy.intercept.layoutLeft'),
    icon: RiLayoutColumnLine
  },
  {
    value: 'top-bottom',
    label: t('proxy.intercept.layoutTop'),
    icon: RiLayoutRowLine
  },
  {
    value: 'tabs',
    label: t('request.viewer.tabsMode'),
    icon: RiWindowLine
  }
])

const groupTitle = computed(() => {
  if (!props.groupLabel) return undefined
  return props.groupDescription ? `${props.groupLabel} · ${props.groupDescription}` : props.groupLabel
})

const modeTitle = (mode: ModeOption) =>
  props.groupLabel ? `${props.groupLabel} · ${mode.label}` : mode.label

// 模式切换处理
const changeMode = (mode: ViewMode) => {
  if (mode !== props.modelValue) {
    emit('update:modelValue', mode)
    emit('mode-change', mode)
  }
}
</script>

<style scoped>
.view-mode-toggle {
  @apply inline-flex;
}

.toggle-group {
  @apply flex bg-gray-100 rounded-lg p-0.5 gap-0.5;
}

.toggle-btn {
  @apply flex items-center gap-2 px-2 py-1.5 text-sm font-medium text-gray-600
         bg-transparent border-none rounded-md cursor-pointer transition-all duration-200
         hover:text-gray-900 hover:bg-gray-200;
}

.toggle-btn.active {
  @apply text-blue-600 bg-white shadow-sm;
}

.toggle-label {
  @apply whitespace-nowrap;
}

/* 紧凑模式 - 不显示标签，与重放器工具栏布局切换组同款：
   白底描边分段组 + 阴影，激活项蓝色渐变填充（无间隙、边框分隔） */
.view-mode-toggle.compact .toggle-label {
  @apply hidden;
}

.view-mode-toggle.compact .toggle-group {
  @apply bg-white border border-gray-300 rounded-lg overflow-hidden shadow-sm p-0 gap-0 transition-all duration-200;
}

.view-mode-toggle.compact .toggle-group:hover {
  @apply border-gray-400;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
}

.view-mode-toggle.compact .toggle-btn {
  @apply px-2 py-1.5 rounded-none hover:bg-gray-50 hover:text-gray-700;
}

.view-mode-toggle.compact .toggle-btn:not(:last-child) {
  @apply border-r border-gray-300;
}

.view-mode-toggle.compact .toggle-btn.active,
.view-mode-toggle.compact .toggle-btn.active:hover {
  color: rgb(var(--c-on-accent));
  background: linear-gradient(135deg, rgb(var(--c-blue-500)) 0%, rgb(var(--c-blue-800)) 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.15), 0 1px 3px rgb(var(--c-blue-500) / 0.3);
}

/* 强调变体（紧凑形态）：浅蓝面板，与默认白底灰边组形成区分 */
.view-mode-toggle.compact.accent .toggle-group {
  @apply bg-blue-50 border-blue-200;
}

.view-mode-toggle.compact.accent .toggle-btn {
  @apply hover:bg-blue-100 hover:text-gray-900;
}

.view-mode-toggle.compact.accent .toggle-btn:not(:last-child) {
  @apply border-blue-200;
}

.view-mode-toggle.compact.accent .toggle-btn.active,
.view-mode-toggle.compact.accent .toggle-btn.active:hover {
  color: rgb(var(--c-on-accent));
  background: linear-gradient(135deg, rgb(var(--c-blue-500)) 0%, rgb(var(--c-blue-800)) 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.15), 0 1px 3px rgb(var(--c-blue-500) / 0.3);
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
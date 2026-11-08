<template>
  <div class="g-simple-color-picker" v-click-outside="handleClose">
    <!-- 触发按钮 -->
    <button
      ref="triggerRef"
      @click="togglePicker"
      class="color-trigger"
      :class="{ 'active': isOpen }"
      :title="displayTitle"
      :disabled="disabled"
    >
      <div class="color-preview" :style="{ backgroundColor: displayColor }">
        <RiPaintLine size="12" />
      </div>
      <span v-if="showLabel" class="color-label">{{ getColorLabel() }}</span>
      <RiArrowDownLine size="14" />
    </button>

    <!-- 颜色选择器弹窗 -->
    <div 
      v-if="isOpen"
      ref="pickerRef"
      class="color-dropdown"
      :style="dropdownStyle"
    >
      <div class="color-grid">
        <button
          v-for="color in colorOptions"
          :key="color.value || 'none'"
          @click="selectColor(color)"
          class="color-option"
          :class="{ 
            'selected': modelValue === color.value, 
            'none': !color.value 
          }"
          :style="{ backgroundColor: color.value || 'transparent' }"
          :title="color.name"
        >
          <RiCheckLine v-if="modelValue === color.value" size="14" />
        </button>
      </div>
      
      <div v-if="modelValue" class="current-selection">
        <div class="current-color" :style="{ backgroundColor: modelValue }"></div>
        <span class="current-name">{{ getCurrentColorName() }}</span>
        <button @click="selectColor({ name: t('ui.colorPicker.noColor'), value: null })" class="clear-btn" :title="t('ui.colorPicker.clear')" :aria-label="t('ui.colorPicker.clear')">
          <RiCloseLine size="14" />
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, computed } from 'vue'
import { RiArrowDownLine, RiCheckLine, RiCloseLine, RiPaintLine } from '@remixicon/vue'
import type { Directive } from 'vue'

interface ColorOption {
  name: string
  value: string | null
}

interface Props {
  modelValue?: string | null
  title?: string
  disabled?: boolean
  showLabel?: boolean
}

interface Emits {
  (e: 'update:modelValue', value: string | null): void
  (e: 'change', value: string | null): void
}

const { t } = useI18n()

const props = withDefaults(defineProps<Props>(), {
  modelValue: null,
  title: undefined,
  disabled: false,
  showLabel: true
})

const emit = defineEmits<Emits>()

// 预设颜色选项
const colorOptions = computed<ColorOption[]>(() => [
  { name: t('ui.colorPicker.noColor'), value: null },
  { name: t('ui.colorPicker.red'), value: '#ff4444' },
  { name: t('ui.colorPicker.green'), value: '#44ff44' },
  { name: t('ui.colorPicker.blue'), value: '#4444ff' },
  { name: t('ui.colorPicker.yellow'), value: '#ffff44' },
  { name: t('ui.colorPicker.orange'), value: '#ff8844' },
  { name: t('ui.colorPicker.purple'), value: '#8844ff' },
  { name: t('ui.colorPicker.cyan'), value: '#44ffff' },
  { name: t('ui.colorPicker.pink'), value: '#ff44ff' },
  { name: t('ui.colorPicker.gray'), value: '#888888' }
])

// 状态
const isOpen = ref(false)
const triggerRef = ref<HTMLElement>()
const pickerRef = ref<HTMLElement>()

// 计算属性
const displayTitle = computed(() => props.title || t('ui.colorPicker.selectTitle'))

const displayColor = computed(() => props.modelValue || '#f3f4f6')

const dropdownStyle = computed(() => {
  return {
    position: 'absolute' as const,
    top: '100%',
    left: '0',
    zIndex: 1000,
    marginTop: '4px'
  }
})

// 方法
const togglePicker = () => {
  if (props.disabled) return
  isOpen.value = !isOpen.value
}

const selectColor = (color: ColorOption) => {
  emit('update:modelValue', color.value)
  emit('change', color.value)
  isOpen.value = false
}

const handleClose = () => {
  isOpen.value = false
}

const getCurrentColorName = () => {
  const current = colorOptions.value.find(c => c.value === props.modelValue)
  return current?.name || t('ui.colorPicker.custom')
}

const getColorLabel = () => {
  const current = colorOptions.value.find(c => c.value === props.modelValue)
  return current?.name || t('ui.colorPicker.select')
}

// 点击外部关闭指令
interface ClickOutsideElement extends HTMLElement {
  _clickOutside?: (event: Event) => void
}

const vClickOutside: Directive<ClickOutsideElement, () => void> = {
  mounted(el, binding) {
    el._clickOutside = (event: Event) => {
      if (!(el === event.target || el.contains(event.target as Node))) {
        binding.value()
      }
    }
    document.addEventListener('click', el._clickOutside)
  },
  unmounted(el) {
    if (el._clickOutside) {
      document.removeEventListener('click', el._clickOutside)
    }
  }
}
</script>

<style scoped>
.g-simple-color-picker {
  @apply relative inline-block;
}

.color-trigger {
  @apply flex items-center gap-2 px-3 py-2 bg-white border border-gray-300 rounded-lg;
  @apply hover:border-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500;
  @apply transition-all duration-200 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed;
  @apply text-sm font-medium text-gray-700;
}

.color-trigger.active {
  @apply border-blue-500 ring-2 ring-blue-500;
}

.color-trigger:disabled {
  @apply hover:border-gray-300 focus:ring-0 focus:border-gray-300;
}

.color-preview {
  @apply w-5 h-5 rounded border border-gray-300 flex items-center justify-center;
  @apply transition-all duration-200;
}

.color-label {
  @apply min-w-0 flex-1;
}

.color-dropdown {
  @apply bg-white border border-gray-200 rounded-lg shadow-lg p-3 min-w-[220px];
  @apply animate-in fade-in-0 zoom-in-95 duration-100;
}

.color-grid {
  @apply grid grid-cols-5 gap-2 mb-3;
}

.color-option {
  @apply w-8 h-8 rounded border border-gray-300 cursor-pointer relative;
  @apply hover:scale-110 hover:shadow-md transition-all duration-200;
  @apply flex items-center justify-center;
}

.color-option.selected {
  @apply ring-2 ring-blue-500 border-blue-500 scale-110;
}

.color-option.none {
  @apply bg-gray-50 border-gray-400;
}

.color-option:hover {
  @apply border-gray-400;
}

.current-selection {
  @apply flex items-center gap-2 pt-2 border-t border-gray-200;
}

.current-color {
  @apply w-4 h-4 rounded border border-gray-300 flex-shrink-0;
}

.current-name {
  @apply text-sm text-gray-600 flex-1 min-w-0;
}

.clear-btn {
  @apply w-6 h-6 text-gray-400 hover:text-red-500 transition-colors rounded;
  @apply flex items-center justify-center hover:bg-gray-100;
}

/* 旋转动画已直接使用Tailwind类，无需自定义CSS */

/* 投影样式 */
.drop-shadow {
  filter: drop-shadow(1px 1px 1px rgba(0, 0, 0, 0.5));
}

/* 动画类 */
@keyframes fade-in-0 {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes zoom-in-95 {
  from { transform: scale(0.95); }
  to { transform: scale(1); }
}

.animate-in {
  animation-fill-mode: both;
}

.fade-in-0 {
  animation-name: fade-in-0;
}

.zoom-in-95 {
  animation-name: zoom-in-95;
}

.duration-100 {
  animation-duration: 100ms;
}
</style>
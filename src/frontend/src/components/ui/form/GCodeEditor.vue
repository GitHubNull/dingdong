<template>
  <div class="g-code-editor" :class="{ 'g-code-editor--fill': fill }">
    <textarea
      ref="textareaRef"
      :class="editorClasses"
      :style="textareaStyle"
      :value="modelValue"
      :placeholder="placeholder"
      :disabled="disabled"
      :readonly="readonly"
      @input="handleInput"
      @focus="handleFocus"
      @blur="handleBlur"
      @keydown="handleKeydown"
      @scroll="handleScroll"
    ></textarea>
    
    <!-- Line numbers -->
    <div v-if="showLineNumbers" class="g-code-editor__line-numbers" ref="lineNumbersRef">
      <div
        v-for="line in lineCount"
        :key="line"
        class="g-code-editor__line-number"
      >
        {{ line }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, nextTick, watch } from 'vue'

interface Props {
  modelValue: string
  language?: string
  theme?: 'light' | 'dark'
  showLineNumbers?: boolean
  lineHeight?: number
  fontSize?: number
  tabSize?: number
  placeholder?: string
  disabled?: boolean
  readonly?: boolean
  autoResize?: boolean
  minHeight?: string
  maxHeight?: string
  /** 撑满父容器剩余高度（内部 textarea 随容器伸展滚动） */
  fill?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  language: 'text',
  theme: 'light',
  showLineNumbers: true,
  lineHeight: 20,
  fontSize: 14,
  tabSize: 2,
  disabled: false,
  readonly: false,
  autoResize: true,
  minHeight: '120px',
  fill: false
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  focus: [event: FocusEvent]
  blur: [event: FocusEvent]
  'line-change': [line: number]
}>()

const textareaRef = ref<HTMLTextAreaElement>()
const lineNumbersRef = ref<HTMLElement>()

const lineCount = computed(() => {
  return Math.max(1, props.modelValue.split('\n').length)
})

const gutterWidth = computed(() => Math.max(22, String(lineCount.value).length * 7 + 10))
const lineNumberFontSize = computed(() => Math.max(10, props.fontSize - 3))

const textareaStyle = computed<Record<string, string>>(() => {
  const style: Record<string, string> = {}
  if (props.showLineNumbers) {
    style.paddingLeft = `${gutterWidth.value + 8}px`
  }
  if (!props.fill) {
    if (props.minHeight) style.minHeight = props.minHeight
    if (props.maxHeight) style.maxHeight = props.maxHeight
  }
  return style
})

const editorClasses = computed(() => {
  const baseClasses = [
    'g-code-editor__textarea',
    'w-full resize-none border border-gray-300 rounded-lg outline-none font-mono text-sm leading-5 transition-all duration-200'
  ]

  if (!props.showLineNumbers) {
    baseClasses.push('px-4')
  }

  baseClasses.push('py-3')

  if (props.disabled) {
    baseClasses.push('bg-gray-50 text-gray-400 cursor-not-allowed')
  } else {
    baseClasses.push('bg-white hover:border-gray-400 focus:border-primary-500 focus:ring-2 focus:ring-primary-500 focus:ring-opacity-20')
  }

  if (props.theme === 'dark') {
    baseClasses.push('bg-gray-900 text-gray-100 border-gray-600')
  }

  return baseClasses.join(' ')
})

const handleInput = (event: Event) => {
  const target = event.target as HTMLTextAreaElement
  emit('update:modelValue', target.value)
  
  if (props.autoResize) {
    nextTick(() => {
      autoResizeTextarea()
    })
  }
}

const handleFocus = (event: FocusEvent) => {
  emit('focus', event)
}

const handleBlur = (event: FocusEvent) => {
  emit('blur', event)
}

const handleKeydown = (event: KeyboardEvent) => {
  // Tab handling
  if (event.key === 'Tab') {
    event.preventDefault()
    const target = event.target as HTMLTextAreaElement
    const start = target.selectionStart
    const end = target.selectionEnd
    const spaces = ' '.repeat(props.tabSize)
    
    const newValue = props.modelValue.substring(0, start) + spaces + props.modelValue.substring(end)
    emit('update:modelValue', newValue)
    
    nextTick(() => {
      target.selectionStart = target.selectionEnd = start + spaces.length
    })
  }
}

const handleScroll = () => {
  if (lineNumbersRef.value && textareaRef.value) {
    lineNumbersRef.value.scrollTop = textareaRef.value.scrollTop
  }
}

const autoResizeTextarea = () => {
  if (!textareaRef.value) return
  
  textareaRef.value.style.height = 'auto'
  const scrollHeight = textareaRef.value.scrollHeight
  
  let newHeight = scrollHeight
  
  if (props.minHeight) {
    const minHeight = parseInt(props.minHeight)
    newHeight = Math.max(newHeight, minHeight)
  }
  
  if (props.maxHeight) {
    const maxHeight = parseInt(props.maxHeight)
    newHeight = Math.min(newHeight, maxHeight)
  }
  
  textareaRef.value.style.height = `${newHeight}px`
}

// Watch for content changes
watch(() => props.modelValue, () => {
  if (props.autoResize) {
    nextTick(() => {
      autoResizeTextarea()
    })
  }
})

// Focus method
const focus = () => {
  textareaRef.value?.focus()
}

defineExpose({ focus })
</script>

<style scoped>
.g-code-editor {
  @apply relative bg-white border border-gray-300 rounded-lg overflow-hidden;
}

.g-code-editor--fill {
  @apply flex h-full min-h-0 flex-col;
}

.g-code-editor__textarea {
  @apply block w-full min-h-[120px] font-mono text-sm leading-5 whitespace-pre;
  tab-size: v-bind('props.tabSize');
  line-height: v-bind('props.lineHeight + "px"');
  font-size: v-bind('props.fontSize + "px"');
}

.g-code-editor--fill .g-code-editor__textarea {
  @apply h-full min-h-0 flex-1;
}

.g-code-editor__line-numbers {
  @apply absolute left-0 top-0 bottom-0 bg-gray-50 border-r border-gray-200 overflow-hidden select-none text-right pr-1 pt-3;
  width: v-bind('gutterWidth + "px"');
  line-height: v-bind('props.lineHeight + "px"');
  font-size: v-bind('lineNumberFontSize + "px"');
}

.g-code-editor__line-number {
  @apply text-gray-400 font-mono;
}

/* Dark theme */
.g-code-editor--dark {
  @apply bg-gray-900 border-gray-600;
}

.g-code-editor--dark .g-code-editor__line-numbers {
  @apply bg-gray-800 border-gray-600;
}

.g-code-editor--dark .g-code-editor__line-number {
  @apply text-gray-500;
}
</style>
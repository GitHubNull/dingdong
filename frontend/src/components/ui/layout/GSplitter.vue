<template>
  <div 
    :class="splitterClasses"
    ref="splitterRef"
  >
    <div 
      class="g-splitter__panel"
      :style="firstPanelStyle"
    >
      <slot name="first"></slot>
    </div>
    
    <div
      :class="resizerClasses"
      @mousedown="startResize"
      @touchstart="startResize"
    >
      <div class="g-splitter__resizer-line"></div>
    </div>
    
    <div 
      class="g-splitter__panel"
      :style="secondPanelStyle"
    >
      <slot name="second"></slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'

interface Props {
  layout?: 'horizontal' | 'vertical'
  split?: number  // 分割比例 0-100
  minSize?: number // 最小尺寸 px
  maxSize?: number // 最大尺寸 px
  disabled?: boolean
  resizerWidth?: number
  /** 是否保存分割状态到localStorage */
  persistent?: boolean
  /** localStorage键名 */
  persistentKey?: string
  /** 是否响应式（小屏幕自动收起） */
  responsive?: boolean
  /** 响应式断点 */
  breakpoint?: number
}

const props = withDefaults(defineProps<Props>(), {
  layout: 'horizontal',
  split: 50,
  minSize: 50,
  disabled: false,
  resizerWidth: 4,
  persistent: false,
  persistentKey: 'gsplitter-split',
  responsive: false,
  breakpoint: 768
})

const emit = defineEmits<{
  'update:split': [value: number]
  'resize-start': []
  'resize-end': [split: number]
  resize: [split: number]
}>()

const splitterRef = ref<HTMLElement>()
const currentSplit = ref(props.split)
const isResizing = ref(false)

const splitterClasses = computed(() => {
  const baseClasses = ['g-splitter']
  
  if (props.layout === 'vertical') {
    baseClasses.push('g-splitter--vertical')
  } else {
    baseClasses.push('g-splitter--horizontal')
  }
  
  if (isResizing.value) {
    baseClasses.push('g-splitter--resizing')
  }
  
  return baseClasses.join(' ')
})

const resizerClasses = computed(() => {
  const baseClasses = ['g-splitter__resizer']
  
  if (props.layout === 'vertical') {
    baseClasses.push('g-splitter__resizer--vertical')
  } else {
    baseClasses.push('g-splitter__resizer--horizontal')
  }
  
  if (props.disabled) {
    baseClasses.push('g-splitter__resizer--disabled')
  }
  
  return baseClasses.join(' ')
})

const firstPanelStyle = computed(() => {
  if (props.layout === 'vertical') {
    return { height: `${currentSplit.value}%` }
  } else {
    return { width: `${currentSplit.value}%` }
  }
})

const secondPanelStyle = computed(() => {
  if (props.layout === 'vertical') {
    return { height: `${100 - currentSplit.value}%` }
  } else {
    return { width: `${100 - currentSplit.value}%` }
  }
})

const startResize = (event: MouseEvent | TouchEvent) => {
  if (props.disabled) return
  
  event.preventDefault()
  isResizing.value = true
  emit('resize-start')
  
  document.addEventListener('mousemove', handleResize)
  document.addEventListener('mouseup', stopResize)
  document.addEventListener('touchmove', handleResize)
  document.addEventListener('touchend', stopResize)
  
  // Prevent text selection
  document.body.style.userSelect = 'none'
}

const handleResize = (event: MouseEvent | TouchEvent) => {
  if (!isResizing.value || !splitterRef.value) return
  
  const rect = splitterRef.value.getBoundingClientRect()
  let percentage: number
  
  if (props.layout === 'vertical') {
    const clientY = 'touches' in event ? event.touches[0].clientY : event.clientY
    percentage = ((clientY - rect.top) / rect.height) * 100
  } else {
    const clientX = 'touches' in event ? event.touches[0].clientX : event.clientX
    percentage = ((clientX - rect.left) / rect.width) * 100
  }
  
  // Apply constraints
  const size = props.layout === 'vertical' ? rect.height : rect.width
  const minPercent = (props.minSize / size) * 100
  const maxPercent = props.maxSize ? (props.maxSize / size) * 100 : 100 - minPercent
  
  percentage = Math.max(minPercent, Math.min(maxPercent, percentage))
  
  currentSplit.value = percentage
  emit('update:split', percentage)
  emit('resize', percentage)
  
  // 保存到localStorage
  saveSplitToStorage(percentage)
}

const stopResize = () => {
  if (!isResizing.value) return
  
  isResizing.value = false
  
  document.removeEventListener('mousemove', handleResize)
  document.removeEventListener('mouseup', stopResize)
  document.removeEventListener('touchmove', handleResize)
  document.removeEventListener('touchend', stopResize)
  
  document.body.style.userSelect = ''
  
  emit('resize-end', currentSplit.value)
}

// 响应式检测
const isSmallScreen = ref(false)

const checkScreenSize = () => {
  if (props.responsive) {
    isSmallScreen.value = window.innerWidth < props.breakpoint
  }
}

// 持久化分割状态
const loadSplitFromStorage = () => {
  if (props.persistent && props.persistentKey) {
    try {
      const stored = localStorage.getItem(props.persistentKey)
      if (stored) {
        return parseFloat(stored)
      }
    } catch (error) {
      console.warn('Failed to load split from localStorage:', error)
    }
  }
  return props.split
}

const saveSplitToStorage = (split: number) => {
  if (props.persistent && props.persistentKey) {
    try {
      localStorage.setItem(props.persistentKey, split.toString())
    } catch (error) {
      console.warn('Failed to save split to localStorage:', error)
    }
  }
}

onMounted(() => {
  currentSplit.value = loadSplitFromStorage()
  
  if (props.responsive) {
    checkScreenSize()
    window.addEventListener('resize', checkScreenSize)
  }
})

onUnmounted(() => {
  document.removeEventListener('mousemove', handleResize)
  document.removeEventListener('mouseup', stopResize)
  document.removeEventListener('touchmove', handleResize)
  document.removeEventListener('touchend', stopResize)
  
  if (props.responsive) {
    window.removeEventListener('resize', checkScreenSize)
  }
})
</script>

<style scoped>
.g-splitter {
  @apply flex w-full h-full overflow-hidden;
}

.g-splitter--vertical {
  @apply flex-col;
}

.g-splitter--horizontal {
  @apply flex-row;
}

.g-splitter__panel {
  @apply overflow-hidden;
}

.g-splitter__resizer {
  @apply flex-shrink-0 bg-gray-200 hover:bg-gray-300 transition-colors cursor-col-resize select-none;
}

.g-splitter__resizer--vertical {
  @apply cursor-row-resize;
  width: 100%;
  height: v-bind('props.resizerWidth + "px"');
}

.g-splitter__resizer--horizontal {
  @apply cursor-col-resize;
  width: v-bind('props.resizerWidth + "px"');
  height: 100%;
}

.g-splitter__resizer--disabled {
  @apply cursor-default hover:bg-gray-200;
}

.g-splitter__resizer-line {
  @apply w-full h-full flex items-center justify-center;
}

.g-splitter__resizer--horizontal .g-splitter__resizer-line::before {
  content: '';
  @apply w-0.5 h-8 bg-gray-400 rounded;
}

.g-splitter__resizer--vertical .g-splitter__resizer-line::before {
  content: '';
  @apply h-0.5 w-8 bg-gray-400 rounded;
}

.g-splitter--resizing {
  @apply select-none;
}

.g-splitter--resizing * {
  @apply pointer-events-none;
}
</style>
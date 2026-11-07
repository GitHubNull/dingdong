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
import { computed, ref } from 'vue'
import { useSplitterDrag } from './composables/useSplitterDrag'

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

const { currentSplit, isResizing, startResize } = useSplitterDrag(props, splitterRef, emit)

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
</script>

<style scoped src="./GSplitter.styles.css"></style>

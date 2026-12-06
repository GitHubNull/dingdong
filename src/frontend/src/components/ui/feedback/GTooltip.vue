<template>
  <div 
    class="g-tooltip" 
    ref="tooltipRef"
    @mouseenter="showTooltip"
    @mouseleave="hideTooltip"
  >
    <slot></slot>
    
    <Teleport to="body">
      <Transition name="tooltip">
        <div
          v-if="visible"
          ref="tooltipContentRef"
          :class="tooltipClasses"
          :style="popupStyle"
        >
          <div class="g-tooltip__content">
            <slot name="content">
              {{ content }}
            </slot>
          </div>
          <div v-if="arrow" class="g-tooltip__arrow"></div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, nextTick } from 'vue'

interface Props {
  content?: string
  placement?: 'top' | 'bottom' | 'left' | 'right'
  trigger?: 'hover' | 'click'
  disabled?: boolean
  arrow?: boolean
  delay?: number
  /** 弹层宽度（数字按 px）；长内容（如完整路径）用内联样式放宽 max-width */
  width?: number | string
}

const props = withDefaults(defineProps<Props>(), {
  placement: 'top',
  trigger: 'hover',
  disabled: false,
  arrow: true,
  delay: 100
})

const tooltipRef = ref<HTMLElement>()
const tooltipContentRef = ref<HTMLElement>()
const visible = ref(false)
const tooltipStyle = ref<Record<string, string>>({})

let showTimer: number | null = null
let hideTimer: number | null = null

const tooltipClasses = computed(() => {
  const baseClasses = [
    'g-tooltip__popup',
    'fixed z-[2500] px-2 py-1 text-sm text-gray-50 bg-gray-900 rounded shadow-lg max-w-xs'
  ]

  return baseClasses.join(' ')
})

const popupStyle = computed(() => {
  const style: Record<string, string> = { ...tooltipStyle.value }
  if (props.width !== undefined) {
    style.width = typeof props.width === 'number' ? `${props.width}px` : props.width
    style.maxWidth = '95vw'
  }
  return style
})

const showTooltip = () => {
  if (props.disabled) return
  
  if (hideTimer) {
    clearTimeout(hideTimer)
    hideTimer = null
  }
  
  showTimer = window.setTimeout(() => {
    visible.value = true
    nextTick(() => {
      updatePosition()
    })
  }, props.delay)
}

const hideTooltip = () => {
  if (showTimer) {
    clearTimeout(showTimer)
    showTimer = null
  }
  
  hideTimer = window.setTimeout(() => {
    visible.value = false
  }, 100)
}

const updatePosition = () => {
  if (!tooltipRef.value || !tooltipContentRef.value) return

  const triggerRect = tooltipRef.value.getBoundingClientRect()
  const tooltipRect = tooltipContentRef.value.getBoundingClientRect()
  
  let top = 0
  let left = 0

  switch (props.placement) {
    case 'top':
      top = triggerRect.top - tooltipRect.height - 8
      left = triggerRect.left + (triggerRect.width - tooltipRect.width) / 2
      break
    case 'bottom':
      top = triggerRect.bottom + 8
      left = triggerRect.left + (triggerRect.width - tooltipRect.width) / 2
      break
    case 'left':
      top = triggerRect.top + (triggerRect.height - tooltipRect.height) / 2
      left = triggerRect.left - tooltipRect.width - 8
      break
    case 'right':
      top = triggerRect.top + (triggerRect.height - tooltipRect.height) / 2
      left = triggerRect.right + 8
      break
  }

  // Viewport boundary checks
  const viewport = {
    width: window.innerWidth,
    height: window.innerHeight
  }

  // Adjust for viewport boundaries
  if (left < 8) left = 8
  if (left + tooltipRect.width > viewport.width - 8) {
    left = viewport.width - tooltipRect.width - 8
  }
  if (top < 8) top = 8
  if (top + tooltipRect.height > viewport.height - 8) {
    top = viewport.height - tooltipRect.height - 8
  }

  tooltipStyle.value = {
    top: `${top}px`,
    left: `${left}px`
  }
}
</script>

<style scoped>
.g-tooltip {
  @apply inline-block;
}

.g-tooltip__popup {
  @apply pointer-events-none;
}

.g-tooltip__content {
  @apply break-words;
}

.g-tooltip__arrow {
  @apply absolute w-2 h-2 bg-gray-900 transform rotate-45;
}

/* Transition animations */
.tooltip-enter-active,
.tooltip-leave-active {
  transition: all 0.2s ease;
}

.tooltip-enter-from,
.tooltip-leave-to {
  opacity: 0;
  transform: scale(0.9);
}
</style>
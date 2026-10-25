<template>
  <div class="g-slider" ref="sliderRef">
    <div v-if="showLabels" class="g-slider__labels">
      <span class="g-slider__label-min">{{ min }}</span>
      <span class="g-slider__label-max">{{ max }}</span>
    </div>
    
    <div :class="trackClasses" @click="handleTrackClick">
      <!-- Range background -->
      <div class="g-slider__track-bg"></div>
      
      <!-- Active range -->
      <div 
        class="g-slider__track-fill"
        :style="fillStyle"
      ></div>
      
      <!-- Range slider handles -->
      <template v-if="range">
        <div
          class="g-slider__handle"
          :style="{ left: `${startPercent}%` }"
          @mousedown="(e) => startDrag(e, 'start')"
          @touchstart="(e) => startDrag(e, 'start')"
        >
          <div class="g-slider__handle-inner"></div>
        </div>
        <div
          class="g-slider__handle"
          :style="{ left: `${endPercent}%` }"
          @mousedown="(e) => startDrag(e, 'end')"
          @touchstart="(e) => startDrag(e, 'end')"
        >
          <div class="g-slider__handle-inner"></div>
        </div>
      </template>
      
      <!-- Single slider handle -->
      <div
        v-else
        class="g-slider__handle"
        :style="{ left: `${singlePercent}%` }"
        @mousedown="(e) => startDrag(e, 'single')"
        @touchstart="(e) => startDrag(e, 'single')"
      >
        <div class="g-slider__handle-inner"></div>
      </div>
      
      <!-- Marks -->
      <div v-if="marks" class="g-slider__marks">
        <div
          v-for="mark in markList"
          :key="mark.value"
          class="g-slider__mark"
          :style="{ left: `${mark.percent}%` }"
        >
          <div class="g-slider__mark-dot"></div>
          <div v-if="mark.label" class="g-slider__mark-label">
            {{ mark.label }}
          </div>
        </div>
      </div>
    </div>
    
    <!-- Value display -->
    <div v-if="showValue" class="g-slider__value">
      <template v-if="range">
        {{ Array.isArray(modelValue) ? modelValue.join(' - ') : '0 - 0' }}
      </template>
      <template v-else>
        {{ modelValue }}
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onUnmounted } from 'vue'

interface SliderMark {
  value: number
  label?: string
}

interface Props {
  modelValue: number | [number, number]
  min?: number
  max?: number
  step?: number
  range?: boolean
  disabled?: boolean
  vertical?: boolean
  marks?: boolean | SliderMark[]
  showValue?: boolean
  showLabels?: boolean
  size?: 'small' | 'medium' | 'large'
}

const props = withDefaults(defineProps<Props>(), {
  min: 0,
  max: 100,
  step: 1,
  range: false,
  disabled: false,
  vertical: false,
  marks: false,
  showValue: false,
  showLabels: false,
  size: 'medium'
})

const emit = defineEmits<{
  'update:modelValue': [value: number | [number, number]]
  change: [value: number | [number, number]]
}>()

const sliderRef = ref<HTMLElement>()
let isDragging = false
let dragType: 'start' | 'end' | 'single' = 'single'

const trackClasses = computed(() => {
  const baseClasses = [
    'g-slider__track',
    'relative bg-gray-200 rounded-full cursor-pointer'
  ]

  // Size classes
  const sizeClasses = {
    small: 'h-1',
    medium: 'h-2',
    large: 'h-3'
  }

  baseClasses.push(sizeClasses[props.size])

  if (props.disabled) {
    baseClasses.push('opacity-50 cursor-not-allowed')
  }

  if (props.vertical) {
    baseClasses.push('w-2 h-full')
  }

  return baseClasses.join(' ')
})

const singlePercent = computed(() => {
  if (props.range || Array.isArray(props.modelValue)) return 0
  return ((props.modelValue - props.min) / (props.max - props.min)) * 100
})

const startPercent = computed(() => {
  if (!props.range || !Array.isArray(props.modelValue)) return 0
  return ((props.modelValue[0] - props.min) / (props.max - props.min)) * 100
})

const endPercent = computed(() => {
  if (!props.range || !Array.isArray(props.modelValue)) return 100
  return ((props.modelValue[1] - props.min) / (props.max - props.min)) * 100
})

const fillStyle = computed(() => {
  if (props.range) {
    return {
      left: `${startPercent.value}%`,
      width: `${endPercent.value - startPercent.value}%`
    }
  } else {
    return {
      left: '0%',
      width: `${singlePercent.value}%`
    }
  }
})

const markList = computed(() => {
  if (!props.marks) return []
  
  if (Array.isArray(props.marks)) {
    return props.marks.map(mark => ({
      ...mark,
      percent: ((mark.value - props.min) / (props.max - props.min)) * 100
    }))
  }
  
  // Generate marks based on step
  const marks: Array<{ value: number; percent: number; label?: string }> = []
  const range = props.max - props.min
  const stepCount = Math.floor(range / props.step)
  
  for (let i = 0; i <= stepCount; i++) {
    const value = props.min + i * props.step
    marks.push({
      value,
      percent: (value / range) * 100
    })
  }
  
  return marks
})

const handleTrackClick = (event: MouseEvent) => {
  if (props.disabled) return
  
  const rect = sliderRef.value?.getBoundingClientRect()
  if (!rect) return
  
  const percent = props.vertical
    ? (rect.bottom - event.clientY) / rect.height
    : (event.clientX - rect.left) / rect.width
  
  const value = props.min + percent * (props.max - props.min)
  const steppedValue = Math.round(value / props.step) * props.step
  const clampedValue = Math.max(props.min, Math.min(props.max, steppedValue))
  
  if (props.range && Array.isArray(props.modelValue)) {
    const [start, end] = props.modelValue
    const toStart = Math.abs(clampedValue - start)
    const toEnd = Math.abs(clampedValue - end)
    
    if (toStart < toEnd) {
      emit('update:modelValue', [clampedValue, end])
    } else {
      emit('update:modelValue', [start, clampedValue])
    }
  } else {
    emit('update:modelValue', clampedValue)
  }
}

const startDrag = (event: MouseEvent | TouchEvent, type: 'start' | 'end' | 'single') => {
  if (props.disabled) return
  
  event.preventDefault()
  isDragging = true
  dragType = type
  
  document.addEventListener('mousemove', handleDrag)
  document.addEventListener('mouseup', stopDrag)
  document.addEventListener('touchmove', handleDrag)
  document.addEventListener('touchend', stopDrag)
}

const handleDrag = (event: MouseEvent | TouchEvent) => {
  if (!isDragging || !sliderRef.value) return
  
  const rect = sliderRef.value.getBoundingClientRect()
  const clientX = 'touches' in event ? event.touches[0].clientX : event.clientX
  const clientY = 'touches' in event ? event.touches[0].clientY : event.clientY
  
  const percent = props.vertical
    ? (rect.bottom - clientY) / rect.height
    : (clientX - rect.left) / rect.width
  
  const value = props.min + percent * (props.max - props.min)
  const steppedValue = Math.round(value / props.step) * props.step
  const clampedValue = Math.max(props.min, Math.min(props.max, steppedValue))
  
  if (props.range && Array.isArray(props.modelValue)) {
    const [start, end] = props.modelValue
    
    if (dragType === 'start') {
      emit('update:modelValue', [Math.min(clampedValue, end), end])
    } else if (dragType === 'end') {
      emit('update:modelValue', [start, Math.max(clampedValue, start)])
    }
  } else {
    emit('update:modelValue', clampedValue)
  }
}

const stopDrag = () => {
  if (!isDragging) return
  
  isDragging = false
  
  document.removeEventListener('mousemove', handleDrag)
  document.removeEventListener('mouseup', stopDrag)
  document.removeEventListener('touchmove', handleDrag)
  document.removeEventListener('touchend', stopDrag)
  
  emit('change', props.modelValue)
}

onUnmounted(() => {
  document.removeEventListener('mousemove', handleDrag)
  document.removeEventListener('mouseup', stopDrag)
  document.removeEventListener('touchmove', handleDrag)
  document.removeEventListener('touchend', stopDrag)
})
</script>

<style scoped>
.g-slider {
  @apply py-4;
}

.g-slider__labels {
  @apply flex justify-between text-sm text-gray-500 mb-2;
}

.g-slider__track {
  @apply relative;
}

.g-slider__track-bg {
  @apply absolute inset-0 bg-gray-200 rounded-full;
}

.g-slider__track-fill {
  @apply absolute top-0 bottom-0 bg-primary-500 rounded-full;
}

.g-slider__handle {
  @apply absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-5 h-5 cursor-pointer;
}

.g-slider__handle-inner {
  @apply w-full h-full bg-white border-2 border-primary-500 rounded-full shadow-sm hover:shadow-md transition-shadow;
}

.g-slider__marks {
  @apply absolute top-full mt-1 w-full;
}

.g-slider__mark {
  @apply absolute -translate-x-1/2;
}

.g-slider__mark-dot {
  @apply w-1 h-1 bg-gray-400 rounded-full;
}

.g-slider__mark-label {
  @apply text-xs text-gray-500 mt-1 -translate-x-1/2 absolute left-1/2;
}

.g-slider__value {
  @apply text-sm text-gray-700 mt-2 text-center;
}

/* Disabled state */
.g-slider__handle:has(.g-slider__handle-inner) {
  @apply cursor-not-allowed;
}
</style>
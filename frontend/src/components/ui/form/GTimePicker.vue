<template>
  <div :class="timePickerClasses">
    <!-- 输入框 -->
    <div class="g-time-picker__input-wrapper" @click="togglePicker">
      <input
        ref="inputRef"
        :value="displayValue"
        :placeholder="placeholder"
        :disabled="disabled"
        :readonly="readonly"
        class="g-time-picker__input"
        @blur="handleBlur"
        @keydown="handleKeydown"
      />
      
      <!-- 图标 -->
      <div class="g-time-picker__icons">
        <RiCloseLine
           v-if="clearable && hasValue"
           size="14"
           class="g-time-picker__clear"
           @click.stop="handleClear"
        />
        <RiTimeLine v-else size="14" class="g-time-picker__clock" />
      </div>
    </div>
    
    <!-- 下拉面板 -->
    <Teleport to="body">
      <Transition name="g-time-picker-panel">
        <div
          v-if="panelVisible"
          ref="panelRef"
          class="g-time-picker__panel"
          :style="panelStyle"
        >
          <!-- 时间列表 -->
          <div class="g-time-picker__columns">
            <!-- 小时 -->
            <div class="g-time-picker__column">
              <div class="g-time-picker__column-header">时</div>
              <div class="g-time-picker__column-content">
                <div
                  v-for="hour in hours"
                  :key="hour"
                  :class="getTimeItemClasses('hour', hour)"
                  @click="selectHour(hour)"
                >
                  {{ String(hour).padStart(2, '0') }}
                </div>
              </div>
            </div>
            
            <!-- 分钟 -->
            <div class="g-time-picker__column">
              <div class="g-time-picker__column-header">分</div>
              <div class="g-time-picker__column-content">
                <div
                  v-for="minute in minutes"
                  :key="minute"
                  :class="getTimeItemClasses('minute', minute)"
                  @click="selectMinute(minute)"
                >
                  {{ String(minute).padStart(2, '0') }}
                </div>
              </div>
            </div>
            
            <!-- 秒 -->
            <div v-if="showSecond" class="g-time-picker__column">
              <div class="g-time-picker__column-header">秒</div>
              <div class="g-time-picker__column-content">
                <div
                  v-for="second in seconds"
                  :key="second"
                  :class="getTimeItemClasses('second', second)"
                  @click="selectSecond(second)"
                >
                  {{ String(second).padStart(2, '0') }}
                </div>
              </div>
            </div>
          </div>
          
          <!-- 底部操作 -->
          <div class="g-time-picker__footer">
            <button 
              class="g-time-picker__btn g-time-picker__btn--text"
              @click="handleNow"
            >
              此刻
            </button>
            <button 
              class="g-time-picker__btn g-time-picker__btn--primary"
              @click="handleConfirm"
            >
              确定
            </button>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { RiCloseLine, RiTimeLine } from '@remixicon/vue'

interface TimePickerProps {
  modelValue?: string | Date
  placeholder?: string
  format?: string
  showSecond?: boolean
  hourStep?: number
  minuteStep?: number
  secondStep?: number
  disabledHours?: number[]
  disabledMinutes?: number[]
  disabledSeconds?: number[]
  clearable?: boolean
  disabled?: boolean
  readonly?: boolean
  size?: 'small' | 'medium' | 'large'
  use12Hours?: boolean
}

const props = withDefaults(defineProps<TimePickerProps>(), {
  placeholder: '请选择时间',
  format: 'HH:mm:ss',
  showSecond: true,
  hourStep: 1,
  minuteStep: 1,
  secondStep: 1,
  disabledHours: () => [],
  disabledMinutes: () => [],
  disabledSeconds: () => [],
  clearable: true,
  disabled: false,
  readonly: false,
  size: 'medium',
  use12Hours: false
})

const emit = defineEmits<{
  'update:modelValue': [value: string | Date | undefined]
  change: [value: string | Date | undefined]
  blur: []
  focus: []
}>()

// 引用
const inputRef = ref<HTMLInputElement>()
const panelRef = ref<HTMLElement>()

// 状态
const panelVisible = ref(false)
const panelStyle = ref({})
const selectedHour = ref(0)
const selectedMinute = ref(0)
const selectedSecond = ref(0)

// 初始化选中时间
const initializeTime = () => {
  const value = props.modelValue
  if (value) {
    const date = value instanceof Date ? value : new Date(`1970-01-01T${value}`)
    selectedHour.value = date.getHours()
    selectedMinute.value = date.getMinutes()
    selectedSecond.value = date.getSeconds()
  } else {
    const now = new Date()
    selectedHour.value = now.getHours()
    selectedMinute.value = now.getMinutes()
    selectedSecond.value = now.getSeconds()
  }
}

onMounted(() => {
  initializeTime()
})

watch(() => props.modelValue, () => {
  initializeTime()
})

// 计算属性
const timePickerClasses = computed(() => {
  return [
    'g-time-picker',
    `g-time-picker--${props.size}`,
    {
      'g-time-picker--disabled': props.disabled,
      'g-time-picker--readonly': props.readonly,
      'g-time-picker--open': panelVisible.value
    }
  ]
})

const hasValue = computed(() => {
  return props.modelValue !== undefined && props.modelValue !== null && props.modelValue !== ''
})

const displayValue = computed(() => {
  if (!hasValue.value) return ''
  
  const value = props.modelValue
  if (value instanceof Date) {
    return formatTime(value)
  }
  return value as string
})

// 时间选项
const hours = computed(() => {
  const result: number[] = []
  const max = props.use12Hours ? 12 : 23
  for (let i = props.use12Hours ? 1 : 0; i <= max; i += props.hourStep) {
    if (!props.disabledHours.includes(i)) {
      result.push(i)
    }
  }
  return result
})

const minutes = computed(() => {
  const result: number[] = []
  for (let i = 0; i <= 59; i += props.minuteStep) {
    if (!props.disabledMinutes.includes(i)) {
      result.push(i)
    }
  }
  return result
})

const seconds = computed(() => {
  const result: number[] = []
  for (let i = 0; i <= 59; i += props.secondStep) {
    if (!props.disabledSeconds.includes(i)) {
      result.push(i)
    }
  }
  return result
})

// 格式化时间
const formatTime = (date: Date): string => {
  const h = date.getHours()
  const m = date.getMinutes()
  const s = date.getSeconds()
  
  let format = props.format
  format = format.replace('HH', String(h).padStart(2, '0'))
  format = format.replace('H', String(h))
  format = format.replace('mm', String(m).padStart(2, '0'))
  format = format.replace('m', String(m))
  format = format.replace('ss', String(s).padStart(2, '0'))
  format = format.replace('s', String(s))
  
  return format
}

// 获取时间项样式类
const getTimeItemClasses = (type: string, value: number) => {
  let isSelected = false
  
  switch (type) {
    case 'hour':
      isSelected = selectedHour.value === value
      break
    case 'minute':
      isSelected = selectedMinute.value === value
      break
    case 'second':
      isSelected = selectedSecond.value === value
      break
  }
  
  return [
    'g-time-picker__time-item',
    {
      'g-time-picker__time-item--selected': isSelected
    }
  ]
}

// 计算面板位置
const calculatePanelPosition = () => {
  if (!inputRef.value || !panelRef.value) return
  
  const inputRect = inputRef.value.getBoundingClientRect()
  const panelRect = panelRef.value.getBoundingClientRect()
  const viewportHeight = window.innerHeight
  
  let top = inputRect.bottom + window.scrollY + 4
  let left = inputRect.left + window.scrollX
  
  // 检查是否超出视口底部
  if (inputRect.bottom + panelRect.height > viewportHeight) {
    top = inputRect.top + window.scrollY - panelRect.height - 4
  }
  
  // 检查是否超出视口右侧
  if (left + panelRect.width > window.innerWidth) {
    left = window.innerWidth - panelRect.width - 8
  }
  
  panelStyle.value = {
    position: 'absolute',
    top: `${top}px`,
    left: `${left}px`,
    zIndex: '1000'
  }
}

// 事件处理
const togglePicker = () => {
  if (props.disabled || props.readonly) return
  
  panelVisible.value = !panelVisible.value
  
  if (panelVisible.value) {
    nextTick(() => {
      calculatePanelPosition()
    })
  }
}

const selectHour = (hour: number) => {
  selectedHour.value = hour
}

const selectMinute = (minute: number) => {
  selectedMinute.value = minute
}

const selectSecond = (second: number) => {
  selectedSecond.value = second
}

const handleNow = () => {
  const now = new Date()
  selectedHour.value = now.getHours()
  selectedMinute.value = now.getMinutes()
  selectedSecond.value = now.getSeconds()
  handleConfirm()
}

const handleConfirm = () => {
  const date = new Date()
  date.setHours(selectedHour.value, selectedMinute.value, selectedSecond.value, 0)
  
  const value = props.modelValue instanceof Date ? date : formatTime(date)
  
  emit('update:modelValue', value)
  emit('change', value)
  panelVisible.value = false
}

const handleClear = () => {
  emit('update:modelValue', undefined)
  emit('change', undefined)
}

const handleBlur = () => {
  emit('blur')
  // 延迟关闭面板，允许点击面板中的元素
  setTimeout(() => {
    if (!panelRef.value?.contains(document.activeElement)) {
      panelVisible.value = false
    }
  }, 100)
}

const handleKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    panelVisible.value = false
  } else if (event.key === 'Enter') {
    if (panelVisible.value) {
      handleConfirm()
    } else {
      togglePicker()
    }
  }
}

// 点击外部关闭面板
const handleClickOutside = (event: Event) => {
  if (
    panelVisible.value &&
    !inputRef.value?.contains(event.target as Node) &&
    !panelRef.value?.contains(event.target as Node)
  ) {
    panelVisible.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleClickOutside)
})

onUnmounted(() => {
  document.removeEventListener('click', handleClickOutside)
})
</script>

<style scoped>
.g-time-picker {
  @apply relative inline-block w-full;
}

.g-time-picker__input-wrapper {
  @apply relative cursor-pointer;
}

.g-time-picker__input {
  @apply w-full px-3 py-2 border border-gray-300 rounded-md;
  @apply focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent;
  @apply transition-colors cursor-pointer;
}

.g-time-picker--small .g-time-picker__input {
  @apply px-2 py-1 text-sm;
}

.g-time-picker--large .g-time-picker__input {
  @apply px-4 py-3 text-lg;
}

.g-time-picker--disabled .g-time-picker__input {
  @apply bg-gray-100 text-gray-500 cursor-not-allowed;
}

.g-time-picker--readonly .g-time-picker__input {
  @apply bg-gray-50 cursor-default;
}

.g-time-picker__icons {
  @apply absolute right-2 top-1/2 transform -translate-y-1/2 flex items-center gap-1;
}

.g-time-picker__clear {
  @apply text-gray-400 hover:text-gray-600 cursor-pointer;
}

.g-time-picker__icon,
.g-time-picker__clock {
  @apply text-gray-400;
}

/* 面板 */
.g-time-picker__panel {
  @apply bg-white rounded-lg shadow-lg border border-gray-200 py-2;
  min-width: 240px;
}

.g-time-picker__columns {
  @apply flex;
}

.g-time-picker__column {
  @apply flex-1 border-r border-gray-200 last:border-r-0;
}

.g-time-picker__column-header {
  @apply text-center py-2 text-sm font-medium text-gray-600 border-b border-gray-200;
}

.g-time-picker__column-content {
  @apply max-h-48 overflow-y-auto;
}

.g-time-picker__time-item {
  @apply px-3 py-1 text-center cursor-pointer hover:bg-gray-100 transition-colors;
}

.g-time-picker__time-item--selected {
  @apply bg-blue-600 text-white;
  @apply hover:bg-blue-700;
}

/* 底部操作 */
.g-time-picker__footer {
  @apply flex justify-end gap-2 px-3 py-2 border-t border-gray-200 mt-2;
}

.g-time-picker__btn {
  @apply px-3 py-1 rounded text-sm transition-colors;
  @apply focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-1;
}

.g-time-picker__btn--text {
  @apply text-gray-600 hover:text-gray-800 hover:bg-gray-100;
}

.g-time-picker__btn--primary {
  @apply bg-blue-600 text-white hover:bg-blue-700;
}

/* 动画 */
.g-time-picker-panel-enter-active {
  @apply transition-all duration-200;
}

.g-time-picker-panel-leave-active {
  @apply transition-all duration-150;
}

.g-time-picker-panel-enter-from {
  @apply opacity-0 scale-95 -translate-y-2;
}

.g-time-picker-panel-leave-to {
  @apply opacity-0 scale-95 -translate-y-2;
}

/* 暗色模式 */
@media (prefers-color-scheme: dark) {
  .g-time-picker__input {
    @apply bg-gray-800 border-gray-600 text-gray-200;
  }
  
  .g-time-picker--disabled .g-time-picker__input {
    @apply bg-gray-900 text-gray-500;
  }
  
  .g-time-picker--readonly .g-time-picker__input {
    @apply bg-gray-700;
  }
  
  .g-time-picker__clear,
  .g-time-picker__icon {
    @apply text-gray-400 hover:text-gray-300;
  }
  
  .g-time-picker__panel {
    @apply bg-gray-800 border-gray-600;
  }
  
  .g-time-picker__column {
    @apply border-gray-600;
  }
  
  .g-time-picker__column-header {
    @apply text-gray-300 border-gray-600;
  }
  
  .g-time-picker__time-item {
    @apply text-gray-300 hover:bg-gray-700;
  }
  
  .g-time-picker__time-item--selected {
    @apply bg-blue-600 text-white;
  }
  
  .g-time-picker__footer {
    @apply border-gray-600;
  }
  
  .g-time-picker__btn--text {
    @apply text-gray-300 hover:text-gray-100 hover:bg-gray-700;
  }
}
</style>
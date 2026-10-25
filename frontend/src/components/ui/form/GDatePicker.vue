<template>
  <div class="g-date-picker">
    <GInput
      ref="inputRef"
      :modelValue="displayValue"
      :placeholder="placeholder"
      :disabled="disabled"
      :readonly="readonly"
      @click="togglePicker"
      @focus="showPicker"
    >
      <template #suffix>
        <RiCalendarLine size="14" />
      </template>
    </GInput>

    <Teleport to="body">
      <Transition name="datepicker">
        <div
          v-if="visible"
          class="g-date-picker__overlay"
          @click="hidePicker"
        >
          <div class="g-date-picker__panel" @click.stop>
            <!-- Header -->
            <div class="g-date-picker__header">
              <button class="g-date-picker__nav-btn" title="上一年" aria-label="上一年" @click="prevYear">
                <RiArrowLeftDoubleLine size="14" />
              </button>
              <button class="g-date-picker__nav-btn" title="上一月" aria-label="上一月" @click="prevMonth">
                <RiArrowLeftLine size="14" />
              </button>
              
              <div class="g-date-picker__current">
                <select v-model="currentYear" class="g-date-picker__year-select">
                  <option v-for="year in yearRange" :key="year" :value="year">
                    {{ year }}
                  </option>
                </select>
                <select v-model="currentMonth" class="g-date-picker__month-select">
                  <option v-for="(month, index) in monthNames" :key="index" :value="index">
                    {{ month }}
                  </option>
                </select>
              </div>
              
              <button class="g-date-picker__nav-btn" title="下一月" aria-label="下一月" @click="nextMonth">
                <RiArrowRightLine size="14" />
              </button>
              <button class="g-date-picker__nav-btn" title="下一年" aria-label="下一年" @click="nextYear">
                <RiArrowRightDoubleLine size="14" />
              </button>
            </div>

            <!-- Week days -->
            <div class="g-date-picker__weekdays">
              <div
                v-for="day in weekDays"
                :key="day"
                class="g-date-picker__weekday"
              >
                {{ day }}
              </div>
            </div>

            <!-- Calendar grid -->
            <div class="g-date-picker__calendar">
              <button
                v-for="day in calendarDays"
                :key="`${day.year}-${day.month}-${day.date}`"
                :class="getDayClasses(day)"
                @click="selectDate(day)"
              >
                {{ day.date }}
              </button>
            </div>

            <!-- Time picker (if showTime) -->
            <div v-if="showTime" class="g-date-picker__time">
              <div class="g-date-picker__time-inputs">
                <GNumberInput
                  v-model="selectedHour"
                  :min="0"
                  :max="23"
                  :controls="true"
                  size="small"
                  placeholder="时"
                />
                <span class="g-date-picker__time-separator">:</span>
                <GNumberInput
                  v-model="selectedMinute"
                  :min="0"
                  :max="59"
                  :controls="true"
                  size="small"
                  placeholder="分"
                />
                <span v-if="showSeconds" class="g-date-picker__time-separator">:</span>
                <GNumberInput
                  v-if="showSeconds"
                  v-model="selectedSecond"
                  :min="0"
                  :max="59"
                  :controls="true"
                  size="small"
                  placeholder="秒"
                />
              </div>
            </div>

            <!-- Footer -->
            <div class="g-date-picker__footer">
              <GButton variant="secondary" size="sm" @click="hidePicker">
                取消
              </GButton>
              <GButton size="sm" @click="today">
                今天
              </GButton>
              <GButton size="sm" @click="confirmDate">
                确定
              </GButton>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { RiArrowLeftDoubleLine, RiArrowLeftLine, RiArrowRightDoubleLine, RiArrowRightLine, RiCalendarLine } from '@remixicon/vue'
import GInput from '../basic/GInput.vue'
import GButton from '../basic/GButton.vue'
import GNumberInput from '../basic/GNumberInput.vue'

interface CalendarDay {
  year: number
  month: number
  date: number
  isCurrentMonth: boolean
  isToday: boolean
  isSelected: boolean
  disabled?: boolean
}

interface Props {
  modelValue?: Date | string | null
  format?: string
  placeholder?: string
  disabled?: boolean
  readonly?: boolean
  showTime?: boolean
  showSeconds?: boolean
  disabledDate?: (date: Date) => boolean
}

const props = withDefaults(defineProps<Props>(), {
  format: 'YYYY-MM-DD',
  placeholder: '请选择日期',
  disabled: false,
  readonly: false,
  showTime: false,
  showSeconds: false
})

const emit = defineEmits<{
  'update:modelValue': [value: Date | string | null]
  change: [value: Date | string | null]
}>()

const inputRef = ref()
const visible = ref(false)

// Current view state
const currentYear = ref(new Date().getFullYear())
const currentMonth = ref(new Date().getMonth())

// Selected date state
const selectedDate = ref<Date | null>(null)
const selectedHour = ref(0)
const selectedMinute = ref(0)
const selectedSecond = ref(0)

const monthNames = [
  '1月', '2月', '3月', '4月', '5月', '6月',
  '7月', '8月', '9月', '10月', '11月', '12月'
]

const weekDays = ['日', '一', '二', '三', '四', '五', '六']

const yearRange = computed(() => {
  const start = currentYear.value - 10
  const end = currentYear.value + 10
  return Array.from({ length: end - start + 1 }, (_, i) => start + i)
})

const displayValue = computed(() => {
  if (!selectedDate.value) return ''
  
  let format = props.format
  const date = selectedDate.value
  
  format = format.replace('YYYY', date.getFullYear().toString())
  format = format.replace('MM', (date.getMonth() + 1).toString().padStart(2, '0'))
  format = format.replace('DD', date.getDate().toString().padStart(2, '0'))
  
  if (props.showTime) {
    format = format.replace('HH', selectedHour.value.toString().padStart(2, '0'))
    format = format.replace('mm', selectedMinute.value.toString().padStart(2, '0'))
    
    if (props.showSeconds) {
      format = format.replace('ss', selectedSecond.value.toString().padStart(2, '0'))
    }
  }
  
  return format
})

const calendarDays = computed(() => {
  const firstDay = new Date(currentYear.value, currentMonth.value, 1)
  const lastDay = new Date(currentYear.value, currentMonth.value + 1, 0)
  const firstDayWeek = firstDay.getDay()
  const days: CalendarDay[] = []
  
  // Previous month days
  const prevMonth = new Date(currentYear.value, currentMonth.value, 0)
  for (let i = firstDayWeek - 1; i >= 0; i--) {
    const date = prevMonth.getDate() - i
    days.push({
      year: prevMonth.getFullYear(),
      month: prevMonth.getMonth(),
      date,
      isCurrentMonth: false,
      isToday: isToday(new Date(prevMonth.getFullYear(), prevMonth.getMonth(), date)),
      isSelected: isSelected(new Date(prevMonth.getFullYear(), prevMonth.getMonth(), date))
    })
  }
  
  // Current month days
  for (let date = 1; date <= lastDay.getDate(); date++) {
    const day = new Date(currentYear.value, currentMonth.value, date)
    days.push({
      year: currentYear.value,
      month: currentMonth.value,
      date,
      isCurrentMonth: true,
      isToday: isToday(day),
      isSelected: isSelected(day),
      disabled: props.disabledDate?.(day)
    })
  }
  
  // Next month days
  const remainingDays = 42 - days.length
  for (let date = 1; date <= remainingDays; date++) {
    const nextMonth = new Date(currentYear.value, currentMonth.value + 1, date)
    days.push({
      year: nextMonth.getFullYear(),
      month: nextMonth.getMonth(),
      date,
      isCurrentMonth: false,
      isToday: isToday(nextMonth),
      isSelected: isSelected(nextMonth)
    })
  }
  
  return days
})

const isToday = (date: Date) => {
  const today = new Date()
  return (
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate()
  )
}

const isSelected = (date: Date) => {
  if (!selectedDate.value) return false
  return (
    date.getFullYear() === selectedDate.value.getFullYear() &&
    date.getMonth() === selectedDate.value.getMonth() &&
    date.getDate() === selectedDate.value.getDate()
  )
}

const getDayClasses = (day: CalendarDay) => {
  const classes = ['g-date-picker__day']
  
  if (!day.isCurrentMonth) {
    classes.push('g-date-picker__day--other-month')
  }
  
  if (day.isToday) {
    classes.push('g-date-picker__day--today')
  }
  
  if (day.isSelected) {
    classes.push('g-date-picker__day--selected')
  }
  
  if (day.disabled) {
    classes.push('g-date-picker__day--disabled')
  }
  
  return classes.join(' ')
}

const showPicker = () => {
  if (!props.disabled && !props.readonly) {
    visible.value = true
  }
}

const hidePicker = () => {
  visible.value = false
}

const togglePicker = () => {
  if (visible.value) {
    hidePicker()
  } else {
    showPicker()
  }
}

const prevYear = () => {
  currentYear.value--
}

const nextYear = () => {
  currentYear.value++
}

const prevMonth = () => {
  if (currentMonth.value === 0) {
    currentMonth.value = 11
    currentYear.value--
  } else {
    currentMonth.value--
  }
}

const nextMonth = () => {
  if (currentMonth.value === 11) {
    currentMonth.value = 0
    currentYear.value++
  } else {
    currentMonth.value++
  }
}

const selectDate = (day: CalendarDay) => {
  if (day.disabled) return
  
  selectedDate.value = new Date(day.year, day.month, day.date)
  
  if (!props.showTime) {
    confirmDate()
  }
}

const today = () => {
  const now = new Date()
  selectedDate.value = now
  currentYear.value = now.getFullYear()
  currentMonth.value = now.getMonth()
  
  if (props.showTime) {
    selectedHour.value = now.getHours()
    selectedMinute.value = now.getMinutes()
    selectedSecond.value = now.getSeconds()
  }
}

const confirmDate = () => {
  if (selectedDate.value) {
    const date = new Date(selectedDate.value)
    
    if (props.showTime) {
      date.setHours(selectedHour.value)
      date.setMinutes(selectedMinute.value)
      if (props.showSeconds) {
        date.setSeconds(selectedSecond.value)
      }
    }
    
    emit('update:modelValue', date)
    emit('change', date)
  }
  
  hidePicker()
}

// Initialize from modelValue
const initFromValue = () => {
  if (props.modelValue) {
    const date = typeof props.modelValue === 'string' 
      ? new Date(props.modelValue) 
      : props.modelValue
    
    selectedDate.value = date
    currentYear.value = date.getFullYear()
    currentMonth.value = date.getMonth()
    
    if (props.showTime) {
      selectedHour.value = date.getHours()
      selectedMinute.value = date.getMinutes()
      selectedSecond.value = date.getSeconds()
    }
  }
}

watch(() => props.modelValue, initFromValue, { immediate: true })
</script>

<style scoped>
.g-date-picker__overlay {
  @apply fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50;
}

.g-date-picker__panel {
  @apply bg-white rounded-lg shadow-xl p-4 w-80;
}

.g-date-picker__header {
  @apply flex items-center justify-between mb-4;
}

.g-date-picker__nav-btn {
  @apply p-1 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded transition-colors;
}

.g-date-picker__current {
  @apply flex gap-2;
}

.g-date-picker__year-select,
.g-date-picker__month-select {
  @apply border border-gray-300 rounded px-2 py-1 text-sm;
}

.g-date-picker__weekdays {
  @apply grid grid-cols-7 gap-1 mb-2;
}

.g-date-picker__weekday {
  @apply text-center text-sm font-medium text-gray-500 py-2;
}

.g-date-picker__calendar {
  @apply grid grid-cols-7 gap-1 mb-4;
}

.g-date-picker__day {
  @apply w-8 h-8 flex items-center justify-center text-sm rounded hover:bg-gray-100 transition-colors;
}

.g-date-picker__day--other-month {
  @apply text-gray-400;
}

.g-date-picker__day--today {
  @apply bg-primary-100 text-primary-600 font-medium;
}

.g-date-picker__day--selected {
  @apply bg-primary-500 text-white;
}

.g-date-picker__day--disabled {
  @apply text-gray-300 cursor-not-allowed hover:bg-transparent;
}

.g-date-picker__time {
  @apply border-t border-gray-200 pt-4 mb-4;
}

.g-date-picker__time-inputs {
  @apply flex items-center justify-center gap-2;
}

.g-date-picker__time-separator {
  @apply text-gray-500 font-medium;
}

.g-date-picker__footer {
  @apply flex justify-end gap-2;
}

/* Transition */
.datepicker-enter-active,
.datepicker-leave-active {
  transition: all 0.2s ease;
}

.datepicker-enter-from,
.datepicker-leave-to {
  opacity: 0;
  transform: scale(0.9);
}
</style>
<template>
  <div ref="rootRef" class="g-select-wrapper">
    <label v-if="label" :for="triggerId" class="g-select__label">
      {{ label }}
    </label>
    <div class="g-select__container">
      <button
        :id="triggerId"
        ref="triggerRef"
        type="button"
        :class="[
          'g-select',
          {
            'g-select--disabled': disabled,
            'g-select--error': error,
            'g-select--small': size === 'small',
            'g-select--large': size === 'large',
            'g-select--open': open
          }
        ]"
        :disabled="disabled"
        role="combobox"
        aria-haspopup="listbox"
        :aria-expanded="open"
        :aria-controls="panelId"
        :aria-activedescendant="activeOptionId"
        @click="toggle"
        @keydown="handleKeydown"
        @focus="handleFocus"
        @blur="handleBlur"
      >
        <span class="g-select__value-wrap">
          <span class="g-select__value" :class="{ 'g-select__value--placeholder': !selectedOption }">
            {{ displayLabel }}
          </span>
          <span class="g-select__sizer" aria-hidden="true">{{ sizerLabel }}</span>
        </span>
      </button>
      <DdArrowDown size="14" class="g-select__arrow" />
    </div>
    <Teleport to="body">
      <div
        v-if="open"
        :id="panelId"
        ref="panelRef"
        class="g-select__panel"
        role="listbox"
        :style="panelStyle"
      >
        <div
          v-for="(option, index) in options"
          :id="optionId(index)"
          :key="`${index}-${String(option.value)}`"
          class="g-select__option"
          :class="{
            'g-select__option--selected': isSelected(option),
            'g-select__option--active': index === activeIndex,
            'g-select__option--disabled': option.disabled
          }"
          role="option"
          :aria-selected="isSelected(option)"
          :aria-disabled="option.disabled ? 'true' : undefined"
          @mousedown.prevent
          @click="selectOption(option)"
          @mouseenter="hoverOption(index)"
        >
          {{ option.label }}
        </div>
      </div>
    </Teleport>
    <span v-if="error" class="g-select__error-message">
      {{ error }}
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { DdArrowDown } from '@/components/ui/icon/ddCompatIcons'
import { useSelectKeyboard } from './composables/useSelectKeyboard'
import { useSelectPopup } from './composables/useSelectPopup'

interface SelectOption {
  label: string
  value: string | number
  disabled?: boolean
}

interface Props {
  modelValue?: string | number
  label?: string
  placeholder?: string
  options: SelectOption[]
  disabled?: boolean
  error?: string
  size?: 'small' | 'medium' | 'large'
}

const props = withDefaults(defineProps<Props>(), {
  disabled: false,
  size: 'medium'
})

const emit = defineEmits<{
  'update:modelValue': [value: string | number]
  focus: [event: FocusEvent]
  blur: [event: FocusEvent]
  change: [value: string | number]
}>()

const rootRef = ref<HTMLElement>()
const triggerRef = ref<HTMLButtonElement>()
const panelRef = ref<HTMLElement>()
const triggerId = `g-select-${Math.random().toString(36).slice(2, 11)}`
const panelId = `${triggerId}-panel`
const open = ref(false)
const activeIndex = ref(-1)

const { panelStyle, updatePosition, resetMetrics, attach, detach } = useSelectPopup(
  rootRef, triggerRef, panelRef, open, closePanel
)

const { handleKeydown } = useSelectKeyboard({
  options: () => props.options,
  isOpen: open,
  activeIndex,
  openPanel,
  closePanel,
  selectActive,
  scrollActiveIntoView
})

const selectedOption = computed(() => {
  if (props.modelValue === undefined || props.modelValue === null) return undefined
  return props.options.find(option => String(option.value) === String(props.modelValue))
})

const displayLabel = computed(() => selectedOption.value?.label ?? props.placeholder ?? '')

const sizerLabel = computed(() => {
  let longest = props.placeholder ?? ''
  for (const option of props.options) {
    if (option.label.length > longest.length) longest = option.label
  }
  return longest || ' '
})

const activeOptionId = computed(() => {
  if (!open.value || activeIndex.value < 0) return undefined
  return optionId(activeIndex.value)
})

function optionId(index: number): string {
  return `${triggerId}-opt-${index}`
}

function isSelected(option: SelectOption): boolean {
  return props.modelValue !== undefined && props.modelValue !== null &&
    String(option.value) === String(props.modelValue)
}

function hasEnabledOption(): boolean {
  return props.options.some(option => !option.disabled)
}

function initialActiveIndex(): number {
  const selectedIndex = props.options.findIndex(option => isSelected(option))
  if (selectedIndex >= 0 && !props.options[selectedIndex].disabled) return selectedIndex
  return props.options.findIndex(option => !option.disabled)
}

function scrollActiveIntoView(): void {
  const el = panelRef.value?.children[activeIndex.value] as HTMLElement | undefined
  el?.scrollIntoView?.({ block: 'nearest' })
}

function openPanel(): void {
  if (props.disabled || !hasEnabledOption()) return
  resetMetrics()
  activeIndex.value = initialActiveIndex()
  open.value = true
  attach()
  nextTick(() => {
    updatePosition()
    scrollActiveIntoView()
  })
}

function closePanel(): void {
  if (!open.value) return
  open.value = false
  activeIndex.value = -1
  panelStyle.value = {}
  detach()
}

function toggle(): void {
  if (open.value) closePanel()
  else openPanel()
}

function selectOption(option: SelectOption): void {
  if (option.disabled) return
  if (!isSelected(option)) {
    const value = String(option.value)
    emit('update:modelValue', value)
    emit('change', value)
  }
  closePanel()
}

function selectActive(): void {
  if (activeIndex.value < 0) return
  const option = props.options[activeIndex.value]
  if (option) selectOption(option)
}

function hoverOption(index: number): void {
  if (!props.options[index]?.disabled) activeIndex.value = index
}

function handleFocus(event: FocusEvent): void {
  emit('focus', event)
}

function handleBlur(event: FocusEvent): void {
  emit('blur', event)
}

function focus(): void {
  triggerRef.value?.focus()
}

watch(() => props.options, () => {
  if (!open.value) return
  if (!hasEnabledOption()) {
    closePanel()
    return
  }
  resetMetrics()
  if (activeIndex.value < 0 || activeIndex.value >= props.options.length || props.options[activeIndex.value]?.disabled) {
    activeIndex.value = initialActiveIndex()
  }
  nextTick(updatePosition)
})

watch(() => props.disabled, value => {
  if (value) closePanel()
})

defineExpose({ focus })
</script>

<style scoped>
.g-select-wrapper {
  @apply flex flex-col gap-1;
}

.g-select__label {
  @apply text-sm font-medium text-gray-700;
}

.g-select__container {
  @apply relative;
}

.g-select {
  @apply flex w-full min-w-0 items-center px-3 py-2 pr-8 border border-gray-300 rounded-lg text-sm text-left bg-white cursor-pointer transition-all duration-200 outline-none;
}

.g-select:focus,
.g-select--open {
  @apply border-primary-500 ring-2 ring-primary-500 ring-opacity-20;
}

.g-select--disabled {
  @apply bg-gray-50 text-gray-400 cursor-not-allowed;
}

.g-select--error {
  @apply border-danger-500;
}

.g-select--error:focus,
.g-select--error.g-select--open {
  @apply border-danger-500 ring-2 ring-danger-500 ring-opacity-20;
}

.g-select--small {
  @apply pl-2 pr-7 py-1.5 text-xs;
}

.g-select--large {
  @apply px-4 py-3 text-base;
}

.g-select__value-wrap {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  flex: 1 1 auto;
  min-width: 0;
}

.g-select__value,
.g-select__sizer {
  grid-area: 1 / 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.g-select__sizer {
  visibility: hidden;
  height: 0;
}

.g-select__value--placeholder {
  @apply text-gray-400;
}

.g-select__arrow {
  @apply absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs pointer-events-none transition-transform;
}

.g-select--small + .g-select__arrow {
  @apply right-2;
}

.g-select:focus + .g-select__arrow,
.g-select--open + .g-select__arrow {
  @apply text-primary-500;
}

.g-select--disabled + .g-select__arrow {
  @apply text-gray-300;
}

.g-select__error-message {
  @apply text-xs text-danger-500;
}

.g-select__panel {
  @apply fixed z-[3000] overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg;
}

.g-select__option {
  @apply cursor-pointer px-3 py-1.5 text-sm text-gray-700 whitespace-nowrap overflow-hidden text-ellipsis;
}

.g-select__option--active {
  @apply bg-blue-50;
}

.g-select__option--selected {
  @apply font-semibold text-primary-600;
}

.g-select__option--disabled {
  @apply cursor-not-allowed opacity-50;
}
</style>

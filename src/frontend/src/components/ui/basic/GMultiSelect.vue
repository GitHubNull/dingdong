<template>
  <div ref="rootRef" class="g-multi-select">
    <label v-if="label" class="g-multi-select__label">{{ label }}</label>
    <button
      ref="triggerRef"
      type="button"
      class="g-multi-select__trigger"
      :class="{
        'g-multi-select__trigger--small': size === 'small',
        'g-multi-select__trigger--open': open,
        'g-multi-select__trigger--disabled': disabled,
        'g-multi-select__trigger--error': error
      }"
      :disabled="disabled"
      :aria-expanded="open"
      aria-haspopup="listbox"
      @click="toggle"
    >
      <span class="g-multi-select__summary" :class="{ 'g-multi-select__summary--placeholder': !selectedLabels.length }">
        {{ summary }}
      </span>
      <DdArrowDown size="14" class="g-multi-select__arrow" />
    </button>
    <Teleport to="body">
      <div
        v-if="open"
        ref="panelRef"
        class="g-multi-select__panel"
        :style="panelStyle"
        role="listbox"
        aria-multiselectable="true"
      >
        <label
          v-for="option in options"
          :key="option.value"
          class="g-multi-select__option"
          :class="{ 'g-multi-select__option--disabled': option.disabled }"
        >
          <input
            type="checkbox"
            class="g-multi-select__checkbox"
            :checked="isSelected(option.value)"
            :disabled="option.disabled"
            @change="toggleValue(option.value)"
          />
          <span>{{ option.label }}</span>
        </label>
      </div>
    </Teleport>
    <span v-if="error" class="g-multi-select__error">{{ error }}</span>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { DdArrowDown } from '@/components/ui/icon/ddCompatIcons'

interface MultiSelectOption {
  label: string
  value: string
  disabled?: boolean
}

const props = withDefaults(defineProps<{
  modelValue?: string[]
  options: MultiSelectOption[]
  label?: string
  placeholder?: string
  size?: 'small' | 'medium'
  disabled?: boolean
  error?: string
}>(), {
  modelValue: () => [],
  size: 'medium',
  disabled: false
})

const emit = defineEmits<{
  'update:modelValue': [value: string[]]
  change: [value: string[]]
}>()

const rootRef = ref<HTMLElement | null>(null)
const triggerRef = ref<HTMLButtonElement | null>(null)
const panelRef = ref<HTMLElement | null>(null)
const open = ref(false)
const panelStyle = ref<Record<string, string>>({})

const selectedLabels = computed(() => {
  const selected = new Set(props.modelValue)
  return props.options.filter(option => selected.has(option.value)).map(option => option.label)
})
const summary = computed(() => selectedLabels.value.length
  ? selectedLabels.value.join(', ')
  : (props.placeholder || ''))

function isSelected(value: string): boolean {
  return props.modelValue.includes(value)
}

function toggleValue(value: string): void {
  const next = new Set(props.modelValue)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  const ordered = props.options.filter(option => next.has(option.value)).map(option => option.value)
  for (const item of next) {
    if (!ordered.includes(item)) ordered.push(item)
  }
  emit('update:modelValue', ordered)
  emit('change', ordered)
}

function updatePosition(): void {
  const rect = triggerRef.value?.getBoundingClientRect()
  if (!rect) return
  const gap = 4
  const width = Math.max(rect.width, 168)
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8))
  const estimatedHeight = Math.min(props.options.length * 28 + 8, 260)
  const openUp = rect.bottom + gap + estimatedHeight > window.innerHeight && rect.top - gap > estimatedHeight
  panelStyle.value = openUp
    ? {
        left: `${left}px`,
        bottom: `${window.innerHeight - rect.top + gap}px`,
        width: `${width}px`,
        maxHeight: `${Math.min(260, Math.max(80, rect.top - gap - 8))}px`
      }
    : {
        left: `${left}px`,
        top: `${rect.bottom + gap}px`,
        width: `${width}px`,
        maxHeight: `${Math.min(260, Math.max(80, window.innerHeight - rect.bottom - gap - 8))}px`
      }
}

function close(): void {
  if (!open.value) return
  open.value = false
  detachListeners()
}

function onPointerDown(event: PointerEvent): void {
  const target = event.target as Node | null
  if (!target) return
  if (rootRef.value?.contains(target) || panelRef.value?.contains(target)) return
  close()
}
function onKeyDown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    close()
    return
  }
  if (event.key === 'Tab') close()
}
function onViewportChange(): void {
  if (open.value) updatePosition()
}
function attachListeners(): void {
  document.addEventListener('pointerdown', onPointerDown, true)
  document.addEventListener('keydown', onKeyDown, true)
  window.addEventListener('resize', onViewportChange)
  window.addEventListener('scroll', onViewportChange, true)
}
function detachListeners(): void {
  document.removeEventListener('pointerdown', onPointerDown, true)
  document.removeEventListener('keydown', onKeyDown, true)
  window.removeEventListener('resize', onViewportChange)
  window.removeEventListener('scroll', onViewportChange, true)
}
async function toggle(): Promise<void> {
  if (props.disabled) return
  if (open.value) {
    close()
    return
  }
  open.value = true
  await nextTick()
  updatePosition()
  attachListeners()
}

onBeforeUnmount(() => {
  detachListeners()
})

defineExpose({ close })
</script>

<style scoped>
.g-multi-select { @apply flex flex-col gap-1; }
.g-multi-select__label { @apply text-sm font-medium text-gray-700; }
.g-multi-select__trigger { @apply flex w-full items-center justify-between gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-left text-sm outline-none transition-all duration-200; }
.g-multi-select__trigger:focus, .g-multi-select__trigger--open { @apply border-primary-500 ring-2 ring-primary-500 ring-opacity-20; }
.g-multi-select__trigger--small { @apply px-2 py-1.5 text-xs; }
.g-multi-select__trigger--disabled { @apply cursor-not-allowed bg-gray-50 text-gray-400; }
.g-multi-select__trigger--error { @apply border-danger-500; }
.g-multi-select__summary { @apply min-w-0 flex-1 truncate; }
.g-multi-select__summary--placeholder { @apply text-gray-400; }
.g-multi-select__arrow { @apply shrink-0 text-gray-400; transition: transform 0.2s; }
.g-multi-select__trigger--open .g-multi-select__arrow { @apply rotate-180 text-primary-500; }
.g-multi-select__panel { @apply fixed z-[3000] overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg; }
.g-multi-select__option { @apply flex cursor-pointer items-center gap-2 px-2.5 py-1.5 text-xs text-gray-700 hover:bg-blue-50; }
.g-multi-select__option--disabled { @apply cursor-not-allowed opacity-50; }
.g-multi-select__checkbox { @apply h-3.5 w-3.5 accent-primary-500; }
.g-multi-select__error { @apply text-xs text-danger-500; }
</style>

<template>
  <div class="g-dropdown" ref="dropdownRef">
    <div
      class="g-dropdown__trigger"
      @click="handleTriggerClick"
      @mouseenter="trigger === 'hover' && openDropdown()"
      @mouseleave="trigger === 'hover' && startCloseTimer()"
    >
      <slot name="trigger">
        <GButton>
          Dropdown
          <DdArrowDown size="14" />
        </GButton>
      </slot>
    </div>

    <Transition name="dropdown">
      <div
        v-if="visible"
        :class="dropdownClasses"
        @mouseenter="trigger === 'hover' && clearCloseTimer()"
        @mouseleave="trigger === 'hover' && startCloseTimer()"
      >
        <slot></slot>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { DdArrowDown } from '@/components/ui/icon/ddCompatIcons'
import GButton from '../basic/GButton.vue'

interface Props {
  trigger?: 'click' | 'hover'
  placement?: 'bottom' | 'bottom-start' | 'bottom-end' | 'top' | 'top-start' | 'top-end'
  disabled?: boolean
  arrow?: boolean
  offset?: number
}

const props = withDefaults(defineProps<Props>(), {
  trigger: 'click',
  placement: 'bottom-start',
  disabled: false,
  arrow: true,
  offset: 4
})

const emit = defineEmits<{
  'visible-change': [visible: boolean]
}>()

const dropdownRef = ref<HTMLElement>()
const visible = ref(false)
let closeTimer: number | null = null

const dropdownClasses = computed(() => {
  const baseClasses = [
    'g-dropdown__menu',
    'absolute z-[2500] bg-white border border-gray-200 rounded-lg shadow-lg py-1 min-w-[160px]'
  ]

  // Placement classes
  const placementClasses = {
    'bottom': 'top-full left-1/2 -translate-x-1/2',
    'bottom-start': 'top-full left-0',
    'bottom-end': 'top-full right-0',
    'top': 'bottom-full left-1/2 -translate-x-1/2',
    'top-start': 'bottom-full left-0',
    'top-end': 'bottom-full right-0'
  }

  // Add offset
  const offsetClass = props.placement.includes('top') 
    ? `mb-${props.offset}` 
    : `mt-${props.offset}`

  return [
    ...baseClasses,
    placementClasses[props.placement],
    offsetClass
  ].join(' ')
})

const openDropdown = () => {
  if (!props.disabled) {
    visible.value = true
    emit('visible-change', true)
  }
}

const closeDropdown = () => {
  visible.value = false
  emit('visible-change', false)
}

const handleTriggerClick = () => {
  if (props.trigger === 'click') {
    if (visible.value) {
      closeDropdown()
    } else {
      openDropdown()
    }
  }
}

const startCloseTimer = () => {
  if (closeTimer) clearTimeout(closeTimer)
  closeTimer = window.setTimeout(() => {
    closeDropdown()
  }, 150)
}

const clearCloseTimer = () => {
  if (closeTimer) {
    clearTimeout(closeTimer)
    closeTimer = null
  }
}

// Click outside to close
const handleClickOutside = (event: Event) => {
  if (dropdownRef.value && !dropdownRef.value.contains(event.target as Node)) {
    closeDropdown()
  }
}

onMounted(() => {
  document.addEventListener('click', handleClickOutside)
})

onUnmounted(() => {
  document.removeEventListener('click', handleClickOutside)
  if (closeTimer) clearTimeout(closeTimer)
})
</script>

<style scoped>
.g-dropdown {
  @apply relative inline-block;
}

.g-dropdown__trigger {
  @apply cursor-pointer;
}

.g-dropdown__menu {
  @apply transform transition-all duration-200 ease-out;
}

/* Transition animations */
.dropdown-enter-active,
.dropdown-leave-active {
  transition: all 0.2s ease;
}

.dropdown-enter-from {
  opacity: 0;
  transform: translateY(-10px) scale(0.95);
}

.dropdown-leave-to {
  opacity: 0;
  transform: translateY(-10px) scale(0.95);
}
</style>
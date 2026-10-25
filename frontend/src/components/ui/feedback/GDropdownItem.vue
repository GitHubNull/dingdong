<template>
  <div
    :class="itemClasses"
    @click="handleClick"
  >
    <component :is="resolveFasIcon(icon)" v-if="icon" size="14" class="g-dropdown-item__icon" />
    <span class="g-dropdown-item__content">
      <slot></slot>
    </span>
    <i v-if="shortcut" class="g-dropdown-item__shortcut">{{ shortcut }}</i>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { resolveFasIcon } from '../../../utils/fasIconMap'

interface Props {
  disabled?: boolean
  divided?: boolean
  icon?: string
  shortcut?: string
  danger?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  disabled: false,
  divided: false,
  danger: false
})

const emit = defineEmits<{
  click: [event: MouseEvent]
}>()

const itemClasses = computed(() => {
  const baseClasses = [
    'g-dropdown-item',
    'flex items-center gap-3 px-4 py-2 text-sm cursor-pointer transition-colors'
  ]

  if (props.disabled) {
    baseClasses.push('text-gray-400 cursor-not-allowed')
  } else if (props.danger) {
    baseClasses.push('text-danger-600 hover:bg-danger-50')
  } else {
    baseClasses.push('text-gray-700 hover:bg-gray-100')
  }

  if (props.divided) {
    baseClasses.push('border-t border-gray-100')
  }

  return baseClasses.join(' ')
})

const handleClick = (event: MouseEvent) => {
  if (!props.disabled) {
    emit('click', event)
  }
}
</script>

<style scoped>
.g-dropdown-item__icon {
  @apply text-base flex-shrink-0;
}

.g-dropdown-item__content {
  @apply flex-1;
}

.g-dropdown-item__shortcut {
  @apply text-xs text-gray-400 ml-auto;
}
</style>
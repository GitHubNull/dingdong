<template>
  <div class="g-accordion">
    <div
      v-for="(item, index) in items"
      :key="item.key || index"
      :class="getItemClasses(item, index)"
    >
      <!-- Header -->
      <div
        :class="getHeaderClasses(item, index)"
        @click="toggleItem(index)"
      >
        <div class="g-accordion__header-content">
          <slot 
            :name="`header-${index}`"
            :item="item"
            :index="index"
            :active="isActive(index)"
          >
            <span class="g-accordion__title">{{ item.title }}</span>
            <span v-if="item.extra" class="g-accordion__extra">{{ item.extra }}</span>
          </slot>
        </div>
        
        <i 
          :class="getArrowClasses(index)"
          class="g-accordion__arrow"
        ></i>
      </div>
      
      <!-- Content -->
      <Transition name="accordion-content">
        <div 
          v-if="isActive(index)"
          class="g-accordion__content"
        >
          <div class="g-accordion__body">
            <slot 
              :name="`content-${index}`"
              :item="item"
              :index="index"
            >
              <div v-html="item.content"></div>
            </slot>
          </div>
        </div>
      </Transition>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'

export interface AccordionItem {
  key?: string | number
  title: string
  content?: string
  extra?: string
  disabled?: boolean
}

interface Props {
  items: AccordionItem[]
  modelValue?: (string | number)[]
  accordion?: boolean  // 手风琴模式，同时只能展开一个
  bordered?: boolean
  size?: 'small' | 'medium' | 'large'
  expandIcon?: string
  collapseIcon?: string
}

const props = withDefaults(defineProps<Props>(), {
  accordion: false,
  bordered: true,
  size: 'medium',
  expandIcon: 'fas fa-chevron-right',
  collapseIcon: 'fas fa-chevron-down'
})

const emit = defineEmits<{
  'update:modelValue': [value: (string | number)[]]
  change: [activeKeys: (string | number)[]]
}>()

const activeKeys = ref<(string | number)[]>([])

const normalizedActiveKeys = computed(() => {
  return props.modelValue !== undefined ? props.modelValue : activeKeys.value
})

const isActive = (index: number): boolean => {
  const key = props.items[index]?.key ?? index
  return normalizedActiveKeys.value.includes(key)
}

const getItemClasses = (item: AccordionItem, index: number): string => {
  const classes = ['g-accordion__item']
  
  if (props.bordered) {
    classes.push('g-accordion__item--bordered')
  }
  
  if (item.disabled) {
    classes.push('g-accordion__item--disabled')
  }
  
  if (isActive(index)) {
    classes.push('g-accordion__item--active')
  }
  
  return classes.join(' ')
}

const getHeaderClasses = (item: AccordionItem, index: number): string => {
  const classes = ['g-accordion__header']
  
  classes.push(`g-accordion__header--${props.size}`)
  
  if (item.disabled) {
    classes.push('g-accordion__header--disabled')
  } else {
    classes.push('g-accordion__header--clickable')
  }
  
  if (isActive(index)) {
    classes.push('g-accordion__header--active')
  }
  
  return classes.join(' ')
}

const getArrowClasses = (index: number): string => {
  const baseIcon = isActive(index) ? props.collapseIcon : props.expandIcon
  return `${baseIcon} transition-transform duration-200`
}

const toggleItem = (index: number) => {
  const item = props.items[index]
  if (item?.disabled) return
  
  const key = item?.key ?? index
  let newActiveKeys: (string | number)[]
  
  if (props.accordion) {
    // 手风琴模式：同时只能展开一个
    newActiveKeys = isActive(index) ? [] : [key]
  } else {
    // 普通模式：可以展开多个
    if (isActive(index)) {
      newActiveKeys = normalizedActiveKeys.value.filter(k => k !== key)
    } else {
      newActiveKeys = [...normalizedActiveKeys.value, key]
    }
  }
  
  if (props.modelValue === undefined) {
    activeKeys.value = newActiveKeys
  }
  
  emit('update:modelValue', newActiveKeys)
  emit('change', newActiveKeys)
}

// 监听外部的modelValue变化
watch(() => props.modelValue, (newValue) => {
  if (newValue !== undefined) {
    activeKeys.value = [...newValue]
  }
}, { immediate: true })
</script>

<style scoped>
.g-accordion {
  @apply w-full;
}

.g-accordion__item {
  @apply overflow-hidden;
}

.g-accordion__item--bordered {
  @apply border border-gray-200 rounded-lg mb-2;
}

.g-accordion__item--bordered:last-child {
  @apply mb-0;
}

.g-accordion__item--disabled {
  @apply opacity-50;
}

.g-accordion__header {
  @apply flex items-center justify-between w-full text-left bg-gray-50 transition-colors;
}

.g-accordion__header--clickable {
  @apply hover:bg-gray-100 cursor-pointer;
}

.g-accordion__header--disabled {
  @apply cursor-not-allowed;
}

.g-accordion__header--active {
  @apply bg-primary-50 border-b border-gray-200;
}

.g-accordion__header--small {
  @apply px-3 py-2;
}

.g-accordion__header--medium {
  @apply px-4 py-3;
}

.g-accordion__header--large {
  @apply px-6 py-4;
}

.g-accordion__header-content {
  @apply flex-1 flex items-center justify-between;
}

.g-accordion__title {
  @apply font-medium text-gray-900;
}

.g-accordion__extra {
  @apply text-sm text-gray-500;
}

.g-accordion__arrow {
  @apply text-gray-400 ml-2;
}

.g-accordion__content {
  @apply overflow-hidden;
}

.g-accordion__body {
  @apply px-4 py-3 text-gray-700 bg-white;
}

/* Bordered variant body padding */
.g-accordion__item--bordered .g-accordion__body {
  @apply border-t border-gray-200;
}

/* Transition animations */
.accordion-content-enter-active,
.accordion-content-leave-active {
  transition: all 0.3s ease;
  overflow: hidden;
}

.accordion-content-enter-from {
  max-height: 0;
  opacity: 0;
}

.accordion-content-leave-to {
  max-height: 0;
  opacity: 0;
}

.accordion-content-enter-to,
.accordion-content-leave-from {
  max-height: 500px;
  opacity: 1;
}
</style>
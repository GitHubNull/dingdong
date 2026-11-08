<template>
  <nav class="g-breadcrumb" :aria-label="displayAriaLabel">
    <ol class="g-breadcrumb__list">
      <li
        v-for="(item, index) in items"
        :key="item.key || index"
        :class="getItemClasses(item, index)"
      >
        <!-- 可点击链接 -->
        <component
          v-if="item.to && !item.disabled"
          :is="linkComponent"
          :to="item.to"
          :href="item.href"
          :class="getLinkClasses(item, index)"
          @click="handleClick(item, index)"
        >
          <component :is="resolveFasIcon(item.icon)" v-if="item.icon" size="14" class="g-breadcrumb__icon" />
          {{ item.label }}
        </component>
        
        <!-- 不可点击文本 -->
        <span
          v-else
          :class="getLinkClasses(item, index)"
        >
          <component :is="resolveFasIcon(item.icon)" v-if="item.icon" size="14" class="g-breadcrumb__icon" />
          {{ item.label }}
        </span>
        
        <!-- 分隔符 -->
        <span
          v-if="index < items.length - 1"
          class="g-breadcrumb__separator"
        >
          <slot name="separator" :index="index">
            <component :is="resolveFasIcon(separatorIcon)" size="12" />
          </slot>
        </span>
      </li>
    </ol>
  </nav>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'
import { resolveFasIcon } from '../../../utils/fasIconMap'

export interface BreadcrumbItem {
  key?: string | number
  label: string
  to?: string | object  // Vue Router to
  href?: string         // 普通链接
  icon?: string
  disabled?: boolean
}

interface Props {
  items: BreadcrumbItem[]
  separator?: string
  separatorIcon?: string
  maxItems?: number
  linkComponent?: string
  ariaLabel?: string
  size?: 'small' | 'medium' | 'large'
}

const { t } = useI18n()

const props = withDefaults(defineProps<Props>(), {
  separatorIcon: 'fas fa-chevron-right',
  linkComponent: 'router-link',
  ariaLabel: undefined,
  size: 'medium'
})

const displayAriaLabel = computed(() => props.ariaLabel || t('ui.breadcrumb.label'))

const emit = defineEmits<{
  click: [item: BreadcrumbItem, index: number]
}>()

const getItemClasses = (item: BreadcrumbItem, index: number): string => {
  const classes = ['g-breadcrumb__item']
  
  classes.push(`g-breadcrumb__item--${props.size}`)
  
  if (index === props.items.length - 1) {
    classes.push('g-breadcrumb__item--current')
  }
  
  if (item.disabled) {
    classes.push('g-breadcrumb__item--disabled')
  }
  
  return classes.join(' ')
}

const getLinkClasses = (item: BreadcrumbItem, index: number): string => {
  const classes = ['g-breadcrumb__link']
  
  if (item.to || item.href) {
    classes.push('g-breadcrumb__link--clickable')
  }
  
  if (index === props.items.length - 1) {
    classes.push('g-breadcrumb__link--current')
  }
  
  if (item.disabled) {
    classes.push('g-breadcrumb__link--disabled')
  }
  
  return classes.join(' ')
}

const handleClick = (item: BreadcrumbItem, index: number) => {
  if (!item.disabled) {
    emit('click', item, index)
  }
}
</script>

<style scoped>
.g-breadcrumb {
  @apply w-full;
}

.g-breadcrumb__list {
  @apply flex items-center flex-wrap gap-1 list-none p-0 m-0;
}

.g-breadcrumb__item {
  @apply flex items-center;
}

.g-breadcrumb__item--small {
  @apply text-xs;
}

.g-breadcrumb__item--medium {
  @apply text-sm;
}

.g-breadcrumb__item--large {
  @apply text-base;
}

.g-breadcrumb__item--current {
  @apply font-medium;
}

.g-breadcrumb__item--disabled {
  @apply opacity-50;
}

.g-breadcrumb__link {
  @apply flex items-center gap-1 text-gray-600 transition-colors;
}

.g-breadcrumb__link--clickable {
  @apply hover:text-primary-600 cursor-pointer;
}

.g-breadcrumb__link--current {
  @apply text-gray-900 cursor-default;
}

.g-breadcrumb__link--disabled {
  @apply cursor-not-allowed text-gray-400;
}

.g-breadcrumb__icon {
  @apply text-xs;
}

.g-breadcrumb__separator {
  @apply mx-2 text-gray-400 select-none;
}

.g-breadcrumb__separator svg {
  @apply text-xs;
}

/* Remove router-link default styles */
.g-breadcrumb__link[data-v-router-link] {
  @apply no-underline;
}
</style>
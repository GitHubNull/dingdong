<template>
  <div :class="descriptionsClasses">
    <!-- 标题 -->
    <div v-if="title || $slots.title" class="g-descriptions__title">
      <slot name="title">
        <h3 class="g-descriptions__title-text">{{ title }}</h3>
      </slot>
      
      <!-- 操作按钮 -->
      <div v-if="$slots.extra" class="g-descriptions__extra">
        <slot name="extra"></slot>
      </div>
    </div>
    
    <!-- 描述列表 -->
    <div class="g-descriptions__content">
      <div :class="listClasses">
        <template v-for="(item, index) in displayItems" :key="index">
          <!-- 表格布局 -->
          <template v-if="layout === 'table'">
            <div v-if="index % column === 0" class="g-descriptions__row">
              <template v-for="colIndex in column" :key="colIndex">
                <template v-if="displayItems[index + colIndex - 1]">
                  <div class="g-descriptions__label">
                    <slot 
                      name="label" 
                      :item="displayItems[index + colIndex - 1]"
                      :index="index + colIndex - 1"
                    >
                      {{ displayItems[index + colIndex - 1].label }}
                    </slot>
                  </div>
                  <div 
                    class="g-descriptions__value"
                    :class="getValueSpanClass(displayItems[index + colIndex - 1])"
                  >
                    <slot 
                      name="value" 
                      :item="displayItems[index + colIndex - 1]"
                      :index="index + colIndex - 1"
                    >
                      {{ displayItems[index + colIndex - 1].value }}
                    </slot>
                  </div>
                </template>
                <template v-else>
                  <div class="g-descriptions__label"></div>
                  <div class="g-descriptions__value"></div>
                </template>
              </template>
            </div>
          </template>
          
          <!-- 垂直布局 -->
          <template v-else-if="layout === 'vertical'">
            <div class="g-descriptions__item g-descriptions__item--vertical">
              <div class="g-descriptions__label g-descriptions__label--vertical">
                <slot name="label" :item="item" :index="index">
                  {{ item.label }}
                </slot>
              </div>
              <div class="g-descriptions__value g-descriptions__value--vertical">
                <slot name="value" :item="item" :index="index">
                  {{ item.value }}
                </slot>
              </div>
            </div>
          </template>
          
          <!-- 水平布局 -->
          <template v-else>
            <div class="g-descriptions__item g-descriptions__item--horizontal">
              <div class="g-descriptions__label g-descriptions__label--horizontal">
                <slot name="label" :item="item" :index="index">
                  {{ item.label }}
                </slot>
              </div>
              <div class="g-descriptions__value g-descriptions__value--horizontal">
                <slot name="value" :item="item" :index="index">
                  {{ item.value }}
                </slot>
              </div>
            </div>
          </template>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

export interface DescriptionItem {
  label: string
  value: any
  span?: number
  labelStyle?: string
  valueStyle?: string
  [key: string]: any
}

interface DescriptionsProps {
  title?: string
  items?: DescriptionItem[]
  column?: number
  layout?: 'horizontal' | 'vertical' | 'table'
  size?: 'small' | 'medium' | 'large'
  bordered?: boolean
  colon?: boolean
  labelAlign?: 'left' | 'center' | 'right'
  valueAlign?: 'left' | 'center' | 'right'
  labelWidth?: string
}

const props = withDefaults(defineProps<DescriptionsProps>(), {
  items: () => [],
  column: 3,
  layout: 'horizontal',
  size: 'medium',
  bordered: false,
  colon: true,
  labelAlign: 'left',
  valueAlign: 'left'
})

const descriptionsClasses = computed(() => {
  return [
    'g-descriptions',
    `g-descriptions--${props.size}`,
    `g-descriptions--${props.layout}`,
    {
      'g-descriptions--bordered': props.bordered,
      'g-descriptions--colon': props.colon
    }
  ]
})

const listClasses = computed(() => {
  const classes = ['g-descriptions__list']
  
  if (props.layout === 'table') {
    classes.push('g-descriptions__list--table')
  } else if (props.layout === 'vertical') {
    classes.push('g-descriptions__list--vertical')
    // 垂直布局的网格
    if (props.column > 1) {
      classes.push(`g-descriptions__list--col-${props.column}`)
    }
  } else {
    classes.push('g-descriptions__list--horizontal')
  }
  
  return classes
})

const displayItems = computed(() => {
  return props.items || []
})

// 获取值的跨列样式类
const getValueSpanClass = (item: DescriptionItem) => {
  if (item.span && item.span > 1) {
    return `g-descriptions__value--span-${Math.min(item.span, props.column)}`
  }
  return ''
}
</script>

<style scoped>
.g-descriptions {
  @apply bg-white rounded-lg;
}

/* 尺寸变体 */
.g-descriptions--small {
  @apply text-sm;
}

.g-descriptions--large {
  @apply text-base;
}

/* 标题区域 */
.g-descriptions__title {
  @apply flex items-center justify-between mb-4 pb-3 border-b border-gray-200;
}

.g-descriptions__title-text {
  @apply text-lg font-semibold text-gray-900 m-0;
}

.g-descriptions--small .g-descriptions__title-text {
  @apply text-base;
}

.g-descriptions--large .g-descriptions__title-text {
  @apply text-xl;
}

.g-descriptions__extra {
  @apply flex gap-2;
}

/* 内容区域 */
.g-descriptions__content {
  @apply w-full;
}

.g-descriptions__list {
  @apply w-full;
}

/* 表格布局 */
.g-descriptions__list--table {
  @apply border border-gray-200 rounded-lg overflow-hidden;
}

.g-descriptions--bordered .g-descriptions__list--table {
  @apply divide-y divide-gray-200;
}

.g-descriptions__row {
  @apply grid;
  grid-template-columns: repeat(v-bind('props.column * 2'), 1fr);
}

.g-descriptions--bordered .g-descriptions__row > div {
  @apply border-r border-gray-200 last:border-r-0;
}

/* 垂直布局 */
.g-descriptions__list--vertical {
  @apply space-y-4;
}

.g-descriptions__list--col-2 {
  @apply grid grid-cols-2 gap-4;
}

.g-descriptions__list--col-3 {
  @apply grid grid-cols-3 gap-4;
}

.g-descriptions__list--col-4 {
  @apply grid grid-cols-4 gap-4;
}

.g-descriptions__item--vertical {
  @apply space-y-1;
}

/* 水平布局 */
.g-descriptions__list--horizontal {
  @apply space-y-3;
}

.g-descriptions__item--horizontal {
  @apply flex;
}

/* 标签样式 */
.g-descriptions__label {
  @apply font-medium text-gray-700 bg-gray-50 px-4 py-3;
}

.g-descriptions__label--horizontal {
  @apply bg-transparent px-0 py-0 flex-shrink-0;
  width: v-bind('props.labelWidth || "auto"');
}

.g-descriptions__label--vertical {
  @apply bg-transparent px-0 py-0;
}

/* 标签对齐 */
.g-descriptions__label {
  text-align: v-bind('props.labelAlign');
}

/* 冒号 */
.g-descriptions--colon .g-descriptions__label--horizontal::after {
  content: ':';
  @apply ml-1 mr-2;
}

/* 值样式 */
.g-descriptions__value {
  @apply text-gray-900 px-4 py-3;
}

.g-descriptions__value--horizontal {
  @apply px-0 py-0 flex-1;
}

.g-descriptions__value--vertical {
  @apply px-0 py-0;
}

/* 值对齐 */
.g-descriptions__value {
  text-align: v-bind('props.valueAlign');
}

/* 跨列样式 */
.g-descriptions__value--span-2 {
  grid-column: span 3;
}

.g-descriptions__value--span-3 {
  grid-column: span 5;
}

/* 尺寸变体 */
.g-descriptions--small .g-descriptions__label,
.g-descriptions--small .g-descriptions__value {
  @apply px-3 py-2;
}

.g-descriptions--small .g-descriptions__label--horizontal,
.g-descriptions--small .g-descriptions__value--horizontal,
.g-descriptions--small .g-descriptions__label--vertical,
.g-descriptions--small .g-descriptions__value--vertical {
  @apply px-0 py-0;
}

.g-descriptions--large .g-descriptions__label,
.g-descriptions--large .g-descriptions__value {
  @apply px-6 py-4;
}

.g-descriptions--large .g-descriptions__label--horizontal,
.g-descriptions--large .g-descriptions__value--horizontal,
.g-descriptions--large .g-descriptions__label--vertical,
.g-descriptions--large .g-descriptions__value--vertical {
  @apply px-0 py-0;
}

/* 边框样式 */
.g-descriptions--bordered .g-descriptions__list--horizontal {
  @apply border border-gray-200 rounded-lg divide-y divide-gray-200;
}

.g-descriptions--bordered .g-descriptions__item--horizontal {
  @apply divide-x divide-gray-200;
}

.g-descriptions--bordered .g-descriptions__label--horizontal {
  @apply bg-gray-50 px-4 py-3;
}

.g-descriptions--bordered .g-descriptions__value--horizontal {
  @apply px-4 py-3;
}

/* 响应式 */
@media (max-width: 640px) {
  .g-descriptions__list--col-3,
  .g-descriptions__list--col-4 {
    @apply grid-cols-1;
  }
  
  .g-descriptions__list--col-2 {
    @apply grid-cols-1;
  }
  
  .g-descriptions__item--horizontal {
    @apply flex-col;
  }
  
  .g-descriptions__label--horizontal {
    @apply mb-1;
  }
}

/* 暗色模式 */
@media (prefers-color-scheme: dark) {
  .g-descriptions {
    @apply bg-gray-800;
  }
  
  .g-descriptions__title {
    @apply border-gray-600;
  }
  
  .g-descriptions__title-text {
    @apply text-gray-100;
  }
  
  .g-descriptions__label {
    @apply text-gray-300 bg-gray-700;
  }
  
  .g-descriptions__label--horizontal,
  .g-descriptions__label--vertical {
    @apply bg-transparent;
  }
  
  .g-descriptions__value {
    @apply text-gray-200;
  }
  
  .g-descriptions__list--table,
  .g-descriptions--bordered .g-descriptions__list--horizontal {
    @apply border-gray-600;
  }
  
  .g-descriptions--bordered .g-descriptions__row > div,
  .g-descriptions--bordered .g-descriptions__item--horizontal {
    @apply divide-gray-600;
  }
  
  .g-descriptions--bordered .g-descriptions__label--horizontal {
    @apply bg-gray-700;
  }
}
</style>
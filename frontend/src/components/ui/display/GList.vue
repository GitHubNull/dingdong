<template>
  <div :class="listClasses">
    <!-- 头部 -->
    <div v-if="$slots.header" class="g-list__header">
      <slot name="header"></slot>
    </div>
    
    <!-- 列表内容 -->
    <div class="g-list__content">
      <!-- 空状态 -->
      <div v-if="isEmpty" class="g-list__empty">
        <slot name="empty">
          <GEmpty :description="emptyText" />
        </slot>
      </div>
      
      <!-- 列表项 -->
      <template v-else>
        <div
          v-for="(item, index) in displayData"
          :key="getItemKey(item, index)"
          :class="getItemClasses(item, index)"
          @click="handleItemClick(item, index)"
        >
          <!-- 自定义渲染 -->
          <slot :item="item" :index="index">
            <!-- 默认渲染 -->
            <div class="g-list-item__content">
              <!-- 左侧图标/头像 -->
              <div v-if="getItemAvatar(item) || getItemIcon(item)" class="g-list-item__prefix">
                <img
                  v-if="getItemAvatar(item)"
                  :src="getItemAvatar(item)"
                  :alt="getItemTitle(item)"
                  class="g-list-item__avatar"
                />
                <RiUserLine v-else :size="getIconSize()" />
              </div>
              
              <!-- 主要内容 -->
              <div class="g-list-item__main">
                <div class="g-list-item__title">
                  {{ getItemTitle(item) }}
                </div>
                <div v-if="getItemDescription(item)" class="g-list-item__description">
                  {{ getItemDescription(item) }}
                </div>
              </div>
              
              <!-- 右侧内容 -->
              <div v-if="getItemExtra(item)" class="g-list-item__suffix">
                {{ getItemExtra(item) }}
              </div>
            </div>
          </slot>
        </div>
      </template>
    </div>
    
    <!-- 分页 -->
    <div v-if="pagination && !isEmpty" class="g-list__pagination">
      <GPagination
        v-model:current="currentPage"
        v-model:page-size="pageSize"
        :total="total"
        :show-size-changer="pagination.showSizeChanger"
        :show-quick-jumper="pagination.showQuickJumper"
        :page-size-options="pagination.pageSizeOptions"
        @change="handlePageChange"
      />
    </div>
    
    <!-- 底部 -->
    <div v-if="$slots.footer" class="g-list__footer">
      <slot name="footer"></slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RiUserLine } from '@remixicon/vue'
import GEmpty from './GEmpty.vue'
import GPagination from '../navigation/GPagination.vue'

export interface ListItem {
  [key: string]: any
}

export interface ListPagination {
  current?: number
  pageSize?: number
  total?: number
  showSizeChanger?: boolean
  showQuickJumper?: boolean
  pageSizeOptions?: number[]
}

interface ListProps {
  data?: ListItem[]
  size?: 'small' | 'medium' | 'large'
  bordered?: boolean
  split?: boolean
  hoverable?: boolean
  itemLayout?: 'horizontal' | 'vertical'
  emptyText?: string
  loading?: boolean
  pagination?: ListPagination | false
  // 数据字段映射
  titleField?: string
  descriptionField?: string
  avatarField?: string
  iconField?: string
  extraField?: string
  keyField?: string
}

const props = withDefaults(defineProps<ListProps>(), {
  data: () => [],
  size: 'medium',
  bordered: true,
  split: true,
  hoverable: true,
  itemLayout: 'horizontal',
  emptyText: '暂无数据',
  loading: false,
  pagination: false,
  titleField: 'title',
  descriptionField: 'description',
  avatarField: 'avatar',
  iconField: 'icon',
  extraField: 'extra',
  keyField: 'id'
})

const emit = defineEmits<{
  itemClick: [item: ListItem, index: number]
  pageChange: [current: number, pageSize: number]
}>()

// 分页状态
const currentPage = ref(props.pagination ? (props.pagination.current || 1) : 1)
const pageSize = ref(props.pagination ? (props.pagination.pageSize || 10) : 10)

// 监听分页配置变化
watch(() => props.pagination, (newPagination) => {
  if (newPagination) {
    currentPage.value = newPagination.current || 1
    pageSize.value = newPagination.pageSize || 10
  }
}, { immediate: true })

const listClasses = computed(() => {
  return [
    'g-list',
    `g-list--${props.size}`,
    `g-list--${props.itemLayout}`,
    {
      'g-list--bordered': props.bordered,
      'g-list--split': props.split,
      'g-list--hoverable': props.hoverable,
      'g-list--loading': props.loading
    }
  ]
})

const isEmpty = computed(() => {
  return !props.data || props.data.length === 0
})

const total = computed(() => {
  return props.data?.length || 0
})

// 分页数据
const displayData = computed(() => {
  if (!props.pagination || isEmpty.value) {
    return props.data || []
  }
  
  const start = (currentPage.value - 1) * pageSize.value
  const end = start + pageSize.value
  return (props.data || []).slice(start, end)
})

// 获取项目键值
const getItemKey = (item: ListItem, index: number): string => {
  return item[props.keyField] || `item-${index}`
}

// 获取项目样式类
const getItemClasses = (_item: ListItem, _index: number) => {
  return [
    'g-list-item',
    {
      'g-list-item--clickable': true
    }
  ]
}

// 字段获取函数
const getItemTitle = (item: ListItem): string => {
  return item[props.titleField] || ''
}

const getItemDescription = (item: ListItem): string => {
  return item[props.descriptionField] || ''
}

const getItemAvatar = (item: ListItem): string => {
  return item[props.avatarField] || ''
}

const getItemIcon = (item: ListItem): string => {
  return item[props.iconField] || ''
}

const getItemExtra = (item: ListItem): string => {
  return item[props.extraField] || ''
}

const getIconSize = () => {
  const sizeMap = {
    small: '18',
    medium: '20',
    large: '24'
  }
  return sizeMap[props.size]
}

// 事件处理
const handleItemClick = (item: ListItem, index: number) => {
  emit('itemClick', item, index)
}

const handlePageChange = (current: number, size: number) => {
  currentPage.value = current
  pageSize.value = size
  emit('pageChange', current, size)
}
</script>

<style scoped>
.g-list {
  @apply bg-white rounded-lg;
}

.g-list--bordered {
  @apply border border-gray-200;
}

.g-list--loading {
  @apply opacity-60 pointer-events-none;
}

/* 尺寸变体 */
.g-list--small .g-list-item {
  @apply px-3 py-2;
}

.g-list--medium .g-list-item {
  @apply px-4 py-3;
}

.g-list--large .g-list-item {
  @apply px-6 py-4;
}

/* 头部和底部 */
.g-list__header,
.g-list__footer {
  @apply px-4 py-3 border-b border-gray-200 bg-gray-50;
}

.g-list__footer {
  @apply border-b-0 border-t;
}

/* 列表内容 */
.g-list__content {
  @apply divide-y divide-gray-200;
}

.g-list:not(.g-list--split) .g-list__content {
  @apply divide-y-0;
}

/* 空状态 */
.g-list__empty {
  @apply py-8;
}

/* 列表项 */
.g-list-item {
  @apply transition-colors;
}

.g-list--hoverable .g-list-item:hover {
  @apply bg-gray-50;
}

.g-list-item--clickable {
  @apply cursor-pointer;
}

.g-list-item__content {
  @apply flex items-start gap-3;
}

.g-list--vertical .g-list-item__content {
  @apply flex-col items-start;
}

/* 前缀内容 */
.g-list-item__prefix {
  @apply flex-shrink-0;
}

.g-list-item__avatar {
  @apply w-10 h-10 rounded-full object-cover;
}

.g-list--small .g-list-item__avatar {
  @apply w-8 h-8;
}

.g-list--large .g-list-item__avatar {
  @apply w-12 h-12;
}

.g-list-item__icon {
  @apply text-xl text-gray-500;
}

.g-list--small .g-list-item__icon {
  @apply text-lg;
}

.g-list--large .g-list-item__icon {
  @apply text-2xl;
}

/* 主要内容 */
.g-list-item__main {
  @apply flex-1 min-w-0;
}

.g-list-item__title {
  @apply font-medium text-gray-900;
}

.g-list--small .g-list-item__title {
  @apply text-sm;
}

.g-list--large .g-list-item__title {
  @apply text-lg;
}

.g-list-item__description {
  @apply text-sm text-gray-600 mt-1;
}

.g-list--small .g-list-item__description {
  @apply text-xs;
}

/* 后缀内容 */
.g-list-item__suffix {
  @apply flex-shrink-0 text-sm text-gray-500;
}

/* 分页 */
.g-list__pagination {
  @apply px-4 py-3 border-t border-gray-200 bg-gray-50;
}

/* 暗色模式 */
@media (prefers-color-scheme: dark) {
  .g-list {
    @apply bg-gray-800;
  }
  
  .g-list--bordered {
    @apply border-gray-600;
  }
  
  .g-list__header,
  .g-list__footer,
  .g-list__pagination {
    @apply bg-gray-700 border-gray-600;
  }
  
  .g-list__content {
    @apply divide-gray-600;
  }
  
  .g-list--hoverable .g-list-item:hover {
    @apply bg-gray-700;
  }
  
  .g-list-item__title {
    @apply text-gray-100;
  }
  
  .g-list-item__description {
    @apply text-gray-300;
  }
  
  .g-list-item__suffix {
    @apply text-gray-400;
  }
}
</style>
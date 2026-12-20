<template>
  <div :class="paginationClasses">
    <!-- 总计信息 -->
    <div v-if="showTotal" class="g-pagination__total">
      <slot name="total" :total="total" :range="currentRange">
        {{ t('ui.pagination.total', { total, start: currentRange[0], end: currentRange[1] }) }}
      </slot>
    </div>
    
    <!-- 分页尺寸选择器 -->
    <div v-if="showSizeChanger" class="g-pagination__size-changer">
      <GSelect
        :model-value="currentPageSize"
        :options="pageSizeOptions.map(size => ({ label: t('ui.pagination.pageSize', { size }), value: size }))"
        size="small"
        @update:model-value="(v) => handlePageSizeChange(Number(v))"
      />
    </div>
    
    <!-- 分页控件 -->
    <div class="g-pagination__controls">
      <!-- 上一页 -->
      <button
        :class="prevButtonClasses"
        :disabled="currentPage <= 1"
        @click="handlePrevPage"
        :aria-label="displayPrevText"
      >
        <DdArrowLeft size="14" />
        <span v-if="showPrevNext" class="ml-1">{{ displayPrevText }}</span>
      </button>
      
      <!-- 页码列表 -->
      <div class="g-pagination__pages">
        <!-- 第一页 -->
        <button
          v-if="showFirstLast && currentPage > pageBufferSize + 1"
          :class="getPageButtonClasses(1)"
          @click="handlePageChange(1)"
          :aria-label="t('ui.pagination.page', { page: 1 })"
        >
          1
        </button>
        
        <!-- 前省略号 -->
        <span
          v-if="showFirstLast && currentPage > pageBufferSize + 2"
          class="g-pagination__ellipsis"
        >
          ...
        </span>
        
        <!-- 页码按钮 -->
        <button
          v-for="page in visiblePages"
          :key="page"
          :class="getPageButtonClasses(page)"
          @click="handlePageChange(page)"
          :aria-label="t('ui.pagination.page', { page })"
          :aria-current="page === currentPage ? 'page' : undefined"
        >
          {{ page }}
        </button>
        
        <!-- 后省略号 -->
        <span
          v-if="showFirstLast && currentPage < totalPages - pageBufferSize - 1"
          class="g-pagination__ellipsis"
        >
          ...
        </span>
        
        <!-- 最后一页 -->
        <button
          v-if="showFirstLast && currentPage < totalPages - pageBufferSize"
          :class="getPageButtonClasses(totalPages)"
          @click="handlePageChange(totalPages)"
          :aria-label="t('ui.pagination.page', { page: totalPages })"
        >
          {{ totalPages }}
        </button>
      </div>
      
      <!-- 下一页 -->
      <button
        :class="nextButtonClasses"
        :disabled="currentPage >= totalPages"
        @click="handleNextPage"
        :aria-label="displayNextText"
      >
        <span v-if="showPrevNext" class="mr-1">{{ displayNextText }}</span>
        <DdArrowRight size="14" />
      </button>
    </div>
    
    <!-- 快速跳转 -->
    <div v-if="showQuickJumper" class="g-pagination__jumper">
      <span class="g-pagination__jumper-text">{{ t('ui.pagination.jumpTo') }}</span>
      <GInput
        v-model="jumpValue"
        type="number"
        :min="1"
        :max="totalPages"
        size="sm"
        class="g-pagination__jumper-input"
        @keyup.enter="handleJump"
        @blur="handleJump"
      />
      <span class="g-pagination__jumper-text">{{ t('ui.pagination.pageUnit') }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref, watch } from 'vue'
import GSelect from '../basic/GSelect.vue'
import GInput from '../basic/GInput.vue'
import { DdArrowLeft, DdArrowRight } from '@/components/ui/icon/ddCompatIcons'
interface PaginationProps {
  current?: number
  pageSize?: number
  total?: number
  pageBufferSize?: number
  showSizeChanger?: boolean
  showQuickJumper?: boolean
  showTotal?: boolean
  showPrevNext?: boolean
  showFirstLast?: boolean
  pageSizeOptions?: number[]
  prevText?: string
  nextText?: string
  size?: 'small' | 'medium' | 'large'
  simple?: boolean
  disabled?: boolean
}

const { t } = useI18n()

const props = withDefaults(defineProps<PaginationProps>(), {
  current: 1,
  pageSize: 10,
  total: 0,
  pageBufferSize: 2,
  showSizeChanger: false,
  showQuickJumper: false,
  showTotal: false,
  showPrevNext: false,
  showFirstLast: true,
  pageSizeOptions: () => [10, 20, 50, 100],
  prevText: undefined,
  nextText: undefined,
  size: 'medium',
  simple: false,
  disabled: false
})

const displayPrevText = computed(() => props.prevText || t('ui.pagination.prev'))
const displayNextText = computed(() => props.nextText || t('ui.pagination.next'))

const emit = defineEmits<{
  'update:current': [page: number]
  'update:pageSize': [size: number]
  change: [page: number, pageSize: number]
  'page-size-change': [pageSize: number]
}>()

// 内部状态
const currentPage = ref(props.current)
const currentPageSize = ref(props.pageSize)
const jumpValue = ref('')

// 监听外部变化
watch(() => props.current, (newValue) => {
  currentPage.value = newValue
})

watch(() => props.pageSize, (newValue) => {
  currentPageSize.value = newValue
})

// 计算属性
const paginationClasses = computed(() => {
  return [
    'g-pagination',
    `g-pagination--${props.size}`,
    {
      'g-pagination--simple': props.simple,
      'g-pagination--disabled': props.disabled
    }
  ]
})

const totalPages = computed(() => {
  return Math.ceil(props.total / currentPageSize.value) || 1
})

const currentRange = computed(() => {
  const start = (currentPage.value - 1) * currentPageSize.value + 1
  const end = Math.min(currentPage.value * currentPageSize.value, props.total)
  return [start, end]
})

// 可见页码
const visiblePages = computed(() => {
  const pages: number[] = []
  const { pageBufferSize } = props
  
  let start = Math.max(1, currentPage.value - pageBufferSize)
  let end = Math.min(totalPages.value, currentPage.value + pageBufferSize)
  
  // 确保显示足够的页码
  if (end - start < pageBufferSize * 2) {
    if (start === 1) {
      end = Math.min(totalPages.value, start + pageBufferSize * 2)
    } else if (end === totalPages.value) {
      start = Math.max(1, end - pageBufferSize * 2)
    }
  }
  
  for (let i = start; i <= end; i++) {
    pages.push(i)
  }
  
  return pages
})

const prevButtonClasses = computed(() => {
  return [
    'g-pagination__button',
    'g-pagination__button--prev',
    {
      'g-pagination__button--disabled': currentPage.value <= 1 || props.disabled
    }
  ]
})

const nextButtonClasses = computed(() => {
  return [
    'g-pagination__button',
    'g-pagination__button--next',
    {
      'g-pagination__button--disabled': currentPage.value >= totalPages.value || props.disabled
    }
  ]
})

// 获取页码按钮样式类
const getPageButtonClasses = (page: number) => {
  return [
    'g-pagination__button',
    'g-pagination__button--page',
    {
      'g-pagination__button--active': page === currentPage.value,
      'g-pagination__button--disabled': props.disabled
    }
  ]
}

// 事件处理
const handlePageChange = (page: number) => {
  if (page === currentPage.value || props.disabled) return
  
  currentPage.value = page
  emit('update:current', page)
  emit('change', page, currentPageSize.value)
}

const handlePrevPage = () => {
  if (currentPage.value > 1) {
    handlePageChange(currentPage.value - 1)
  }
}

const handleNextPage = () => {
  if (currentPage.value < totalPages.value) {
    handlePageChange(currentPage.value + 1)
  }
}

const handlePageSizeChange = (size: number) => {
  const newPage = Math.min(currentPage.value, Math.ceil(props.total / size))
  
  currentPageSize.value = size
  currentPage.value = newPage
  
  emit('update:pageSize', size)
  emit('update:current', newPage)
  emit('page-size-change', size)
  emit('change', newPage, size)
}

const handleJump = () => {
  const page = parseInt(jumpValue.value)
  if (!isNaN(page) && page >= 1 && page <= totalPages.value) {
    handlePageChange(page)
  }
  jumpValue.value = ''
}
</script>

<style scoped src="./GPagination.styles.css"></style>
<template>
  <div class="resizable-repeater-layout" ref="containerRef">
    <!-- 左侧：请求管理区域 -->
    <div 
      class="left-panel" 
      :style="{ width: leftWidth + '%' }"
    >
      <!-- 上半部分：原始请求列表 -->
      <div 
        class="top-section" 
        :style="{ height: topHeight + '%' }"
      >
        <slot name="original-requests" />
      </div>
      
      <!-- 垂直分割器 -->
      <ResizableSplitter 
        direction="vertical" 
        @resize="handleVerticalResize"
      />
      
      <!-- 下半部分：重放历史列表 -->
      <div class="bottom-section">
        <slot name="replay-history" />
      </div>
    </div>
    
    <!-- 水平分割器 -->
    <ResizableSplitter 
      direction="horizontal" 
      @resize="handleHorizontalResize"
    />
    
    <!-- 右侧：HTTP报文显示区域 -->
    <div 
      class="right-panel" 
      :style="{ width: (100 - leftWidth) + '%' }"
    >
      <slot name="content" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import ResizableSplitter from './ResizableSplitter.vue'

// 布局比例持久化键：默认重放器；其他模块（如权限测试）经 prop 隔离
const props = withDefaults(defineProps<{ storageKey?: string }>(), {
  storageKey: 'dingdong_repeater_layout'
})

// 默认布局比例
const DEFAULT_LEFT_WIDTH = 45  // 左侧默认45%
const DEFAULT_TOP_HEIGHT = 50  // 上下默认50%/50%

// 布局比例范围限制
const MIN_LEFT_WIDTH = 25
const MAX_LEFT_WIDTH = 75
const MIN_TOP_HEIGHT = 20
const MAX_TOP_HEIGHT = 80

// 响应式数据
const containerRef = ref<HTMLElement>()
const leftWidth = ref(DEFAULT_LEFT_WIDTH)
const topHeight = ref(DEFAULT_TOP_HEIGHT)

// 水平拖拽处理 - 调整左右面板比例
const handleHorizontalResize = (delta: number) => {
  if (!containerRef.value) return
  
  const containerWidth = containerRef.value.clientWidth
  const widthPercentChange = (delta / containerWidth) * 100
  
  const newLeftWidth = leftWidth.value + widthPercentChange
  
  // 限制范围
  if (newLeftWidth >= MIN_LEFT_WIDTH && newLeftWidth <= MAX_LEFT_WIDTH) {
    leftWidth.value = newLeftWidth
    saveLayoutState()
  }
}

// 垂直拖拽处理 - 调整上下面板比例
const handleVerticalResize = (delta: number) => {
  if (!containerRef.value) return
  
  const containerHeight = containerRef.value.clientHeight
  const heightPercentChange = (delta / containerHeight) * 100
  
  const newTopHeight = topHeight.value + heightPercentChange
  
  // 限制范围
  if (newTopHeight >= MIN_TOP_HEIGHT && newTopHeight <= MAX_TOP_HEIGHT) {
    topHeight.value = newTopHeight
    saveLayoutState()
  }
}

// 保存布局状态到localStorage
const saveLayoutState = () => {
  const layoutState = {
    leftWidth: leftWidth.value,
    topHeight: topHeight.value,
    timestamp: Date.now()
  }
  localStorage.setItem(props.storageKey, JSON.stringify(layoutState))
}

// 从localStorage恢复布局状态
const loadLayoutState = () => {
  try {
    const stored = localStorage.getItem(props.storageKey)
    if (stored) {
      const layoutState = JSON.parse(stored)
      
      // 验证数据有效性
      if (layoutState.leftWidth >= MIN_LEFT_WIDTH && layoutState.leftWidth <= MAX_LEFT_WIDTH) {
        leftWidth.value = layoutState.leftWidth
      }
      
      if (layoutState.topHeight >= MIN_TOP_HEIGHT && layoutState.topHeight <= MAX_TOP_HEIGHT) {
        topHeight.value = layoutState.topHeight
      }
      
      console.log('重放器布局 - 已恢复布局状态:', {
        leftWidth: leftWidth.value,
        topHeight: topHeight.value
      })
    }
  } catch (error) {
    console.warn('重放器布局 - 恢复布局状态失败:', error)
    // 使用默认值
    leftWidth.value = DEFAULT_LEFT_WIDTH
    topHeight.value = DEFAULT_TOP_HEIGHT
  }
}

// 重置布局为默认状态
const resetLayout = () => {
  leftWidth.value = DEFAULT_LEFT_WIDTH
  topHeight.value = DEFAULT_TOP_HEIGHT
  saveLayoutState()
}

// 生命周期
onMounted(() => {
  loadLayoutState()
})

// 监听布局变化，自动保存
watch([leftWidth, topHeight], () => {
  saveLayoutState()
}, { deep: true })

// 暴露方法给父组件
defineExpose({
  resetLayout,
  getLayoutState: () => ({
    leftWidth: leftWidth.value,
    topHeight: topHeight.value
  })
})
</script>

<style scoped>
.resizable-repeater-layout {
  @apply h-full w-full flex;
  background: rgb(var(--c-page));
}

.left-panel {
  @apply flex flex-col overflow-hidden;
  min-width: 200px;
  min-height: 0;
}

.right-panel {
  @apply flex-1 overflow-hidden;
  min-width: 300px;
  min-height: 0;
}

.top-section,
.bottom-section {
  @apply overflow-hidden;
  min-height: 150px;
}

.top-section {
  @apply shrink-0 border-b border-gray-200;
}

.bottom-section {
  @apply flex-1;
  min-height: 0;
}

/* 响应式适配 */
@media (max-width: 768px) {
  .left-panel {
    min-width: 150px;
  }
  
  .right-panel {
    min-width: 200px;
  }
  
  .top-section {
    min-height: 120px;
  }
}

@media (max-width: 480px) {
  .left-panel {
    min-width: 120px;
  }
  
  .right-panel {
    min-width: 150px;
  }
  
  .top-section {
    min-height: 100px;
  }
}
</style>
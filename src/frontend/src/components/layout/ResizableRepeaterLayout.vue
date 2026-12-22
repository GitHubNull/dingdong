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
        @resize-start="verticalStart"
        @resize="verticalResize"
        @resize-end="verticalEnd"
      />
      
      <!-- 下半部分：重放历史列表 -->
      <div class="bottom-section">
        <slot name="replay-history" />
      </div>
    </div>
    
    <!-- 水平分割器 -->
    <ResizableSplitter 
      direction="horizontal" 
      @resize-start="horizontalStart"
      @resize="horizontalResize"
      @resize-end="horizontalEnd"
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
import { ref } from 'vue'
import ResizableSplitter from './ResizableSplitter.vue'
import { useResizableLayout } from './composables/useResizableLayout'

// 布局比例持久化键：默认重放器；其他模块（如权限测试、WebSocket 历史）经 prop 隔离
const props = withDefaults(defineProps<{ storageKey?: string }>(), {
  storageKey: 'dingdong_repeater_layout'
})

const containerRef = ref<HTMLElement>()
const {
  leftWidth,
  topHeight,
  horizontalStart,
  horizontalResize,
  horizontalEnd,
  verticalStart,
  verticalResize,
  verticalEnd
} = useResizableLayout(containerRef, {
  storageKey: props.storageKey,
  defaultLeftWidth: 45,
  defaultTopHeight: 50,
  minLeftWidth: 25,
  maxLeftWidth: 75,
  minTopHeight: 20,
  maxTopHeight: 80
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

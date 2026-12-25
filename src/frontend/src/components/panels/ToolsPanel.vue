<template>
  <div class="h-full flex flex-col bg-gray-50 relative">
    <!-- 左边框收缩按钮 - 使用纯Tailwind类 -->
    <div 
      class="absolute left-0 top-0 bottom-0 w-1 bg-transparent cursor-pointer z-10 flex items-center justify-center transition-all duration-200 hover:bg-blue-500 hover:w-1.5"
      @click="$emit('toggleCollapse')"
      title="点击收缩/展开工具面板"
    >
      <div class="w-0.5 h-5 bg-gray-300 rounded-sm transition-all duration-200 hover:bg-white hover:w-0.5 hover:h-7"></div>
    </div>
    
    <!-- 工具栏 -->
    <div class="panel-header">
      <div class="panel-header-title">
        <DdSettings size="16" />
        <span>工具面板</span>
      </div>
    </div>
    
    <!-- 工具内容 -->
    <div class="panel-body">
      <div class="space-y-4">
        <!-- 过滤器分组 - 使用GCard组合组件 -->
        <GCard class="p-3">
          <template #header>
            <h4 class="text-xs font-semibold text-gray-700 uppercase tracking-wide">请求过滤器</h4>
          </template>
          <div class="space-y-3">
            <GInput placeholder="URL关键字" size="sm" />
            <GSelect 
              :options="methodOptions" 
              placeholder="HTTP方法" 
              size="sm" 
            />
            <GInput placeholder="状态码" size="sm" />
          </div>
        </GCard>
        
        <!-- 快捷操作 - 使用GCard组合组件 -->
        <GCard class="p-3">
          <template #header>
            <h4 class="text-xs font-semibold text-gray-700 uppercase tracking-wide">快捷操作</h4>
          </template>
          <div class="space-y-2">
            <GButton variant="secondary" size="sm" class="w-full">清空请求</GButton>
            <GButton variant="secondary" size="sm" class="w-full">导出数据</GButton>
            <GButton variant="secondary" size="sm" class="w-full">重置布局</GButton>
          </div>
        </GCard>
        
        <!-- 代理设置 - 使用GCard组合组件 -->
        <GCard class="p-3">
          <template #header>
            <h4 class="text-xs font-semibold text-gray-700 uppercase tracking-wide">代理设置</h4>
          </template>
          <div class="space-y-3">
            <div class="flex items-center justify-between">
              <span class="text-sm text-gray-600">拦截HTTPS</span>
              <GCheckbox size="small" />
            </div>
            <div class="flex items-center justify-between">
              <span class="text-sm text-gray-600">自动重放</span>
              <GCheckbox size="small" />
            </div>
            <GInput placeholder="端口号" size="sm" value="8888" />
          </div>
        </GCard>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { RequestItem } from '@/services/api'
import GCard from 'dingdong-ui/components/display/GCard.vue'
import { DdSettings } from '@/components/ui/icon/ddCompatIcons'
// Props
defineProps<{
  selectedRequest?: RequestItem | null
}>()

// 方法选项
const methodOptions = [
  { label: '所有方法', value: '' },
  { label: 'GET', value: 'GET' },
  { label: 'POST', value: 'POST' },
  { label: 'PUT', value: 'PUT' },
  { label: 'DELETE', value: 'DELETE' },
  { label: 'PATCH', value: 'PATCH' }
]

// Emits
defineEmits<{
  filterChange: [filters: {
    url?: string
    method?: string
    status?: number[]
  }]
  clearRequests: []
  resetLayout: []
  toggleCollapse: []
}>()
</script>


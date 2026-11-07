<template>
  <div class="intercept-header">
    <div class="header-left">
      <!-- 拦截开关 -->
      <button 
        :class="[
          'intercept-toggle',
          interceptEnabled ? 'enabled' : 'disabled'
        ]"
        @click="$emit('toggle')"
      >
        <RiPauseLine v-if="interceptEnabled" size="16" class="mr-2" />
        <RiPlayLine v-else size="16" class="mr-2" />
        拦截{{ interceptEnabled ? '开启' : '关闭' }}
      </button>
      
      <!-- 状态信息 -->
      <div class="status-info">
        <span class="status-text">
          队列: {{ queueLength }} 个请求
        </span>
        <span v-if="selectedRequest" class="selected-text">
          已选中: {{ selectedRequest.method }} {{ truncateUrl(selectedRequest.url) }}
        </span>
      </div>
    </div>
    
    <div class="header-right">
      <!-- 布局切换按钮组 -->
      <div class="layout-controls">
        <button 
          :class="[
            'layout-btn',
            layoutDirection === 'horizontal' ? 'active' : ''
          ]"
          @click="$emit('set-layout', 'horizontal')"
          title="左右布局"
          aria-label="左右布局"
          type="button"
        >
          <RiLayoutColumnLine size="16" />
        </button>
        <button 
          :class="[
            'layout-btn',
            layoutDirection === 'vertical' ? 'active' : ''
          ]"
          @click="$emit('set-layout', 'vertical')"
          title="上下布局"
          aria-label="上下布局"
          type="button"
        >
          <RiLayoutRowLine size="16" />
        </button>
      </div>
      
      <!-- 分割线 -->
      <div class="divider"></div>
      
      <!-- 单个请求操作 -->
      <div class="selected-request-actions">
        <button 
          class="action-btn selected-btn" 
          @click="$emit('forward-selected')" 
          :disabled="!hasSelection"
          title="转发选中的请求"
        >
          <RiSendPlaneLine size="16" class="mr-1" />
          转发选中
        </button>
        
        <button 
          class="action-btn selected-btn" 
          @click="$emit('drop-selected')" 
          :disabled="!hasSelection"
          title="丢弃选中的请求"
        >
          <RiCloseLine size="16" class="mr-1" />
          丢弃选中
        </button>
        
        <button 
          class="action-btn selected-btn" 
          @click="$emit('modify-selected')" 
          :disabled="!hasSelection"
          title="修改选中的请求"
        >
          <RiEditLine size="16" class="mr-1" />
          修改选中
        </button>
      </div>
      
      <!-- 分割线 -->
      <div class="divider"></div>
      
      <!-- 批量操作 -->
      <button class="action-btn" @click="$emit('forward-all')" :disabled="queueLength === 0">
        <RiArrowRightLine size="16" class="mr-1" />
        转发全部
      </button>
      
      <button class="action-btn" @click="$emit('drop-all')" :disabled="queueLength === 0">
        <RiDeleteBinLine size="16" class="mr-1" />
        丢弃全部
      </button>
      
      <!-- 拦截规则配置按钮 -->
      <button class="action-btn rules-btn" @click="$emit('open-rules')">
        <RiFilterLine size="16" class="mr-1" />
        拦截规则
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  RiPauseLine,
  RiPlayLine,
  RiArrowRightLine,
  RiDeleteBinLine,
  RiFilterLine,
  RiEditLine,
  RiSendPlaneLine,
  RiCloseLine,
  RiLayoutRowLine,
  RiLayoutColumnLine
} from '@remixicon/vue'

interface Props {
  interceptEnabled: boolean
  queueLength: number
  selectedRequest: { method: string; url: string } | null
  hasSelection: boolean
  layoutDirection: 'horizontal' | 'vertical'
}

defineProps<Props>()

defineEmits<{
  toggle: []
  'set-layout': [direction: 'horizontal' | 'vertical']
  'forward-selected': []
  'drop-selected': []
  'modify-selected': []
  'forward-all': []
  'drop-all': []
  'open-rules': []
}>()

const truncateUrl = (url: string, maxLength: number = 50): string => {
  if (url.length <= maxLength) return url
  return url.substring(0, maxLength) + '...'
}
</script>

<style scoped src="./InterceptPanelHeader.styles.css"></style>

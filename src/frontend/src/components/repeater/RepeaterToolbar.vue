<!--
  重放器工具栏组件
  包含发送/取消按钮、视图切换、字体设置等
-->
<template>
  <div class="repeater-toolbar">
    <!-- 左侧重放控制 -->
    <div class="toolbar-left">
      <div class="replay-controls">
        <button 
          class="replay-btn send-btn" 
          @click="$emit('send-request')"
          :disabled="!hasRequest || isReplaying"
          title="发送请求"
        >
          <RiSendPlaneLine size="14" />
          <span>{{ isReplaying ? '发送中...' : '发送' }}</span>
        </button>
        <button
          class="replay-btn cancel-btn"
          @click="$emit('cancel-request')"
          :disabled="!isReplaying"
          title="取消发送"
        >
          <RiCloseLine size="14" />
          <span>取消</span>
        </button>
      </div>
    </div>
    
    <!-- 右侧视图控制 -->
    <div class="toolbar-right">
      <!-- 字体设置 -->
      <button 
        class="view-mode-btn font-settings-btn"
        @click="$emit('font-settings')"
        title="字体设置"
      >
        <RiQuillPenLine size="14" />
        <span class="font-icon-text">A</span>
      </button>
      
      <!-- 视图模式切换 -->
      <div class="view-mode-controls">
        <button 
          class="view-mode-btn view-btn"
          :class="{ 'active': viewMode === 'tabs' }"
          @click="$emit('view-mode-change', 'tabs')"
          title="标签页视图 - 使用标签页切换请求和响应"
        >
          <RiWindowLine size="14" />
        </button>
        <button 
          class="view-mode-btn view-btn"
          :class="{ 'active': viewMode === 'vertical' }"
          @click="$emit('view-mode-change', 'vertical')"
          title="垂直视图 - 上下分栏显示请求和响应"
        >
          <RiLayoutRowLine size="14" />
        </button>
        <button 
          class="view-mode-btn view-btn"
          :class="{ 'active': viewMode === 'horizontal' }"
          @click="$emit('view-mode-change', 'horizontal')"
          title="水平视图 - 左右分栏显示请求和响应"
        >
          <RiLayoutColumnLine size="14" />
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { RiSendPlaneLine, RiCloseLine, RiQuillPenLine, RiWindowLine, RiLayoutRowLine, RiLayoutColumnLine } from '@remixicon/vue'

interface Props {
  hasRequest: boolean
  isReplaying: boolean
  viewMode: 'tabs' | 'vertical' | 'horizontal'
}

interface Emits {
  (e: 'send-request'): void
  (e: 'cancel-request'): void
  (e: 'font-settings'): void
  (e: 'view-mode-change', mode: 'tabs' | 'vertical' | 'horizontal'): void
}

defineProps<Props>()
defineEmits<Emits>()
</script>

<style scoped src="./RepeaterToolbar.styles.css"></style>
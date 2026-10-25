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
      
      <!-- 显示模式切换 -->
      <div class="display-mode-controls">
        <button 
          class="view-mode-btn mode-btn"
          :class="{ 'active': displayMode === 'raw' }"
          @click="$emit('display-mode-change', 'raw')"
          title="原始报文 - 显示原始内容，保持原有格式"
        >
          <RiCodeLine size="14" />
          <span class="mode-text">原始</span>
        </button>
        <button 
          class="view-mode-btn mode-btn"
          :class="{ 'active': displayMode === 'pretty' }"
          @click="$emit('display-mode-change', 'pretty')"
          title="美化报文 - 格式化显示，语法高亮和缩进"
        >
          <RiBrushLine size="14" />
          <span class="mode-text">美化</span>
        </button>
        <button 
          class="view-mode-btn mode-btn"
          :class="{ 'active': displayMode === 'hex' }"
          @click="$emit('display-mode-change', 'hex')"
          title="十六进制 - 显示二进制数据的十六进制表示"
        >
          <RiHexagonLine size="14" />
          <span class="mode-text">十六进制</span>
        </button>
        <button 
          class="view-mode-btn mode-btn"
          :class="{ 'active': displayMode === 'render' }"
          @click="$emit('display-mode-change', 'render')"
          title="渲染视图 - 渲染HTML内容或显示图片"
        >
          <RiEyeLine size="14" />
          <span class="mode-text">渲染</span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { RiSendPlaneLine, RiCloseLine, RiQuillPenLine, RiWindowLine, RiLayoutRowLine, RiLayoutColumnLine, RiCodeLine, RiBrushLine, RiHexagonLine, RiEyeLine } from '@remixicon/vue'

interface Props {
  hasRequest: boolean
  isReplaying: boolean
  viewMode: 'tabs' | 'vertical' | 'horizontal'
  displayMode: 'raw' | 'pretty' | 'hex' | 'render'
}

interface Emits {
  (e: 'send-request'): void
  (e: 'cancel-request'): void
  (e: 'font-settings'): void
  (e: 'view-mode-change', mode: 'tabs' | 'vertical' | 'horizontal'): void
  (e: 'display-mode-change', mode: 'raw' | 'pretty' | 'hex' | 'render'): void
}

defineProps<Props>()
defineEmits<Emits>()
</script>

<style scoped>
.repeater-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 1rem;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  gap: 1rem;
}

.toolbar-left, .toolbar-right {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.replay-controls {
  display: flex;
  gap: 0.5rem;
}

.replay-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  border: 1px solid transparent;
  border-radius: 0.375rem;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;
}

.send-btn {
  background: #059669;
  color: white;
}

.send-btn:hover:not(:disabled) {
  background: #047857;
}

.cancel-btn {
  background: #dc2626;
  color: white;
}

.cancel-btn:hover:not(:disabled) {
  background: #b91c1c;
}

.replay-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.view-mode-controls, .display-mode-controls {
  display: flex;
  border: 1px solid #d1d5db;
  border-radius: 0.5rem;
  overflow: hidden;
  background: white;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  transition: all 0.2s ease;
}

.view-mode-controls {
  margin-right: 0.75rem;
}

.view-mode-controls:hover,
.display-mode-controls:hover {
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
  border-color: #9ca3af;
}

.display-mode-controls {
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1), 0 0 0 1px rgba(59, 130, 246, 0.1);
}

.display-mode-controls:hover {
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15), 0 0 0 1px rgba(59, 130, 246, 0.2);
}

.view-mode-btn {
  padding: 0.5rem 0.75rem;
  border: none;
  background: white;
  color: #6b7280;
  cursor: pointer;
  transition: all 0.2s ease;
  font-size: 0.875rem;
  border-right: 1px solid #d1d5db;
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.view-mode-btn:last-child {
  border-right: none;
}

.view-mode-btn:hover {
  background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
  color: #374151;
  transform: translateY(-1px);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}

.view-mode-btn.active {
  background: linear-gradient(135deg, #3b82f6 0%, #1e40af 100%);
  color: white;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.15), 0 1px 3px rgba(59, 130, 246, 0.3);
  transform: translateY(-1px);
}

.view-mode-btn.active::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.1) 0%, transparent 100%);
  pointer-events: none;
}

/* 视图按钮特殊样式 */
.view-btn {
  min-width: 44px;
  height: 36px;
  position: relative;
}

.view-btn svg {
  transition: all 0.2s ease;
  color: inherit;
  opacity: 0.85;
}

.view-btn:hover svg {
  transform: scale(1.15);
  opacity: 1;
}

.view-btn.active svg {
  opacity: 1;
  filter: drop-shadow(0 0 2px rgba(255, 255, 255, 0.3));
}

/* 模式按钮特殊样式 */
.mode-btn {
  gap: 0.375rem;
  min-width: 70px;
  height: 36px;
  position: relative;
}

.mode-btn svg {
  opacity: 0.8;
  transition: all 0.2s ease;
  color: inherit;
}

.mode-btn:hover svg {
  opacity: 1;
  transform: scale(1.1);
}

.mode-btn.active svg {
  opacity: 1;
  filter: drop-shadow(0 0 2px rgba(255, 255, 255, 0.3));
}

.mode-text {
  font-size: 0.75rem;
  font-weight: 500;
  white-space: nowrap;
  transition: all 0.2s ease;
}

.mode-btn.active .mode-text {
  font-weight: 600;
}

.font-settings-btn {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  border: 1px solid #d1d5db !important;
  border-radius: 0.5rem !important;
  margin-right: 0.5rem;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  transition: all 0.2s ease;
}

.font-settings-btn:hover {
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
  border-color: #9ca3af !important;
}

.font-icon-text {
  font-weight: bold;
  font-size: 0.75rem;
  opacity: 0.8;
  transition: opacity 0.2s ease;
}

.font-settings-btn:hover .font-icon-text {
  opacity: 1;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .mode-text {
    display: none;
  }
  
  .mode-btn {
    min-width: 42px;
  }

  .view-btn {
    min-width: 40px;
  }
  
  .view-mode-btn {
    padding: 0.375rem 0.5rem;
  }
  
  .view-mode-controls {
    margin-right: 0.5rem;
  }
}

@media (max-width: 480px) {
  .toolbar-right {
    gap: 0.5rem;
  }
  
  .view-mode-controls, .display-mode-controls {
    border-radius: 0.375rem;
  }
  
  .mode-btn, .view-btn {
    min-width: 36px;
    height: 32px;
  }
  
  .font-settings-btn {
    margin-right: 0.25rem;
  }
}
</style>
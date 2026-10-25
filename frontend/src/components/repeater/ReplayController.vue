<template>
  <div class="replay-controller">
    <!-- 基本重放控制 -->
    <div class="basic-controls">
      <button 
        class="btn primary replay-btn"
        :disabled="!selectedRequest || isReplaying"
        @click="handleSingleReplay"
      >
        <RiSendPlaneLine size="14" />
        {{ isReplaying ? '重放中...' : '发送请求' }}
      </button>

      <button
        class="btn secondary batch-btn"
        :disabled="isReplaying"
        @click="showBatchConfig = true"
      >
        <RiPlayListLine size="14" />
        批量重放
      </button>

      <button
        class="btn danger clear-btn"
        @click="handleClearHistory"
      >
        <RiDeleteBinLine size="14" />
        清空历史
      </button>
    </div>

    <!-- 重放配置 -->
    <div class="replay-config">
      <div class="config-group">
        <label>重放次数:</label>
        <input 
          type="number" 
          v-model.number="replayConfig.count"
          min="1" 
          max="100"
          class="count-input"
        >
      </div>
      
      <div class="config-group">
        <label>并发数:</label>
        <input 
          type="number" 
          v-model.number="replayConfig.concurrency"
          min="1" 
          max="10"
          class="concurrency-input"
        >
      </div>
      
      <div class="config-group">
        <label>延迟(ms):</label>
        <input 
          type="number" 
          v-model.number="replayConfig.delay"
          min="0" 
          max="10000"
          class="delay-input"
        >
      </div>
      
      <div class="config-group">
        <label class="checkbox-label">
          <input 
            type="checkbox" 
            v-model="replayConfig.followRedirects"
          >
          <span class="checkmark"></span>
          跟随重定向
        </label>
      </div>
    </div>

    <!-- 高级配置 -->
    <div class="advanced-config" v-if="showAdvanced">
      <div class="config-group">
        <label>超时时间(s):</label>
        <input 
          type="number" 
          v-model.number="replayConfig.timeout"
          min="1" 
          max="300"
          class="timeout-input"
        >
      </div>
      
      <div class="config-group">
        <label class="checkbox-label">
          <input 
            type="checkbox" 
            v-model="replayConfig.verifySSL"
          >
          <span class="checkmark"></span>
          验证SSL证书
        </label>
      </div>
      
      <div class="config-group">
        <label class="checkbox-label">
          <input 
            type="checkbox" 
            v-model="replayConfig.saveResponse"
          >
          <span class="checkmark"></span>
          保存响应数据
        </label>
      </div>
    </div>

    <!-- 高级配置切换 -->
    <div class="advanced-toggle">
      <button 
        class="toggle-btn"
        @click="showAdvanced = !showAdvanced"
      >
        <RiArrowDownSLine size="14" class="toggle-icon" :class="{ rotated: showAdvanced }" />
        {{ showAdvanced ? '隐藏高级配置' : '显示高级配置' }}
      </button>
    </div>

    <!-- 批量重放配置对话框 -->
    <div v-if="showBatchConfig" class="modal-overlay" @click.self="showBatchConfig = false">
      <div class="modal">
        <div class="modal-header">
          <h3>批量重放配置</h3>
          <button class="close-btn" @click="showBatchConfig = false" title="关闭" aria-label="关闭">
            <RiCloseLine size="16" />
          </button>
        </div>
        
        <div class="modal-body">
          <div class="batch-config-group">
            <label>执行模式:</label>
            <select v-model="batchConfig.mode" class="mode-select">
              <option value="parallel">并行执行</option>
              <option value="sequential">顺序执行</option>
              <option value="burst">突发执行</option>
            </select>
          </div>
          
          <div class="batch-config-group">
            <label>间隔时间(ms):</label>
            <input 
              type="number" 
              v-model.number="batchConfig.interval"
              min="0" 
              max="5000"
              class="interval-input"
            >
          </div>
          
          <div class="batch-config-group">
            <label>失败策略:</label>
            <select v-model="batchConfig.failureStrategy" class="strategy-select">
              <option value="continue">继续执行</option>
              <option value="stop">停止执行</option>
              <option value="retry">重试一次</option>
            </select>
          </div>
          
          <div class="batch-config-group">
            <label class="checkbox-label">
              <input 
                type="checkbox" 
                v-model="batchConfig.randomOrder"
              >
              <span class="checkmark"></span>
              随机执行顺序
            </label>
          </div>
        </div>
        
        <div class="modal-footer">
          <button class="btn secondary" @click="showBatchConfig = false">
            取消
          </button>
          <button class="btn primary" @click="handleBatchReplay">
            开始批量重放
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import { RiSendPlaneLine, RiPlayListLine, RiDeleteBinLine, RiArrowDownSLine, RiCloseLine } from '@remixicon/vue'
import type { RequestItem } from '../../services/api'

// Props
const props = defineProps<{
  selectedRequest: RequestItem | null
  isReplaying: boolean
}>()

// Emits
const emit = defineEmits<{
  replay: [config: any]
  replayBatch: [config: any]
  clearHistory: []
}>()

// 响应式数据
const showAdvanced = ref(false)
const showBatchConfig = ref(false)

const replayConfig = reactive({
  count: 1,
  concurrency: 1,
  delay: 0,
  timeout: 30,
  followRedirects: true,
  verifySSL: false,
  saveResponse: true
})

const batchConfig = reactive({
  mode: 'sequential',
  interval: 100,
  failureStrategy: 'continue',
  randomOrder: false
})

// 方法
const handleSingleReplay = () => {
  if (!props.selectedRequest) return
  
  emit('replay', {
    request: props.selectedRequest,
    config: { ...replayConfig }
  })
}

const handleBatchReplay = () => {
  showBatchConfig.value = false
  
  emit('replayBatch', {
    config: {
      ...replayConfig,
      batch: { ...batchConfig }
    }
  })
}

const handleClearHistory = () => {
  if (confirm('确定要清空所有重放历史吗？此操作不可撤销。')) {
    emit('clearHistory')
  }
}
</script>

<style scoped>
.replay-controller {
  padding: 1rem;
  background: white;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
}

.basic-controls {
  display: flex;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

.btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  border: none;
  border-radius: 4px;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn.primary {
  background: #3b82f6;
  color: white;
}

.btn.primary:hover:not(:disabled) {
  background: #2563eb;
}

.btn.secondary {
  background: #6b7280;
  color: white;
}

.btn.secondary:hover:not(:disabled) {
  background: #4b5563;
}

.btn.danger {
  background: #ef4444;
  color: white;
}

.btn.danger:hover:not(:disabled) {
  background: #dc2626;
}

.replay-config {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 1rem;
  margin-bottom: 1rem;
  padding: 1rem;
  background: #f8fafc;
  border-radius: 6px;
}

.advanced-config {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 1rem;
  margin-bottom: 1rem;
  padding: 1rem;
  background: #f1f5f9;
  border-radius: 6px;
  border: 1px solid #e2e8f0;
}

.config-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.config-group label {
  font-size: 0.875rem;
  font-weight: 500;
  color: #374151;
}

.count-input,
.concurrency-input,
.delay-input,
.timeout-input,
.interval-input {
  padding: 0.5rem;
  border: 1px solid #d1d5db;
  border-radius: 4px;
  font-size: 0.875rem;
}

.count-input:focus,
.concurrency-input:focus,
.delay-input:focus,
.timeout-input:focus,
.interval-input:focus {
  outline: none;
  border-color: #3b82f6;
  box-shadow: 0 0 0 1px #3b82f6;
}

.checkbox-label {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
  font-size: 0.875rem;
}

.checkbox-label input[type="checkbox"] {
  display: none;
}

.checkmark {
  width: 16px;
  height: 16px;
  border: 2px solid #d1d5db;
  border-radius: 3px;
  position: relative;
  transition: all 0.15s ease;
}

.checkbox-label input[type="checkbox"]:checked + .checkmark {
  background: #3b82f6;
  border-color: #3b82f6;
}

.checkbox-label input[type="checkbox"]:checked + .checkmark::after {
  content: '';
  position: absolute;
  left: 4px;
  top: 1px;
  width: 4px;
  height: 8px;
  border: solid white;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
}

.advanced-toggle {
  display: flex;
  justify-content: center;
  margin-bottom: 1rem;
}

.toggle-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  border: 1px solid #d1d5db;
  background: white;
  color: #6b7280;
  border-radius: 4px;
  cursor: pointer;
  font-size: 0.875rem;
  transition: all 0.15s ease;
}

.toggle-btn:hover {
  background: #f3f4f6;
  border-color: #9ca3af;
}

.toggle-icon {
  transition: transform 0.15s ease;
}

.toggle-icon.rotated {
  transform: rotate(180deg);
}

.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.modal {
  background: white;
  border-radius: 8px;
  min-width: 500px;
  max-width: 90vw;
  max-height: 90vh;
  overflow: hidden;
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1);
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.5rem;
  border-bottom: 1px solid #e2e8f0;
}

.modal-header h3 {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
  color: #1f2937;
}

.close-btn {
  padding: 0.5rem;
  border: none;
  background: transparent;
  color: #6b7280;
  cursor: pointer;
  border-radius: 4px;
  transition: all 0.15s ease;
}

.close-btn:hover {
  background: #f3f4f6;
  color: #374151;
}

.modal-body {
  padding: 1.5rem;
}

.batch-config-group {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 1rem;
}

.batch-config-group label {
  font-size: 0.875rem;
  font-weight: 500;
  color: #374151;
}

.mode-select,
.strategy-select {
  padding: 0.5rem;
  border: 1px solid #d1d5db;
  border-radius: 4px;
  font-size: 0.875rem;
  background: white;
}

.mode-select:focus,
.strategy-select:focus {
  outline: none;
  border-color: #3b82f6;
  box-shadow: 0 0 0 1px #3b82f6;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 1.5rem;
  border-top: 1px solid #e2e8f0;
  background: #f8fafc;
}
</style>
<!--
  备注编辑对话框组件
  用于添加和编辑请求备注
-->
<template>
  <div v-if="show" class="dialog-overlay" @click="handleOverlayClick">
    <div class="dialog-container" @click.stop>
      <div class="dialog-header">
        <h3 class="dialog-title">
          <RiEditLine size="18" class="dialog-title-icon" />
          {{ request ? '编辑备注' : '添加备注' }}
        </h3>
        <button class="close-btn" @click="$emit('close')" title="关闭" aria-label="关闭">
          <RiCloseLine size="16" />
        </button>
      </div>
      
      <div class="dialog-body">
        <div class="request-info" v-if="request">
          <div class="info-row">
            <span class="label">请求:</span>
            <span class="value">{{ request.method }} {{ request.host }}{{ requestTarget(request) }}</span>
          </div>
          <div class="info-row">
            <span class="label">状态:</span>
            <span class="value">{{ request.statusCode }}</span>
          </div>
        </div>
        
        <div class="note-input-section">
          <label for="note-input" class="input-label">备注内容:</label>
          <textarea
            id="note-input"
            ref="noteInput"
            v-model="noteText"
            class="note-textarea"
            placeholder="请输入备注内容..."
            rows="4"
            @keydown.ctrl.enter="handleSave"
            @keydown.esc="$emit('close')"
          ></textarea>
          <div class="input-hint">
            按 Ctrl+Enter 保存，Esc 取消
          </div>
        </div>
      </div>
      
      <div class="dialog-footer">
        <button class="btn btn-secondary" @click="$emit('close')">
          <RiCloseLine size="14" />
          取消
        </button>
        <button class="btn btn-primary" @click="handleSave" :disabled="!noteText.trim()">
          <RiCheckLine size="14" />
          保存
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch, nextTick } from 'vue'
import { RiEditLine, RiCloseLine, RiCheckLine } from '@remixicon/vue'
import type { RequestItem } from '../../services/api'
import { requestTarget } from '@/utils/requestTarget'

interface Props {
  show: boolean
  request: RequestItem | null
  initialNote?: string
}

interface Emits {
  (e: 'close'): void
  (e: 'save', note: string): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const noteText = ref('')
const noteInput = ref<HTMLTextAreaElement>()

// 监听props变化，初始化备注内容
watch(() => props.show, (show) => {
  if (show) {
    noteText.value = props.initialNote || ''
    nextTick(() => {
      noteInput.value?.focus()
      noteInput.value?.select()
    })
  }
})

const handleSave = () => {
  const trimmedNote = noteText.value.trim()
  if (trimmedNote) {
    emit('save', trimmedNote)
  }
}

const handleOverlayClick = (event: MouseEvent) => {
  if (event.target === event.currentTarget) {
    emit('close')
  }
}
</script>

<style scoped>
.dialog-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10000;
  padding: 1rem;
}

.dialog-container {
  background: rgb(var(--c-white));
  border-radius: 0.75rem;
  box-shadow: 0 20px 25px rgba(0, 0, 0, 0.15);
  max-width: 500px;
  width: 100%;
  max-height: 90vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.25rem 1.5rem;
  border-bottom: 1px solid rgb(var(--c-gray-200));
  background: rgb(var(--c-slate-50));
}

.dialog-title {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
  color: rgb(var(--c-gray-800));
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.dialog-title-icon {
  color: rgb(var(--c-blue-500));
}

.close-btn {
  background: none;
  border: none;
  padding: 0.5rem;
  border-radius: 0.375rem;
  color: rgb(var(--c-gray-500));
  cursor: pointer;
  transition: all 0.15s ease;
}

.close-btn:hover {
  background: rgb(var(--c-gray-100));
  color: rgb(var(--c-gray-700));
}

.dialog-body {
  padding: 1.5rem;
  flex: 1;
  overflow-y: auto;
}

.request-info {
  background: rgb(var(--c-slate-50));
  border: 1px solid rgb(var(--c-gray-200));
  border-radius: 0.5rem;
  padding: 1rem;
  margin-bottom: 1.5rem;
}

.info-row {
  display: flex;
  margin-bottom: 0.5rem;
}

.info-row:last-child {
  margin-bottom: 0;
}

.label {
  font-weight: 500;
  color: rgb(var(--c-gray-500));
  min-width: 4rem;
}

.value {
  color: rgb(var(--c-gray-800));
  word-break: break-all;
}

.note-input-section {
  display: flex;
  flex-direction: column;
}

.input-label {
  font-weight: 500;
  color: rgb(var(--c-gray-700));
  margin-bottom: 0.5rem;
}

.note-textarea {
  width: 100%;
  padding: 0.75rem;
  border: 1px solid rgb(var(--c-gray-300));
  border-radius: 0.5rem;
  font-size: 0.875rem;
  line-height: 1.5;
  resize: vertical;
  min-height: 100px;
  font-family: inherit;
  transition: border-color 0.15s ease;
}

.note-textarea:focus {
  outline: none;
  border-color: rgb(var(--c-blue-500));
  box-shadow: 0 0 0 2px rgb(var(--c-blue-500) / 0.1);
}

.input-hint {
  font-size: 0.75rem;
  color: rgb(var(--c-gray-500));
  margin-top: 0.5rem;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 1.25rem 1.5rem;
  border-top: 1px solid rgb(var(--c-gray-200));
  background: rgb(var(--c-slate-50));
}

.btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  border-radius: 0.375rem;
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;
  border: 1px solid transparent;
}

.btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn-secondary {
  background: rgb(var(--c-white));
  color: rgb(var(--c-gray-500));
  border-color: rgb(var(--c-gray-300));
}

.btn-secondary:hover:not(:disabled) {
  background: rgb(var(--c-gray-50));
  border-color: rgb(var(--c-gray-400));
}

.btn-primary {
  background: rgb(var(--c-blue-500));
  color: rgb(var(--c-on-accent));
  border-color: rgb(var(--c-blue-500));
}

.btn-primary:hover:not(:disabled) {
  background: rgb(var(--c-blue-600));
  border-color: rgb(var(--c-blue-600));
}
</style>
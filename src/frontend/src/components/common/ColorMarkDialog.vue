<!--
  颜色标记对话框组件
  用于设置请求的颜色标记
-->
<template>
  <div v-if="show" class="dialog-overlay" @click="handleOverlayClick">
    <div class="dialog-container" @click.stop>
      <div class="dialog-header">
        <h3 class="dialog-title">
          <RiPaletteLine size="18" class="dialog-title-icon" />
          {{ t('ui.colorMark.title') }}
        </h3>
        <button class="close-btn" @click="$emit('close')" :title="t('ui.close')" :aria-label="t('ui.close')">
          <RiCloseLine size="16" />
        </button>
      </div>
      
      <div class="dialog-body">
        <div class="request-info" v-if="request">
          <div class="info-row">
            <span class="label">{{ t('ui.colorMark.request') }}</span>
            <span class="value">{{ request.method }} {{ request.host }}{{ requestTarget(request) }}</span>
          </div>
          <div class="info-row">
            <span class="label">{{ t('ui.colorMark.status') }}</span>
            <span class="value">{{ request.statusCode }}</span>
          </div>
        </div>
        
        <div class="color-selection-section">
          <label class="input-label">{{ t('ui.colorMark.selectColor') }}</label>
          <div class="color-grid">
            <div
              v-for="color in colorOptions"
              :key="color.value"
              class="color-option"
              :class="{ 'selected': selectedColor === color.value }"
              @click="selectedColor = color.value"
            >
              <div
                class="color-circle"
                :style="{ backgroundColor: color.color }"
              ></div>
              <span class="color-label">{{ colorMarkLabel(color.value) }}</span>
            </div>
          </div>
        </div>
        
        <div class="preview-section" v-if="selectedColor !== 'none'">
          <label class="input-label">{{ t('ui.colorMark.preview') }}</label>
          <div class="preview-request" :class="`color-${selectedColor}`">
            <span class="preview-method">{{ request?.method || 'GET' }}</span>
            <span class="preview-url">{{ request?.host || 'example.com' }}{{ request?.path || '/path' }}</span>
            <span class="preview-status">{{ request?.statusCode || '200' }}</span>
          </div>
        </div>
      </div>
      
      <div class="dialog-footer">
        <button class="btn btn-secondary" @click="$emit('close')">
          <RiCloseLine size="14" />
          {{ t('common.cancel') }}
        </button>
        <button class="btn btn-primary" @click="handleSave">
          <RiCheckLine size="14" />
          {{ t('common.apply') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, watch } from 'vue'

const { t } = useI18n()
import { RiPaletteLine, RiCloseLine, RiCheckLine } from '@remixicon/vue'
import type { RequestItem } from '../../services/api'
import { COLOR_MARK_OPTIONS, colorMarkLabel } from '@/utils/colorMarks'
import { requestTarget } from '@/utils/requestTarget'

interface Props {
  show: boolean
  request: RequestItem | null
  initialColor?: string
}

interface Emits {
  (e: 'close'): void
  (e: 'save', color: string): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

const selectedColor = ref('none')

const colorOptions = COLOR_MARK_OPTIONS

// 监听props变化，初始化颜色选择
watch(() => props.show, (show) => {
  if (show) {
    selectedColor.value = props.initialColor || 'none'
  }
})

const handleSave = () => {
  emit('save', selectedColor.value)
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
  background: white;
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
  border-bottom: 1px solid #e5e7eb;
  background: #f8fafc;
}

.dialog-title {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 600;
  color: #1f2937;
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.dialog-title-icon {
  color: #3b82f6;
}

.close-btn {
  background: none;
  border: none;
  padding: 0.5rem;
  border-radius: 0.375rem;
  color: #6b7280;
  cursor: pointer;
  transition: all 0.15s ease;
}

.close-btn:hover {
  background: #f3f4f6;
  color: #374151;
}

.dialog-body {
  padding: 1.5rem;
  flex: 1;
  overflow-y: auto;
}

.request-info {
  background: #f8fafc;
  border: 1px solid #e5e7eb;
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
  color: #6b7280;
  min-width: 4rem;
}

.value {
  color: #1f2937;
  word-break: break-all;
}

.color-selection-section {
  margin-bottom: 1.5rem;
}

.input-label {
  font-weight: 500;
  color: #374151;
  margin-bottom: 1rem;
  display: block;
}

.color-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.75rem;
}

.color-option {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem;
  border: 2px solid transparent;
  border-radius: 0.5rem;
  cursor: pointer;
  transition: all 0.15s ease;
}

.color-option:hover {
  background: #f8fafc;
}

.color-option.selected {
  border-color: #3b82f6;
  background: #eff6ff;
}

.color-circle {
  width: 2rem;
  height: 2rem;
  border-radius: 50%;
  border: 2px solid #e5e7eb;
  transition: transform 0.15s ease;
}

.color-option.selected .color-circle {
  transform: scale(1.1);
  border-color: #3b82f6;
}

.color-label {
  font-size: 0.75rem;
  font-weight: 500;
  color: #6b7280;
  text-align: center;
}

.preview-section {
  margin-bottom: 1rem;
}

.preview-request {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem;
  border-radius: 0.5rem;
  border: 1px solid #e5e7eb;
  font-size: 0.875rem;
}

.preview-method {
  font-weight: 600;
  padding: 0.25rem 0.5rem;
  border-radius: 0.25rem;
  background: #f3f4f6;
  color: #374151;
}

.preview-url {
  flex: 1;
  color: #1f2937;
}

.preview-status {
  font-weight: 500;
  color: #059669;
}

/* 颜色标记样式 */
.color-red { background: linear-gradient(90deg, #fef2f2 0%, transparent 100%); border-left: 4px solid #ef4444; }
.color-orange { background: linear-gradient(90deg, #fff7ed 0%, transparent 100%); border-left: 4px solid #f97316; }
.color-yellow { background: linear-gradient(90deg, #fefce8 0%, transparent 100%); border-left: 4px solid #eab308; }
.color-green { background: linear-gradient(90deg, #f0fdf4 0%, transparent 100%); border-left: 4px solid #22c55e; }
.color-blue { background: linear-gradient(90deg, #eff6ff 0%, transparent 100%); border-left: 4px solid #3b82f6; }
.color-purple { background: linear-gradient(90deg, #faf5ff 0%, transparent 100%); border-left: 4px solid #a855f7; }
.color-pink { background: linear-gradient(90deg, #fdf2f8 0%, transparent 100%); border-left: 4px solid #ec4899; }
.color-gray { background: linear-gradient(90deg, #f9fafb 0%, transparent 100%); border-left: 4px solid #6b7280; }

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 1.25rem 1.5rem;
  border-top: 1px solid #e5e7eb;
  background: #f8fafc;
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

.btn-secondary {
  background: white;
  color: #6b7280;
  border-color: #d1d5db;
}

.btn-secondary:hover {
  background: #f9fafb;
  border-color: #9ca3af;
}

.btn-primary {
  background: #3b82f6;
  color: white;
  border-color: #3b82f6;
}

.btn-primary:hover {
  background: #2563eb;
  border-color: #2563eb;
}
</style>
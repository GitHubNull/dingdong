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

.color-selection-section {
  margin-bottom: 1.5rem;
}

.input-label {
  font-weight: 500;
  color: rgb(var(--c-gray-700));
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
  background: rgb(var(--c-slate-50));
}

.color-option.selected {
  border-color: rgb(var(--c-blue-500));
  background: rgb(var(--c-blue-50));
}

.color-circle {
  width: 2rem;
  height: 2rem;
  border-radius: 50%;
  border: 2px solid rgb(var(--c-gray-200));
  transition: transform 0.15s ease;
}

.color-option.selected .color-circle {
  transform: scale(1.1);
  border-color: rgb(var(--c-blue-500));
}

.color-label {
  font-size: 0.75rem;
  font-weight: 500;
  color: rgb(var(--c-gray-500));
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
  border: 1px solid rgb(var(--c-gray-200));
  font-size: 0.875rem;
}

.preview-method {
  font-weight: 600;
  padding: 0.25rem 0.5rem;
  border-radius: 0.25rem;
  background: rgb(var(--c-gray-100));
  color: rgb(var(--c-gray-700));
}

.preview-url {
  flex: 1;
  color: rgb(var(--c-gray-800));
}

.preview-status {
  font-weight: 500;
  color: rgb(var(--c-emerald-600));
}

/* 颜色标记样式 */
.color-red { background: linear-gradient(90deg, rgb(var(--c-red-50)) 0%, transparent 100%); border-left: 4px solid rgb(var(--c-red-500)); }
.color-orange { background: linear-gradient(90deg, rgb(var(--c-orange-50)) 0%, transparent 100%); border-left: 4px solid rgb(var(--c-orange-500)); }
.color-yellow { background: linear-gradient(90deg, rgb(var(--c-yellow-50)) 0%, transparent 100%); border-left: 4px solid rgb(var(--c-yellow-500)); }
.color-green { background: linear-gradient(90deg, rgb(var(--c-green-50)) 0%, transparent 100%); border-left: 4px solid rgb(var(--c-green-500)); }
.color-blue { background: linear-gradient(90deg, rgb(var(--c-blue-50)) 0%, transparent 100%); border-left: 4px solid rgb(var(--c-blue-500)); }
.color-purple { background: linear-gradient(90deg, rgb(var(--c-purple-50)) 0%, transparent 100%); border-left: 4px solid rgb(var(--c-purple-500)); }
.color-pink { background: linear-gradient(90deg, rgb(var(--c-pink-50)) 0%, transparent 100%); border-left: 4px solid rgb(var(--c-pink-500)); }
.color-gray { background: linear-gradient(90deg, rgb(var(--c-gray-50)) 0%, transparent 100%); border-left: 4px solid rgb(var(--c-gray-500)); }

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

.btn-secondary {
  background: rgb(var(--c-white));
  color: rgb(var(--c-gray-500));
  border-color: rgb(var(--c-gray-300));
}

.btn-secondary:hover {
  background: rgb(var(--c-gray-50));
  border-color: rgb(var(--c-gray-400));
}

.btn-primary {
  background: rgb(var(--c-blue-500));
  color: rgb(var(--c-on-accent));
  border-color: rgb(var(--c-blue-500));
}

.btn-primary:hover {
  background: rgb(var(--c-blue-600));
  border-color: rgb(var(--c-blue-600));
}
</style>
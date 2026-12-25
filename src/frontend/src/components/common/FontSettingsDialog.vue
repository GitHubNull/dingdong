<!--
  字体设置对话框组件
  提供字体族、大小、行高等配置
-->
<template>
  <GModal
    v-model="localShow"
    :title="t('common.font.title')"
    size="medium"
    :width="500"
    @close="handleClose"
  >
    <div class="space-y-4">
      <!-- 字体族 -->
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-2">{{ t('common.font.family') }}</label>
        <GSelect 
          v-model="localSettings.family" 
          :options="fontFamilyOptions"
          @change="handleChange"
        />
      </div>
      
      <!-- 字体大小 -->
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-2">{{ t('common.font.size', { value: localSettings.size }) }}</label>
        <input 
          type="range" 
          v-model.number="localSettings.size"
          min="10" 
          max="24" 
          step="1"
          class="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
          @input="handleChange"
        />
      </div>
      
      <!-- 行高 -->
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-2">{{ t('common.font.lineHeight', { value: localSettings.lineHeight }) }}</label>
        <input 
          type="range" 
          v-model.number="localSettings.lineHeight"
          min="1.0" 
          max="2.0" 
          step="0.1"
          class="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
          @input="handleChange"
        />
      </div>
      
      <!-- 预览 -->
      <div>
        <label class="block text-sm font-medium text-gray-700 mb-2">{{ t('common.font.preview') }}</label>
        <div 
          class="p-3 bg-gray-50 border border-gray-200 rounded font-mono text-sm"
          :style="{
            fontFamily: localSettings.family,
            fontSize: localSettings.size + 'px',
            lineHeight: localSettings.lineHeight
          }"
        >
          GET /api/users HTTP/1.1<br>
          Host: example.com<br>
          Content-Type: application/json<br>
          {<br>
          &nbsp;&nbsp;"name": "John Doe",<br>
          &nbsp;&nbsp;"email": "john@example.com"<br>
          }
        </div>
      </div>
    </div>
    
    <template #footer>
      <div class="flex justify-end gap-3">
        <GButton variant="secondary" @click="handleReset">{{ t('common.font.reset') }}</GButton>
        <GButton variant="primary" @click="handleSave">{{ t('common.font.save') }}</GButton>
      </div>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { reactive, computed } from 'vue'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import { CODE_FONT_FAMILY_OPTIONS, DEFAULT_CODE_FONT } from '@/stores/codeFontModel'

// Props
interface Props {
  modelValue: boolean
  settings: {
    family: string
    size: number
    lineHeight: number
  }
}

const { t } = useI18n()

const props = defineProps<Props>()

// Emits
interface Emits {
  (e: 'update:modelValue', value: boolean): void
  (e: 'update', settings: typeof props.settings): void
  (e: 'close'): void
}

const emit = defineEmits<Emits>()

// 字体选项
const fontFamilyOptions = computed(() => [
  ...CODE_FONT_FAMILY_OPTIONS,
  { label: t('common.font.systemDefault'), value: 'monospace' }
])

// 本地设置状态
const localShow = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
})

const localSettings = reactive({
  family: props.settings.family,
  size: props.settings.size,
  lineHeight: props.settings.lineHeight
})

// 默认设置
const defaultSettings = DEFAULT_CODE_FONT

// 事件处理
const handleChange = () => {
  emit('update', { ...localSettings })
}

const handleClose = () => {
  localShow.value = false
  emit('close')
}

const handleReset = () => {
  Object.assign(localSettings, defaultSettings)
  handleChange()
}

const handleSave = () => {
  emit('update', { ...localSettings })
  localShow.value = false
  emit('close')
}
</script>

<style scoped>
.font-settings-overlay {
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

.font-settings-dialog {
  background: rgb(var(--c-white));
  border-radius: 0.5rem;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2);
  width: 480px;
  max-width: 90vw;
  max-height: 90vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.dialog-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  border-bottom: 1px solid rgb(var(--c-slate-200));
  background: rgb(var(--c-slate-50));
}

.dialog-header h3 {
  margin: 0;
  color: rgb(var(--c-gray-800));
  font-size: 1.125rem;
  font-weight: 600;
}

.close-btn {
  background: none;
  border: none;
  color: rgb(var(--c-gray-500));
  cursor: pointer;
  padding: 0.25rem;
  border-radius: 0.25rem;
  transition: all 0.15s ease;
}

.close-btn:hover {
  color: rgb(var(--c-gray-700));
  background: rgb(var(--c-gray-100));
}

.dialog-content {
  padding: 1.5rem;
  flex: 1;
  overflow-y: auto;
}

.setting-group {
  margin-bottom: 1.5rem;
}

.setting-group:last-child {
  margin-bottom: 0;
}

.setting-group label {
  display: block;
  margin-bottom: 0.5rem;
  color: rgb(var(--c-gray-700));
  font-weight: 500;
  font-size: 0.875rem;
}

.setting-group select {
  width: 100%;
  padding: 0.5rem 0.75rem;
  border: 1px solid rgb(var(--c-gray-300));
  border-radius: 0.375rem;
  background: rgb(var(--c-white));
  color: rgb(var(--c-gray-700));
  font-size: 0.875rem;
  transition: border-color 0.15s ease;
}

.setting-group select:focus {
  outline: none;
  border-color: rgb(var(--c-blue-500));
  box-shadow: 0 0 0 3px rgb(var(--c-blue-500) / 0.1);
}

.setting-group input[type="range"] {
  width: 100%;
  height: 6px;
  border-radius: 3px;
  background: rgb(var(--c-gray-200));
  outline: none;
  -webkit-appearance: none;
}

.setting-group input[type="range"]::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: rgb(var(--c-blue-500));
  cursor: pointer;
  border: 2px solid white;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
}

.setting-group input[type="range"]::-moz-range-thumb {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: rgb(var(--c-blue-500));
  cursor: pointer;
  border: 2px solid white;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
}

.preview-section {
  margin-top: 2rem;
  padding-top: 1.5rem;
  border-top: 1px solid rgb(var(--c-gray-200));
}

.preview-text {
  background: rgb(var(--c-gray-800));
  color: rgb(var(--c-gray-50));
  padding: 1rem;
  border-radius: 0.375rem;
  border: 1px solid rgb(var(--c-gray-700));
  white-space: pre;
  overflow-x: auto;
}

.dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding: 1rem 1.5rem;
  border-top: 1px solid rgb(var(--c-slate-200));
  background: rgb(var(--c-slate-50));
}

.btn-secondary, .btn-primary {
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
  color: rgb(var(--c-gray-700));
  border-color: rgb(var(--c-gray-300));
}

.btn-secondary:hover {
  background: rgb(var(--c-gray-50));
  border-color: rgb(var(--c-gray-400));
}

.btn-primary {
  background: rgb(var(--c-blue-500));
  color: rgb(var(--c-on-accent));
}

.btn-primary:hover {
  background: rgb(var(--c-blue-600));
}
</style>
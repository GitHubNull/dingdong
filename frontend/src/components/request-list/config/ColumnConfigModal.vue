<template>
  <div v-if="show" class="modal-overlay" @click="handleOverlayClick">
    <div class="modal-content" @click.stop>
      <div class="modal-header">
        <h3>列显示配置</h3>
        <button class="close-btn" @click="close" title="关闭" aria-label="关闭">
          <RiCloseLine size="18" />
        </button>
      </div>
      
      <div class="modal-body">
        <!-- 字段显示配置 -->
        <div class="config-section">
          <h4>字段显示配置 <span class="hint">(顺序调整请直接在表头拖拽)</span></h4>
          <div class="config-stats">
            <div class="stat-item">
              <span class="stat-label">总字段数:</span>
              <span class="stat-value">{{ REQUEST_COLUMNS.length }}</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">已显示:</span>
              <span class="stat-value">{{ visibleColumnCount }}</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">必选字段:</span>
              <span class="stat-value">{{ REQUIRED_COLUMNS.length }}</span>
            </div>
          </div>
          <div class="info-notice">
            <RiInformationLine size="16" />
            <span>数据序号、请求方法、主机、目标端口、URL 为必选字段，不可隐藏</span>
          </div>
          <div class="column-list">
            <div 
              v-for="column in orderedColumns" 
              :key="column.key"
              class="column-item"
            >
              <div class="column-info">
                <div class="column-name">
                  {{ column.label }}
                  <span v-if="isRequiredColumn(column.key)" class="required-badge">必选</span>
                </div>
                <div class="column-key">{{ column.key }}</div>
                <div v-if="column.description" class="column-description">
                  {{ column.description }}
                </div>
              </div>
              
              <div class="column-controls">
                <label class="visibility-toggle" :class="{ 'disabled': isRequiredColumn(column.key) }">
                  <input 
                    type="checkbox" 
                    :checked="localVisibleColumns[column.key] !== false"
                    :disabled="isRequiredColumn(column.key)"
                    @change="toggleColumnVisibility(column.key, $event)"
                  />
                  <span class="toggle-text">
                    {{ isRequiredColumn(column.key) ? '必选' : '显示' }}
                  </span>
                </label>
              </div>
            </div>
          </div>
        </div>
        
        <!-- 预设配置 -->
        <div class="config-section">
          <h4>快速配置</h4>
          <div class="preset-grid">
            <div 
              v-for="preset in presets" 
              :key="preset.name"
              class="preset-card"
              @click="applyPreset(preset)"
            >
              <div class="preset-name">{{ preset.name }}</div>
              <div class="preset-description">{{ preset.description }}</div>
            </div>
          </div>
        </div>
        
        <!-- 显示模式选择 -->
        <div class="config-section">
          <h4>显示模式</h4>
          <div class="mode-selector">
            <label 
              v-for="mode in displayModes" 
              :key="mode.value"
              class="mode-option"
              :class="{ active: currentMode === mode.value }"
            >
              <input 
                type="radio" 
                :value="mode.value"
                v-model="currentMode"
                @change="updateDisplayMode"
              />
              <span class="mode-label">{{ mode.label }}</span>
              <span class="mode-desc">{{ mode.description }}</span>
            </label>
          </div>
        </div>
      </div>
      
      <div class="modal-footer">
        <button class="btn btn-secondary" @click="resetToDefault">
          重置默认
        </button>
        <button class="btn btn-warning" @click="clearStoredConfig">
          清空配置
        </button>
        <button class="btn btn-primary" @click="save">
          保存配置
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { RiCloseLine, RiInformationLine } from '@remixicon/vue'
import { REQUEST_COLUMNS, REQUIRED_COLUMNS, getColumnStats, type ColumnDefinition, type WidthMode } from './columnDefinitions'

interface Props {
  show: boolean
  visibleColumns: Record<string, boolean>
  columnOrder?: string[]
  currentDisplayMode?: WidthMode
}

interface Emits {
  (e: 'close'): void
  (e: 'update:visible-columns', value: Record<string, boolean>): void
  (e: 'update:display-mode', value: WidthMode): void
}

const props = withDefaults(defineProps<Props>(), {
  columnOrder: () => REQUEST_COLUMNS.map(col => col.key),
  currentDisplayMode: 'standard'
})

const emit = defineEmits<Emits>()

// 响应式数据
const localVisibleColumns = ref<Record<string, boolean>>({})
const currentMode = ref<WidthMode>('standard')

// 使用统一的必选字段定义

// 检查是否为必选字段
const isRequiredColumn = (key: string): boolean => {
  return REQUIRED_COLUMNS.includes(key)
}

// 初始化数据
const initLocalData = () => {
  // 从 props 初始化数据
  if (props.visibleColumns && typeof props.visibleColumns === 'object') {
    localVisibleColumns.value = { ...props.visibleColumns }
  } else {
    // 默认显示所有列
    REQUEST_COLUMNS.forEach(col => {
      localVisibleColumns.value[col.key] = true
    })
  }
  
  // 确保必选字段始终显示
  REQUIRED_COLUMNS.forEach(key => {
    localVisibleColumns.value[key] = true
  })
  
  if (props.currentDisplayMode) {
    currentMode.value = props.currentDisplayMode
  }
}

// 立即初始化
initLocalData()

// 根据顺序排列的列
const orderedColumns = computed(() => {
  try {
    const columnMap = new Map(REQUEST_COLUMNS.map(col => [col.key, col]))
    const order = props.columnOrder || REQUEST_COLUMNS.map(col => col.key)
    return order
      .map(key => columnMap.get(key))
      .filter((col): col is ColumnDefinition => Boolean(col))
  } catch (error) {
    console.error('Error in orderedColumns computed:', error)
    return REQUEST_COLUMNS
  }
})

// 可见字段数量统计
const visibleColumnCount = computed(() => {
  return Object.values(localVisibleColumns.value).filter(visible => visible === true).length
})

// 预设配置 - 根据实际使用场景优化
const presets = [
  {
    name: '极简模式',
    description: '仅显示最核心的字段，适合窄屏或快速浏览',
    visibleColumns: REQUEST_COLUMNS.reduce((acc, col) => {
      acc[col.key] = col.visibility === 'minimal'
      return acc
    }, {} as Record<string, boolean>)
  },
  {
    name: '紧凑模式', 
    description: '显示核心字段和基本信息，适合日常使用',
    visibleColumns: REQUEST_COLUMNS.reduce((acc, col) => {
      acc[col.key] = ['minimal', 'compact'].includes(col.visibility)
      return acc
    }, {} as Record<string, boolean>)
  },
  {
    name: '标准模式',
    description: '显示大部分常用字段，平衡信息量和界面整洁度',
    visibleColumns: REQUEST_COLUMNS.reduce((acc, col) => {
      acc[col.key] = ['minimal', 'compact', 'standard'].includes(col.visibility)
      return acc
    }, {} as Record<string, boolean>)
  },
  {
    name: '调试模式',
    description: '显示所有技术字段，适合深度分析和调试',
    visibleColumns: REQUEST_COLUMNS.reduce((acc, col) => {
      acc[col.key] = true
      return acc
    }, {} as Record<string, boolean>)
  }
]

// 显示模式选项
const displayModes = [
  { value: 'minimal' as WidthMode, label: '最小', description: '仅显示核心字段' },
  { value: 'compact' as WidthMode, label: '紧凑', description: '显示常用字段' },
  { value: 'standard' as WidthMode, label: '标准', description: '显示大部分字段' },
  { value: 'extended' as WidthMode, label: '扩展', description: '显示更多字段' },
  { value: 'full' as WidthMode, label: '完整', description: '显示所有字段' }
]

// 初始化检查函数简化
const initializeData = () => {
  try {
    initLocalData() // 重用初始化函数
    console.log('ColumnConfigModal initialized successfully')
    
    // 调试列配置信息
    const stats = getColumnStats()
    console.log('列配置统计:', stats)
    console.log('配置弹窗可见列数:', visibleColumnCount.value)
    console.log('实际列定义数:', REQUEST_COLUMNS.length)
  } catch (error) {
    console.error('Error initializing ColumnConfigModal:', error)
  }
}

// 监听props变化
watch(() => props.show, (newVal) => {
  console.log('ColumnConfigModal show prop changed:', newVal)
  if (newVal) {
    // 每次打开时重新初始化数据
    initializeData()
    // 更新本地状态
    if (props.visibleColumns) {
      localVisibleColumns.value = { ...props.visibleColumns }
    }
    if (props.currentDisplayMode) {
      currentMode.value = props.currentDisplayMode
    }
  }
})

watch(() => props.visibleColumns, (newVal) => {
  console.log('Props visibleColumns changed:', newVal)
  if (newVal && typeof newVal === 'object') {
    localVisibleColumns.value = { ...newVal }
  }
}, { deep: true, immediate: true })



watch(() => props.currentDisplayMode, (newVal) => {
  currentMode.value = newVal
})


// 列可见性切换
const toggleColumnVisibility = (key: string, event: Event) => {
  // 阻止必选字段被取消选择
  if (isRequiredColumn(key)) {
    console.warn(`字段 ${key} 是必选字段，不能隐藏`)
    return
  }
  
  const target = event.target as HTMLInputElement
  localVisibleColumns.value[key] = target.checked
}


// 应用预设
const applyPreset = (preset: typeof presets[0]) => {
  localVisibleColumns.value = { ...preset.visibleColumns }
  // 确保必选字段始终显示
  REQUIRED_COLUMNS.forEach(key => {
    localVisibleColumns.value[key] = true
  })
}

// 更新显示模式
const updateDisplayMode = () => {
  console.log('在模态框中更新显示模式:', currentMode.value)
  // 根据显示模式自动调整可见列
  const modeOrder = ['minimal', 'compact', 'standard', 'extended', 'full']
  const currentIndex = modeOrder.indexOf(currentMode.value)
  
  const newVisibleColumns: Record<string, boolean> = {}
  REQUEST_COLUMNS.forEach(col => {
    const colIndex = modeOrder.indexOf(col.visibility)
    newVisibleColumns[col.key] = colIndex <= currentIndex
  })
  
  // 确保必选字段始终显示
  REQUIRED_COLUMNS.forEach(key => {
    newVisibleColumns[key] = true
  })
  
  localVisibleColumns.value = newVisibleColumns
  console.log('自动应用显示模式配置:', newVisibleColumns)
}

// 重置为默认配置
const resetToDefault = () => {
  localVisibleColumns.value = REQUEST_COLUMNS.reduce((acc, col) => {
    acc[col.key] = true
    return acc
  }, {} as Record<string, boolean>)
  
  currentMode.value = 'standard'
}

// 清空存储的配置
const clearStoredConfig = () => {
  try {
    localStorage.removeItem('requestList.columnOrder')
    localStorage.removeItem('requestList.visibleColumns')
    localStorage.removeItem('requestList.displayMode')
    console.log('已清空所有存储的列配置')
    alert('配置已清空，刷新页面后生效')
  } catch (error) {
    console.warn('清空配置失败:', error)
  }
}

// 保存配置
const save = () => {
  console.log('保存列配置:', {
    visibleColumns: localVisibleColumns.value,
    displayMode: currentMode.value
  })
  
  emit('update:visible-columns', { ...localVisibleColumns.value })
  emit('update:display-mode', currentMode.value)
  close()
}

// 关闭模态框
const close = () => {
  emit('close')
}

// 处理遮罩点击
const handleOverlayClick = (event: Event) => {
  if (event.target === event.currentTarget) {
    close()
  }
}
</script>

<style scoped>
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

.modal-content {
  background: white;
  border-radius: 8px;
  width: 90%;
  max-width: 800px;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1rem 1.5rem;
  border-bottom: 1px solid #e2e8f0;
}

.modal-header h3 {
  margin: 0;
  color: #1f2937;
}

.close-btn {
  background: none;
  border: none;
  font-size: 1.2rem;
  color: #6b7280;
  cursor: pointer;
  padding: 0.25rem;
  border-radius: 4px;
  transition: all 0.15s ease;
}

.close-btn:hover {
  background: #f3f4f6;
  color: #374151;
}

.modal-body {
  flex: 1;
  padding: 1.5rem;
  overflow-y: auto;
}

.config-section {
  margin-bottom: 2rem;
}

.config-section h4 {
  margin: 0 0 1rem 0;
  color: #374151;
  font-size: 1rem;
  font-weight: 600;
}

.hint {
  font-size: 0.875rem;
  color: #6b7280;
  font-weight: 400;
}

.config-stats {
  display: flex;
  gap: 1.5rem;
  margin-bottom: 1rem;
  padding: 0.75rem;
  background: #f8fafc;
  border-radius: 4px;
  border: 1px solid #e2e8f0;
}

.stat-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.stat-label {
  font-size: 0.875rem;
  color: #6b7280;
}

.stat-value {
  font-weight: 600;
  color: #374151;
  background: white;
  padding: 0.125rem 0.5rem;
  border-radius: 0.25rem;
  border: 1px solid #d1d5db;
  font-family: 'Courier New', monospace;
}

.column-list {
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  background: #f8fafc;
}

.column-item {
  display: flex;
  align-items: center;
  padding: 0.75rem;
  border-bottom: 1px solid #e2e8f0;
  background: white;
  transition: all 0.15s ease;
}

.column-item:last-child {
  border-bottom: none;
}

.column-item:hover {
  background: #f8fafc;
}

.column-info {
  flex: 1;
  min-width: 0;
}

.column-name {
  font-weight: 500;
  color: #374151;
  margin-bottom: 0.25rem;
}

.column-key {
  font-size: 0.75rem;
  color: #6b7280;
  font-family: 'Courier New', monospace;
}

.column-description {
  font-size: 0.75rem;
  color: #9ca3af;
  margin-top: 0.25rem;
  line-height: 1.3;
}

.column-controls {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.visibility-toggle {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
}

.toggle-text {
  font-size: 0.875rem;
  color: #374151;
}

.visibility-toggle.disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.visibility-toggle.disabled input[type="checkbox"] {
  cursor: not-allowed;
}

.visibility-toggle.disabled .toggle-text {
  color: #9ca3af;
  font-weight: 500;
}


.preset-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 0.75rem;
}

.preset-card {
  padding: 0.75rem;
  border: 1px solid #e2e8f0;
  border-radius: 6px;
  background: white;
  cursor: pointer;
  transition: all 0.15s ease;
}

.preset-card:hover {
  background: #f8fafc;
  border-color: #3b82f6;
  box-shadow: 0 2px 4px rgba(59, 130, 246, 0.1);
}

.preset-name {
  font-weight: 500;
  color: #374151;
  margin-bottom: 0.25rem;
}

.preset-description {
  font-size: 0.75rem;
  color: #6b7280;
  line-height: 1.3;
}

.mode-selector {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.mode-option {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.15s ease;
}

.mode-option:hover {
  background: #f8fafc;
  border-color: #d1d5db;
}

.mode-option.active {
  background: #eff6ff;
  border-color: #3b82f6;
}

.mode-label {
  font-weight: 500;
  color: #374151;
  min-width: 60px;
}

.mode-desc {
  font-size: 0.875rem;
  color: #6b7280;
}

.modal-footer {
  display: flex;
  justify-content: space-between;
  padding: 1rem 1.5rem;
  border-top: 1px solid #e2e8f0;
  background: #f8fafc;
}

.btn {
  padding: 0.5rem 1rem;
  border-radius: 4px;
  border: none;
  cursor: pointer;
  font-size: 0.875rem;
  transition: all 0.15s ease;
}

.btn-secondary {
  background: #e5e7eb;
  color: #374151;
}

.btn-secondary:hover {
  background: #d1d5db;
}

.btn-primary {
  background: #3b82f6;
  color: white;
}

.btn-primary:hover {
  background: #2563eb;
}

.btn-warning {
  background: #f59e0b;
  color: white;
}

.btn-warning:hover {
  background: #d97706;
}

.info-notice {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem;
  background: #fef3c7;
  border: 1px solid #f59e0b;
  border-radius: 4px;
  font-size: 0.875rem;
  color: #92400e;
  margin-bottom: 1rem;
}

.info-notice svg {
  color: #f59e0b;
  flex-shrink: 0;
}

.required-badge {
  display: inline-block;
  margin-left: 0.5rem;
  padding: 0.125rem 0.375rem;
  background: #ef4444;
  color: white;
  font-size: 0.625rem;
  font-weight: 600;
  border-radius: 0.25rem;
  text-transform: uppercase;
}
</style>
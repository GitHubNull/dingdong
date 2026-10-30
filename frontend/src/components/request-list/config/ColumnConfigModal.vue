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
        <!-- 预设配置 -->
        <div class="config-section">
          <h4>快速配置</h4>
          <div class="preset-grid">
            <div
              v-for="preset in presets"
              :key="preset.name"
              class="preset-card"
              :class="{ active: activePreset === preset.name }"
              role="button"
              :aria-pressed="activePreset === preset.name"
              tabindex="0"
              @click="applyPreset(preset)"
              @keydown.enter="applyPreset(preset)"
              @keydown.space.prevent="applyPreset(preset)"
            >
              <div class="preset-name">
                {{ preset.name }}
                <RiCheckboxCircleFill v-if="activePreset === preset.name" size="14" class="preset-check" />
              </div>
              <div class="preset-description">{{ preset.description }}</div>
            </div>
          </div>
        </div>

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
            <span>数据序号、URL 为必选字段，不可隐藏</span>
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
import { computed } from 'vue'
import { RiCheckboxCircleFill, RiCloseLine, RiInformationLine } from '@remixicon/vue'
import { REQUEST_COLUMNS, REQUIRED_COLUMNS } from './columnDefinitions'
import { useColumnConfigState } from './useColumnConfigState'

interface Props {
  show: boolean
  visibleColumns: Record<string, boolean>
  columnOrder?: string[]
}

interface Emits {
  (e: 'close'): void
  (e: 'update:visible-columns', value: Record<string, boolean>): void
}

const props = withDefaults(defineProps<Props>(), {
  columnOrder: () => REQUEST_COLUMNS.map(col => col.key)
})

const emit = defineEmits<Emits>()

const {
  localVisibleColumns,
  isRequiredColumn,
  orderedColumns,
  visibleColumnCount,
  toggleColumnVisibility,
  applyPreset,
  resetToDefault,
  clearStoredConfig
} = useColumnConfigState({
  show: () => props.show,
  visibleColumns: () => props.visibleColumns,
  columnOrder: () => props.columnOrder,
  columns: () => REQUEST_COLUMNS,
  requiredColumns: () => REQUIRED_COLUMNS,
  storageKeys: () => [
    'requestList.columnOrder',
    'requestList.visibleColumns',
    'requestList.displayMode'
  ],
  fallbackToAllColumns: false
})

// 预设配置 - 根据实际使用场景优化
const presets = [
  {
    name: '极简模式',
    description: '仅显示序列与 URL，适合窄屏或快速浏览',
    visibleColumns: REQUEST_COLUMNS.reduce((acc, col) => {
      acc[col.key] = ['dataSequence', 'url'].includes(col.key)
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

// 当前勾选状态命中的预设，用于高亮
const activePreset = computed(() => {
  const required = new Set(REQUIRED_COLUMNS)
  const match = presets.find(preset =>
    REQUEST_COLUMNS.every(col => {
      const expected = required.has(col.key) ? true : preset.visibleColumns[col.key] !== false
      return expected === (localVisibleColumns.value[col.key] !== false)
    })
  )
  return match?.name ?? ''
})

// 保存配置
const save = () => {
  emit('update:visible-columns', { ...localVisibleColumns.value })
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

<style scoped src="./ColumnConfigModal.styles.css"></style>

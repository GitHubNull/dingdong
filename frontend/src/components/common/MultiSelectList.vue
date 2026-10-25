<template>
  <div class="multi-select-list">
    <!-- 顶部工具栏 -->
    <div class="list-toolbar">
      <!-- 左侧选择控制 -->
      <div class="selection-controls">
        <label class="select-all-checkbox">
          <input 
            type="checkbox" 
            v-model="selectAllState"
            @change="handleSelectAll"
            :indeterminate="isIndeterminate"
          />
          <span class="checkmark"></span>
          <span class="select-count" v-if="selectedIds.size > 0">
            已选 {{ selectedIds.size }} 项
          </span>
        </label>
        
        <!-- 批量操作按钮 -->
        <div class="batch-actions" v-if="selectedIds.size > 0 && config.showBatchActions">
          <button 
            v-for="action in config.batchActions" 
            :key="action.key"
            class="action-btn"
            :class="action.class"
            @click="handleBatchAction(action)"
          >
            <component :is="resolveActionIcon(action.icon)" size="14" />
            {{ action.label }}
          </button>
        </div>
      </div>

      <!-- 右侧控制按钮 -->
      <div class="list-controls" v-if="config.showListControls">
        <button 
          v-for="control in config.listControls" 
          :key="control.key"
          class="control-btn"
          :class="control.class"
          @click="handleControlAction(control)"
        >
          <component :is="resolveActionIcon(control.icon)" size="14" />
          {{ control.label }}
        </button>
      </div>
    </div>

    <!-- 列表头部 -->
    <div class="list-header" v-if="config.showHeader">
      <div class="header-cell checkbox-cell">
        <input type="checkbox" v-model="selectAllState" @change="handleSelectAll"/>
      </div>
      <div 
        v-for="column in config.columns" 
        :key="column.key"
        class="header-cell"
        :class="column.class"
        :style="{ width: column.width }"
      >
        {{ column.label }}
      </div>
    </div>
    
    <!-- 列表内容 -->
    <div class="list-body">
      <div 
        v-for="item in items" 
        :key="getItemId(item)"
        class="list-row"
        :class="{ 
          'selected': selectedIds.has(getItemId(item)),
          'highlighted': selectedItem && getItemId(selectedItem) === getItemId(item)
        }"
        @click="handleItemClick(item, $event)"
        @contextmenu="handleContextMenu(item, $event)"
      >
        <!-- 复选框列 -->
        <div class="cell checkbox-cell">
          <input 
            type="checkbox" 
            :checked="selectedIds.has(getItemId(item))"
            @click.stop="toggleSelection(getItemId(item))"
          />
        </div>
        
        <!-- 数据列 -->
        <div 
          v-for="column in config.columns" 
          :key="column.key"
          class="cell"
          :class="column.class"
          :style="{ width: column.width }"
        >
          <slot 
            :name="`cell-${column.key}`" 
            :item="item" 
            :value="getItemValue(item, column.key)"
          >
            {{ getItemValue(item, column.key) }}
          </slot>
        </div>
      </div>
    </div>

    <!-- 右键菜单 -->
    <div 
      v-if="contextMenu.show"
      class="context-menu"
      :style="{ left: contextMenu.x + 'px', top: contextMenu.y + 'px' }"
    >
      <div 
        v-for="action in config.contextMenuActions" 
        :key="action.key"
        class="context-menu-item"
        :class="{ disabled: action.disabled && action.disabled(contextMenu.item) }"
        @click="handleContextAction(action)"
      >
        <component :is="resolveActionIcon(action.icon)" size="14" />
        {{ action.label }}
      </div>
    </div>

    <!-- 空状态 -->
    <div v-if="items.length === 0" class="empty-state">
      <slot name="empty">
        <RiFileListLine size="32" class="empty-icon" />
        <p>{{ config.emptyText || '暂无数据' }}</p>
        <p class="empty-hint">{{ config.emptyHint || '' }}</p>
      </slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import type { Component } from 'vue'
import { RiFileListLine, RiDeleteBinLine, RiPlayLine, RiEditLine, RiAddLine, RiRefreshLine, RiDownloadLine, RiUploadLine } from '@remixicon/vue'

// 配置接口
interface ListConfig {
  showHeader?: boolean
  showBatchActions?: boolean
  showListControls?: boolean
  emptyText?: string
  emptyHint?: string
  columns: ColumnConfig[]
  batchActions?: ActionConfig[]
  listControls?: ActionConfig[]
  contextMenuActions?: ActionConfig[]
}

interface ColumnConfig {
  key: string
  label: string
  width?: string
  class?: string
}

interface ActionConfig {
  key: string
  label: string
  icon: string
  class?: string
  disabled?: (item: any) => boolean
}

// Props
const props = defineProps<{
  items: any[]
  config: ListConfig
  selectedItem?: any
  idField?: string
}>()

// Emits
const emit = defineEmits<{
  selectItem: [item: any]
  selectItems: [items: any[]]
  batchAction: [action: ActionConfig, items: any[]]
  controlAction: [action: ActionConfig]
  contextAction: [action: ActionConfig, item: any]
}>()

// 操作图标名映射（支持 fas fa-* 与关键字，未知名称回退为列表图标）
const actionIconMap: Record<string, Component> = {
  'fas fa-trash': RiDeleteBinLine,
  'fas fa-play': RiPlayLine,
  'fas fa-paper-plane': RiPlayLine,
  'fas fa-edit': RiEditLine,
  'fas fa-plus': RiAddLine,
  'fas fa-refresh': RiRefreshLine,
  'fas fa-download': RiDownloadLine,
  'fas fa-upload': RiUploadLine
}

const resolveActionIcon = (name: string): Component => {
  const key = name.toLowerCase()
  return actionIconMap[key] ?? RiFileListLine
}

// 响应式数据
const selectedIds = ref(new Set<string | number>())
const contextMenu = ref({
  show: false,
  x: 0,
  y: 0,
  item: null as any
})

// 计算属性
const selectAllState = computed({
  get() {
    if (props.items.length === 0) return false
    return selectedIds.value.size === props.items.length
  },
  set(value: boolean) {
    if (value) {
      selectedIds.value = new Set(props.items.map(item => getItemId(item)))
    } else {
      selectedIds.value.clear()
    }
  }
})

const isIndeterminate = computed(() => {
  return selectedIds.value.size > 0 && selectedIds.value.size < props.items.length
})

// 方法
const getItemId = (item: any) => {
  return item[props.idField || 'id']
}

const getItemValue = (item: any, key: string) => {
  return item[key]
}

const handleSelectAll = () => {
  const selectedItems = selectAllState.value 
    ? props.items 
    : []
  emit('selectItems', selectedItems)
}

const toggleSelection = (id: string | number) => {
  if (selectedIds.value.has(id)) {
    selectedIds.value.delete(id)
  } else {
    selectedIds.value.add(id)
  }
  updateSelectedItems()
}

const handleItemClick = (item: any, event: MouseEvent) => {
  // Ctrl+点击进行多选
  if (event.ctrlKey || event.metaKey) {
    toggleSelection(getItemId(item))
  } 
  // Shift+点击进行范围选择
  else if (event.shiftKey && props.selectedItem) {
    selectRange(getItemId(props.selectedItem), getItemId(item))
  } 
  // 普通点击
  else {
    emit('selectItem', item)
    selectedIds.value.clear()
    selectedIds.value.add(getItemId(item))
  }
}

const selectRange = (startId: string | number, endId: string | number) => {
  const startIndex = props.items.findIndex(item => getItemId(item) === startId)
  const endIndex = props.items.findIndex(item => getItemId(item) === endId)
  
  if (startIndex !== -1 && endIndex !== -1) {
    const [min, max] = [Math.min(startIndex, endIndex), Math.max(startIndex, endIndex)]
    for (let i = min; i <= max; i++) {
      selectedIds.value.add(getItemId(props.items[i]))
    }
    updateSelectedItems()
  }
}

const updateSelectedItems = () => {
  const selectedItems = props.items.filter(item => 
    selectedIds.value.has(getItemId(item))
  )
  emit('selectItems', selectedItems)
}

const handleBatchAction = (action: ActionConfig) => {
  const selectedItems = props.items.filter(item => 
    selectedIds.value.has(getItemId(item))
  )
  emit('batchAction', action, selectedItems)
}

const handleControlAction = (action: ActionConfig) => {
  emit('controlAction', action)
}

const handleContextMenu = (item: any, event: MouseEvent) => {
  if (!props.config.contextMenuActions || props.config.contextMenuActions.length === 0) {
    return
  }
  
  event.preventDefault()
  contextMenu.value = {
    show: true,
    x: event.clientX,
    y: event.clientY,
    item
  }
}

const handleContextAction = (action: ActionConfig) => {
  if (action.disabled && action.disabled(contextMenu.value.item)) {
    return
  }
  
  emit('contextAction', action, contextMenu.value.item)
  closeContextMenu()
}

const closeContextMenu = () => {
  contextMenu.value.show = false
}

// 生命周期
onMounted(() => {
  document.addEventListener('click', closeContextMenu)
})

onUnmounted(() => {
  document.removeEventListener('click', closeContextMenu)
})
</script>

<style scoped>
.multi-select-list {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: white;
}

.list-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid #e2e8f0;
  background: #f8fafc;
}

.selection-controls {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.select-all-checkbox {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
  font-size: 0.875rem;
  color: #374151;
}

.select-all-checkbox input[type="checkbox"] {
  margin: 0;
  cursor: pointer;
}

.select-count {
  color: #6b7280;
  font-size: 0.875rem;
}

.batch-actions {
  display: flex;
  gap: 0.5rem;
}

.action-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  border: none;
  border-radius: 4px;
  font-size: 0.875rem;
  cursor: pointer;
  transition: all 0.15s ease;
}

.action-btn.delete-btn {
  background: #ef4444;
  color: white;
}

.action-btn.delete-btn:hover {
  background: #dc2626;
}

.action-btn.repeater-btn {
  background: #3b82f6;
  color: white;
}

.action-btn.repeater-btn:hover {
  background: #2563eb;
}

.list-controls {
  display: flex;
  gap: 0.5rem;
}

.control-btn {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid #d1d5db;
  background: white;
  color: #6b7280;
  border-radius: 4px;
  font-size: 0.875rem;
  cursor: pointer;
  transition: all 0.15s ease;
}

.control-btn:hover {
  background: #f3f4f6;
  border-color: #9ca3af;
}

.list-header {
  display: flex;
  background: #f8fafc;
  border-bottom: 1px solid #e2e8f0;
  font-weight: 600;
  font-size: 0.75rem;
  color: #374151;
}

.list-body {
  flex: 1;
  overflow-y: auto;
}

.header-cell,
.cell {
  padding: 0.75rem 0.5rem;
  display: flex;
  align-items: center;
}

.checkbox-cell {
  width: 60px;
  justify-content: center;
}

.list-row {
  display: flex;
  border-bottom: 1px solid #f1f5f9;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.list-row:hover {
  background: #f8fafc;
}

.list-row.selected {
  background: #eff6ff;
  border-color: #3b82f6;
}

.list-row.highlighted {
  background: #fef3c7;
  border-color: #f59e0b;
}

.context-menu {
  position: fixed;
  background: white;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
  z-index: 1000;
  min-width: 150px;
}

.context-menu-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  font-size: 0.875rem;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.context-menu-item:hover:not(.disabled) {
  background: #f3f4f6;
}

.context-menu-item.disabled {
  color: #9ca3af;
  cursor: not-allowed;
}

.empty-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 3rem;
  color: #6b7280;
}

.empty-icon {
  color: #d1d5db;
  margin-bottom: 1rem;
}

.empty-state p {
  margin: 0.5rem 0;
  text-align: center;
}

.empty-hint {
  font-size: 0.875rem;
  color: #9ca3af;
}
</style>
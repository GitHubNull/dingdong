<!--
  列配置对话框组件
  支持字段显示/隐藏切换、列宽调整、列顺序拖拽重排
-->
<template>
  <GModal 
    :modelValue="modelValue" 
    @update:modelValue="emit('update:modelValue', $event)"
    title="列显示配置"
    width="800px"
  >
    <div class="column-config-dialog">
      <!-- 宽度模式选择 -->
      <div class="mb-6">
        <h3 class="text-lg font-medium text-gray-900 mb-3">显示模式</h3>
        <GSelect 
          v-model="selectedMode" 
          :options="widthModeOptions"
          placeholder="选择显示模式"
          class="w-full"
        />
        <p class="text-sm text-gray-500 mt-2">
          不同模式会自动显示不同数量的字段，适应不同的屏幕宽度
        </p>
      </div>

      <!-- 字段配置列表 -->
      <div class="mb-6">
        <h3 class="text-lg font-medium text-gray-900 mb-3">字段配置</h3>
        
        <!-- 批量操作 -->
        <div class="flex items-center gap-4 mb-4 p-3 bg-gray-50 rounded-lg">
          <GButton size="sm" @click="selectAllColumns">全选</GButton>
          <GButton size="sm" @click="deselectAllColumns">全不选</GButton>
          <GButton size="sm" @click="resetToDefault">恢复默认</GButton>
          <span class="text-sm text-gray-600">
            已选择 {{ selectedColumns.length }} / {{ allColumns.length }} 个字段
          </span>
        </div>

        <!-- 字段列表 -->
        <div class="space-y-2 max-h-96 overflow-y-auto border border-gray-200 rounded-lg p-4">
          <div 
            v-for="column in sortedColumns" 
            :key="column.key"
            class="flex items-center justify-between p-3 bg-white border border-gray-100 rounded-lg hover:border-gray-300 transition-colors"
            :class="{ 'bg-blue-50 border-blue-200': selectedColumns.includes(column.key) }"
          >
            <div class="flex items-center gap-3">
              <!-- 拖拽手柄 -->
              <DdDrag size="16" class="drag-handle text-gray-400" />
              
              <!-- 字段选择 -->
              <GCheckbox 
                :modelValue="selectedColumns.includes(column.key)"
                @update:modelValue="toggleColumn(column.key)"
              />
              
              <!-- 字段信息 -->
              <div>
                <div class="font-medium text-gray-900">{{ column.label }}</div>
                <div class="text-sm text-gray-500">{{ column.key }}</div>
              </div>
            </div>
            
            <!-- 字段配置 -->
            <div class="flex items-center gap-4">
              <!-- 可见性标记 -->
              <span 
                class="px-2 py-1 text-xs rounded-full"
                :class="getVisibilityClass(column.visibility)"
              >
                {{ getVisibilityLabel(column.visibility) }}
              </span>
              
              <!-- 列宽配置 -->
              <div class="flex items-center gap-2 min-w-32">
                <span class="text-sm text-gray-600">宽度:</span>
                <GNumberInput
                  :modelValue="columnWidths[column.key] || column.width"
                  @update:modelValue="updateColumnWidth(column.key, $event)"
                  :min="column.minWidth"
                  :max="500"
                  size="small"
                  class="w-20"
                />
                <span class="text-xs text-gray-500">px</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 预览区域 -->
      <div class="mb-6">
        <h3 class="text-lg font-medium text-gray-900 mb-3">预览</h3>
        <div class="border border-gray-200 rounded-lg p-4 bg-gray-50">
          <div class="text-sm text-gray-600 mb-2">
            当前配置将显示以下字段：
          </div>
          <div class="flex flex-wrap gap-2">
            <span 
              v-for="columnKey in selectedColumns" 
              :key="columnKey"
              class="px-3 py-1 bg-blue-100 text-blue-800 text-sm rounded-full"
            >
              {{ getColumnLabel(columnKey) }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="flex justify-end gap-3">
        <GButton variant="secondary" @click="handleCancel">取消</GButton>
        <GButton variant="primary" @click="handleConfirm">确定</GButton>
      </div>
    </template>
  </GModal>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { DdDrag } from '@/components/ui/icon/ddCompatIcons'
import { REQUEST_COLUMNS, getVisibleColumns, type WidthMode } from './config/columnDefinitions'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GCheckbox from 'dingdong-ui/components/basic/GCheckbox.vue'
import GNumberInput from 'dingdong-ui/components/basic/GNumberInput.vue'

interface Props {
  modelValue: boolean
  currentMode?: WidthMode
  visibleColumns?: string[]
  columnWidths?: Record<string, number>
}

interface Emits {
  (e: 'update:modelValue', value: boolean): void
  (e: 'config-change', config: {
    mode: WidthMode
    visibleColumns: string[]
    columnWidths: Record<string, number>
  }): void
}

const props = withDefaults(defineProps<Props>(), {
  currentMode: 'standard',
  visibleColumns: () => [],
  columnWidths: () => ({})
})

const emit = defineEmits<Emits>()

// 宽度模式选项
const widthModeOptions = [
  { label: '最小宽度 (核心字段)', value: 'minimal' },
  { label: '紧凑宽度 (常用字段)', value: 'compact' },
  { label: '标准宽度 (推荐)', value: 'standard' },
  { label: '扩展宽度 (详细字段)', value: 'extended' },
  { label: '完整宽度 (所有字段)', value: 'full' }
]

// 当前配置状态
const selectedMode = ref<WidthMode>(props.currentMode)
const selectedColumns = ref<string[]>([...props.visibleColumns])
const columnWidths = ref<Record<string, number>>({ ...props.columnWidths })

// 所有可用列
const allColumns = computed(() => REQUEST_COLUMNS)

// 排序后的列（按当前选择顺序）
const sortedColumns = computed(() => {
  const selectedOrder = selectedColumns.value
  const unselectedColumns = allColumns.value.filter(col => !selectedOrder.includes(col.key))
  
  return [
    ...selectedOrder.map(key => allColumns.value.find(col => col.key === key)).filter(Boolean),
    ...unselectedColumns
  ] as typeof REQUEST_COLUMNS
})

// 可见性标签和样式
const getVisibilityLabel = (visibility: string) => {
  const labels = {
    minimal: '核心',
    compact: '紧凑',
    standard: '标准',
    extended: '扩展',
    full: '完整'
  }
  return labels[visibility as keyof typeof labels] || visibility
}

const getVisibilityClass = (visibility: string) => {
  const classes = {
    minimal: 'bg-red-100 text-red-800',
    compact: 'bg-orange-100 text-orange-800',
    standard: 'bg-blue-100 text-blue-800',
    extended: 'bg-green-100 text-green-800',
    full: 'bg-purple-100 text-purple-800'
  }
  return classes[visibility as keyof typeof classes] || 'bg-gray-100 text-gray-800'
}

const getColumnLabel = (key: string) => {
  return allColumns.value.find(col => col.key === key)?.label || key
}

// 字段操作
const toggleColumn = (key: string) => {
  const index = selectedColumns.value.indexOf(key)
  if (index > -1) {
    selectedColumns.value.splice(index, 1)
  } else {
    selectedColumns.value.push(key)
  }
}

const selectAllColumns = () => {
  selectedColumns.value = allColumns.value.map(col => col.key)
}

const deselectAllColumns = () => {
  selectedColumns.value = []
}

const resetToDefault = () => {
  const defaultColumns = getVisibleColumns(selectedMode.value)
  selectedColumns.value = defaultColumns.map(col => col.key)
  
  // 重置列宽
  columnWidths.value = {}
  allColumns.value.forEach(col => {
    columnWidths.value[col.key] = col.width
  })
}

const updateColumnWidth = (key: string, width: number | undefined) => {
  if (width !== undefined) {
    columnWidths.value[key] = width
  }
}

// 监听模式变化，自动更新可见列
watch(selectedMode, (newMode) => {
  const modeColumns = getVisibleColumns(newMode)
  selectedColumns.value = modeColumns.map(col => col.key)
})

// 对话框操作
const handleCancel = () => {
  // 重置为初始状态
  selectedMode.value = props.currentMode
  selectedColumns.value = [...props.visibleColumns]
  columnWidths.value = { ...props.columnWidths }
  
  emit('update:modelValue', false)
}

const handleConfirm = () => {
  emit('config-change', {
    mode: selectedMode.value,
    visibleColumns: [...selectedColumns.value],
    columnWidths: { ...columnWidths.value }
  })
  emit('update:modelValue', false)
}

// 初始化
onMounted(() => {
  if (props.visibleColumns.length === 0) {
    resetToDefault()
  }
})
</script>

<style scoped>
.column-config-dialog {
  @apply space-y-6;
}

.drag-handle:hover {
  @apply text-gray-600;
}

/* 拖拽时的样式 */
.sortable-ghost {
  @apply opacity-50;
}

.sortable-chosen {
  @apply ring-2 ring-blue-300;
}
</style>
<!--
  重放器列配置模态框
  支持原始请求列表和重放历史列表的列显示配置
-->
<template>
  <div v-if="show" class="modal-overlay" @click="handleOverlayClick">
    <div class="modal-content" @click.stop>
      <div class="modal-header">
        <h3>{{ t('repeater.colConfig.title', { type: title }) }}</h3>
        <button class="close-btn" @click="close" :title="t('common.dialog.close')" :aria-label="t('common.dialog.close')">
          <DdClose size="16" />
        </button>
      </div>
      
      <div class="modal-body">
        <!-- 字段显示配置 -->
        <div class="config-section">
          <h4>{{ t('repeater.colConfig.fieldsTitle') }} <span class="hint">{{ t('repeater.colConfig.fieldsHint') }}</span></h4>
          <div class="info-notice">
            <DdInfo size="14" />
            <span>{{ requiredFieldsText }}{{ t('repeater.colConfig.requiredSuffix') }}</span>
          </div>
          <GColumnConfigEditor
            :columns="orderedColumns"
            :visible-columns="localVisibleColumns"
            :required-columns="requiredColumns"
            @toggle="toggleColumnVisibility"
          />
        </div>
        
        <!-- 预设配置 -->
        <div class="config-section">
          <h4>{{ t('repeater.colConfig.quickTitle') }}</h4>
          <div class="preset-buttons">
            <button 
              v-for="preset in presets" 
              :key="preset.name"
              class="preset-btn"
              @click="applyPreset(preset)"
            >
              {{ preset.name }}
            </button>
          </div>
        </div>
        
        <!-- 显示模式选择 -->
        <div class="config-section">
          <h4>{{ t('repeater.colConfig.modeTitle') }}</h4>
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
          {{ t('repeater.colConfig.resetDefault') }}
        </button>
        <button class="btn btn-warning" @click="handleClearConfig">
          {{ t('repeater.colConfig.clearConfig') }}
        </button>
        <button class="btn btn-primary" @click="save">
          {{ t('repeater.colConfig.saveConfig') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { computed } from 'vue'
import { DdClose, DdInfo } from '@/components/ui/icon/ddCompatIcons'
import GColumnConfigEditor from 'dingdong-ui/components/form/GColumnConfigEditor.vue'
import { useColumnConfigState } from '../../request-list/config/useColumnConfigState'

// 支持的列表类型
type ListType = 'original' | 'history'

interface Column {
  key: string
  label: string
  width: number
  minWidth: number
  sortable: boolean
  resizable: boolean
  visibility: string
  className: string
}

interface Props {
  show: boolean
  listType: ListType
  visibleColumns: Record<string, boolean>
  columnOrder?: string[]
  currentDisplayMode?: string
  columns: Column[]
  requiredColumns: string[]
  modeDescriptions: Record<string, { label: string; description: string }>
}

interface Emits {
  (e: 'close'): void
  (e: 'update:visible-columns', value: Record<string, boolean>): void
  (e: 'update:display-mode', value: string): void
  (e: 'reset-columns'): void
}

const props = withDefaults(defineProps<Props>(), {
  columnOrder: () => [],
  currentDisplayMode: 'standard'
})

const emit = defineEmits<Emits>()

// 计算属性
const title = computed(() => {
  return props.listType === 'original' ? t('repeater.colConfig.typeOriginal') : t('repeater.colConfig.typeHistory')
})

const requiredFieldsText = computed(() => {
  const separator = t('repeater.colConfig.requiredSeparator')
  const requiredLabels = props.requiredColumns
    .map(key => props.columns.find(col => col.key === key)?.label)
    .filter(Boolean)
    .join(separator)
  return requiredLabels
})

const displayModes = computed(() => {
  return Object.entries(props.modeDescriptions).map(([value, desc]) => ({
    value,
    label: desc.label,
    description: desc.description
  }))
})

const presets = computed(() => [
  {
    name: t('repeater.colConfig.presetMinimal'),
    mode: 'minimal',
    visibleColumns: props.columns.reduce((acc, col) => {
      acc[col.key] = col.visibility === 'minimal'
      return acc
    }, {} as Record<string, boolean>)
  },
  {
    name: t('repeater.colConfig.presetStandard'),
    mode: 'standard',
    visibleColumns: props.columns.reduce((acc, col) => {
      acc[col.key] = ['minimal', 'compact', 'standard'].includes(col.visibility)
      return acc
    }, {} as Record<string, boolean>)
  },
  {
    name: t('repeater.colConfig.presetFull'),
    mode: 'full',
    visibleColumns: props.columns.reduce((acc, col) => {
      acc[col.key] = true
      return acc
    }, {} as Record<string, boolean>)
  }
])

const {
  localVisibleColumns,
  currentMode,
  orderedColumns,
  toggleColumnVisibility,
  applyPreset,
  updateDisplayMode,
  resetToDefault,
  clearStoredConfig
} = useColumnConfigState({
  show: () => props.show,
  visibleColumns: () => props.visibleColumns,
  columnOrder: () => props.columnOrder,
  currentDisplayMode: () => props.currentDisplayMode,
  columns: () => props.columns,
  requiredColumns: () => props.requiredColumns,
  storageKeys: () => [
    `repeater.${props.listType}.columnOrder`,
    `repeater.${props.listType}.visibleColumns`,
    `repeater.${props.listType}.columnWidths`,
    `repeater.${props.listType}.displayMode`
  ]
})

// 保存配置
const save = () => {
  console.log(`保存${title.value}列配置:`, {
    visibleColumns: localVisibleColumns.value,
    displayMode: currentMode.value
  })
  
  emit('update:visible-columns', { ...localVisibleColumns.value })
  emit('update:display-mode', currentMode.value)
  close()
}

const handleClearConfig = () => {
  clearStoredConfig()
  emit('reset-columns')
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

<style scoped src="./RepeaterColumnConfigModal.styles.css"></style>

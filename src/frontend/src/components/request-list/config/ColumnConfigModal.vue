<template>
  <div v-if="show" class="modal-overlay" @click="handleOverlayClick">
    <div class="modal-content" @click.stop>
      <div class="modal-header">
        <h3>{{ t('request.columnConfig.title') }}</h3>
        <button class="close-btn" @click="close" :title="t('common.close')" :aria-label="t('common.close')">
          <DdClose size="18" />
        </button>
      </div>
      
      <div class="modal-body">
        <!-- 预设配置 -->
        <div class="config-section">
          <h4>{{ t('request.columnConfig.quickConfig') }}</h4>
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
                <DdCheckCircleSolid v-if="activePreset === preset.name" size="14" class="preset-check" />
              </div>
              <div class="preset-description">{{ preset.description }}</div>
            </div>
          </div>
        </div>

        <!-- 字段显示配置 -->
        <div class="config-section">
          <h4>{{ t('request.columnConfig.fieldConfig') }} <span class="hint">({{ t('request.columnConfig.dragHint') }})</span></h4>
          <div class="config-stats">
            <div class="stat-item">
              <span class="stat-label">{{ t('request.columnConfig.totalFields') }}</span>
              <span class="stat-value">{{ REQUEST_COLUMNS.length }}</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">{{ t('request.columnConfig.shown') }}</span>
              <span class="stat-value">{{ visibleColumnCount }}</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">{{ t('request.columnConfig.requiredFields') }}</span>
              <span class="stat-value">{{ REQUIRED_COLUMNS.length }}</span>
            </div>
          </div>
          <div class="info-notice">
            <DdInfo size="16" />
            <span>{{ t('request.columnConfig.requiredNotice') }}</span>
          </div>
          <GColumnConfigEditor
            :columns="orderedColumns"
            :visible-columns="localVisibleColumns"
            :required-columns="REQUIRED_COLUMNS"
            @toggle="toggleColumnVisibility"
          />
        </div>
      </div>
      
      <div class="modal-footer">
        <button class="btn btn-secondary" @click="resetToDefault">
          {{ t('request.columnConfig.resetDefault') }}
        </button>
        <button class="btn btn-warning" @click="handleClearConfig">
          {{ t('request.columnConfig.clearConfig') }}
        </button>
        <button class="btn btn-primary" @click="save">
          {{ t('request.columnConfig.saveConfig') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdCheckCircleSolid, DdClose, DdInfo } from '@/components/ui/icon/ddCompatIcons'
import GColumnConfigEditor from 'dingdong-ui/components/form/GColumnConfigEditor.vue'
import { REQUEST_COLUMNS, REQUIRED_COLUMNS, getLocalizedRequestColumns } from './columnDefinitions'
import { useColumnConfigState } from './useColumnConfigState'

interface Props {
  show: boolean
  visibleColumns: Record<string, boolean>
  columnOrder?: string[]
}

interface Emits {
  (e: 'close'): void
  (e: 'update:visible-columns', value: Record<string, boolean>): void
  (e: 'reset-columns'): void
}

const props = withDefaults(defineProps<Props>(), {
  columnOrder: () => REQUEST_COLUMNS.map(col => col.key)
})

const emit = defineEmits<Emits>()

const { t } = useI18n()

const {
  localVisibleColumns,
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
  columns: () => getLocalizedRequestColumns(),
  requiredColumns: () => REQUIRED_COLUMNS,
  storageKeys: () => [
    'requestList.columnOrder',
    'requestList.visibleColumns',
    'requestList.displayMode'
  ],
  fallbackToAllColumns: false
})

// 预设配置 - 根据实际使用场景优化
const presets = computed(() => [
  {
    name: t('request.columnConfig.presetMinimal'),
    description: t('request.columnConfig.presetMinimalDesc'),
    visibleColumns: REQUEST_COLUMNS.reduce((acc, col) => {
      acc[col.key] = ['dataSequence', 'url'].includes(col.key)
      return acc
    }, {} as Record<string, boolean>)
  },
  {
    name: t('request.columnConfig.presetCompact'),
    description: t('request.columnConfig.presetCompactDesc'),
    visibleColumns: REQUEST_COLUMNS.reduce((acc, col) => {
      acc[col.key] = ['minimal', 'compact'].includes(col.visibility)
      return acc
    }, {} as Record<string, boolean>)
  },
  {
    name: t('request.columnConfig.presetStandard'),
    description: t('request.columnConfig.presetStandardDesc'),
    visibleColumns: REQUEST_COLUMNS.reduce((acc, col) => {
      acc[col.key] = ['minimal', 'compact', 'standard'].includes(col.visibility)
      return acc
    }, {} as Record<string, boolean>)
  },
  {
    name: t('request.columnConfig.presetDebug'),
    description: t('request.columnConfig.presetDebugDesc'),
    visibleColumns: REQUEST_COLUMNS.reduce((acc, col) => {
      acc[col.key] = true
      return acc
    }, {} as Record<string, boolean>)
  }
])

// 当前勾选状态命中的预设，用于高亮
const activePreset = computed(() => {
  const required = new Set(REQUIRED_COLUMNS)
  const match = presets.value.find(preset =>
    REQUEST_COLUMNS.every(col => {
      const expected = required.has(col.key) ? true : preset.visibleColumns[col.key] !== false
      return expected === (localVisibleColumns.value[col.key] !== false)
    })
  )
  return match?.name ?? ''
})

// 保存配置并关闭
const save = () => {
  emit('update:visible-columns', { ...localVisibleColumns.value })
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

<style scoped src="./ColumnConfigModal.styles.css"></style>

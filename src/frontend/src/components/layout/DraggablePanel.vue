<template>
  <SimplePanel 
    class="draggable-panel"
    :class="{ 'being-dragged': isBeingDragged }"
    :collapsible="false"
    :default-collapsed="panelState.collapsed"
    :header="panelState.title"
    :icon="panelState.icon"
    @toggle="handleToggle"
  >
    <template #header>
      <div class="panel-title">
        <DdLayoutRow size="16" />
        <span>{{ panelState.title }}</span>
      </div>
    </template>
    
    <template #actions>
      <!-- 外部传入的actions -->
      <slot name="actions"></slot>
      
      <!-- 内置的panel控制按钮 -->
      <div class="panel-controls">
        <!-- 拖拽手柄 - 只在未锁定时显示 -->
        <button 
          v-if="!dragLocked && !panelState.pinned"
          class="drag-handle-btn"
          :draggable="true"
          @dragstart="handleDragStart"
          @dragend="$emit('dragEnd')"
          @click.stop
          :title="t('layout.panel.dragTitle')"
          :aria-label="t('layout.panel.dragTitle')"
        >
          <DdDrag size="16" />
        </button>
        <!-- 图钉按钮 -->
        <button 
          @click.stop="$emit('togglePin', panelId)"
          class="pin-btn"
          :class="{ 'pinned': panelState.pinned }"
          :title="panelState.pinned ? t('layout.panel.unpin') : t('layout.panel.pin')"
        >
          📌
        </button>
      </div>
    </template>
    
    <div class="panel-content-wrapper">
      <slot />
    </div>
  </SimplePanel>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import SimplePanel from './SimplePanel.vue'

const { t } = useI18n()
import { DdDrag, DdLayoutRow } from '@/components/ui/icon/ddCompatIcons'
// Props
const props = defineProps<{
  panelId: string
  panelState: {
    id: string
    title: string
    collapsed: boolean
    pinned: boolean
    component: string
    icon: string
  }
  isBeingDragged: boolean
  dragLocked: boolean
}>()

// Emits
const emit = defineEmits<{
  dragStart: [event: DragEvent, panelId: string]
  dragEnd: []
  toggle: [panelId: string]
  togglePin: [panelId: string]
}>()

// Methods
const handleToggle = (_collapsed: boolean) => {
  emit('toggle', props.panelId)
}

// 方法
const handleDragStart = (event: DragEvent) => {
  if (props.panelState.pinned || props.dragLocked) {
    event.preventDefault()
    return
  }
  
  emit('dragStart', event, props.panelId)
}
</script>

<style scoped>
.draggable-panel {
  @apply h-full m-0 border border-gray-200 rounded-md overflow-hidden transition-all duration-200;
}

.draggable-panel.being-dragged {
  @apply opacity-50 scale-[0.98];
}

.panel-title {
  @apply flex items-center gap-2 font-semibold;
}

.panel-controls {
  @apply flex items-center gap-1;
}

.drag-handle-btn {
  @apply w-6 h-6 border-none bg-transparent text-gray-500 cursor-move rounded 
         flex items-center justify-center transition-all duration-150 opacity-70
         hover:opacity-100 hover:bg-gray-200 hover:text-gray-700;
}

.pin-btn {
  @apply bg-transparent border-none text-xl cursor-pointer p-1 rounded opacity-60 
         transition-all duration-200 leading-none
         hover:opacity-100 hover:bg-blue-100 hover:scale-110;
}

.pin-btn.pinned {
  @apply opacity-100 bg-yellow-100 rotate-45;
}

.panel-content-wrapper {
  @apply h-full flex flex-col overflow-auto;
}
</style>
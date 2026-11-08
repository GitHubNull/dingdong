<template>
  <div ref="panelRef" class="h-full flex flex-col bg-white border border-gray-200 rounded-md overflow-hidden" :class="{ 'w-full': isCollapsedMode }">
    <!-- 垂直标签栏模式 -->
    <div v-if="isCollapsedMode" class="h-full w-full bg-gray-50 border-r border-gray-200 border-l-2 border-l-blue-500 flex flex-col items-center py-2">
      <div v-if="icon" class="text-xl text-blue-500 mb-2 p-2 rounded-full bg-blue-100">
        <RiLayoutRowLine size="20" />
      </div>
      <div class="writing-mode-vertical flex-1 flex items-center justify-center min-h-20 py-2 text-sm font-semibold text-gray-700 whitespace-nowrap overflow-visible">
        {{ header }}
      </div>
      <div class="flex flex-col gap-1 items-center">
        <slot name="actions" />
      </div>
    </div>
    
    <!-- 正常模式 -->
    <template v-else>
      <div 
        v-if="showHeader"
        class="flex items-center justify-between px-4 py-3 bg-gray-50 border-b border-gray-200 cursor-pointer select-none hover:bg-gray-100"
        @click="collapsible && toggleCollapse()"
      >
        <div class="flex items-center gap-2 font-semibold text-gray-700 text-sm">
          <slot name="header">
            {{ header }}
          </slot>
        </div>
        <div class="flex items-center gap-2">
          <slot name="actions" />
          <button
            v-if="collapsible"
            class="w-6 h-6 border-none bg-transparent text-gray-500 cursor-pointer rounded transition-all hover:bg-gray-200 hover:text-gray-700 flex items-center justify-center"
            @click.stop="toggleCollapse"
            :title="collapsed ? t('ui.panel.expand') : t('ui.panel.collapse')"
            :aria-label="collapsed ? t('ui.panel.expand') : t('ui.panel.collapse')"
          >
            <RiArrowDownSLine v-if="collapsed" size="16" />
            <RiArrowUpSLine v-else size="16" />
          </button>
        </div>
      </div>
      <div 
        v-show="!collapsed"
        class="flex-1 overflow-hidden flex flex-col"
      >
        <slot />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { RiLayoutRowLine, RiArrowUpSLine, RiArrowDownSLine } from '@remixicon/vue'

interface Props {
  header?: string
  collapsible?: boolean
  defaultCollapsed?: boolean
  icon?: string
}

const { t } = useI18n()

const props = withDefaults(defineProps<Props>(), {
  collapsible: false,
  defaultCollapsed: false
})

const emit = defineEmits<{
  'toggle': [collapsed: boolean]
}>()

const collapsed = ref(props.defaultCollapsed)
const panelRef = ref<HTMLElement>()
const panelWidth = ref(300)

const showHeader = computed(() => {
  return props.header || props.collapsible
})

// 检测面板是否处于折叠模式（宽度小于60px时显示垂直标签栏）
const isCollapsedMode = computed(() => {
  return panelWidth.value < 60
})

const toggleCollapse = () => {
  collapsed.value = !collapsed.value
  emit('toggle', collapsed.value)
}

// 监听面板宽度变化
const resizeObserver = ref<ResizeObserver>()

onMounted(() => {
  if (panelRef.value) {
    panelWidth.value = panelRef.value.offsetWidth
    
    resizeObserver.value = new ResizeObserver((entries) => {
      for (const entry of entries) {
        panelWidth.value = entry.contentRect.width
      }
    })
    
    resizeObserver.value.observe(panelRef.value)
  }
})

onUnmounted(() => {
  if (resizeObserver.value) {
    resizeObserver.value.disconnect()
  }
})
</script>

<style scoped>
:deep(.panel-controls) {
  @apply flex-col gap-0.5;
}

:deep(.drag-handle-btn),
:deep(.pin-btn) {
  @apply w-5 h-5 text-xs;
}
</style>
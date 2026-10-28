<template>
  <div 
    class="collapsible-sidebar"
    :class="[
      `sidebar-${position}`,
      { 'collapsed': isCollapsed, 'edge': level === 2 }
    ]"
    :style="sidebarStyle"
  >
    <!-- 切换按钮 -->
    <button 
      class="toggle-button"
      :class="[
        `toggle-${position}`,
        { 'collapsed': isCollapsed }
      ]"
      @click="toggleSidebar"
      :title="level === 0 ? '收起侧边栏' : '展开侧边栏'"
    >
      <component :is="toggleIconComponent" size="14" class="toggle-icon" />
    </button>

    <!-- 侧边栏内容 -->
    <div 
      class="sidebar-content"
      :class="{ 'hidden': isCollapsed }"
    >
      <slot />
    </div>

    <!-- 收起状态下的标签指示器 -->
    <div 
      v-if="level === 1 && showLabel"
      class="sidebar-label"
      :class="`label-${position}`"
    >
      <span class="label-text">{{ labelText }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RiArrowLeftSLine, RiArrowRightSLine } from '@remixicon/vue'

/** 0=展开, 1=收起(40px), 2=贴边(20px，仅露出切换按钮靠内侧一半) */
type SidebarLevel = 0 | 1 | 2

interface Props {
  level: SidebarLevel
  width?: number
  position: 'left' | 'right'
  showLabel?: boolean
  labelText?: string
}

const props = withDefaults(defineProps<Props>(), {
  width: 250,
  showLabel: true,
  labelText: '工具栏'
})

const emit = defineEmits<{
  toggle: []
}>()

const isCollapsed = computed(() => props.level > 0)

// 计算侧边栏样式
const sidebarStyle = computed(() => {
  const width = props.level === 0 ? props.width : props.level === 1 ? 40 : 20
  return {
    width: `${width}px`,
    minWidth: `${width}px`,
    maxWidth: `${width}px`
  }
})

// 计算切换按钮图标组件
const toggleIconComponent = computed(() => {
  if (props.position === 'left') {
    return isCollapsed.value ? RiArrowRightSLine : RiArrowLeftSLine
  }
  return isCollapsed.value ? RiArrowLeftSLine : RiArrowRightSLine
})

// 切换侧边栏
const toggleSidebar = () => {
  emit('toggle')
}
</script>

<style scoped>
.collapsible-sidebar {
  @apply relative h-full bg-white border-r border-gray-200 flex flex-col transition-all duration-300 ease-in-out;
}

.sidebar-right {
  @apply border-r-0 border-l border-gray-200;
}

.sidebar-content {
  @apply flex-1 overflow-hidden transition-opacity duration-300;
}

.sidebar-content.hidden {
  opacity: 0;
  pointer-events: none;
}

.toggle-button {
  @apply absolute top-2 z-10 w-6 h-6 bg-white border border-gray-300 rounded-full
         flex items-center justify-center text-gray-600 hover:text-gray-900 hover:border-gray-400
         transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-opacity-50;
}

.toggle-left {
  @apply -right-3;
}

.toggle-right {
  @apply -left-3;
}

.toggle-button.collapsed {
  @apply bg-blue-50 border-blue-300 text-blue-600;
}

.toggle-icon {
  @apply text-xs;
}

.sidebar-label {
  @apply absolute top-1/2 transform -translate-y-1/2 pointer-events-none;
}

.label-left {
  @apply left-1/2 -translate-x-1/2;
}

.label-right {
  @apply right-1/2 translate-x-1/2;
}

.label-text {
  @apply text-xs text-gray-500 whitespace-nowrap;
  writing-mode: vertical-rl;
  text-orientation: mixed;
}

/* 收起状态样式 */
.collapsed {
  @apply shadow-none;
}

.collapsed .sidebar-content {
  display: none;
}

/* 贴边档：裁剪悬浮按钮，只保留靠内侧的一半 */
.edge {
  overflow: hidden;
}

/* 悬停效果 */
.collapsible-sidebar:hover .toggle-button {
  @apply border-blue-400 text-blue-600;
}

/* 动画优化 */
.collapsible-sidebar * {
  transition-property: all;
  transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
  transition-duration: 300ms;
}

/* 响应式调整 */
@media (max-width: 768px) {
  .collapsible-sidebar {
    @apply border-r-0;
  }
  
  .sidebar-right {
    @apply border-l-0;
  }
  
  .toggle-button {
    @apply w-8 h-8;
  }
  
  .toggle-icon {
    @apply text-sm;
  }
}
</style>

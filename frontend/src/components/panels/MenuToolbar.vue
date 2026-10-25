<template>
  <div class="menu-toolbar">
    <div class="menu-container">
      <!-- 主要功能菜单 -->
      <div class="menu-group primary">
        <button 
          v-for="menu in mainMenus"
          :key="menu.name"
          class="menu-btn"
          :class="{ active: currentMenu === menu.name }"
          @click="selectMenu(menu.name)"
        >
          <component :is="getIconComponent(menu.icon)" size="16" class="menu-icon" />
          <span class="menu-text">{{ menu.title }}</span>
          <span v-if="menu.badge" class="menu-badge">{{ menu.badge }}</span>
        </button>
      </div>

      <!-- 分隔线 -->
      <div class="menu-divider"></div>

      <!-- 辅助功能菜单 -->
      <div class="menu-group secondary">
        <button 
          v-for="tool in toolMenus"
          :key="tool.name"
          class="menu-btn tool"
          @click="selectTool(tool.name)"
        >
          <component :is="getIconComponent(tool.icon)" size="16" class="menu-icon" />
          <span class="menu-text">{{ tool.title }}</span>
        </button>
      </div>

    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { RiArrowLeftRightLine, RiRefreshLine, RiSettings3Line, RiQuestionLine, RiInformationLine, RiFullscreenLine } from '@remixicon/vue'

// 菜单项接口
interface MenuItem {
  name: string
  title: string
  icon: string
  badge?: string | number
}

// 当前选中菜单
const currentMenu = ref('proxy')

// 主要功能菜单
const mainMenus = computed<MenuItem[]>(() => [
  { 
    name: 'proxy', 
    title: '代理',
    icon: 'RiArrowLeftRightLine'
  },
  { 
    name: 'repeater', 
    title: '重放',
    icon: 'RiRefreshLine'
  },
  { 
    name: 'settings', 
    title: '设置',
    icon: 'RiSettings3Line'
  }
])

// 辅助工具菜单
const toolMenus = computed<MenuItem[]>(() => [
  { name: 'help', title: '帮助', icon: 'RiQuestionLine' },
  { name: 'about', title: '关于', icon: 'RiInformationLine' },
  { name: 'fullscreen', title: '全屏', icon: 'RiFullscreenLine' }
])

// 图标组件映射
const iconComponents = {
  'RiArrowLeftRightLine': RiArrowLeftRightLine,
  'RiRefreshLine': RiRefreshLine,
  'RiSettings3Line': RiSettings3Line,
  'RiQuestionLine': RiQuestionLine,
  'RiInformationLine': RiInformationLine,
  'RiFullscreenLine': RiFullscreenLine
}

// 获取图标组件
const getIconComponent = (iconName: string) => {
  return iconComponents[iconName as keyof typeof iconComponents] || RiQuestionLine
}

// 定义emits
const emit = defineEmits<{
  'menu-change': [menuName: string]
}>()

// 菜单选择方法
const selectMenu = (menuName: string) => {
  if (currentMenu.value === menuName) return
  
  console.log('选择菜单:', menuName)
  currentMenu.value = menuName
  emit('menu-change', menuName)
}

const selectTool = (toolName: string) => {
  console.log('选择工具:', toolName)
  
  switch (toolName) {
    case 'help':
      openHelp()
      break
    case 'about':
      openAbout()
      break
    case 'fullscreen':
      toggleFullscreen()
      break
    default:
      console.warn('未知工具:', toolName)
  }
}

// 工具方法
const openHelp = () => {
  console.log('打开帮助')
  // 这里可以打开帮助弹窗或跳转到帮助页面
  window.open('https://docs.example.com', '_blank')
}

const openAbout = () => {
  console.log('显示关于信息')
  alert('叮咚 HTTP代理抓包工具 v1.0.0\n\n一款专业的网络抓包和调试工具')
}

const toggleFullscreen = () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen()
  } else {
    document.exitFullscreen()
  }
}


</script>

<style scoped>
.menu-toolbar {
  @apply h-full w-full bg-white border-t border-gray-200;
}

.menu-container {
  @apply h-full px-4 py-2 flex items-center justify-between;
}

.menu-group {
  @apply flex items-center gap-2;
}

.menu-group.primary {
  @apply flex-1;
}

.menu-group.secondary {
  @apply flex-none;
}

.menu-btn {
  @apply flex items-center gap-2 px-4 py-2 text-sm text-gray-600 
         bg-transparent border border-transparent rounded-lg
         hover:text-gray-900 hover:bg-gray-50 transition-all duration-200;
}

.menu-btn.active {
  @apply text-blue-600 bg-blue-50 border-blue-200;
}

.menu-btn.tool {
  @apply px-3 py-2 text-xs;
}

.menu-icon {
  @apply text-base;
}

.menu-text {
  @apply font-medium;
}

.menu-badge {
  @apply px-2 py-1 text-xs bg-orange-100 text-orange-800 rounded-full;
}

.menu-divider {
  @apply w-px h-8 bg-gray-200 mx-4;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .menu-text {
    @apply hidden;
  }
  
  .menu-btn {
    @apply px-2;
  }
}
</style>
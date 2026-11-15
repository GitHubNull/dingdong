<template>
  <div class="menu-toolbar">
    <div class="menu-container">
      <!-- 主要功能菜单 -->
      <div class="menu-group primary">
        <button 
          v-for="menu in mainMenus"
          :key="menu.name"
          type="button"
          class="menu-btn"
          :class="{ active: !activePluginTab && currentMenu === menu.name }"
          :title="menu.title"
          :aria-label="menu.title"
          :aria-current="!activePluginTab && currentMenu === menu.name ? 'page' : undefined"
          @click="selectMenu(menu.name)"
        >
          <component :is="getIconComponent(menu.icon)" size="16" class="menu-icon" />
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
          type="button"
          class="menu-btn tool"
          :title="tool.title"
          :aria-label="tool.title"
          @click="selectTool(tool.name)"
        >
          <component :is="getIconComponent(tool.icon)" size="16" class="menu-icon" />
        </button>

        <div class="menu-divider"></div>

        <!-- 顶部状态栏收放 -->
        <button
          type="button"
          class="menu-btn tool"
          :title="statusVisible ? t('layout.status.collapse') : t('layout.status.expand')"
          :aria-label="statusVisible ? t('layout.status.collapse') : t('layout.status.expand')"
          :aria-pressed="statusVisible"
          @click="emit('toggle-status')"
        >
          <component
            :is="statusVisible ? RiArrowUpSLine : RiArrowDownSLine"
            size="16"
            class="menu-icon"
          />
        </button>
      </div>

    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  RiArrowLeftRightLine,
  RiFocus3Line,
  RiFileTextLine,
  RiFileList3Line,
  RiRefreshLine,
  RiCrosshairLine,
  RiBracesLine,
  RiSettings3Line,
  RiPuzzleLine,
  RiQuestionLine,
  RiInformationLine,
  RiFullscreenLine,
  RiArrowUpSLine,
  RiArrowDownSLine
} from '@remixicon/vue'
import { navigationStore } from '@/stores/navigation'

interface Props {
  statusVisible?: boolean
}

withDefaults(defineProps<Props>(), {
  statusVisible: true
})

// 菜单项接口
interface MenuItem {
  name: string
  title: string
  icon: string
  badge?: string | number
}

// 当前选中菜单
const currentMenu = navigationStore.currentMenu
const activePluginTab = navigationStore.activePluginTab
const { t } = useI18n()

// 主要功能菜单
const mainMenus = computed<MenuItem[]>(() => [
  { 
    name: 'proxy', 
    title: t('layout.nav.proxy'),
    icon: 'RiArrowLeftRightLine'
  },
  {
    name: 'traffic',
    title: t('layout.nav.traffic'),
    icon: 'RiFileList3Line'
  },
  {
    name: 'repeater',
    title: t('layout.nav.repeater'),
    icon: 'RiRefreshLine'
  },
  {
    name: 'intruder',
    title: t('layout.nav.intruder'),
    icon: 'RiCrosshairLine'
  },
  {
    name: 'decoder',
    title: t('layout.nav.decoder'),
    icon: 'RiBracesLine'
  },
  {
    name: 'target',
    title: t('layout.nav.target'),
    icon: 'RiFocus3Line'
  },
  {
    name: 'log',
    title: t('layout.nav.log'),
    icon: 'RiFileTextLine'
  },
  {
    name: 'plugins',
    title: t('layout.nav.plugins'),
    icon: 'RiPuzzleLine'
  },
  { 
    name: 'settings', 
    title: t('layout.nav.settings'),
    icon: 'RiSettings3Line'
  }
])

// 辅助工具菜单
const toolMenus = computed<MenuItem[]>(() => [
  { name: 'help', title: t('layout.nav.help'), icon: 'RiQuestionLine' },
  { name: 'about', title: t('layout.nav.about'), icon: 'RiInformationLine' },
  { name: 'fullscreen', title: t('layout.nav.fullscreen'), icon: 'RiFullscreenLine' }
])

// 图标组件映射
const iconComponents = {
  'RiArrowLeftRightLine': RiArrowLeftRightLine,
  'RiFocus3Line': RiFocus3Line,
  'RiFileTextLine': RiFileTextLine,
  'RiFileList3Line': RiFileList3Line,
  'RiRefreshLine': RiRefreshLine,
  'RiCrosshairLine': RiCrosshairLine,
  'RiBracesLine': RiBracesLine,
  'RiSettings3Line': RiSettings3Line,
  'RiPuzzleLine': RiPuzzleLine,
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
  'toggle-status': []
}>()

// 菜单选择方法
const selectMenu = (menuName: string) => {
  if (!activePluginTab.value && currentMenu.value === menuName) return

  navigationStore.openModule(menuName)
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
  alert(t('common.aboutMessage'))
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
  @apply h-full px-3 py-1 flex items-center justify-between;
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
  @apply flex h-8 w-8 items-center justify-center p-0 text-gray-600
         bg-transparent border border-transparent rounded-lg
         hover:text-gray-900 hover:bg-gray-50 transition-all duration-200;
}

.menu-btn.active {
  @apply text-blue-600 bg-blue-50 border-blue-200;
}

.menu-btn.tool {
  @apply h-7 w-7;
}

.menu-icon {
  @apply text-base;
}

.menu-badge {
  @apply px-2 py-1 text-xs bg-orange-100 text-orange-800 rounded-full;
}

.menu-divider {
  @apply w-px h-6 bg-gray-200 mx-3;
}
</style>
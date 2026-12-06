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
          :class="{
            active: !activePluginTab && currentMenu === menu.name,
            'menu-btn--flash': flashingMenu === menu.name
          }"
          :title="menu.title"
          :aria-label="menu.title"
          :aria-current="!activePluginTab && currentMenu === menu.name ? 'page' : undefined"
          @click="selectMenu(menu.name)"
          @animationend="flashingMenu = null"
        >
          <DdIcon v-if="menu.icon.startsWith('dd-')" :name="asDdName(menu.icon)" size="16" class="menu-icon" />
          <component :is="getIconComponent(menu.icon)" v-else size="16" class="menu-icon" />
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
          data-tour="status-toggle"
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

    <!-- 帮助与关于弹窗 -->
    <TutorialDialog v-model="showTutorial" @replay="replayOnboarding" />
    <AboutDialog v-model="showAbout" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  RiQuestionLine,
  RiInformationLine,
  RiFullscreenLine,
  RiArrowUpSLine,
  RiArrowDownSLine
} from '@remixicon/vue'
import { DdIcon, type DdIconName } from '@/components/ui/icon'
import { navigationStore } from '@/stores/navigation'
import type { MainModule } from '@/stores/navigation'
import { onboardingStore } from '@/stores/onboarding'
import { moduleFlash } from '@/stores/moduleFlash'
import { moduleVisibility } from '@/stores/moduleVisibility'
import TutorialDialog from '@/components/help/TutorialDialog.vue'
import AboutDialog from '@/components/help/AboutDialog.vue'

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

// 主要功能菜单（dd-* 为自制 DdIcon 品牌图标）；会话入口可按 ui.yaml 隐藏
const mainMenus = computed<MenuItem[]>(() =>
  [
    {
      name: 'proxy',
      title: t('layout.nav.proxy'),
      icon: 'dd-proxy'
    },
    {
      name: 'traffic',
      title: t('layout.nav.traffic'),
      icon: 'dd-traffic'
    },
    {
      name: 'repeater',
      title: t('layout.nav.repeater'),
      icon: 'dd-repeater'
    },
    {
      name: 'mock',
      title: t('layout.nav.mock'),
      icon: 'dd-mock'
    },
    {
      name: 'intruder',
      title: t('layout.nav.intruder'),
      icon: 'dd-intruder'
    },
    {
      name: 'session',
      title: t('layout.nav.session'),
      icon: 'dd-session'
    },
    {
      name: 'authz',
      title: t('layout.nav.authz'),
      icon: 'dd-authz'
    },
    {
      name: 'hammer',
      title: t('layout.nav.hammer'),
      icon: 'dd-hammer'
    },
    {
      name: 'decoder',
      title: t('layout.nav.decoder'),
      icon: 'dd-decoder'
    },
    {
      name: 'comparer',
      title: t('layout.nav.comparer'),
      icon: 'dd-comparer'
    },
    {
      name: 'target',
      title: t('layout.nav.target'),
      icon: 'dd-target'
    },
    {
      name: 'log',
      title: t('layout.nav.log'),
      icon: 'dd-log'
    },
    {
      name: 'plugins',
      title: t('layout.nav.plugins'),
      icon: 'dd-plugins'
    },
    {
      name: 'settings',
      title: t('layout.nav.settings'),
      icon: 'dd-settings'
    }
  ].filter((item) => moduleVisibility.visibleOf(item.name as MainModule))
)

// 辅助工具菜单
const toolMenus = computed<MenuItem[]>(() => [
  { name: 'help', title: t('layout.nav.help'), icon: 'RiQuestionLine' },
  { name: 'about', title: t('layout.nav.about'), icon: 'RiInformationLine' },
  { name: 'fullscreen', title: t('layout.nav.fullscreen'), icon: 'RiFullscreenLine' }
])

// 辅助菜单图标组件映射（dd-* 品牌图标不经过此表）
const iconComponents = {
  'RiQuestionLine': RiQuestionLine,
  'RiInformationLine': RiInformationLine,
  'RiFullscreenLine': RiFullscreenLine
}

// 获取图标组件
const getIconComponent = (iconName: string) => {
  return iconComponents[iconName as keyof typeof iconComponents] || RiQuestionLine
}

const asDdName = (name: string): DdIconName => name as DdIconName

// 发送到模块成功：目标入口高亮闪烁 3 次；连续发送先移除再加回，强制重启动画
const flashingMenu = ref<string | null>(null)
watch(() => moduleFlash.flashTick.value, async () => {
  flashingMenu.value = null
  await nextTick()
  flashingMenu.value = moduleFlash.lastModule.value
})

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
const showTutorial = ref(false)
const showAbout = ref(false)

const openHelp = () => {
  showTutorial.value = true
}

const replayOnboarding = () => {
  showTutorial.value = false
  onboardingStore.start()
}

const openAbout = () => {
  showAbout.value = true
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

.menu-btn--flash {
  animation: menu-entry-flash 0.5s ease-in-out 3;
}

@keyframes menu-entry-flash {
  0%, 100% {
    background-color: transparent;
    color: #4b5563;
  }
  50% {
    background-color: #dbeafe;
    color: #2563eb;
    border-color: #bfdbfe;
  }
}

@media (prefers-reduced-motion: reduce) {
  .menu-btn--flash {
    animation: none;
  }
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
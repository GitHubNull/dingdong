<template>
  <div class="menu-toolbar">
    <div
      ref="containerRef"
      class="menu-container"
      :class="[`align-${toolbarAlignment}`, { 'is-dragging': dragging }]"
    >
      <!-- 拖拽吸附指示（左/中/右三分区） -->
      <div v-if="dragging" class="drag-zones" aria-hidden="true">
        <div
          v-for="zone in zones"
          :key="zone"
          class="drag-zone"
          :class="{ active: hoverZone === zone }"
        >
          <span class="drag-zone-label">{{ t(`layout.toolbarAlign.${zone}`) }}</span>
        </div>
      </div>

      <!-- 主要功能菜单（可拖动换对齐档位） -->
      <div class="menu-group primary" :style="primaryStyle" @pointerdown="onPointerDown">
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
          <DdIcon :name="asDdName(menu.icon)" size="16" class="menu-icon" />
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
          <component :is="tool.icon" size="16" class="menu-icon" />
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
import { toolbarAlignment } from '@/stores/toolbarAlignment'
import { useToolbarDragAlign } from '@/components/layout/composables/useToolbarDragAlign'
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

// 模块入口组拖拽对齐（三档吸附，持久化到 ui.yaml）
const { containerRef, dragging, hoverZone, primaryStyle, zones, onPointerDown } =
  useToolbarDragAlign()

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
      name: 'environment',
      title: t('layout.nav.environment'),
      icon: 'dd-environment'
    },
    {
      name: 'authz',
      title: t('layout.nav.authz'),
      icon: 'dd-authz'
    },
    { name: 'pipeline', title: t('layout.nav.pipeline'), icon: 'dd-pipeline' },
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

// 辅助工具菜单（图标直接持有组件，免映射表）
const toolMenus = computed(() => [
  { name: 'help', title: t('layout.nav.help'), icon: RiQuestionLine },
  { name: 'about', title: t('layout.nav.about'), icon: RiInformationLine },
  { name: 'fullscreen', title: t('layout.nav.fullscreen'), icon: RiFullscreenLine }
])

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

<style scoped src="./MenuToolbar.styles.css"></style>

<template>
  <BorderLayout
    :north-height="60"
    :south-height="60"
    west-width="auto"
    east-width="auto"
    :hgap="0"
    :vgap="4"
    height="100vh"
    class="main-border-layout"
  >
    <!-- 顶部：状态栏（可收起） -->
    <template #north v-if="!statusCollapsed">
      <StatusBarComponent
        :west-open="westOpen"
        :east-open="eastOpen"
        @toggle-west="toggleWest"
        @toggle-east="toggleEast"
      />
    </template>

    <!-- 左侧：项目管理工具栏 -->
    <template #west>
      <CollapsibleSidebar :open="westOpen" :width="250" position="left">
        <ProjectManagementToolbar />
      </CollapsibleSidebar>
    </template>

    <!-- 右侧：插件入口导航 -->
    <template #east>
      <CollapsibleSidebar :open="eastOpen" :width="250" position="right">
        <PluginTabSidebar />
      </CollapsibleSidebar>
    </template>

    <!-- 底部：菜单工具栏（含状态栏收顶开关） -->
    <template #south>
      <MenuToolbar
        :status-visible="!statusCollapsed"
        @toggle-status="statusCollapsed = !statusCollapsed"
        @menu-change="handleMenuChange"
      />
    </template>

    <!-- 中间：插件工作区或模块卡片 -->
    <template #center>
      <div class="relative h-full w-full">
        <PluginWorkspace v-if="activePluginTab" :plugin-id="activePluginTab" />
        <CardLayout
          v-else
          :cards="menuCards"
          :initial-card="currentMenu"
          :show-navigation="false"
          transition="fade"
          height="100%"
          @card-change="handleCardChange"
        >
          <!-- 代理功能卡片 -->
          <template #proxy>
            <ProxyModule @send-to-repeater="handleSendToRepeater" />
          </template>

          <!-- 流量日志卡片 -->
          <template #traffic>
            <TrafficModule @send-to-repeater="handleSendToRepeater" />
          </template>

          <!-- 目标功能卡片 -->
          <template #target>
            <TargetModule />
          </template>

          <!-- 日志功能卡片 -->
          <template #log>
            <LogModule />
          </template>

          <!-- 重放功能卡片 -->
          <template #repeater>
            <RepeaterModule :received-requests="repeaterRequests" />
          </template>

          <!-- Mock 规则卡片 -->
          <template #mock>
            <MockModule />
          </template>

          <!-- 入侵器卡片 -->
          <template #intruder>
            <IntruderModule @send-to-repeater="handleSendToRepeater" />
          </template>

          <!-- 会话管理卡片 -->
          <template #session>
            <SessionModule />
          </template>

          <!-- 并发测试卡片 -->
          <template #hammer>
            <HammerModule />
          </template>

          <!-- 编解码器卡片 -->
          <template #decoder>
            <DecoderModule />
          </template>

          <!-- 报文比较卡片 -->
          <template #comparer>
            <ComparerModule />
          </template>

          <!-- 设置功能卡片 -->
          <template #settings>
            <SettingsModule />
          </template>

          <!-- 插件管理卡片 -->
          <template #plugins>
            <PluginsModule />
          </template>
        </CardLayout>
      </div>
    </template>
  </BorderLayout>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BorderLayout from './swing/BorderLayout.vue'
import CardLayout from './swing/CardLayout.vue'

// 组件导入
import StatusBarComponent from '@/components/panels/StatusBarComponent.vue'
import ProjectManagementToolbar from '@/components/panels/ProjectManagementToolbar.vue'
import PluginTabSidebar from '@/components/plugins/PluginTabSidebar.vue'
import PluginWorkspace from '@/components/plugins/PluginWorkspace.vue'
import MenuToolbar from '@/components/panels/MenuToolbar.vue'
import CollapsibleSidebar from './CollapsibleSidebar.vue'
import ProxyModule from '@/components/modules/ProxyModule.vue'
import TrafficModule from '@/components/modules/TrafficModule.vue'
import TargetModule from '@/components/modules/TargetModule.vue'
import RepeaterModule from '@/components/modules/RepeaterModule.vue'
import MockModule from '@/components/modules/MockModule.vue'
import IntruderModule from '@/components/modules/IntruderModule.vue'
import SessionModule from '@/components/modules/SessionModule.vue'
import HammerModule from '@/components/modules/HammerModule.vue'
import DecoderModule from '@/components/modules/DecoderModule.vue'
import ComparerModule from '@/components/modules/ComparerModule.vue'
import LogModule from '@/components/modules/LogModule.vue'
import SettingsModule from '@/components/modules/SettingsModule.vue'
import PluginsModule from '@/components/modules/PluginsModule.vue'
import type { RequestItem } from '@/services/api'
import { apiService } from '@/services/api'
import { navigationStore } from '@/stores/navigation'
import { moduleVisibility } from '@/stores/moduleVisibility'

// 当前选中的菜单
const currentMenu = navigationStore.currentMenu
const activePluginTab = navigationStore.activePluginTab
const { t } = useI18n()

// 代理列表发送到重放器的请求
const repeaterRequests = ref<RequestItem[]>([])

const handleSendToRepeater = async (requests: RequestItem[]) => {
  if (!requests.length) return
  const knownIds = new Set(repeaterRequests.value.map(item => String(item.id)))
  const incoming = requests.filter(item => !knownIds.has(String(item.id)))
  if (!incoming.length) return

  // 列表 DTO 不含正文，发送前补全请求/响应详情，保证重放可用
  const enriched = await Promise.all(incoming.map(async request => {
    try {
      const detail = await apiService.getRequestDetail(request.id)
      return detail ? { ...request, ...detail } : request
    } catch {
      return request
    }
  }))

  const latestIds = new Set(repeaterRequests.value.map(item => String(item.id)))
  const additions = enriched.filter(item => !latestIds.has(String(item.id)))
  if (additions.length) {
    repeaterRequests.value = [...repeaterRequests.value, ...additions]
  }
}

// 侧边栏开合（由顶部状态栏的左右切换按钮控制）
const westOpen = ref(false)
const eastOpen = ref(false)

// 状态栏收起（由底部工具栏右侧按钮控制）
const statusCollapsed = ref(false)

// 菜单卡片配置（会话入口可按 ui.yaml 隐藏，与底部工具栏过滤保持一致）
const menuCards = computed(() =>
  [
    { name: 'proxy', title: t('layout.nav.proxy'), icon: 'fas fa-exchange-alt' },
    { name: 'traffic', title: t('layout.nav.traffic') },
    { name: 'repeater', title: t('layout.nav.repeater'), icon: 'fas fa-redo' },
    { name: 'mock', title: t('layout.nav.mock') },
    { name: 'intruder', title: t('layout.nav.intruder') },
    { name: 'session', title: t('layout.nav.session') },
    { name: 'hammer', title: t('layout.nav.hammer') },
    { name: 'decoder', title: t('layout.nav.decoder') },
    { name: 'comparer', title: t('layout.nav.comparer') },
    { name: 'target', title: t('layout.nav.target') },
    { name: 'log', title: t('layout.nav.log'), icon: 'fas fa-file-alt' },
    { name: 'plugins', title: t('layout.nav.plugins') },
    { name: 'settings', title: t('layout.nav.settings'), icon: 'fas fa-cog' }
  ].filter((card) => card.name !== 'session' || moduleVisibility.sessionEntryVisible.value)
)

// 事件处理
const handleMenuChange = (menuName: string) => {
  navigationStore.openModule(menuName)
}

const handleCardChange = (cardName: string, oldCard: string) => {
  navigationStore.openModule(cardName)
  console.log(`卡片切换: ${oldCard} -> ${cardName}`)
}

// 侧边栏切换
const toggleWest = () => {
  westOpen.value = !westOpen.value
}

const toggleEast = () => {
  eastOpen.value = !eastOpen.value
}
</script>

<style scoped>
.main-border-layout {
  background-color: #f8f9fa;
}
</style>
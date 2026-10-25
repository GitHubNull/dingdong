<template>
  <BorderLayout
    :north-height="60"
    :south-height="60"
    :west-width="westPanelWidth"
    :east-width="eastPanelWidth"
    :hgap="4"
    :vgap="4"
    height="100vh"
    class="main-border-layout"
  >
    <!-- 顶部：状态栏 -->
    <template #north>
      <StatusBarComponent />
    </template>

    <!-- 左侧：项目管理工具栏 -->
    <template #west>
      <CollapsibleSidebar
        :collapsed="westCollapsed"
        :width="250"
        position="left"
        @toggle="toggleWestPanel"
      >
        <ProjectManagementToolbar />
      </CollapsibleSidebar>
    </template>

    <!-- 右侧：常规工具栏 -->
    <template #east>
      <CollapsibleSidebar
        :collapsed="eastCollapsed"
        :width="250"
        position="right"
        @toggle="toggleEastPanel"
      >
        <CommonToolbar />
      </CollapsibleSidebar>
    </template>

    <!-- 底部：菜单工具栏 -->
    <template #south>
      <MenuToolbar @menu-change="handleMenuChange" />
    </template>

    <!-- 中间：数据显示区（卡片布局） -->
    <template #center>
      <CardLayout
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

        <!-- 重放功能卡片 -->
        <template #repeater>
          <RepeaterModule :received-requests="repeaterRequests" />
        </template>

        <!-- 设置功能卡片 -->
        <template #settings>
          <SettingsModule />
        </template>
      </CardLayout>
    </template>
  </BorderLayout>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import BorderLayout from './swing/BorderLayout.vue'
import CardLayout from './swing/CardLayout.vue'

// 组件导入
import StatusBarComponent from '@/components/panels/StatusBarComponent.vue'
import ProjectManagementToolbar from '@/components/panels/ProjectManagementToolbar.vue'
import CommonToolbar from '@/components/panels/CommonToolbar.vue'
import MenuToolbar from '@/components/panels/MenuToolbar.vue'
import CollapsibleSidebar from './CollapsibleSidebar.vue'
import ProxyModule from '@/components/modules/ProxyModule.vue'
import RepeaterModule from '@/components/modules/RepeaterModule.vue'
import SettingsModule from '@/components/modules/SettingsModule.vue'
import type { RequestItem } from '@/services/api'
import { apiService } from '@/services/api'

// 当前选中的菜单
const currentMenu = ref('proxy')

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

// 侧边栏收起状态 - 确保左右侧边栏都默认收起
const westCollapsed = ref(true)  // 默认收起
const eastCollapsed = ref(true)  // 默认收起，修复右侧工具栏宽度问题

// 计算面板宽度 - 收起时为40px，展开时为250px
const westPanelWidth = computed(() => westCollapsed.value ? 40 : 250)
const eastPanelWidth = computed(() => eastCollapsed.value ? 40 : 250)

// 菜单卡片配置
const menuCards = computed(() => [
  { name: 'proxy', title: '代理', icon: 'fas fa-exchange-alt' },
  { name: 'repeater', title: '重放', icon: 'fas fa-redo' },
  { name: 'settings', title: '设置', icon: 'fas fa-cog' }
])

// 事件处理
const handleMenuChange = (menuName: string) => {
  console.log('菜单切换:', menuName)
  currentMenu.value = menuName
}

const handleCardChange = (cardName: string, oldCard: string) => {
  console.log(`卡片切换: ${oldCard} -> ${cardName}`)
}

// 侧边栏切换事件
const toggleWestPanel = () => {
  westCollapsed.value = !westCollapsed.value
  console.log('左侧边栏切换:', westCollapsed.value ? '收起' : '展开')
}

const toggleEastPanel = () => {
  eastCollapsed.value = !eastCollapsed.value
  console.log('右侧边栏切换:', eastCollapsed.value ? '收起' : '展开')
}
</script>

<style scoped>
.main-border-layout {
  background-color: #f8f9fa;
}
</style>
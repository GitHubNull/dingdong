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
    <!-- 顶部：状态栏（可收起） -->
    <template #north v-if="!statusCollapsed">
      <StatusBarComponent @collapse="statusCollapsed = true" />
    </template>

    <!-- 左侧：项目管理工具栏 -->
    <template #west>
      <CollapsibleSidebar
        :level="westLevel"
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
        :level="eastLevel"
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
      <div class="relative h-full w-full">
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

        <!-- 状态栏收起后的悬浮恢复入口 -->
        <button
          v-if="statusCollapsed"
          class="status-restore"
          @click="statusCollapsed = false"
          title="展开状态栏"
          aria-label="展开状态栏"
        >
          <RiArrowDownSLine size="14" />
        </button>
      </div>
    </template>
  </BorderLayout>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import BorderLayout from './swing/BorderLayout.vue'
import CardLayout from './swing/CardLayout.vue'
import { RiArrowDownSLine } from '@remixicon/vue'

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

// 侧边栏三档宽度：0=展开(250) 1=收起(40) 2=贴边(20)
const SIDEBAR_WIDTHS = [250, 40, 20] as const
type SidebarLevel = 0 | 1 | 2
type CycleDir = -1 | 1

const westLevel = ref<SidebarLevel>(1)
const eastLevel = ref<SidebarLevel>(1)
// 下一次点击的方向：1=继续收起，-1=继续展开（到两端后反向）
const westDir = ref<CycleDir>(-1)
const eastDir = ref<CycleDir>(-1)

// 状态栏收起
const statusCollapsed = ref(false)

// 计算面板宽度
const westPanelWidth = computed(() => SIDEBAR_WIDTHS[westLevel.value])
const eastPanelWidth = computed(() => SIDEBAR_WIDTHS[eastLevel.value])

const cycleLevel = (level: SidebarLevel, dir: { value: CycleDir }): SidebarLevel => {
  if (level === 0) {
    dir.value = 1
    return 1
  }
  if (level === 2) {
    dir.value = -1
    return 1
  }
  return dir.value === 1 ? 2 : 0
}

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

// 侧边栏切换事件：展开 → 收起 → 贴边 → 收起 → 展开 ...
const toggleWestPanel = () => {
  westLevel.value = cycleLevel(westLevel.value, westDir)
}

const toggleEastPanel = () => {
  eastLevel.value = cycleLevel(eastLevel.value, eastDir)
}
</script>

<style scoped>
.main-border-layout {
  background-color: #f8f9fa;
}

.status-restore {
  @apply absolute top-0 left-1/2 -translate-x-1/2 z-30 h-4 px-4 flex items-center justify-center
         bg-white border border-t-0 border-gray-300 rounded-b-md shadow-sm
         text-gray-400 hover:text-blue-600 hover:border-blue-300 transition-colors;
}
</style>
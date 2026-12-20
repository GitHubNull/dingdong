<template>
  <div class="traffic-panel">
    <TrafficToolbar
      :view-mode="viewMode"
      @update:view-mode="handleViewModeChange"
      @open-capture-filter="showCaptureFilter = true"
    />

    <div class="traffic-content" :class="`layout-${viewMode}`">
      <template v-if="viewMode === 'left-right'">
        <div class="list-container">
          <TrafficListPanel
            :current-selected-id="selectedRequest ? String(selectedRequest.id) : null"
            :send-targets="sendTargets"
            @request-select="handleRequestSelect"
          />
        </div>

        <ResizableSplitter direction="horizontal" @resize="handleHorizontalResize" />

        <div class="detail-container" :style="{ width: rightPanelWidth }">
          <ContentPanel
            :selected-request="selectedRequest"
            :readonly="true"
            :allow-manual-pipeline="true"
            hide-toolbar
            @send-to-repeater="handleSendToRepeater"
          />
        </div>
      </template>

      <template v-else-if="viewMode === 'top-bottom'">
        <div class="list-container top">
          <TrafficListPanel
            :current-selected-id="selectedRequest ? String(selectedRequest.id) : null"
            :send-targets="sendTargets"
            @request-select="handleRequestSelect"
          />
        </div>

        <ResizableSplitter direction="vertical" @resize="handleVerticalResize" />

        <div class="detail-container bottom" :style="{ height: bottomPanelHeight }">
          <ContentPanel
            :selected-request="selectedRequest"
            :readonly="true"
            :allow-manual-pipeline="true"
            hide-toolbar
            @send-to-repeater="handleSendToRepeater"
          />
        </div>
      </template>

      <template v-else>
        <GTabs v-model="activeTabsSubTab" :tabs="trafficTabs" class="traffic-tabs">
          <div v-show="activeTabsSubTab === 'list'" class="tab-content">
            <TrafficListPanel
              :current-selected-id="selectedRequest ? String(selectedRequest.id) : null"
              :send-targets="sendTargets"
              @request-select="handleRequestSelect"
            />
          </div>
          <div v-show="activeTabsSubTab === 'detail'" class="tab-content">
            <ContentPanel
              :selected-request="selectedRequest"
              :readonly="true"
              :allow-manual-pipeline="true"
              hide-toolbar
              @send-to-repeater="handleSendToRepeater"
            />
          </div>
        </GTabs>
      </template>
    </div>

    <TrafficCaptureFilterDialog
      v-model="showCaptureFilter"
      :filter="trafficStore.config.value.filter"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref, watch } from 'vue'
import { RiInformationLine, RiListUnordered } from '@remixicon/vue'
import TrafficToolbar from '@/components/traffic/TrafficToolbar.vue'
import TrafficListPanel from '@/components/traffic/TrafficListPanel.vue'
import TrafficCaptureFilterDialog from '@/components/traffic/TrafficCaptureFilterDialog.vue'
import ContentPanel from '@/components/panels/ContentPanel.vue'
import ResizableSplitter from '@/components/layout/ResizableSplitter.vue'
import GTabs from '@/components/ui/navigation/GTabs.vue'
import { trafficSendTargets } from '@/components/traffic/sendTargets'
import { sendRequestToHammer } from '@/components/hammer/sendToHammer'
import { sendRequestsToComparer } from '@/components/comparer/sendToComparer'
import { sendRequestsToPlugin, usePluginSendTargets } from '@/composables/pluginSendTargets'
import { trafficStore } from '@/stores/traffic'
import { intruderTargetsStore } from '@/stores/intruderTargets'
import { mockStore } from '@/stores/mock'
import { apiService, type RequestItem } from '@/services/api'

const { t } = useI18n()

type ViewMode = 'left-right' | 'top-bottom' | 'tabs'

const emit = defineEmits<{
  'send-to-repeater': [requests: RequestItem[]]
}>()

const viewMode = ref<ViewMode>('left-right')
const activeTabsSubTab = ref('list')
const rightPanelWidth = ref('45%')
const bottomPanelHeight = ref('45%')
const selectedRequest = ref<RequestItem | null>(null)
const showCaptureFilter = ref(false)

watch(
  () => trafficStore.items.value,
  () => {
    if (!selectedRequest.value) return
    if (!trafficStore.find(selectedRequest.value.id)) selectedRequest.value = null
  }
)

const trafficTabs = computed(() => [
  { name: 'list', label: t('traffic.tabs.list'), icon: RiListUnordered },
  { name: 'detail', label: t('traffic.tabs.detail'), icon: RiInformationLine }
])

const { pluginTargets } = usePluginSendTargets()

const sendTargets = computed(() => [
  ...trafficSendTargets({
    repeater: (requests) => emit('send-to-repeater', requests),
    intruder: (requests) => {
      void intruderTargetsStore.addTargets(requests)
    },
    mock: (requests) => {
      void mockStore.prefillFromRequests(requests)
    },
    hammer: (requests) => {
      if (requests.length) void sendRequestToHammer(requests[0])
    },
    comparer: (requests, opts) => {
      void sendRequestsToComparer(requests, opts)
    }
  }),
  ...pluginTargets.value.map((target) => ({
    id: `plugin:${target.pluginId}:${target.actionId}`,
    label: `${t('traffic.send.plugin')} ${target.name}`,
    title: `${t('traffic.send.pluginTitle')}（${target.name}）`,
    labelKey: 'traffic.send.plugin',
    titleKey: 'traffic.send.pluginTitle',
    labelText: `${t('traffic.send.plugin')} ${target.name}`,
    titleText: `${t('traffic.send.pluginTitle')}（${target.name}）`,
    send: (requests: RequestItem[]) => {
      if (target.singleSelectionOnly && requests.length !== 1) return
      void sendRequestsToPlugin(target, requests)
    }
  }))
])

async function handleRequestSelect(request: RequestItem): Promise<void> {
  try {
    const detail = await apiService.getRequestDetail(request.id)
    selectedRequest.value = detail ? { ...request, ...detail } : request
  } catch {
    selectedRequest.value = request
  }
  if (viewMode.value === 'tabs') activeTabsSubTab.value = 'detail'
}

function handleSendToRepeater(requests: RequestItem[]): void {
  emit('send-to-repeater', requests)
}

function handleViewModeChange(mode: ViewMode): void {
  viewMode.value = mode
  if (mode === 'tabs' && selectedRequest.value) activeTabsSubTab.value = 'detail'
}

function handleHorizontalResize(delta: number): void {
  const container = document.querySelector('.traffic-content')
  if (!(container instanceof HTMLElement)) return
  const current = parseFloat(rightPanelWidth.value)
  const next = current - (delta / container.clientWidth) * 100
  rightPanelWidth.value = `${Math.max(20, Math.min(80, next))}%`
}

function handleVerticalResize(delta: number): void {
  const container = document.querySelector('.traffic-content')
  if (!(container instanceof HTMLElement)) return
  const current = parseFloat(bottomPanelHeight.value)
  const next = current - (delta / container.clientHeight) * 100
  bottomPanelHeight.value = `${Math.max(20, Math.min(80, next))}%`
}
</script>

<style scoped>
.traffic-panel {
  @apply flex h-full w-full flex-col bg-white;
}
.traffic-content {
  @apply flex-1 overflow-hidden;
}
.layout-left-right {
  @apply flex h-full;
}
.layout-left-right .list-container {
  @apply flex-1 min-w-0;
}
.layout-left-right .detail-container {
  @apply flex-shrink-0 min-w-0;
}
.layout-top-bottom {
  @apply flex h-full flex-col;
}
.layout-top-bottom .list-container.top {
  @apply flex-1 min-h-0;
}
.layout-top-bottom .detail-container.bottom {
  @apply flex-shrink-0 min-h-0;
}
.traffic-tabs {
  @apply h-full;
}
.tab-content {
  @apply h-full;
}
.list-container,
.detail-container {
  @apply h-full overflow-hidden;
}
</style>

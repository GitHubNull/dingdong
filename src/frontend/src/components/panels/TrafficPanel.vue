<template>
  <div class="traffic-panel">
    <TrafficToolbar
      :view-mode="viewMode"
      @update:view-mode="handleViewModeChange"
      @open-capture-filter="showCaptureFilter = true"
    />

    <div ref="contentRef" class="traffic-content" :class="`layout-${viewMode}`">
      <template v-if="viewMode === 'left-right'">
        <div class="list-container">
          <TrafficListPanel
            :current-selected-id="selectedRequest ? String(selectedRequest.id) : null"
            :send-targets="sendTargets"
            @request-select="handleRequestSelect"
          />
        </div>

        <ResizableSplitter
          direction="horizontal"
          @resize-start="horizontalStart"
          @resize="horizontalResize"
          @resize-end="horizontalEnd"
        />

        <div class="detail-container" :style="{ width: (100 - leftWidth) + '%' }">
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

        <ResizableSplitter
          direction="vertical"
          @resize-start="verticalStart"
          @resize="verticalResize"
          @resize-end="verticalEnd"
        />

        <div class="detail-container bottom" :style="{ height: (100 - topHeight) + '%' }">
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
import { DdInfo, DdList } from '@/components/ui/icon/ddCompatIcons'
import TrafficToolbar from '@/components/traffic/TrafficToolbar.vue'
import TrafficListPanel from '@/components/traffic/TrafficListPanel.vue'
import TrafficCaptureFilterDialog from '@/components/traffic/TrafficCaptureFilterDialog.vue'
import ContentPanel from '@/components/panels/ContentPanel.vue'
import ResizableSplitter from '@/components/layout/ResizableSplitter.vue'
import { useResizableLayout } from '@/components/layout/composables/useResizableLayout'
import GTabs from 'dingdong-ui/components/navigation/GTabs.vue'
import { trafficSendTargets } from '@/components/traffic/sendTargets'
import { sendRequestToHammer } from '@/components/hammer/sendToHammer'
import { sendRequestsToComparer } from '@/components/comparer/sendToComparer'
import { sendRequestsToPlugin, usePluginSendTargets } from '@/composables/pluginSendTargets'
import { trafficStore } from '@/stores/traffic'
import { trafficViewStore, type TrafficPanelViewMode } from '@/stores/trafficView'
import { intruderTargetsStore } from '@/stores/intruderTargets'
import { mockStore } from '@/stores/mock'
import { apiService, type RequestItem } from '@/services/api'

const { t } = useI18n()

type ViewMode = TrafficPanelViewMode

const emit = defineEmits<{
  'send-to-repeater': [requests: RequestItem[]]
}>()

const viewMode = trafficViewStore.viewMode
const activeTabsSubTab = trafficViewStore.activeTabsSubTab
const showCaptureFilter = ref(false)
const contentRef = ref<HTMLElement>()
const {
  leftWidth,
  topHeight,
  horizontalStart,
  horizontalResize,
  horizontalEnd,
  verticalStart,
  verticalResize,
  verticalEnd
} = useResizableLayout(contentRef, {
  defaultLeftWidth: 55,
  defaultTopHeight: 55,
  minLeftWidth: 20,
  maxLeftWidth: 80,
  minTopHeight: 20,
  maxTopHeight: 80
})
const selectedRequest = trafficViewStore.selectedRequest

watch(
  () => trafficStore.items.value,
  () => {
    trafficViewStore.pruneSelection(trafficStore.items.value)
  }
)

const trafficTabs = computed(() => [
  { name: 'list', label: t('traffic.tabs.list'), icon: DdList },
  { name: 'detail', label: t('traffic.tabs.detail'), icon: DdInfo }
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

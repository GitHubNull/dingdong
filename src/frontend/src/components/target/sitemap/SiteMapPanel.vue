<template>
  <div class="site-map-panel">
    <div class="site-map-panel__toolbar">
      <span class="site-map-panel__title">{{ t('target.siteMap.title') }}</span>
      <span class="site-map-panel__hint">{{ t('target.siteMap.hint') }}</span>
      <button
        type="button"
        class="site-map-panel__refresh"
        :disabled="loading"
        :title="loading ? t('target.siteMap.loadingTitle') : t('target.siteMap.refreshTitle')"
        @click="loadSiteMap"
      >
        <DdRefresh size="14" :class="{ 'animate-spin': loading }" />
        {{ t('target.siteMap.refresh') }}
      </button>
    </div>

    <div v-if="loading && tree.length === 0" class="site-map-panel__loading">
      <span class="text-sm text-gray-500">{{ t('target.siteMap.loading') }}</span>
    </div>

    <GEmpty
      v-else-if="isEmpty"
      type="default"
      :description="t('target.siteMap.empty')"
      size="large"
      class="site-map-panel__empty"
    >
      <template #description>
        <div class="site-map-panel__empty-text">
          <p class="font-medium text-gray-700">{{ t('target.siteMap.empty') }}</p>
          <p class="mt-2 text-sm text-gray-500">
            {{ t('target.siteMap.emptyDesc1') }}<br />
            {{ t('target.siteMap.emptyDesc2') }}
          </p>
        </div>
      </template>
    </GEmpty>

    <div v-else class="site-map-panel__body">
      <div class="site-map-panel__tree">
        <SiteMapTree :nodes="tree" :selected-key="selectedNode?.key" @select="selectNode" />
      </div>

      <div class="site-map-panel__detail">
        <div v-if="selectedNode" class="site-map-panel__detail-header">
          <DdLink class="site-map-panel__detail-icon" size="14" />
          <span class="site-map-panel__detail-title" :title="detailTitle">{{ detailTitle }}</span>
          <span class="site-map-panel__detail-count">{{ t('target.siteMap.requestCount', { count: nodeRequests.length }) }}</span>
        </div>
        <div v-if="nodeRequestsLoading" class="site-map-panel__loading">
          <span class="text-sm text-gray-500">{{ t('target.siteMap.loadingRequests') }}</span>
        </div>
        <GEmpty
          v-else-if="!selectedNode"
          type="search"
          :description="t('target.siteMap.selectNode')"
        />
        <GEmpty v-else-if="nodeRequests.length === 0" :description="t('target.siteMap.nodeEmpty')" />
        <div v-else class="site-map-panel__table-wrap">
          <table class="site-map-panel__table">
            <thead>
              <tr>
                <th>{{ t('target.siteMap.colMethod') }}</th>
                <th>{{ t('target.siteMap.colPath') }}</th>
                <th>{{ t('target.siteMap.colStatus') }}</th>
                <th>{{ t('target.siteMap.colSize') }}</th>
                <th>{{ t('target.siteMap.colTime') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="request in nodeRequests" :key="request.id" @click="openDetail(request)">
                <td>
                  <span class="site-map-panel__method" :class="getMethodClass(request.method)">
                    {{ request.method }}
                  </span>
                </td>
                <td class="site-map-panel__path" :title="request.path">{{ request.path || '/' }}</td>
                <td>
                  <span :class="getStatusClass(request.statusCode)">{{ request.statusCode || '—' }}</span>
                </td>
                <td class="text-gray-500">{{ formatFileSize(request.responseLength) }}</td>
                <td class="text-gray-500">{{ formatTime(request.timestamp, 'time') }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <RequestDetailModal v-model="detailVisible" :request="detailRequest" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref, watch } from 'vue'
import { DdLink, DdRefresh } from '@/components/ui/icon/ddCompatIcons'
import { type RequestItem, type SiteMapRequest } from '@/services/api'
import { formatFileSize, formatTime, getMethodClass, getStatusClass } from '@/utils/request-utils'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'

const { t } = useI18n()
import RequestDetailModal from '@/components/request-list/RequestDetailModal.vue'
import SiteMapTree from './SiteMapTree.vue'
import { useSiteMap } from './useSiteMap'

const props = defineProps<{
  active: boolean
}>()

const {
  loading,
  tree,
  isEmpty,
  selectedNode,
  nodeRequests,
  nodeRequestsLoading,
  loadSiteMap,
  selectNode
} = useSiteMap()

watch(() => props.active, (active) => {
  if (active) void loadSiteMap()
}, { immediate: true })

const detailVisible = ref(false)
const detailRequest = ref<RequestItem | null>(null)

const detailTitle = computed(() => {
  if (!selectedNode.value) return ''
  return selectedNode.value.kind === 'host' ? selectedNode.value.label : `${selectedNode.value.host}${selectedNode.value.pathPrefix ?? ''}`
})

function openDetail(request: SiteMapRequest) {
  if (!selectedNode.value) return
  detailRequest.value = {
    id: request.id,
    dataSequence: request.id,
    method: request.method,
    host: selectedNode.value.host,
    targetPort: 0,
    url: request.url,
    path: request.path,
    statusCode: request.statusCode,
    dateTime: new Date(request.timestamp),
    responseLength: request.responseLength,
    contentType: request.contentType,
    hasParams: false,
    hasBodyParams: false,
    hasResponse: request.statusCode > 0,
    isModified: false,
    isTLS: selectedNode.value.isTls,
    timestamp: new Date(request.timestamp),
    duration: 0
  }
  detailVisible.value = true
}
</script>

<style scoped>
.site-map-panel {
  @apply flex h-full flex-col bg-gray-50;
}

.site-map-panel__toolbar {
  @apply flex h-9 shrink-0 items-center gap-2 border-b border-gray-200 bg-white px-3;
}

.site-map-panel__title {
  @apply text-sm font-semibold text-gray-900;
}

.site-map-panel__hint {
  @apply flex-1 truncate text-xs text-gray-400;
}

.site-map-panel__refresh {
  @apply flex items-center gap-1 rounded px-2 py-1 text-xs text-gray-600 hover:bg-gray-100 disabled:opacity-50;
}

.site-map-panel__loading {
  @apply flex flex-1 items-center justify-center py-10;
}

.site-map-panel__empty {
  @apply flex-1 justify-center;
}

.site-map-panel__empty-text {
  @apply max-w-md;
}

.site-map-panel__body {
  @apply flex min-h-0 flex-1;
}

.site-map-panel__tree {
  @apply w-80 shrink-0 overflow-auto border-r border-gray-200 bg-white py-1;
}

.site-map-panel__detail {
  @apply flex min-w-0 flex-1 flex-col;
}

.site-map-panel__detail-header {
  @apply flex h-8 shrink-0 items-center gap-1.5 border-b border-gray-200 bg-white px-3 text-[13px];
}

.site-map-panel__detail-icon {
  @apply shrink-0 text-gray-400;
}

.site-map-panel__detail-title {
  @apply min-w-0 flex-1 truncate font-medium text-gray-800;
}

.site-map-panel__detail-count {
  @apply shrink-0 text-xs text-gray-400;
}

.site-map-panel__table-wrap {
  @apply min-h-0 flex-1 overflow-auto;
}

.site-map-panel__table {
  @apply w-full border-collapse text-[13px];
}

.site-map-panel__table thead th {
  @apply sticky top-0 z-10 border-b border-gray-200 bg-gray-50 px-3 py-1.5 text-left text-xs font-medium text-gray-500;
}

.site-map-panel__table tbody td {
  @apply border-b border-gray-100 px-3 py-1.5;
}

.site-map-panel__table tbody tr {
  @apply cursor-pointer;
}

.site-map-panel__table tbody tr:hover {
  @apply bg-blue-50;
}

.site-map-panel__method {
  @apply font-mono text-xs font-semibold;
}

.site-map-panel__path {
  @apply max-w-0 truncate font-mono text-gray-700;
}
</style>

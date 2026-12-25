<!-- 流水线图管理弹窗：顶部跨钩子全局搜索 + 每钩子独立页签（各自搜索过滤）+ 新建/维护。 -->
<template>
  <GModal
    :model-value="modelValue"
    size="xlarge"
    compact-header
    maximizable
    body-class="g-modal__body--flush"
    :title="t('pipeline.graph.managerTitle')"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="graph-manager">
      <div class="manager-top">
        <PipelineGraphSearch
          v-model="globalQuery"
          size="sm"
          class="global-search"
          :placeholder="t('pipeline.graph.managerSearchPlaceholder')"
        />
        <GButton variant="primary" size="sm" @click="addInActiveHook">
          <template #icon><DdPlus size="14" /></template>
          {{ t('pipeline.graph.create') }}
        </GButton>
      </div>

      <div class="manager-tabs" role="tablist">
        <button
          v-for="tab in hookTabs"
          :key="tab.hook"
          type="button"
          role="tab"
          class="manager-tab"
          :class="{ 'manager-tab--active': activeHook === tab.hook }"
          :aria-selected="activeHook === tab.hook"
          @click="activeHook = tab.hook"
        >
          <span class="tab-dot" :style="{ background: HOOK_COLORS[tab.hook] }" />
          <span>{{ t(`pipeline.hooks.${tab.hook}`) }}</span>
          <span class="tab-count">
            {{ globalSearching ? `${tab.matched}/${tab.total}` : tab.total }}
          </span>
        </button>
      </div>

      <div class="manager-toolbar">
        <PipelineGraphSearch
          v-model="tabQueries[activeHook]"
          size="sm"
          class="tab-search"
          :placeholder="t('pipeline.graph.managerFilterPlaceholder', { hook: t(`pipeline.hooks.${activeHook}`) })"
        />
        <span class="result-hint">
          {{
            globalSearching
              ? t('pipeline.graph.globalResultHint', { count: visibleGraphs.length })
              : t('pipeline.graph.totalCount', { count: visibleGraphs.length })
          }}
        </span>
      </div>

      <div class="manager-body scrollbar-thin">
        <PipelineGraphManagerTable
          v-if="visibleGraphs.length > 0"
          :graphs="visibleGraphs"
          @open="closeAfterOpen"
          @delete="deleteTarget = $event"
        />
        <div v-else class="manager-empty">
          <GEmpty :description="emptyDescription">
            <template #actions>
              <GEmptyAction :icon="DdPlus" :label="t('pipeline.graph.create')" @click="addInActiveHook" />
            </template>
          </GEmpty>
        </div>
      </div>
    </div>
  </GModal>

  <GConfirm
    :model-value="deleteTarget !== null"
    :title="t('pipeline.graph.deleteTitle')"
    :content="deleteTarget ? t('pipeline.graph.deleteContent', { name: deleteTarget.name || deleteTarget.id }) : ''"
    type="warning"
    confirm-button-type="danger"
    :confirm-text="t('pipeline.graph.delete')"
    :cancel-text="t('common.cancel')"
    @confirm="confirmDelete"
    @update:model-value="deleteTarget = null"
  />
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdPlus } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GConfirm from 'dingdong-ui/components/feedback/GConfirm.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GEmptyAction from '@/components/common/ui/GEmptyAction.vue'
import { pipelineStore } from '@/stores/pipeline'
import {
  HOOK_POINTS,
  type HookPoint,
  type PipelineGraph
} from '@/services/api/pipelineTypes'
import { createGraph, filterGraphs, removeGraph } from './graphOps'
import { HOOK_COLORS } from './nodeCatalog'
import PipelineGraphSearch from './PipelineGraphSearch.vue'
import PipelineGraphManagerTable from './PipelineGraphManagerTable.vue'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const { t } = useI18n()
const activeHook = ref<HookPoint>('preSend')
const globalQuery = ref('')
const tabQueries = reactive<Record<HookPoint, string>>({
  preSend: '',
  postSend: '',
  postReceive: '',
  preDisplay: '',
  postDisplay: '',
  manual: ''
})
const deleteTarget = ref<PipelineGraph | null>(null)

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    deleteTarget.value = null
    activeHook.value = pipelineStore.selectedGraph.value?.hook ?? 'preSend'
  }
)

const allGraphs = computed(() => pipelineStore.config.value.graphs)
const globalSearching = computed(() => !!globalQuery.value.trim())
const visibleGraphs = computed(() =>
  globalSearching.value
    ? filterGraphs(allGraphs.value, globalQuery.value)
    : filterGraphs(pipelineStore.graphsByHook(activeHook.value), tabQueries[activeHook.value])
)
const hookTabs = computed(() =>
  HOOK_POINTS.map((hook) => {
    const list = pipelineStore.graphsByHook(hook)
    return {
      hook,
      total: list.length,
      matched: globalSearching.value ? filterGraphs(list, globalQuery.value).length : list.length
    }
  })
)
const emptyDescription = computed(() =>
  globalSearching.value || tabQueries[activeHook.value].trim()
    ? t('pipeline.graph.noMatchAny')
    : t('pipeline.graph.emptyHook')
)

function addInActiveHook(): void {
  const graph = createGraph(
    pipelineStore.config.value,
    activeHook.value,
    t(`pipeline.hooks.${activeHook.value}`)
  )
  pipelineStore.selectGraph(graph.id)
}

function confirmDelete(): void {
  const target = deleteTarget.value
  deleteTarget.value = null
  if (!target) return
  const nextId = removeGraph(
    pipelineStore.config.value,
    target.id,
    pipelineStore.selectedGraphId.value
  )
  if (nextId !== pipelineStore.selectedGraphId.value) pipelineStore.selectGraph(nextId)
}

function closeAfterOpen(): void {
  emit('update:modelValue', false)
}
</script>

<style scoped>
.graph-manager {
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: 100%;
  min-height: 480px;
  padding: 12px 16px 16px;
}

.manager-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-shrink: 0;
}

.global-search {
  width: 340px;
  max-width: 60%;
}

.manager-tabs {
  display: flex;
  align-items: stretch;
  gap: 4px;
  padding: 0 4px;
  border-bottom: 1px solid rgb(var(--c-gray-200));
  flex-shrink: 0;
}

.manager-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  margin-bottom: -1px;
  border: none;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: rgb(var(--c-gray-600));
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: color 0.12s ease, border-color 0.12s ease;
}

.manager-tab:hover {
  color: rgb(var(--c-gray-900));
}

.manager-tab--active {
  color: rgb(var(--c-blue-600));
  border-bottom-color: rgb(var(--c-blue-600));
}

.tab-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.tab-count {
  padding: 0 6px;
  border-radius: 8px;
  background: rgb(var(--c-gray-100));
  color: rgb(var(--c-gray-500));
  font-size: 10px;
  font-weight: 400;
  line-height: 1.5;
}

.manager-tab--active .tab-count {
  background: rgb(var(--c-blue-100, 219 234 254));
  color: rgb(var(--c-blue-700, 29 78 216));
}

.manager-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-shrink: 0;
}

.tab-search {
  width: 280px;
  max-width: 55%;
}

.result-hint {
  font-size: 11px;
  color: rgb(var(--c-gray-500));
}

.manager-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  border: 1px solid rgb(var(--c-gray-200));
  border-radius: 6px;
}

.manager-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 240px;
  height: 100%;
}
</style>

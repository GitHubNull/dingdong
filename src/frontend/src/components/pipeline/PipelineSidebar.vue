<template>
  <div class="pipeline-sidebar">
    <div
      class="sidebar-section graphs-section"
      :class="{ 'graphs-section--collapsed': uiPrefs.graphsCollapsed }"
    >
      <div class="graphs-head">
        <button
          type="button"
          class="graphs-head-toggle"
          :aria-expanded="!uiPrefs.graphsCollapsed"
          @click="pipelineUi.toggleGraphs()"
        >
          <component
            :is="uiPrefs.graphsCollapsed ? RiArrowRightSLine : RiArrowDownSLine"
            size="13"
          />
          <span>{{ t('pipeline.graph.listTitle') }}</span>
          <span class="graphs-total">{{ config.graphs.length }}</span>
        </button>
        <div v-show="!uiPrefs.graphsCollapsed" class="graphs-head-actions">
          <GTooltip
            placement="bottom"
            :content="allHooksCollapsed ? t('pipeline.graph.expandAll') : t('pipeline.graph.collapseAll')"
          >
            <button
              type="button"
              class="head-btn"
              :aria-label="allHooksCollapsed ? t('pipeline.graph.expandAll') : t('pipeline.graph.collapseAll')"
              @click="toggleAllHooks"
            >
              <component :is="allHooksCollapsed ? RiExpandUpDownLine : RiContractUpDownLine" size="14" />
            </button>
          </GTooltip>
          <GTooltip placement="bottom" :content="t('pipeline.graph.manage')">
            <button
              type="button"
              class="head-btn"
              :aria-label="t('pipeline.graph.manage')"
              @click="managerOpen = true"
            >
              <RiListSettingsLine size="14" />
            </button>
          </GTooltip>
        </div>
      </div>

      <template v-if="!uiPrefs.graphsCollapsed">
        <PipelineGraphSearch
          v-model="globalQuery"
          class="graphs-global-search"
          :placeholder="t('pipeline.graph.searchAllPlaceholder')"
        />
        <div class="hook-groups scrollbar-thin">
          <PipelineHookGroup
            v-for="hook in visibleHooks"
            :key="hook"
            :hook="hook"
            :graphs="pipelineStore.graphsByHook(hook)"
            :selected-graph-id="selectedGraphId"
            :collapsed="!!uiPrefs.collapsedHooks[hook]"
            :global-query="globalQuery"
            @toggle-collapse="pipelineUi.toggleHook"
            @add-graph="(target) => emit('add-graph', target)"
            @remove-graph="deleteTarget = $event"
          />
          <div v-if="globalSearching && visibleHooks.length === 0" class="graphs-empty">
            {{ t('pipeline.graph.noMatchAny') }}
          </div>
        </div>
      </template>
    </div>

    <div class="sidebar-section palette scrollbar-thin">
      <div class="palette-title">{{ t('pipeline.node.add') }}</div>
      <div
        v-for="category in NODE_CATEGORIES"
        :key="category.id"
        class="palette-category"
        :data-category="category.id"
      >
        <button
          type="button"
          class="category-head"
          :aria-expanded="!collapsed[category.id]"
          @click="toggleCategory(category.id)"
        >
          <component :is="collapsed[category.id] ? RiArrowRightSLine : RiArrowDownSLine" size="13" />
          <span class="category-name">{{ t(category.labelKey) }}</span>
          <span class="category-count">{{ category.kinds.length }}</span>
        </button>
        <div v-show="!collapsed[category.id]" class="palette-list">
          <button
            v-for="kind in category.kinds"
            :key="kind"
            class="palette-item"
            draggable="true"
            :disabled="!hasSelection"
            :style="{ '--kind-color': metaOf(kind).color, '--kind-dark': metaOf(kind).dark }"
            @dragstart="onDragStart($event, kind)"
            @click="emit('add-node', kind)"
          >
            <span class="palette-icon">
              <component :is="metaOf(kind).icon" :size="13" />
            </span>
            <span class="palette-label">{{ t(`pipeline.node.kinds.${kind}`) }}</span>
          </button>
        </div>
      </div>
    </div>

    <PipelineGraphManager v-model="managerOpen" />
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
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  RiArrowDownSLine,
  RiArrowRightSLine,
  RiContractUpDownLine,
  RiExpandUpDownLine,
  RiListSettingsLine
} from '@remixicon/vue'

import GConfirm from '@/components/ui/feedback/GConfirm.vue'
import GTooltip from '@/components/ui/feedback/GTooltip.vue'
import { pipelineStore } from '@/stores/pipeline'
import { pipelineUi } from '@/stores/pipelineUi'
import {
  HOOK_POINTS,
  type HookPoint,
  type PipelineGraph,
  type PipelineNodeKind
} from '@/services/api/pipelineTypes'
import { NODE_CATEGORIES, NODE_KIND_META, type NodeCategoryId } from './nodeCatalog'
import { filterGraphs, removeGraph } from './graphOps'
import PipelineGraphManager from './PipelineGraphManager.vue'
import PipelineGraphSearch from './PipelineGraphSearch.vue'
import PipelineHookGroup from './PipelineHookGroup.vue'

const emit = defineEmits<{
  'add-node': [kind: PipelineNodeKind]
  'add-graph': [hook: HookPoint]
}>()

const { t } = useI18n()
const config = pipelineStore.config
const selectedGraphId = pipelineStore.selectedGraphId
const uiPrefs = pipelineUi.prefs
const hasSelection = computed(() => !!pipelineStore.selectedGraph.value)
const collapsed = reactive<Partial<Record<NodeCategoryId, boolean>>>({})
const globalQuery = ref('')
const managerOpen = ref(false)
const deleteTarget = ref<PipelineGraph | null>(null)

const globalSearching = computed(() => !!globalQuery.value.trim())
const visibleHooks = computed(() =>
  globalSearching.value
    ? HOOK_POINTS.filter((hook) => filterGraphs(pipelineStore.graphsByHook(hook), globalQuery.value).length > 0)
    : HOOK_POINTS
)
const allHooksCollapsed = computed(() => HOOK_POINTS.every((hook) => !!uiPrefs.collapsedHooks[hook]))

function toggleAllHooks(): void {
  pipelineUi.setAllHooksCollapsed(!allHooksCollapsed.value)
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

function toggleCategory(id: NodeCategoryId): void {
  collapsed[id] = !collapsed[id]
}

function metaOf(kind: PipelineNodeKind) {
  return NODE_KIND_META[kind]
}

function onDragStart(event: DragEvent, kind: PipelineNodeKind): void {
  event.dataTransfer?.setData('application/dd-pipeline-node', kind)
}
</script>

<style scoped src="./PipelineSidebar.styles.css"></style>

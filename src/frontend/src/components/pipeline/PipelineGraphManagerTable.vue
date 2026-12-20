<!-- 图管理弹窗表格：行内重命名、钩子/方向调整、启停、打开、创建副本、删除。 -->
<template>
  <table class="manager-table">
    <thead>
      <tr>
        <th class="col-name">{{ t('pipeline.graph.name') }}</th>
        <th class="col-hook">{{ t('pipeline.graph.hook') }}</th>
        <th class="col-direction">{{ t('pipeline.graph.direction') }}</th>
        <th class="col-scale">{{ t('pipeline.graph.scaleColumn') }}</th>
        <th class="col-enabled">{{ t('pipeline.graph.enabled') }}</th>
        <th class="col-actions">{{ t('pipeline.graph.actionsColumn') }}</th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="graph in graphs"
        :key="graph.id"
        class="graph-row"
        :class="{ 'graph-row--active': graph.id === selectedGraphId }"
        @click="pipelineStore.selectGraph(graph.id)"
        @dblclick="openGraph(graph.id)"
      >
        <td class="col-name">
          <input
            v-if="editingId === graph.id"
            :ref="setRenameEl"
            v-model="draftName"
            class="rename-input"
            type="text"
            :aria-label="t('pipeline.graph.rename')"
            @click.stop
            @keydown.enter.prevent="commitRename"
            @keydown.esc.prevent="cancelRename"
            @blur="commitRename"
          />
          <button
            v-else
            type="button"
            class="name-btn"
            :title="graph.name || graph.id"
            @click.stop="openGraph(graph.id)"
          >
            <span class="name-text">{{ graph.name || graph.id }}</span>
            <span v-if="graph.id === selectedGraphId" class="current-badge">
              {{ t('pipeline.graph.current') }}
            </span>
          </button>
        </td>
        <td class="col-hook" @click.stop>
          <GSelect
            :model-value="graph.hook"
            size="small"
            :options="hookOptions"
            :aria-label="t('pipeline.graph.hook')"
            @update:model-value="pipelineStore.setGraphHook(graph.id, $event as HookPoint)"
          />
        </td>
        <td class="col-direction" @click.stop>
          <GSelect
            :model-value="graph.direction"
            size="small"
            :options="directionOptions"
            :aria-label="t('pipeline.graph.direction')"
            @update:model-value="graph.direction = $event as PipelineDirection"
          />
        </td>
        <td class="col-scale">
          {{ t('pipeline.graph.scale', { nodes: graph.nodes.length, edges: graph.edges.length }) }}
        </td>
        <td class="col-enabled" @click.stop>
          <GSwitch
            :model-value="graph.enabled"
            size="small"
            :aria-label="t('pipeline.graph.enabled')"
            :title="graph.hook === 'manual' ? t('pipeline.graph.manualEnabledHint') : t('pipeline.graph.exclusiveHint')"
            @update:model-value="pipelineStore.setGraphEnabled(graph.id, $event)"
          />
        </td>
        <td class="col-actions" @click.stop>
          <GTooltip placement="top" :content="t('pipeline.graph.open')">
            <button type="button" class="row-btn" :aria-label="t('pipeline.graph.open')" @click="openGraph(graph.id)">
              <RiFolderOpenLine size="14" />
            </button>
          </GTooltip>
          <GTooltip placement="top" :content="t('pipeline.graph.rename')">
            <button type="button" class="row-btn" :aria-label="t('pipeline.graph.rename')" @click="startRename(graph)">
              <RiPencilLine size="14" />
            </button>
          </GTooltip>
          <GTooltip placement="top" :content="t('pipeline.graph.duplicate')">
            <button type="button" class="row-btn" :aria-label="t('pipeline.graph.duplicate')" @click="duplicate(graph.id)">
              <RiFileCopyLine size="14" />
            </button>
          </GTooltip>
          <GTooltip placement="top" :content="t('pipeline.graph.delete')">
            <button type="button" class="row-btn row-btn--danger" :aria-label="t('pipeline.graph.delete')" @click="emit('delete', graph)">
              <RiDeleteBinLine size="14" />
            </button>
          </GTooltip>
        </td>
      </tr>
    </tbody>
  </table>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, type ComponentPublicInstance } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  RiDeleteBinLine,
  RiFileCopyLine,
  RiFolderOpenLine,
  RiPencilLine
} from '@remixicon/vue'

import GSelect from '@/components/ui/basic/GSelect.vue'
import GSwitch from '@/components/ui/basic/GSwitch.vue'
import GTooltip from '@/components/ui/feedback/GTooltip.vue'
import { pipelineStore } from '@/stores/pipeline'
import {
  HOOK_POINTS,
  LIVE_HOOKS,
  type HookPoint,
  type PipelineDirection,
  type PipelineGraph
} from '@/services/api/pipelineTypes'
import { duplicateGraph } from './graphOps'

defineProps<{ graphs: PipelineGraph[] }>()
const emit = defineEmits<{
  open: [graphId: string]
  delete: [graph: PipelineGraph]
}>()

const { t } = useI18n()
const selectedGraphId = pipelineStore.selectedGraphId
const editingId = ref('')
const draftName = ref('')
const renameEl = ref<HTMLInputElement | null>(null)

const hookOptions = computed(() =>
  HOOK_POINTS.map((hook) => ({
    value: hook,
    label:
      hook === 'manual'
        ? t(`pipeline.hooks.${hook}`)
        : t(`pipeline.hooks.${hook}`) +
          (LIVE_HOOKS.includes(hook) ? '' : `（${t('pipeline.hooks.notLiveShort')}）`)
  }))
)
const directionOptions = computed(() =>
  (['request', 'response', 'both'] as const).map((value) => ({
    value,
    label: t(`pipeline.direction.${value}`)
  }))
)

function setRenameEl(el: Element | ComponentPublicInstance | null): void {
  renameEl.value = el instanceof HTMLInputElement ? el : null
}

function openGraph(id: string): void {
  pipelineStore.selectGraph(id)
  emit('open', id)
}

function startRename(graph: PipelineGraph): void {
  editingId.value = graph.id
  draftName.value = graph.name || graph.id
  void nextTick(() => {
    renameEl.value?.focus()
    renameEl.value?.select()
  })
}

function commitRename(): void {
  const id = editingId.value
  if (!id) return
  editingId.value = ''
  const graph = pipelineStore.config.value.graphs.find((item) => item.id === id)
  const name = draftName.value.trim()
  if (graph && name) graph.name = name
}

function cancelRename(): void {
  editingId.value = ''
}

function duplicate(id: string): void {
  const copy = duplicateGraph(pipelineStore.config.value, id, t('pipeline.graph.copySuffix'))
  if (copy) pipelineStore.selectGraph(copy.id)
}
</script>

<style scoped>
.manager-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  font-size: 12px;
}

.manager-table th {
  position: sticky;
  top: 0;
  z-index: 1;
  padding: 7px 8px;
  background: rgb(var(--c-gray-100));
  border-bottom: 1px solid rgb(var(--c-gray-200));
  color: rgb(var(--c-gray-600));
  font-weight: 600;
  text-align: left;
  white-space: nowrap;
}

.manager-table td {
  padding: 6px 8px;
  border-bottom: 1px solid rgb(var(--c-gray-200));
  color: rgb(var(--c-gray-700));
  vertical-align: middle;
}

.graph-row {
  cursor: pointer;
}

.graph-row:hover td {
  background: rgb(var(--c-gray-50, 249 250 251));
}

.graph-row--active td {
  background: rgb(var(--c-blue-50));
}

.col-name {
  width: auto;
}

.col-hook {
  width: 136px;
}

.col-direction {
  width: 108px;
}

.col-scale {
  width: 136px;
  white-space: nowrap;
}

.col-enabled {
  width: 60px;
  text-align: center;
}

.col-actions {
  width: 136px;
  white-space: nowrap;
}

.name-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-width: 0;
  padding: 2px 0;
  border: none;
  background: transparent;
  color: rgb(var(--c-gray-900));
  font-size: 12px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}

.name-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.current-badge {
  flex: none;
  padding: 0 5px;
  border-radius: 4px;
  background: rgb(var(--c-blue-100, 219 234 254));
  color: rgb(var(--c-blue-700, 29 78 216));
  font-size: 10px;
  font-weight: 400;
  line-height: 1.5;
}

.rename-input {
  width: 100%;
  padding: 3px 6px;
  border: 1px solid rgb(var(--c-blue-500));
  border-radius: 4px;
  outline: none;
  background: rgb(var(--c-white));
  color: rgb(var(--c-gray-900));
  font-size: 12px;
}

.row-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  margin-right: 2px;
  padding: 0;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: rgb(var(--c-gray-500));
  cursor: pointer;
}

.row-btn:hover {
  background: rgb(var(--c-gray-200));
  color: rgb(var(--c-blue-600));
}

.row-btn--danger:hover {
  background: rgb(var(--c-red-50, 254 242 242));
  color: rgb(var(--c-red-600));
}
</style>

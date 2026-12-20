<!-- 左侧栏单个钩子分组：标题可竖向折叠，组内独立搜索过滤 + 独立滚动条 + 启停开关 + 删除入口。 -->
<template>
  <div class="hook-group" :class="{ 'hook-group--collapsed': !expanded }">
    <div
      class="hook-title"
      role="button"
      tabindex="0"
      :aria-expanded="expanded"
      @click="emit('toggle-collapse', hook)"
      @keydown.enter.space.prevent="emit('toggle-collapse', hook)"
    >
      <component :is="expanded ? RiArrowDownSLine : RiArrowRightSLine" size="12" class="hook-chevron" />
      <span class="hook-dot" :style="{ background: HOOK_COLORS[hook] }" />
      <span class="hook-name">{{ t(`pipeline.hooks.${hook}`) }}</span>
      <span class="hook-count">{{ countLabel }}</span>
      <GTooltip
        v-if="hook === 'manual'"
        placement="right"
        :width="240"
        :content="t('pipeline.hooks.manualHint')"
      >
        <span class="hook-badge hook-badge--manual" @click.stop>{{ t('pipeline.hooks.manualShort') }}</span>
      </GTooltip>
      <GTooltip
        v-else-if="!LIVE_HOOKS.includes(hook)"
        placement="right"
        :width="220"
        :content="t('pipeline.hooks.notLiveHint')"
      >
        <span class="hook-badge" @click.stop>{{ t('pipeline.hooks.notLiveShort') }}</span>
      </GTooltip>
      <GTooltip
        class="hook-add-wrap"
        placement="top"
        :content="t('pipeline.hooks.addGraph', { hook: t(`pipeline.hooks.${hook}`) })"
      >
        <button
          type="button"
          class="hook-add"
          :aria-label="t('pipeline.hooks.addGraph', { hook: t(`pipeline.hooks.${hook}`) })"
          @click.stop="emit('add-graph', hook)"
        >
          <RiAddLine size="13" />
        </button>
      </GTooltip>
    </div>

    <div v-show="expanded" class="hook-body">
      <div v-if="hook === 'manual'" class="manual-mode-bar" @click.stop>
        <div class="manual-mode-seg" role="group" :aria-label="t('pipeline.manual.mode.label')">
          <GTooltip
            class="manual-mode-tip"
            placement="top"
            :width="240"
            :content="t('pipeline.manual.mode.hintExclusive')"
          >
            <button
              type="button"
              class="manual-mode-btn"
              :class="{ 'manual-mode-btn--active': manualMode === 'exclusive' }"
              @click="setMode('exclusive')"
            >
              {{ t('pipeline.manual.mode.exclusive') }}
            </button>
          </GTooltip>
          <GTooltip
            class="manual-mode-tip"
            placement="top"
            :width="240"
            :content="t('pipeline.manual.mode.hintMulti')"
          >
            <button
              type="button"
              class="manual-mode-btn"
              :class="{ 'manual-mode-btn--active': manualMode === 'multi' }"
              @click="setMode('multi')"
            >
              {{ t('pipeline.manual.mode.multi') }}
            </button>
          </GTooltip>
        </div>
        <GTooltip
          placement="top"
          :content="t('pipeline.hooks.addGraph', { hook: t('pipeline.hooks.manual') })"
        >
          <button
            type="button"
            class="hook-add"
            :aria-label="t('pipeline.hooks.addGraph', { hook: t('pipeline.hooks.manual') })"
            @click="emit('add-graph', 'manual')"
          >
            <RiAddLine size="13" />
          </button>
        </GTooltip>
      </div>
      <template v-if="graphs.length === 0 && !searching">
        <p class="hook-desc">{{ t(`pipeline.hooks.desc.${hook}`) }}</p>
        <button type="button" class="hook-create" @click="emit('add-graph', hook)">
          <RiAddLine size="12" />
          <span>{{ t('pipeline.graph.create') }}</span>
        </button>
      </template>
      <template v-else>
        <PipelineGraphSearch
          v-if="graphs.length > 0"
          v-model="query"
          :placeholder="t('pipeline.graph.filterHookPlaceholder')"
        />
        <div class="graph-list scrollbar-thin">
          <div
            v-for="graph in filtered"
            :key="graph.id"
            class="graph-item"
            :class="{ 'graph-item--active': graph.id === selectedGraphId }"
            @click="pipelineStore.selectGraph(graph.id)"
          >
            <input
              v-if="editingId === graph.id"
              :ref="setRenameEl"
              v-model="draftName"
              class="rename-input"
              type="text"
              :aria-label="t('pipeline.graph.rename')"
              @click.stop
              @dblclick.stop
              @keydown.enter.prevent="commitRename"
              @keydown.esc.prevent.stop="cancelRename"
              @blur="commitRename"
            />
            <GTooltip
              v-else
              class="graph-name-tip"
              placement="right"
              :width="220"
            >
              <template #content>
                <div class="graph-tip-name">{{ graph.name || graph.id }}</div>
                <div class="graph-tip-hint">{{ t('pipeline.graph.renameHint') }}</div>
              </template>
              <span class="graph-name" @dblclick.stop="startRename(graph)">{{ graph.name || graph.id }}</span>
            </GTooltip>
            <div class="graph-actions" @click.stop>
              <GTooltip
                placement="top"
                :content="hook === 'manual' ? t('pipeline.graph.manualEnabledHint') : t('pipeline.graph.exclusiveHint')"
              >
                <GSwitch
                  :model-value="graph.enabled"
                  size="small"
                  @update:model-value="pipelineStore.setGraphEnabled(graph.id, $event)"
                />
              </GTooltip>
              <GTooltip placement="top" :content="t('pipeline.graph.delete')">
                <button
                  type="button"
                  class="graph-delete"
                  :aria-label="`${t('pipeline.graph.delete')} ${graph.name || graph.id}`"
                  @click.stop="emit('remove-graph', graph)"
                >
                  <RiDeleteBinLine size="12" />
                </button>
              </GTooltip>
            </div>
          </div>
          <div v-if="filtered.length === 0" class="graph-empty">
            {{ t('pipeline.graph.noMatch') }}
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, type ComponentPublicInstance } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  RiAddLine,
  RiArrowDownSLine,
  RiArrowRightSLine,
  RiDeleteBinLine
} from '@remixicon/vue'

import GSwitch from '@/components/ui/basic/GSwitch.vue'
import GTooltip from '@/components/ui/feedback/GTooltip.vue'
import { toast } from '@/composables/useToast'
import { pipelineStore } from '@/stores/pipeline'
import {
  LIVE_HOOKS,
  type HookPoint,
  type ManualActivationMode,
  type PipelineGraph
} from '@/services/api/pipelineTypes'
import { HOOK_COLORS } from './nodeCatalog'
import { filterGraphs } from './graphOps'
import PipelineGraphSearch from './PipelineGraphSearch.vue'

const props = defineProps<{
  hook: HookPoint
  graphs: PipelineGraph[]
  selectedGraphId: string
  collapsed: boolean
  globalQuery: string
}>()
const emit = defineEmits<{
  'toggle-collapse': [hook: HookPoint]
  'add-graph': [hook: HookPoint]
  'remove-graph': [graph: PipelineGraph]
}>()

const { t } = useI18n()
const query = ref('')
const editingId = ref('')
const draftName = ref('')
const renameEl = ref<HTMLInputElement | null>(null)

const manualMode = computed<ManualActivationMode>(
  () => pipelineStore.config.value.manualActivation ?? 'multi'
)

/** 切换手动激活模式；切到互斥时被顶替停用的图给一次性提示。 */
function setMode(mode: ManualActivationMode): void {
  const disabled = pipelineStore.setManualActivation(mode)
  if (disabled.length > 0) {
    toast.info(t('pipeline.manual.mode.disabledToast', { count: disabled.length }))
  }
}

function setRenameEl(el: Element | ComponentPublicInstance | null): void {
  renameEl.value = el instanceof HTMLInputElement ? el : null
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

const searching = computed(() => !!props.globalQuery.trim() || !!query.value.trim())
const expanded = computed(() => searching.value || !props.collapsed)
const filtered = computed(() =>
  filterGraphs(filterGraphs(props.graphs, props.globalQuery), query.value)
)
const countLabel = computed(() =>
  filtered.value.length === props.graphs.length
    ? String(props.graphs.length)
    : `${filtered.value.length}/${props.graphs.length}`
)
</script>

<style scoped src="./PipelineHookGroup.styles.css"></style>

<!-- 流水线状态栏节点搜索：输入过滤 + 上下键选择 + 结果下拉（跨图匹配）。 -->
<template>
  <div ref="rootRef" class="node-search">
    <DdSearch class="node-search__icon" size="13" />
    <input
      ref="inputRef"
      v-model="query"
      type="text"
      class="node-search__input"
      :placeholder="t('pipeline.statusBar.searchPlaceholder')"
      :aria-label="t('pipeline.statusBar.searchPlaceholder')"
      @focus="open = true"
      @keydown.down.prevent="move(1)"
      @keydown.up.prevent="move(-1)"
      @keydown.enter.prevent="pickActive"
      @keydown.esc.prevent="close"
    />
    <button
      v-if="query"
      type="button"
      class="node-search__clear"
      :aria-label="t('pipeline.statusBar.clearSearch')"
      @click="clearQuery"
    >
      <DdClose size="13" />
    </button>

    <div v-if="showResults" class="search-results" role="listbox">
      <button
        v-for="(hit, index) in results"
        :key="`${hit.graphId}:${hit.nodeId}`"
        type="button"
        role="option"
        class="result-item"
        :class="{ 'result-item--active': index === activeIndex }"
        :aria-selected="index === activeIndex"
        @mousedown.prevent="pick(hit)"
        @mouseenter="activeIndex = index"
      >
        <span class="result-icon" :style="{ background: NODE_KIND_META[hit.kind].dark }">
          <component :is="NODE_KIND_META[hit.kind].icon" size="11" />
        </span>
        <span class="result-name">{{ hit.nodeName }}</span>
        <span class="result-meta">{{ t(`pipeline.node.kinds.${hit.kind}`) }} · {{ hit.graphName }}</span>
      </button>
      <div v-if="results.length === 0" class="result-empty">
        {{ t('pipeline.statusBar.searchEmpty') }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdClose, DdSearch } from '@/components/ui/icon/ddCompatIcons'
import { pipelineStore } from '@/stores/pipeline'
import { NODE_KIND_META } from './nodeCatalog'
import { searchPipelineNodes, type PipelineNodeHit } from './pipelineSearch'

const emit = defineEmits<{
  'focus-node': [graphId: string, nodeId: string]
}>()

const { t } = useI18n()
const rootRef = ref<HTMLElement | null>(null)
const inputRef = ref<HTMLInputElement | null>(null)
const query = ref('')
const open = ref(false)
const activeIndex = ref(0)

const results = computed<PipelineNodeHit[]>(() =>
  searchPipelineNodes(pipelineStore.config.value.graphs, query.value, (kind) =>
    t(`pipeline.node.kinds.${kind}`)
  )
)
const showResults = computed(() => open.value && query.value.trim().length > 0)

watch(results, () => {
  activeIndex.value = 0
})

function close(): void {
  open.value = false
  inputRef.value?.blur()
}
function clearQuery(): void {
  query.value = ''
  inputRef.value?.focus()
}
function move(delta: number): void {
  if (!showResults.value || results.value.length === 0) return
  const size = results.value.length
  activeIndex.value = (activeIndex.value + delta + size) % size
}
function pick(hit: PipelineNodeHit): void {
  emit('focus-node', hit.graphId, hit.nodeId)
  close()
}
function pickActive(): void {
  if (!showResults.value) return
  const hit = results.value[activeIndex.value]
  if (hit) pick(hit)
}
function onDocumentMouseDown(event: MouseEvent): void {
  if (!rootRef.value?.contains(event.target as Node)) open.value = false
}

function focusSearch(): void {
  open.value = true
  void nextTick(() => {
    inputRef.value?.focus()
    inputRef.value?.select()
  })
}

defineExpose({ focusSearch })

onMounted(() => document.addEventListener('mousedown', onDocumentMouseDown))
onBeforeUnmount(() => document.removeEventListener('mousedown', onDocumentMouseDown))
</script>

<style scoped>
.node-search {
  position: relative;
  display: flex;
  align-items: center;
  gap: 4px;
  width: 220px;
  height: 24px;
  padding: 0 4px 0 6px;
  border-radius: 5px;
  background: rgb(var(--c-gray-100));
  color: rgb(var(--c-gray-500));
  transition: box-shadow 0.12s ease, background 0.12s ease;
}

.node-search:focus-within {
  background: rgb(var(--c-white));
  box-shadow: 0 0 0 1px rgb(var(--c-blue-500));
}

.node-search__icon {
  flex: none;
}

.node-search__input {
  flex: 1;
  min-width: 0;
  height: 22px;
  padding: 0;
  border: none;
  outline: none;
  background: transparent;
  box-shadow: none;
  color: rgb(var(--c-gray-800));
  font-size: 12px;
}

.node-search__input::placeholder {
  color: rgb(var(--c-gray-400));
}

.node-search__clear {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: rgb(var(--c-gray-500));
  cursor: pointer;
  flex: none;
}

.node-search__clear:hover {
  background: rgb(var(--c-gray-200));
  color: rgb(var(--c-gray-700));
}

.search-results {
  position: absolute;
  left: 0;
  bottom: calc(100% + 10px);
  z-index: 40;
  width: 360px;
  max-height: 300px;
  overflow-y: auto;
  padding: 4px;
  border: 1px solid rgb(var(--c-gray-200));
  border-radius: 8px;
  background: rgb(var(--c-white));
  box-shadow: 0 8px 24px rgb(0 0 0 / 18%);
}

.result-item {
  display: flex;
  align-items: center;
  gap: 7px;
  width: 100%;
  padding: 5px 6px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: rgb(var(--c-gray-700));
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}

.result-item--active {
  background: rgb(var(--c-blue-50));
}

.result-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 4px;
  color: #fff;
  flex: none;
}

.result-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}

.result-meta {
  margin-left: auto;
  padding-left: 8px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  color: rgb(var(--c-gray-500));
}

.result-empty {
  padding: 10px 8px;
  font-size: 12px;
  text-align: center;
  color: rgb(var(--c-gray-500));
}
</style>

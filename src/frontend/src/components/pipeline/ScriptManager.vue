<template>
  <GModal
    :model-value="modelValue"
    :width="900"
    :height="640"
    compact-header
    maximizable
    :title="t('pipeline.script.manager')"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="script-manager">
      <div class="script-list">
        <GButton variant="primary" size="sm" class="new-btn" @click="addScript">
          <template #icon><DdPlus size="14" /></template>
          {{ t('pipeline.script.new') }}
        </GButton>
        <GAlert v-if="goMissing" type="warning" :title="t('pipeline.script.goMissing')" />
        <div class="script-filter">
          <PipelineGraphSearch
            v-model="query"
            size="sm"
            :placeholder="t('pipeline.script.searchPlaceholder')"
          />
          <div class="script-sort-row">
            <GSelect
              :model-value="sortField"
              class="script-sort-select"
              size="small"
              :options="sortOptions"
              :aria-label="t('pipeline.script.sortBy')"
              @update:model-value="setSortField"
            />
            <button
              type="button"
              class="script-sort-dir"
              :title="sortDir === 'asc' ? t('pipeline.script.sortAsc') : t('pipeline.script.sortDesc')"
              :aria-label="sortDir === 'asc' ? t('pipeline.script.sortAsc') : t('pipeline.script.sortDesc')"
              @click="toggleSortDir"
            >
              <DdSortAsc v-if="sortDir === 'asc'" size="13" />
              <DdSortDesc v-else size="13" />
            </button>
          </div>
        </div>
        <div class="script-items scrollbar-thin">
          <div
            v-for="script in visibleScripts"
            :key="script.id"
            class="script-item"
            :class="{
              'script-item--active': script.id === selectedId,
              'script-item--disabled': !script.enabled
            }"
            @click="select(script.id)"
          >
            <span class="script-order mono">#{{ script.order }}</span>
            <span class="script-name" :title="script.name || script.id">{{ script.name || script.id }}</span>
            <GSwitch
              :model-value="script.enabled"
              size="small"
              :title="script.enabled ? t('pipeline.script.disableHint') : t('pipeline.script.enableHint')"
              @update:model-value="setEnabled(script, $event)"
              @click.stop
            />
            <button
              type="button"
              class="script-delete"
              :title="t('pipeline.script.delete')"
              :aria-label="`${t('pipeline.script.delete')} ${script.name || script.id}`"
              @click.stop="requestDelete(script)"
            >
              <DdDelete size="13" />
            </button>
          </div>
          <div v-if="scripts.length === 0" class="script-empty">
            {{ t('pipeline.script.empty') }}
          </div>
          <div v-else-if="visibleScripts.length === 0" class="script-empty">
            {{ t('pipeline.script.noMatch') }}
          </div>
        </div>
      </div>
      <div v-if="current" class="script-editor">
        <div class="form-field">
          <span class="field-label">{{ t('pipeline.script.name') }}</span>
          <GInput v-model="current.name" />
        </div>
        <div class="form-field">
          <span class="field-label">{{ t('pipeline.script.description') }}</span>
          <GTextarea v-model="current.description" :rows="2" resize="none" />
        </div>
        <div class="form-field script-source">
          <div class="script-source-head">
            <span class="field-label">{{ t('pipeline.script.source') }}</span>
            <div class="script-actions">
              <GButton variant="action" size="sm" :loading="compiling" @click="compile">
                <template #icon><DdFlask size="14" /></template>
                {{ t('pipeline.script.compile') }}
              </GButton>
              <GButton variant="toolbar" size="sm" @click="requestDelete(current)">
                {{ t('pipeline.script.delete') }}
              </GButton>
            </div>
          </div>
          <GCodeEditor
            v-model="current.source"
            language="go"
            :show-line-numbers="true"
            :auto-resize="false"
            :tab-size="4"
            fill
            class="script-code"
          />
        </div>
        <div v-if="compileError" class="compile-result compile-result--error">
          {{ t('pipeline.script.compileFailed') }}: {{ compileError }}
        </div>
        <div v-else-if="compileOk" class="compile-result compile-result--ok">
          {{ t('pipeline.script.compileOk') }}
        </div>
        <div v-if="usedCount > 0" class="field-hint">
          {{ t('pipeline.script.inUse', { count: usedCount }) }}
        </div>
      </div>
      <div v-else class="script-editor script-editor--empty">
        <span class="field-hint">{{ t('pipeline.script.empty') }}</span>
      </div>
    </div>
  </GModal>

  <GConfirm
    v-model="deleteConfirmOpen"
    :title="t('pipeline.script.confirmDeleteTitle')"
    :content="t('pipeline.script.confirmDelete', { name: pendingDelete?.name || pendingDelete?.id || '' })"
    type="warning"
    confirm-button-type="danger"
    :confirm-text="t('pipeline.script.delete')"
    @confirm="confirmDelete"
  />
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdDelete, DdFlask, DdPlus, DdSortAsc, DdSortDesc } from '@/components/ui/icon/ddCompatIcons'
import GAlert from 'dingdong-ui/components/feedback/GAlert.vue'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GConfirm from 'dingdong-ui/components/feedback/GConfirm.vue'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GSwitch from 'dingdong-ui/components/basic/GSwitch.vue'
import GTextarea from 'dingdong-ui/components/basic/GTextarea.vue'
import GCodeEditor from 'dingdong-ui/components/form/GCodeEditor.vue'
import PipelineGraphSearch from '@/components/pipeline/PipelineGraphSearch.vue'
import { pipelineStore } from '@/stores/pipeline'
import { defaultScript, type PipelineScript } from '@/services/api/pipelineTypes'
import {
  filterAndSortScripts,
  nextScriptOrder,
  type ScriptSortDir,
  type ScriptSortField
} from './scriptListUtils'

const { t } = useI18n()

defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const selectedId = ref('')
const compiling = ref(false)
const compileError = ref('')
const compileOk = ref(false)
const query = ref('')
const sortField = ref<ScriptSortField>('order')
const sortDir = ref<ScriptSortDir>('asc')
const sortOptions = computed(() => [
  { value: 'order', label: t('pipeline.script.sortOrder') },
  { value: 'name', label: t('pipeline.script.sortName') },
  { value: 'createdAt', label: t('pipeline.script.sortCreatedAt') },
  { value: 'updatedAt', label: t('pipeline.script.sortUpdatedAt') }
])
const pendingDelete = ref<PipelineScript | null>(null)

const scripts = computed(() => pipelineStore.config.value.scripts)
const goMissing = computed(() => pipelineStore.goAvailable.value === false)
const current = computed(
  () => scripts.value.find((script) => script.id === selectedId.value) ?? null
)
const visibleScripts = computed(() =>
  filterAndSortScripts(scripts.value, query.value, sortField.value, sortDir.value)
)
const usedCount = computed(() => {
  if (!current.value) return 0
  return pipelineStore.config.value.graphs.reduce(
    (count, graph) =>
      count +
      graph.nodes.filter(
        (node) => node.kind === 'goScript' && node.params.scriptId === current.value!.id
      ).length,
    0
  )
})
const deleteConfirmOpen = computed({
  get: () => pendingDelete.value !== null,
  set: (value: boolean) => {
    if (!value) pendingDelete.value = null
  }
})

let lastListRef: PipelineScript[] | null = null
const snapshots = new Map<string, string>()

function contentKey(script: PipelineScript): string {
  return JSON.stringify([script.name, script.description, script.source, script.files])
}

watch(
  scripts,
  (list) => {
    if (list !== lastListRef) {
      lastListRef = list
      snapshots.clear()
      for (const script of list) snapshots.set(script.id, contentKey(script))
      return
    }
    const now = new Date().toISOString()
    for (const script of list) {
      const key = contentKey(script)
      const previous = snapshots.get(script.id)
      if (previous === undefined) {
        snapshots.set(script.id, key)
      } else if (previous !== key) {
        snapshots.set(script.id, key)
        script.updatedAt = now
      }
    }
    for (const id of Array.from(snapshots.keys())) {
      if (!list.some((script) => script.id === id)) snapshots.delete(id)
    }
  },
  { deep: true }
)

function select(id: string): void {
  selectedId.value = id
  compileError.value = ''
  compileOk.value = false
}

function addScript(): void {
  const script = defaultScript()
  script.name = `script-${scripts.value.length + 1}`
  script.order = nextScriptOrder(scripts.value)
  pipelineStore.config.value.scripts.push(script)
  query.value = ''
  select(script.id)
}

function setEnabled(script: PipelineScript, value: boolean): void {
  script.enabled = value
}

function setSortField(value: string | number): void {
  sortField.value = value as ScriptSortField
}

function toggleSortDir(): void {
  sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc'
}

function requestDelete(script: PipelineScript): void {
  pendingDelete.value = script
}

function confirmDelete(): void {
  const target = pendingDelete.value
  pendingDelete.value = null
  if (!target) return
  const list = scripts.value
  const index = list.findIndex((item) => item.id === target.id)
  if (index >= 0) list.splice(index, 1)
  snapshots.delete(target.id)
  if (selectedId.value === target.id) selectedId.value = ''
}

async function compile(): Promise<void> {
  if (!current.value || compiling.value) return
  compiling.value = true
  compileError.value = ''
  compileOk.value = false
  try {
    const error = await pipelineStore.compileScript(
      JSON.parse(JSON.stringify(current.value))
    )
    if (error) {
      compileError.value = error
    } else {
      compileOk.value = true
    }
  } finally {
    compiling.value = false
  }
}
</script>

<style scoped src="./ScriptManager.styles.css"></style>

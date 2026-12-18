<template>
  <GModal
    :model-value="modelValue"
    size="large"
    :title="t('pipeline.script.manager')"
    maximizable
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="script-manager">
      <div class="script-list">
        <GButton variant="primary" size="sm" @click="addScript">
          {{ t('pipeline.script.new') }}
        </GButton>
        <GAlert v-if="goMissing" type="warning" :title="t('pipeline.script.goMissing')" />
        <div
          v-for="script in scripts"
          :key="script.id"
          class="script-item"
          :class="{ 'script-item--active': script.id === selectedId }"
          @click="select(script.id)"
        >
          <span class="script-name">{{ script.name || script.id }}</span>
        </div>
        <div v-if="scripts.length === 0" class="script-empty">
          {{ t('pipeline.script.empty') }}
        </div>
      </div>
      <div v-if="current" class="script-editor">
        <div class="form-field">
          <span class="field-label">{{ t('pipeline.script.name') }}</span>
          <GInput v-model="current.name" />
        </div>
        <div class="form-field">
          <span class="field-label">{{ t('pipeline.script.description') }}</span>
          <GInput v-model="current.description" />
        </div>
        <div class="form-field script-source">
          <div class="script-source-head">
            <span class="field-label">{{ t('pipeline.script.source') }}</span>
            <div class="script-actions">
              <GButton variant="action" size="sm" :loading="compiling" @click="compile">
                <template #icon><RiFlaskLine size="14" /></template>
                {{ t('pipeline.script.compile') }}
              </GButton>
              <GButton variant="toolbar" size="sm" @click="removeCurrent">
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
            min-height="320px"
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
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RiFlaskLine } from '@remixicon/vue'

import GAlert from '@/components/ui/feedback/GAlert.vue'
import GButton from '@/components/ui/basic/GButton.vue'
import GInput from '@/components/ui/basic/GInput.vue'
import GModal from '@/components/ui/feedback/GModal.vue'
import GCodeEditor from '@/components/ui/form/GCodeEditor.vue'
import { pipelineStore } from '@/stores/pipeline'
import { defaultScript } from '@/services/api/pipelineTypes'

const { t } = useI18n()

defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const selectedId = ref('')
const compiling = ref(false)
const compileError = ref('')
const compileOk = ref(false)

const scripts = computed(() => pipelineStore.config.value.scripts)
const goMissing = computed(() => pipelineStore.goAvailable.value === false)
const current = computed(
  () => scripts.value.find((script) => script.id === selectedId.value) ?? null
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

function select(id: string): void {
  selectedId.value = id
  compileError.value = ''
  compileOk.value = false
}

function addScript(): void {
  const script = defaultScript()
  script.name = `script-${scripts.value.length + 1}`
  pipelineStore.config.value.scripts.push(script)
  select(script.id)
}

function removeCurrent(): void {
  if (!current.value) return
  const list = pipelineStore.config.value.scripts
  const index = list.findIndex((script) => script.id === current.value!.id)
  if (index >= 0) list.splice(index, 1)
  selectedId.value = ''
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

<style scoped>
.script-manager {
  display: grid;
  grid-template-columns: 220px 1fr;
  gap: 12px;
  min-height: 480px;
}

.script-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  border-right: 1px solid rgb(var(--c-gray-200));
  padding-right: 12px;
}

.script-item {
  padding: 6px 8px;
  border-radius: 6px;
  cursor: pointer;
  font-size: 12px;
}

.script-item:hover {
  background: rgb(var(--c-gray-100));
}

.script-item--active {
  background: rgb(var(--c-blue-50));
}

.script-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.script-empty {
  font-size: 12px;
  color: rgb(var(--c-gray-400));
  padding: 8px;
}

.script-editor {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}

.script-editor--empty {
  align-items: center;
  justify-content: center;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.field-label {
  font-size: 12px;
  color: rgb(var(--c-gray-700));
}

.field-hint {
  font-size: 11px;
  color: rgb(var(--c-gray-500));
}

.script-source-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.script-actions {
  display: flex;
  gap: 8px;
}

.compile-result {
  font-size: 12px;
  padding: 8px;
  border-radius: 6px;
  white-space: pre-wrap;
  word-break: break-all;
}

.compile-result--error {
  background: rgb(var(--c-red-50));
  color: rgb(var(--c-red-700));
}

.compile-result--ok {
  background: rgb(var(--c-green-50));
  color: rgb(var(--c-green-700));
}
</style>

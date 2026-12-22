<template>
  <div class="pool-panel">
    <div class="pool-body">
      <section class="pool-section">
        <div class="section-head">
          <h4 class="section-title">{{ t('intruder.poolPanel.currentAttack') }}</h4>
          <span class="section-hint">{{ t('intruder.poolPanel.hint') }}</span>
        </div>
        <p class="current-summary">
          <span class="current-name" :class="{ muted: !activePreset }">
            {{ activePreset ? t('intruder.poolPanel.linked', { name: activePreset.name }) : t('intruder.poolPanel.unlinked') }}
          </span>
          <span class="current-values">{{ poolSummary(pool) }}</span>
        </p>
      </section>

      <section class="pool-section">
        <div class="section-head">
          <h4 class="section-title">{{ t('intruder.poolPanel.presets') }}</h4>
          <button type="button" class="mini-btn" :disabled="running" @click="openCreate">
            <DdPlus size="12" />{{ t('intruder.poolPanel.addNew') }}
          </button>
        </div>

        <IntruderPoolPresetTable
          :presets="presets"
          :active-id="activeId"
          :selected-id="selectedId"
          :running="running"
          @select="selectedId = $event"
          @toggle="handleToggle"
          @edit="openEdit"
          @remove="requestDelete"
          @add="openCreate"
        />
        <IntruderPoolDetail :preset="selectedPreset" />
      </section>
    </div>

    <IntruderPoolPresetDialog
      v-if="dialogOpen"
      v-model="dialogOpen"
      :preset="editing"
      :default-name="defaultName"
      @save="handleSave"
    />

    <GConfirm
      v-model="confirmOpen"
      :title="t('intruder.poolPanel.delTitle')"
      :content="deleteContent"
      type="warning"
      :confirm-text="t('intruder.poolPanel.confirm')"
      confirm-button-type="danger"
      @confirm="confirmDelete"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { computed, ref, watch } from 'vue'
import { DdPlus } from '@/components/ui/icon/ddCompatIcons'
import GConfirm from 'dingdong-ui/components/feedback/GConfirm.vue'
import { useIntruderResourcePools } from '@/components/modules/composables/useIntruderResourcePools'
import { useIntruderState } from '@/components/modules/composables/useIntruderState'

import IntruderPoolDetail from './IntruderPoolDetail.vue'
import IntruderPoolPresetDialog from './IntruderPoolPresetDialog.vue'
import IntruderPoolPresetTable from './IntruderPoolPresetTable.vue'
import type { PoolPreset } from './intruderPoolStorage'
import { poolSummary, type PoolPresetDraft } from './poolPresetFormat'

const props = defineProps<{ running: boolean }>()

const {
  presets,
  activeId,
  activePreset,
  setActive,
  addPreset,
  updatePreset,
  removePreset,
  presetToPool
} = useIntruderResourcePools()
const state = useIntruderState()
const pool = state.resourcePool

const selectedId = ref<string | null>(activeId.value)
const selectedPreset = computed(
  () => presets.value.find((preset) => preset.id === selectedId.value) ?? null
)

const dialogOpen = ref(false)
const editing = ref<PoolPreset | null>(null)
const defaultName = computed(() => t('intruder.poolPanel.defaultName', { n: presets.value.length + 1 }))

const confirmOpen = ref(false)
const pendingDelete = ref<PoolPreset | null>(null)
const deleteContent = computed(() => {
  const target = pendingDelete.value
  if (!target) return ''
  const suffix =
    target.id === activeId.value
      ? t('intruder.poolPanel.delInUse')
      : t('intruder.poolPanel.delSuffix')
  return t('intruder.poolPanel.delConfirm', { name: target.name, suffix })
})

watch(
  presets,
  (list) => {
    if (selectedId.value && list.some((preset) => preset.id === selectedId.value)) return
    selectedId.value = list[0]?.id ?? null
  },
  { immediate: true }
)

function handleToggle(preset: PoolPreset, enabled: boolean): void {
  if (props.running) return
  selectedId.value = preset.id
  if (enabled) {
    setActive(preset.id)
    pool.value = presetToPool(preset)
  } else if (activeId.value === preset.id) {
    setActive(null)
  }
}

function openCreate(): void {
  if (props.running) return
  editing.value = null
  dialogOpen.value = true
}

function openEdit(preset: PoolPreset): void {
  if (props.running) return
  editing.value = { ...preset }
  dialogOpen.value = true
}

function handleSave(draft: PoolPresetDraft): void {
  if (props.running) return
  const target = editing.value
  if (target) {
    updatePreset(target.id, draft)
    const saved = presets.value.find((preset) => preset.id === target.id)
    if (saved && activeId.value === saved.id) pool.value = presetToPool(saved)
    selectedId.value = target.id
  } else {
    const created = addPreset(draft)
    selectedId.value = created.id
  }
  dialogOpen.value = false
}

function requestDelete(preset: PoolPreset): void {
  if (props.running) return
  pendingDelete.value = preset
  confirmOpen.value = true
}

function confirmDelete(): void {
  const target = pendingDelete.value
  if (!target) return
  removePreset(target.id)
  selectedId.value = presets.value[0]?.id ?? null
  pendingDelete.value = null
}
</script>

<style scoped>
.pool-panel {
  @apply flex flex-col h-full min-h-0 bg-white;
}

.pool-body {
  @apply flex-1 min-h-0 overflow-auto flex flex-col gap-2.5 px-2 py-2;
}

.pool-section {
  @apply flex flex-col gap-1.5;
}

.section-head {
  @apply flex items-center justify-between;
}

.section-title {
  @apply text-xs font-semibold text-gray-600 m-0;
}

.section-hint {
  @apply text-[11px] text-gray-400;
}

.current-summary {
  @apply flex items-center gap-2 rounded border border-gray-200 bg-gray-50/60 px-2 py-1.5 text-xs;
}

.current-name {
  @apply shrink-0 text-blue-600 font-medium;
}

.current-name.muted {
  @apply text-gray-400 font-normal;
}

.current-values {
  @apply text-gray-500 truncate;
}

.mini-btn {
  @apply inline-flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded border border-gray-300
         text-gray-600 bg-white hover:bg-gray-50 disabled:opacity-50;
}
</style>

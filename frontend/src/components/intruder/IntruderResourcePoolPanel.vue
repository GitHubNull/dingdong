<template>
  <div class="pool-panel">
    <div class="panel-header">
      <span class="panel-title"><RiSpeedUpLine size="16" class="mr-1" />Resource pool</span>
    </div>

    <div class="pool-body">
      <section class="pool-section">
        <h4 class="pool-heading">当前攻击</h4>
        <label class="pool-field">
          并发线程
          <input
            class="pool-input w-16"
            type="number"
            min="1"
            max="32"
            :value="pool.concurrency"
            :disabled="running"
            @input="updatePool({ concurrency: clampInt($event, 1, 32) })"
          />
        </label>
        <p class="pool-hint">
          当前池：{{ pool.name?.trim() || '（未命名）' }} · 延迟
          {{ pool.delayMs ?? 0 }}ms（{{ delayModeLabel(pool.delayMode) }}）
          <template v-if="pool.autoThrottle"> · 自动节流</template>
        </p>
      </section>

      <section class="pool-section">
        <div class="pool-heading-row">
          <h4 class="pool-heading">池预设</h4>
          <button type="button" class="pool-mini-btn" :disabled="running" @click="startCreate">
            <RiAddLine size="12" />新建
          </button>
        </div>
        <div v-if="presets.length === 0" class="pool-hint">暂无预设，点击「新建」创建。</div>
        <div v-for="preset in presets" :key="preset.id" class="preset-row">
          <label class="preset-name">
            <input
              type="radio"
              name="intr-pool-preset"
              :checked="editing?.id === preset.id"
              :disabled="running"
              @change="selectPreset(preset)"
            />
            {{ preset.name }}
          </label>
          <span class="preset-summary">
            {{ preset.concurrency }} 并发 · {{ preset.delayMs }}ms
            {{ delayModeLabel(preset.delayMode) }}
          </span>
          <button type="button" class="pool-mini-btn" :disabled="running" @click="applyPreset(preset)">
            应用
          </button>
          <button type="button" class="pool-mini-btn" :disabled="running" @click="startEdit(preset)">
            <RiEditLine size="12" />
          </button>
          <button type="button" class="pool-mini-btn" :disabled="running" @click="removePreset(preset.id)">
            <RiDeleteBinLine size="12" />
          </button>
        </div>
      </section>

      <section v-if="editing" class="pool-section pool-form">
        <div class="pool-heading-row">
          <h4 class="pool-heading">{{ isCreating ? '新建池' : `编辑：${editing.name}` }}</h4>
          <div class="flex items-center gap-1">
            <button type="button" class="pool-mini-btn" :disabled="running" @click="savePreset">
              保存
            </button>
            <button type="button" class="pool-mini-btn" :disabled="running" @click="cancelEdit">
              取消
            </button>
          </div>
        </div>
        <label class="pool-field">
          Name
          <input
            class="pool-input flex-1"
            :value="editing.name"
            :disabled="running"
            @input="patchEditing({ name: ($event.target as HTMLInputElement).value })"
          />
        </label>
        <label class="pool-field">
          并发线程
          <input
            class="pool-input w-16"
            type="number"
            min="1"
            max="32"
            :value="editing.concurrency"
            :disabled="running"
            @input="patchEditing({ concurrency: clampInt($event, 1, 32) })"
          />
        </label>
        <label class="pool-field">
          Delay (ms)
          <input
            class="pool-input w-20"
            type="number"
            min="0"
            :value="editing.delayMs"
            :disabled="running"
            @input="patchEditing({ delayMs: clampInt($event, 0, 60000) })"
          />
        </label>
        <div class="pool-field-col">
          <span class="pool-field-title">Delay mode</span>
          <label v-for="option in DELAY_OPTIONS" :key="option.value" class="pool-radio">
            <input
              type="radio"
              name="intr-pool-delay-mode"
              :value="option.value"
              :checked="(editing.delayMode ?? 'fixed') === option.value"
              :disabled="running"
              @change="patchEditing({ delayMode: option.value })"
            />
            {{ option.label }}
          </label>
          <label v-if="(editing.delayMode ?? 'fixed') === 'increment'" class="pool-field">
            每次递增 (ms)
            <input
              class="pool-input w-16"
              type="number"
              min="1"
              :value="editing.incrementStepMs ?? 100"
              :disabled="running"
              @input="patchEditing({ incrementStepMs: clampInt($event, 1, 60000) })"
            />
          </label>
        </div>
        <label class="pool-field">
          <input
            type="checkbox"
            :checked="editing.autoThrottle ?? false"
            :disabled="running"
            @change="
              patchEditing({ autoThrottle: ($event.target as HTMLInputElement).checked })
            "
          />
          Automatic throttling（命中下列状态码时自动加倍延迟）
        </label>
        <div v-if="editing.autoThrottle" class="status-list">
          <span v-for="(status, index) in editing.throttleStatuses ?? []" :key="index" class="status-chip">
            {{ status }}
            <button
              type="button"
              class="status-remove"
              :disabled="running"
              @click="removeThrottleStatus(index)"
            >
              ×
            </button>
          </span>
          <button type="button" class="pool-mini-btn" :disabled="running" @click="addThrottleStatus">
            <RiAddLine size="12" />状态码
          </button>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { RiAddLine, RiDeleteBinLine, RiEditLine, RiSpeedUpLine } from '@remixicon/vue'

import type { DelayMode, ResourcePool } from '@/services/api'
import {
  defaultPoolPreset,
  useIntruderResourcePools,
  type PoolPreset
} from '@/components/modules/composables/useIntruderResourcePools'
import { useIntruderState } from '@/components/modules/composables/useIntruderState'

defineProps<{ running: boolean }>()

const DELAY_OPTIONS: { value: DelayMode; label: string }[] = [
  { value: 'fixed', label: 'Fixed delay（固定延迟）' },
  { value: 'random', label: 'Random delay（0 至延迟值随机）' },
  { value: 'increment', label: 'Increment delay（逐请求递增）' }
]

const { presets, addPreset, updatePreset, removePreset, presetToPool } = useIntruderResourcePools()
const state = useIntruderState()
const pool = state.resourcePool

const editing = ref<PoolPreset | null>(null)
const isCreating = ref(false)

function delayModeLabel(mode?: DelayMode): string {
  return DELAY_OPTIONS.find((option) => option.value === (mode ?? 'fixed'))?.label ?? '固定延迟'
}

function clampInt(event: Event, min: number, max: number): number {
  const value = Number((event.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return min
  return Math.max(min, Math.min(max, Math.trunc(value)))
}

function updatePool(patch: Partial<ResourcePool>): void {
  pool.value = { ...pool.value, ...patch }
}

function selectPreset(preset: PoolPreset): void {
  editing.value = { ...preset }
  isCreating.value = false
}

function startCreate(): void {
  editing.value = defaultPoolPreset(`池 ${presets.value.length + 1}`)
  isCreating.value = true
}

function startEdit(preset: PoolPreset): void {
  editing.value = { ...preset }
  isCreating.value = false
}

function patchEditing(patch: Partial<PoolPreset>): void {
  if (!editing.value) return
  editing.value = { ...editing.value, ...patch }
}

function savePreset(): void {
  if (!editing.value) return
  if (isCreating.value) {
    addPreset({ ...editing.value })
  } else {
    updatePreset(editing.value.id, { ...editing.value })
  }
  editing.value = null
  isCreating.value = false
}

function cancelEdit(): void {
  editing.value = null
  isCreating.value = false
}

function applyPreset(preset: PoolPreset): void {
  updatePool(presetToPool(preset))
}

function addThrottleStatus(): void {
  if (!editing.value) return
  const statuses = [...(editing.value.throttleStatuses ?? []), 429]
  patchEditing({ throttleStatuses: statuses })
}

function removeThrottleStatus(index: number): void {
  if (!editing.value) return
  const statuses = (editing.value.throttleStatuses ?? []).filter((_, i) => i !== index)
  patchEditing({ throttleStatuses: statuses })
}
</script>

<style scoped>
.pool-panel {
  @apply flex flex-col h-full min-h-0 bg-white;
}

.panel-header {
  @apply flex items-center px-2 py-1.5 border-b border-gray-200 bg-gray-50;
}

.panel-title {
  @apply flex items-center text-xs font-semibold text-gray-700;
}

.pool-body {
  @apply flex-1 min-h-0 overflow-auto flex flex-col gap-3 px-2 py-2;
}

.pool-section {
  @apply flex flex-col gap-1.5;
}

.pool-heading-row {
  @apply flex items-center justify-between;
}

.pool-heading {
  @apply text-xs font-semibold text-gray-600 m-0;
}

.pool-field {
  @apply text-xs text-gray-500 flex items-center gap-1.5;
}

.pool-field-col {
  @apply flex flex-col gap-1;
}

.pool-field-title {
  @apply text-xs font-medium text-gray-500;
}

.pool-radio {
  @apply text-xs text-gray-500 flex items-center gap-1.5;
}

.pool-input {
  @apply text-xs border border-gray-300 rounded px-1.5 py-1 bg-white text-gray-700;
}

.pool-hint {
  @apply text-xs text-gray-400;
}

.pool-mini-btn {
  @apply inline-flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded border border-gray-300
         text-gray-600 bg-white hover:bg-gray-50 disabled:opacity-50;
}

.preset-row {
  @apply flex items-center gap-1 text-xs;
}

.preset-name {
  @apply flex items-center gap-1 text-gray-700 min-w-0;
}

.preset-summary {
  @apply flex-1 text-gray-400 truncate;
}

.pool-form {
  @apply border border-gray-200 rounded p-2 bg-gray-50/50;
}

.status-list {
  @apply flex flex-wrap items-center gap-1;
}

.status-chip {
  @apply inline-flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded bg-blue-50 text-blue-700;
}

.status-remove {
  @apply text-blue-400 hover:text-blue-700 disabled:opacity-50;
}
</style>

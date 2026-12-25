<template>
  <div class="payloads-panel">
    <div class="panel-head">
      <span class="field-label">{{ t('intruder.payloadsPanel.configTarget') }}</span>
      <GSelect
        size="small"
        class="set-select"
        :model-value="String(activeIndex)"
        :options="setOptions"
        :disabled="running"
        @update:model-value="changeSet"
      />
      <span class="total-estimate">{{ t('intruder.payloadsPanel.totalEstimate', { count: estimatedTotal.toLocaleString() }) }}</span>
    </div>

    <div v-if="currentSet" class="set-body">
      <div class="meta-row">
        <span class="position-label" :title="positionLabel">{{ positionLabel }}</span>
        <span class="set-size" :class="{ danger: setSize > MAX_PAYLOAD_SET_SIZE }">
          {{ t('intruder.payloadsPanel.setSize', { count: setSize.toLocaleString() }) }}
          <template v-if="setSize > MAX_PAYLOAD_SET_SIZE">
            {{ t('intruder.payloadsPanel.overLimit', { max: MAX_PAYLOAD_SET_SIZE.toLocaleString() }) }}
          </template>
        </span>
      </div>

      <div class="kind-row">
        <span class="field-label">{{ t('intruder.payloadsPanel.typeLabel') }}</span>
        <GSelect
          size="small"
          class="kind-select"
          :model-value="currentSet.kind"
          :options="kindOptions"
          :disabled="running"
          @update:model-value="changeKind"
        />
      </div>

      <template v-if="listKind">
        <div class="list-head">
          <span class="field-label">{{ t('intruder.payloadsPanel.listLabel') }}</span>
          <PayloadListOps
            ref="payloadOpsRef"
            :items="items"
            :running="running"
            @add="openAddItem"
            @update:items="setItems"
          />
        </div>
        <IntruderPayloadItemList
          ref="itemListRef"
          :items="items"
          :running="running"
          :selected-index="selectedItem"
          @select="selectedItem = $event"
          @edit="openEditItem"
          @remove="removeItem"
          @paste="pasteItems"
          @load="loadItems"
        />
      </template>

      <IntruderPayloadKindForm
        :kind="currentSet.kind"
        :config="currentSet.config"
        :disabled="running"
        @update:config="patchConfig"
      />

      <IntruderPayloadPairsEditor
        v-if="currentSet.kind === 'characterSubstitution'"
        :pairs="pairs"
        :running="running"
        @update:pairs="setPairs"
      />

      <div class="processing-block">
        <div class="block-head">
          <span class="field-label">{{ t('intruder.payloadsPanel.processingLabel') }}</span>
          <button type="button" class="mini-btn" :disabled="running" @click="addRule">
            <DdPlus size="12" />{{ t('intruder.payloadsPanel.addRule') }}
          </button>
        </div>
        <PayloadProcessingList
          :rules="currentSet.processing"
          :running="running"
          @update:rules="setProcessing"
          @add="addRule"
        />
      </div>

      <div class="encoding-block">
        <label class="encoding-toggle">
          <input
            type="checkbox"
            :checked="encodingEnabled"
            :disabled="running"
            @change="toggleEncoding"
          />
          {{ t('intruder.payloadsPanel.encodingLabel') }}
        </label>
        <GInput
          v-if="encodingEnabled"
          size="sm"
          class="encoding-input"
          :model-value="currentSet.urlEncodeChars ?? DEFAULT_URL_ENCODE_CHARS"
          :disabled="running"
          :placeholder="t('intruder.payloadsPanel.charsetPlaceholder')"
          @update:model-value="updateEncoding"
        />
      </div>

      <IntruderPayloadPreview :set="currentSet" />
    </div>

    <div v-else class="empty-hint">
      <GEmpty :description="t('intruder.payloadsPanel.needPositions', { count: setCount })" />
    </div>

    <IntruderPayloadItemDialog
      v-if="itemDialogOpen"
      v-model="itemDialogOpen"
      :value="editingItemValue"
      :editing="editingItemIndex !== null"
      @save="saveItem"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { computed, nextTick, ref, watch } from 'vue'
import { DdPlus } from '@/components/ui/icon/ddCompatIcons'
import type {
  AttackType,
  PayloadKind,
  PayloadSetConfig,
  ProcessingRuleType
} from '@/services/api'
import { DEFAULT_URL_ENCODE_CHARS, MAX_PAYLOAD_SET_SIZE, variantCount } from '@/services/api'
import GInput from 'dingdong-ui/components/basic/GInput.vue'
import GSelect from 'dingdong-ui/components/basic/GSelect.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'

import IntruderPayloadItemDialog from './IntruderPayloadItemDialog.vue'
import IntruderPayloadItemList from './IntruderPayloadItemList.vue'
import IntruderPayloadKindForm from './IntruderPayloadKindForm.vue'
import IntruderPayloadPairsEditor from './IntruderPayloadPairsEditor.vue'
import IntruderPayloadPreview from './IntruderPayloadPreview.vue'
import PayloadListOps from './PayloadListOps.vue'
import PayloadProcessingList from './PayloadProcessingList.vue'
import { estimateSetSize } from './payloadGenerators'
import {
  payloadKindOptions,
  appendPayloadItem,
  payloadSetOptions,
  removePayloadItem,
  replacePayloadItem
} from './payloadSetHelpers'
import { usePayloadSetEditor } from './usePayloadSetEditor'

interface Props {
  sets: PayloadSetConfig[]
  setCount: number
  positionCount: number
  attackType: AttackType
  positionLabels: string[]
  running: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:sets': [value: PayloadSetConfig[]]
}>()

const {
  activeIndex,
  currentSet,
  items,
  pairs,
  positionLabel,
  patchConfig,
  setKind,
  setItems,
  setPairs,
  setProcessing,
  setUrlEncodeChars
} = usePayloadSetEditor({
  getSets: () => props.sets,
  getSetCount: () => props.setCount,
  getAttackType: () => props.attackType,
  getPositionLabels: () => props.positionLabels,
  onChange: (sets) => emit('update:sets', sets)
})

const setOptions = computed(() =>
  payloadSetOptions(props.sets, props.attackType, props.positionLabels)
)
const kindOptions = computed(() => payloadKindOptions())
const setSize = computed(() => (currentSet.value ? estimateSetSize(currentSet.value) : 0))
const estimatedTotal = computed(() =>
  variantCount(props.attackType, props.positionCount, props.sets.map(estimateSetSize))
)
const listKind = computed(
  () =>
    currentSet.value?.kind === 'simpleList' ||
    currentSet.value?.kind === 'caseModification' ||
    currentSet.value?.kind === 'characterSubstitution'
)
const encodingEnabled = computed(() => currentSet.value?.urlEncodeChars !== undefined)

const selectedItem = ref<number | null>(null)
watch(
  () => items.value.length,
  (length) => {
    if (selectedItem.value !== null && selectedItem.value >= length) {
      selectedItem.value = length ? length - 1 : null
    }
  }
)
const itemListRef = ref<InstanceType<typeof IntruderPayloadItemList>>()
const payloadOpsRef = ref<InstanceType<typeof PayloadListOps>>()
const itemDialogOpen = ref(false)
const editingItemIndex = ref<number | null>(null)
const editingItemValue = ref('')

function changeSet(value: string | number): void {
  activeIndex.value = Number(value)
  selectedItem.value = null
}

function changeKind(value: string | number): void {
  setKind(value as PayloadKind)
  selectedItem.value = null
}

function addRule(): void {
  const set = currentSet.value
  if (!set) return
  setProcessing([...set.processing, { type: 'prefix' as ProcessingRuleType, args: [''] }])
}

function pasteItems(): void {
  payloadOpsRef.value?.paste()
}

function loadItems(): void {
  payloadOpsRef.value?.load()
}

function toggleEncoding(event: Event): void {
  const enabled = (event.target as HTMLInputElement).checked
  setUrlEncodeChars(enabled ? DEFAULT_URL_ENCODE_CHARS : undefined)
}

function updateEncoding(value: string): void {
  setUrlEncodeChars(value)
}

function openAddItem(): void {
  if (props.running) return
  editingItemIndex.value = null
  editingItemValue.value = ''
  itemDialogOpen.value = true
}

function openEditItem(index: number): void {
  if (props.running) return
  editingItemIndex.value = index
  editingItemValue.value = items.value[index] ?? ''
  itemDialogOpen.value = true
}

async function saveItem(value: string): Promise<void> {
  if (editingItemIndex.value === null) {
    const next = appendPayloadItem(items.value, value)
    setItems(next)
    selectedItem.value = next.length - 1
    itemDialogOpen.value = false
    await nextTick()
    itemListRef.value?.scrollToIndex(next.length - 1)
  } else {
    setItems(replacePayloadItem(items.value, editingItemIndex.value, value))
    itemDialogOpen.value = false
  }
}

function removeItem(index: number): void {
  if (props.running) return
  const next = removePayloadItem(items.value, index)
  setItems(next)
  if (selectedItem.value === null) return
  if (selectedItem.value === index) {
    selectedItem.value = next.length ? Math.min(index, next.length - 1) : null
  } else if (selectedItem.value > index) {
    selectedItem.value -= 1
  }
}
</script>

<style scoped>
.payloads-panel {
  @apply flex flex-col h-full min-h-0 bg-white;
}

.panel-head {
  @apply flex items-center gap-2 px-2 pt-1.5;
}

.set-select {
  @apply w-[380px];
}

.total-estimate {
  @apply ml-auto text-xs text-gray-500;
}

.set-body {
  @apply flex-1 min-h-0 overflow-auto flex flex-col gap-1.5 px-2 py-1.5 border-t border-gray-200;
}

.meta-row {
  @apply flex items-center justify-between gap-2 text-xs;
}

.position-label {
  @apply text-blue-600 font-mono truncate;
}

.set-size {
  @apply text-gray-400 whitespace-nowrap;
}

.set-size.danger {
  @apply text-red-500;
}

.kind-row {
  @apply flex items-center gap-2;
}

.field-label {
  @apply text-xs text-gray-500;
}

.kind-select {
  @apply w-56;
}

.list-head {
  @apply flex items-center justify-between gap-2;
}

.processing-block,
.encoding-block {
  @apply flex flex-col gap-1;
}

.block-head {
  @apply flex items-center justify-between;
}

.encoding-toggle {
  @apply text-xs text-gray-500 flex items-center gap-1.5;
}

.encoding-input {
  @apply font-mono;
}

.mini-btn {
  @apply inline-flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded border border-gray-300
         text-gray-600 bg-white hover:bg-gray-50 disabled:opacity-50;
}

.empty-hint {
  @apply flex-1 flex items-center justify-center text-xs text-gray-400;
}
</style>

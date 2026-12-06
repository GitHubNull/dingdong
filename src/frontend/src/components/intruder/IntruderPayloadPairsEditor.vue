<template>
  <div class="pairs-editor">
    <div class="pairs-head">
      <span class="field-label">{{ t('intruder.pairsEditor.label') }}</span>
      <button type="button" class="mini-btn" :disabled="running" @click="openAdd">
        <RiAddLine size="12" />{{ t('intruder.pairsEditor.add') }}
      </button>
    </div>

    <div class="pairs-list">
      <div
        v-for="(pair, index) in pairs"
        :key="index"
        class="pair-row"
        tabindex="0"
        @dblclick="openEdit(index)"
        @keydown.enter.prevent="openEdit(index)"
      >
        <span class="pair-from" :title="pair[0]">{{ pair[0] }}</span>
        <RiArrowRightLine size="12" class="pair-arrow" />
        <span class="pair-to" :title="pair[1]">{{ pair[1] === '' ? t('intruder.pairsEditor.delPair') : pair[1] }}</span>
        <button type="button" class="row-btn" :title="t('intruder.pairsEditor.edit')" :disabled="running" @click.stop="openEdit(index)">
          <RiEditLine size="12" />
        </button>
        <button
          type="button"
          class="row-btn danger"
          :title="t('intruder.pairsEditor.del')"
          :disabled="running"
          @click.stop="emit('update:pairs', removePayloadPair(pairs, index))"
        >
          <RiDeleteBinLine size="12" />
        </button>
      </div>
      <GEmpty v-if="!pairs.length" size="small" :description="t('intruder.pairsEditor.empty')">
        <template #actions>
          <GEmptyAction :icon="RiAddLine" :label="t('intruder.pairsEditor.add')" @click="openAdd" />
        </template>
      </GEmpty>
    </div>

    <IntruderPayloadPairDialog
      v-if="dialogOpen"
      v-model="dialogOpen"
      :pair="editingPair"
      @save="handleSave"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
import { ref } from 'vue'
import { RiAddLine, RiArrowRightLine, RiDeleteBinLine, RiEditLine } from '@remixicon/vue'

import GEmpty from '@/components/ui/display/GEmpty.vue'
import GEmptyAction from '@/components/ui/display/GEmptyAction.vue'
import IntruderPayloadPairDialog from './IntruderPayloadPairDialog.vue'
import {
  appendPayloadPair,
  removePayloadPair,
  replacePayloadPair,
  type PayloadPair
} from './payloadSetHelpers'

const props = defineProps<{
  pairs: PayloadPair[]
  running: boolean
}>()

const emit = defineEmits<{
  'update:pairs': [pairs: PayloadPair[]]
}>()

const dialogOpen = ref(false)
const editingIndex = ref<number | null>(null)
const editingPair = ref<PayloadPair | null>(null)

function openAdd(): void {
  if (props.running) return
  editingIndex.value = null
  editingPair.value = null
  dialogOpen.value = true
}

function openEdit(index: number): void {
  if (props.running) return
  editingIndex.value = index
  editingPair.value = props.pairs[index] ?? null
  dialogOpen.value = true
}

function handleSave(pair: PayloadPair): void {
  if (editingIndex.value === null) {
    emit('update:pairs', appendPayloadPair(props.pairs, pair))
  } else {
    emit('update:pairs', replacePayloadPair(props.pairs, editingIndex.value, pair))
  }
  dialogOpen.value = false
}
</script>

<style scoped>
.pairs-editor {
  @apply flex flex-col gap-1;
}

.pairs-head {
  @apply flex items-center justify-between;
}

.field-label {
  @apply text-xs text-gray-500;
}

.pairs-list {
  @apply border border-gray-200 rounded overflow-auto;
  max-height: 110px;
}

.pair-row {
  @apply grid items-center gap-1 px-2 border-b border-gray-100 text-xs cursor-pointer;
  height: 26px;
  grid-template-columns: minmax(0, 1fr) 16px minmax(0, 1fr) 24px 24px;
}

.pair-row:last-child {
  @apply border-b-0;
}

.pair-row:hover {
  @apply bg-blue-50;
}

.pair-from,
.pair-to {
  @apply font-mono truncate;
}

.pair-from {
  @apply text-gray-700;
}

.pair-to {
  @apply text-gray-500;
}

.pair-arrow {
  @apply text-gray-300;
}

.row-btn {
  @apply p-0.5 rounded text-gray-400 hover:text-blue-600 hover:bg-blue-100 disabled:opacity-40;
}

.row-btn.danger {
  @apply hover:text-red-600 hover:bg-red-100;
}

.mini-btn {
  @apply inline-flex items-center gap-0.5 text-xs px-1.5 py-0.5 rounded border border-gray-300
         text-gray-600 bg-white hover:bg-gray-50 disabled:opacity-50;
}
</style>

<!--
  报文比较：单侧候选条目列表（粘贴/加载/清空/重命名/点选激活）
-->
<template>
  <div
    :ref="el => setPanelEl(side, el as Element | null)"
    class="item-panel"
    :class="{ 'drop-active': dropTarget?.side === side && dragState?.sourceSide !== side }"
  >
    <div class="item-panel-header">
      <span class="item-panel-title">{{ sideTitle }}</span>
      <div class="item-panel-actions">
        <button type="button" class="item-btn" :title="t('comparer.actions.paste')" @click="paste">
          <RiClipboardLine size="13" />
          <span>{{ t('comparer.actions.paste') }}</span>
        </button>
        <button type="button" class="item-btn" :title="t('comparer.actions.load')" @click="loadFile">
          <RiFolderOpenLine size="13" />
          <span>{{ t('comparer.actions.load') }}</span>
        </button>
        <button type="button" class="item-btn" :disabled="!items.length" @click="comparerStore.clearSide(side)">
          <RiDeleteBinLine size="13" />
          <span>{{ t('comparer.actions.clear') }}</span>
        </button>
      </div>
    </div>

    <div :ref="el => setListEl(side, el as Element | null)" class="item-list">
      <TransitionGroup name="item-flip" tag="div" class="item-list-body">
        <div v-if="!items.length" key="empty" class="item-empty">
          <div v-if="dropTarget?.side === side" class="drop-line empty-drop-line" />
          <GEmpty size="small" :description="t('comparer.empty')">
            <template #actions>
              <GEmptyAction :icon="RiClipboardLine" :label="t('comparer.actions.paste')" @click="paste" />
              <GEmptyAction :icon="RiFolderOpenLine" :label="t('comparer.actions.load')" @click="loadFile" />
            </template>
          </GEmpty>
        </div>
        <div
          v-for="(item, index) in items"
          :key="item.id"
          :data-comparer-row="item.id"
          class="item-row"
          :class="{
            active: item.id === activeId,
            selected: isSelected(item.id),
            dragging: dragState?.ids.includes(item.id)
          }"
          @pointerdown="onRowPointerDown($event, side, item.id)"
          @click="onRowClick($event, side, item.id)"
        >
          <div v-if="dropTarget?.side === side && dropTarget.index === index" class="drop-line top-0" />
          <div
            v-if="index === items.length - 1 && dropTarget?.side === side && dropTarget.index === items.length"
            class="drop-line bottom-0"
          />
          <input
            v-if="editingId === item.id"
            v-model="editingLabel"
            class="item-rename"
            autofocus
            @click.stop
            @blur="commitRename(item.id)"
            @keyup.enter="commitRename(item.id)"
            @keyup.esc="cancelRename"
          />
          <span v-else class="item-label" :title="item.label" @dblclick.stop="startRename(item)">
            {{ item.label }}
          </span>
          <span class="item-meta">{{ formatSize(item.byteLength) }} · {{ t(`comparer.source.${item.source}`) }}</span>
          <button type="button" class="item-remove" :title="t('comparer.actions.remove')" @click.stop="comparerStore.removeItem(side, item.id)">
            <RiCloseLine size="12" />
          </button>
        </div>
      </TransitionGroup>
    </div>

    <Teleport to="body">
      <div
        v-if="dragState?.sourceSide === side"
        class="drag-ghost"
        :class="{ 'is-multi': dragState.items.length > 1 }"
        :style="{ transform: `translate3d(${dragState.x + 12}px, ${dragState.y + 12}px, 0)` }"
      >
        <div class="drag-ghost-card">
          <div class="drag-ghost-icon">
            <RiFileTextLine size="16" />
            <span v-if="dragState.items.length > 1" class="drag-ghost-count">{{ dragState.items.length }}</span>
          </div>
          <div class="drag-ghost-text">
            <div class="drag-ghost-label">{{ dragState.items[0]?.label }}</div>
            <div class="drag-ghost-meta">
              <template v-if="dragState.items.length > 1">
                {{ t('comparer.dragCount', { count: dragState.items.length }) }}
              </template>
              <template v-else>
                {{ formatSize(dragState.items[0]?.byteLength ?? 0) }} · {{ t(`comparer.source.${dragState.items[0]?.source}`) }}
              </template>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref } from 'vue'
import { RiClipboardLine, RiFolderOpenLine, RiDeleteBinLine, RiCloseLine, RiFileTextLine } from '@remixicon/vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'
import GEmptyAction from '@/components/ui/display/GEmptyAction.vue'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api'
import { comparerStore, type ComparerItem, type ComparerSide } from '@/stores/comparer'
import { useItemListDnd } from './useItemListDnd'

const { t } = useI18n()

const props = defineProps<{
  side: ComparerSide
}>()

const {
  dragState,
  dropTarget,
  setPanelEl,
  setListEl,
  isSelected,
  onRowClick,
  onRowPointerDown
} = useItemListDnd()

const items = computed(() => props.side === 'left' ? comparerStore.leftItems.value : comparerStore.rightItems.value)
const activeId = computed(() => props.side === 'left' ? comparerStore.activeLeftId.value : comparerStore.activeRightId.value)
const sideTitle = computed(() => t(props.side === 'left' ? 'comparer.item1' : 'comparer.item2'))

const editingId = ref<number | null>(null)
const editingLabel = ref('')

async function paste(): Promise<void> {
  try {
    const text = await navigator.clipboard.readText()
    if (!text) return
    comparerStore.addItem(props.side, text, 'paste')
  } catch {
    toast.error(t('comparer.pasteFailed'))
  }
}

async function loadFile(): Promise<void> {
  try {
    const path = await ipcApiService.openFileDialog()
    if (!path) return
    const base64 = await ipcApiService.readTextFile(path)
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0))
    const name = path.split(/[\\/]/).pop()
    comparerStore.addItemBytes(props.side, bytes, 'file', name)
  } catch (cause) {
    toast.error(t('comparer.loadFailed', { msg: cause instanceof Error ? cause.message : String(cause) }))
  }
}

function startRename(item: ComparerItem): void {
  editingId.value = item.id
  editingLabel.value = item.label
}

function commitRename(id: number): void {
  if (editingId.value === id) {
    comparerStore.renameItem(props.side, id, editingLabel.value)
    editingId.value = null
  }
}

function cancelRename(): void {
  editingId.value = null
}

function formatSize(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}
</script>

<style scoped>
.item-panel {
  @apply flex flex-col h-full bg-white border border-gray-200 rounded-lg overflow-hidden transition-colors;
}

.item-panel.drop-active {
  @apply border-blue-400 bg-blue-50/40 ring-1 ring-blue-200;
}

.item-panel-header {
  @apply flex items-center justify-between px-3 py-2 border-b border-gray-200 bg-gray-50;
}

.item-panel-title {
  @apply text-xs font-semibold text-gray-700;
}

.item-panel-actions {
  @apply flex items-center gap-1;
}

.item-btn {
  @apply flex items-center gap-1 px-1.5 py-0.5 text-xs text-gray-600 border border-gray-200 rounded
         hover:text-gray-900 hover:bg-white transition-colors disabled:opacity-40;
}

.item-list {
  @apply flex-1 min-h-0 overflow-y-auto p-1;
}

.item-list-body {
  @apply flex flex-col gap-0.5 min-h-full;
}

.item-empty {
  @apply relative flex-1 flex items-center justify-center px-3 text-xs text-gray-400 text-center;
}

.empty-drop-line {
  @apply top-2;
}

.item-row {
  @apply relative flex items-center gap-2 px-2 py-1 text-xs rounded cursor-default border border-transparent
         hover:bg-gray-50 select-none;
}

.item-row.selected {
  @apply bg-blue-50/70;
}

.item-row.active {
  @apply bg-blue-50 border-blue-200 text-blue-700;
}

.item-row.dragging {
  @apply opacity-40 border-dashed border-blue-300 bg-blue-50/40;
}

.drop-line {
  @apply absolute left-0 right-1 h-0.5 bg-blue-500 pointer-events-none z-20;
  box-shadow: 0 0 4px rgb(var(--c-blue-500) / 0.45);
}

.drop-line::before {
  content: '';
  @apply absolute -left-1 -top-[3px] w-2 h-2 rounded-full bg-blue-500 border border-white;
}

.item-flip-move {
  transition: transform 140ms ease-out;
}

.drag-ghost {
  @apply fixed left-0 top-0 z-[9999] pointer-events-none will-change-transform;
}

.drag-ghost-card {
  @apply relative flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-blue-300 text-xs text-gray-800;
  width: max-content;
  max-width: min(300px, calc(100vw - 32px));
  background: rgb(var(--c-white) / 0.92);
  box-shadow: 0 8px 20px rgb(var(--c-slate-900) / 0.18);
}

.drag-ghost.is-multi .drag-ghost-card::before {
  content: '';
  @apply absolute inset-0 rounded-md border border-blue-200 -z-10;
  transform: translate(4px, -4px);
  background: rgb(var(--c-white) / 0.82);
}

.drag-ghost-icon {
  @apply relative shrink-0 flex items-center justify-center w-6 h-6 rounded bg-blue-50 text-blue-600;
}

.drag-ghost-count {
  @apply absolute -top-1.5 -right-1.5 min-w-[15px] h-[15px] px-0.5 rounded-full bg-blue-500 text-white
         text-[10px] leading-[13px] text-center border border-white;
}

.drag-ghost-text {
  @apply min-w-0;
}

.drag-ghost-label {
  @apply truncate font-medium;
}

.drag-ghost-meta {
  @apply text-[10px] text-gray-500 truncate;
}

.item-label {
  @apply flex-1 min-w-0 truncate;
}

.item-rename {
  @apply flex-1 min-w-0 px-1 text-xs border border-blue-300 rounded outline-none;
}

.item-meta {
  @apply text-[10px] text-gray-400 shrink-0;
}

.item-remove {
  @apply text-gray-300 hover:text-red-500 shrink-0;
}
</style>

<style>
.comparer-dnd-active,
.comparer-dnd-active * {
  cursor: grabbing !important;
}
</style>

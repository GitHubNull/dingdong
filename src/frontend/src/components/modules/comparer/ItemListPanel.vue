<!--
  报文比较：单侧候选条目列表（粘贴/加载/清空/重命名/点选激活）
-->
<template>
  <div class="item-panel">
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

    <div class="item-list">
      <div v-if="!items.length" class="item-empty">
        <GEmpty size="small" :description="t('comparer.empty')">
          <template #actions>
            <GEmptyAction :icon="RiClipboardLine" :label="t('comparer.actions.paste')" @click="paste" />
            <GEmptyAction :icon="RiFolderOpenLine" :label="t('comparer.actions.load')" @click="loadFile" />
          </template>
        </GEmpty>
      </div>
      <div
        v-for="item in items"
        :key="item.id"
        class="item-row"
        :class="{ active: item.id === activeId }"
        @click="comparerStore.setActive(side, item.id)"
      >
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
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { computed, ref } from 'vue'
import { RiClipboardLine, RiFolderOpenLine, RiDeleteBinLine, RiCloseLine } from '@remixicon/vue'
import GEmpty from '@/components/ui/display/GEmpty.vue'
import GEmptyAction from '@/components/ui/display/GEmptyAction.vue'
import { toast } from '@/composables/useToast'
import { ipcApiService } from '@/services/api'
import { comparerStore, type ComparerItem, type ComparerSide } from '@/stores/comparer'

const { t } = useI18n()

const props = defineProps<{
  side: ComparerSide
}>()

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
  @apply flex flex-col h-full bg-white border border-gray-200 rounded-lg overflow-hidden;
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
  @apply flex-1 min-h-0 overflow-y-auto p-1 space-y-0.5 flex flex-col;
}

.item-empty {
  @apply flex-1 flex items-center justify-center px-3 text-xs text-gray-400 text-center;
}

.item-row {
  @apply flex items-center gap-2 px-2 py-1 text-xs rounded cursor-pointer border border-transparent
         hover:bg-gray-50;
}

.item-row.active {
  @apply bg-blue-50 border-blue-200 text-blue-700;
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

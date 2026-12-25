<!--
  基准报文表（原始报文）：对标 repeaterManger 主页左上表格。
  点行加载原始报文到编辑器并过滤越权记录；右键删除/发送到比较。
-->
<template>
  <div class="baseline-table">
    <div class="table-toolbar">
      <span class="toolbar-title">{{ t('authz.test.baselineTitle') }}</span>
      <span class="toolbar-count">{{ targets.length }}</span>
      <button
        type="button"
        class="collapse-toggle"
        :title="filterCollapsed ? t('ui.panel.expand') : t('ui.panel.collapse')"
        :aria-label="filterCollapsed ? t('ui.panel.expand') : t('ui.panel.collapse')"
        @click="filterCollapsed = !filterCollapsed"
      >
        <DdChevronDown v-if="filterCollapsed" size="12" />
        <DdChevronUp v-else size="12" />
      </button>
    </div>
    <div v-show="!filterCollapsed" class="table-filter">
      <span class="filter-label">{{ t('authz.test.search') }}</span>
      <input
        v-model="query"
        class="filter-input"
        type="text"
        @keyup.esc="query = ''"
      />
      <GButton variant="secondary" size="xs" :disabled="!query" @click="query = ''">
        {{ t('authz.test.clear') }}
      </GButton>
      <GButton
        variant="secondary"
        size="xs"
        :disabled="selectedId === null"
        @click="askDelete"
      >
        {{ t('authz.test.delete') }}
      </GButton>
    </div>

    <div class="table-body">
      <div v-if="targets.length === 0" class="empty-area">
        <GEmpty :description="t('authz.test.emptyTargets')">
          <template #actions>
            <GEmptyAction
              :icon="DdPlus"
              :label="t('authz.test.newRequest')"
              @click="authzTestStore.newRequest()"
            />
          </template>
        </GEmpty>
      </div>
      <table v-else class="data-table">
        <thead>
          <tr>
            <th class="col-id">{{ t('authz.test.colId') }}</th>
            <th>{{ t('authz.test.colApi') }}</th>
            <th class="col-method">{{ t('authz.test.colMethod') }}</th>
            <th class="col-protocol">{{ t('authz.test.colProtocol') }}</th>
            <th>{{ t('authz.test.colDomain') }}</th>
            <th>{{ t('authz.test.colPath') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="row.target.id"
            class="data-row"
            :class="{ active: selectedId === row.target.id }"
            @click="select(row.target.id)"
            @contextmenu.prevent="openMenu($event, row.target.id)"
          >
            <td class="col-id">{{ row.target.id }}</td>
            <td class="ellipsis" :title="row.target.api">{{ row.target.api }}</td>
            <td class="col-method">{{ row.target.method }}</td>
            <td class="col-protocol">{{ row.parts.protocol }}</td>
            <td class="ellipsis" :title="row.parts.domain">{{ row.parts.domain }}</td>
            <td class="ellipsis" :title="row.parts.path">{{ row.parts.path }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <Teleport to="body">
      <div v-if="menu" class="menu-mask" @click="menu = null" @contextmenu.prevent="menu = null">
        <div class="context-menu" :style="{ left: `${menu.x}px`, top: `${menu.y}px` }" @click.stop>
          <button class="menu-item" @click="sendToComparer('left')">
            {{ t('comparer.send.requestLeft') }}
          </button>
          <button class="menu-item" @click="sendToComparer('right')">
            {{ t('comparer.send.requestRight') }}
          </button>
          <button class="menu-item danger" @click="askDelete">
            {{ t('authz.test.delete') }}
          </button>
        </div>
      </div>
    </Teleport>

    <GConfirm
      :model-value="pendingDelete !== null"
      :title="t('authz.test.delete')"
      :content="t('authz.test.deleteConfirm')"
      type="warning"
      :confirm-text="t('common.confirm')"
      :cancel-text="t('common.cancel')"
      @update:model-value="pendingDelete = null"
      @confirm="confirmDelete"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdChevronDown, DdChevronUp, DdPlus } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GConfirm from 'dingdong-ui/components/feedback/GConfirm.vue'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'
import GEmptyAction from '@/components/common/ui/GEmptyAction.vue'
import { authzTestStore } from '@/stores/authzTest'
import { comparerStore, type ComparerSide } from '@/stores/comparer'
import { splitUrl } from '@/components/authz/authzMessage'
import { buildMessageBytes } from '@/components/repeater/composables/messageBytes'

const { t } = useI18n()

const query = authzTestStore.targetQuery
const selectedId = authzTestStore.selectedTargetId
const pendingDelete = ref<number | null>(null)
const menu = ref<{ x: number; y: number; id: number } | null>(null)
// 搜索/删除工具条默认收缩，省出空间显示数据
const filterCollapsed = ref(true)

const targets = authzTestStore.filteredTargets
const rows = computed(() =>
  targets.value.map((target) => ({ target, parts: splitUrl(target.url) }))
)

function select(id: number): void {
  void authzTestStore.selectTarget(id)
}

function openMenu(event: MouseEvent, id: number): void {
  menu.value = { x: event.clientX, y: event.clientY, id }
}

function askDelete(): void {
  pendingDelete.value = menu.value?.id ?? selectedId.value
  menu.value = null
}

async function confirmDelete(): Promise<void> {
  const id = pendingDelete.value
  pendingDelete.value = null
  if (id !== null) await authzTestStore.removeTarget(id)
}

async function sendToComparer(side: ComparerSide): Promise<void> {
  const id = menu.value?.id
  menu.value = null
  if (id == null) return
  if (selectedId.value !== id) await authzTestStore.selectTarget(id)
  const draft = authzTestStore.draftRequest.value
  if (!draft) return
  const raw = buildMessageBytes(draft, 'request')
  comparerStore.sendToComparer(new TextDecoder().decode(raw.bytes), {
    side,
    label: `authz#${id}`
  })
}
</script>

<style scoped>
.baseline-table {
  @apply flex h-full min-h-0 flex-col bg-white;
}

.table-toolbar {
  @apply flex shrink-0 items-center gap-2 border-b border-gray-200 px-2 py-1;
}

.toolbar-title {
  @apply text-[11px] font-semibold text-gray-700;
}

.toolbar-count {
  @apply rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-500;
}

.collapse-toggle {
  @apply inline-flex items-center justify-center w-4 h-4 rounded text-gray-400
    hover:text-gray-600 hover:bg-gray-100 transition-colors;
}

.table-filter {
  @apply flex shrink-0 items-center gap-1.5 border-b border-gray-100 px-2 py-1;
}

.filter-label {
  @apply shrink-0 text-[11px] text-gray-500;
}

.filter-input {
  @apply h-5 min-w-0 flex-1 rounded border border-gray-200 px-1.5 text-[11px] outline-none focus:border-blue-400;
}

.table-body {
  @apply min-h-0 flex-1 overflow-auto;
}

.empty-area {
  @apply flex h-full items-center justify-center;
}

.data-table {
  @apply w-full border-collapse text-left text-[11px];
}

.data-table thead {
  @apply sticky top-0 z-10 bg-gray-50;
}

.data-table th {
  @apply whitespace-nowrap border-b border-gray-200 px-2 py-1 font-medium text-gray-500;
}

.data-row {
  @apply cursor-pointer;
}

.data-row:hover {
  @apply bg-blue-50/40;
}

.data-row.active {
  @apply bg-blue-50;
}

.data-row td {
  @apply max-w-40 truncate border-b border-gray-50 px-2 py-0.5;
}

.col-id {
  @apply w-10;
}

.col-method {
  @apply w-16;
}

.col-protocol {
  @apply w-14;
}

.context-menu {
  @apply absolute z-50 min-w-32 rounded-md border border-gray-200 bg-white py-1 shadow-lg;
}

.menu-mask {
  @apply fixed inset-0 z-40;
}

.menu-item {
  @apply block w-full px-3 py-1.5 text-left text-[11px] text-gray-700 hover:bg-blue-50;
}

.menu-item.danger {
  @apply text-red-600 hover:bg-red-50;
}
</style>

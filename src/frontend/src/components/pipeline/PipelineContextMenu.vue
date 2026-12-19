<!-- 流水线画布右键菜单：节点（编辑/启用禁用/复制/剪切/副本/删除/帮助）、连线（删除）、空白（添加节点▸/粘贴/全选/适应视图）。 -->
<template>
  <teleport to="body">
    <div
      v-if="show"
      class="fixed inset-0 z-[10000]"
      @click="emit('close')"
      @contextmenu.prevent="emit('close')"
    >
      <div
        ref="menuRef"
        class="fixed min-w-[190px] rounded-lg border border-gray-200 bg-white py-1.5 shadow-xl"
        role="menu"
        :style="{ left: `${pos.left}px`, top: `${pos.top}px` }"
        @click.stop
        @contextmenu.stop.prevent
      >
        <template v-if="target === 'node'">
          <button type="button" role="menuitem" class="menu-item" @click.stop="leaf('edit')">
            <RiEditLine size="14" />{{ t('pipeline.menu.editConfig') }}
          </button>
          <button type="button" role="menuitem" class="menu-item" @click.stop="leaf('toggle')">
            <RiPauseLine v-if="nodeEnabled" size="14" />
            <RiPlayLine v-else size="14" />
            {{ nodeEnabled ? t('pipeline.menu.disable') : t('pipeline.menu.enable') }}
          </button>
          <div class="menu-divider"></div>
          <button type="button" role="menuitem" class="menu-item" @click.stop="leaf('copy')">
            <RiFileCopyLine size="14" />{{ t('pipeline.menu.copy') }}
          </button>
          <button
            type="button"
            role="menuitem"
            class="menu-item"
            :class="{ 'menu-item--disabled': isBoundary }"
            :disabled="isBoundary"
            @click.stop="leaf('cut')"
          >
            <RiScissorsLine size="14" />{{ t('pipeline.menu.cut') }}
          </button>
          <button
            type="button"
            role="menuitem"
            class="menu-item"
            :class="{ 'menu-item--disabled': isBoundary }"
            :disabled="isBoundary"
            @click.stop="leaf('duplicate')"
          >
            <RiFileCopyLine size="14" />{{ t('pipeline.menu.duplicate') }}
          </button>
          <button
            type="button"
            role="menuitem"
            class="menu-item menu-item--danger"
            :class="{ 'menu-item--disabled': isBoundary }"
            :disabled="isBoundary"
            @click.stop="leaf('delete-node')"
          >
            <RiDeleteBinLine size="14" />{{ t('pipeline.menu.delete') }}
          </button>
          <div class="menu-divider"></div>
          <button type="button" role="menuitem" class="menu-item" @click.stop="leaf('help')">
            <RiQuestionLine size="14" />{{ t('pipeline.menu.help') }}
          </button>
        </template>

        <template v-else-if="target === 'edge'">
          <button type="button" role="menuitem" class="menu-item menu-item--danger" @click.stop="leaf('delete-edge')">
            <RiDeleteBinLine size="14" />{{ t('pipeline.menu.deleteEdge') }}
          </button>
        </template>

        <template v-else>
          <div
            class="menu-item"
            role="menuitem"
            aria-haspopup="menu"
            @mouseenter="openSubmenu"
            @mouseleave="scheduleCloseSubmenu"
            @click.stop="openSubmenu"
          >
            <RiAddLine size="14" />
            <span class="menu-item__grow">{{ t('pipeline.menu.addNode') }}</span>
            <RiArrowRightSLine size="14" />
          </div>
          <button
            type="button"
            role="menuitem"
            class="menu-item"
            :class="{ 'menu-item--disabled': !canPaste }"
            :disabled="!canPaste"
            @click.stop="leaf('paste')"
          >
            <RiClipboardLine size="14" />{{ t('pipeline.menu.paste') }}
          </button>
          <div class="menu-divider"></div>
          <button type="button" role="menuitem" class="menu-item" @click.stop="leaf('select-all')">
            <RiMouseLine size="14" />{{ t('pipeline.menu.selectAll') }}
          </button>
          <button type="button" role="menuitem" class="menu-item" @click.stop="leaf('fit-view')">
            <RiFullscreenLine size="14" />{{ t('pipeline.menu.fitView') }}
          </button>
        </template>
      </div>

      <div
        v-if="submenuOpen && target === 'pane'"
        class="fixed z-[10001] max-h-[calc(100vh-16px)] min-w-[170px] overflow-y-auto rounded-lg border border-gray-200 bg-white py-1.5 shadow-xl"
        role="menu"
        :style="submenuStyle"
        @click.stop
        @contextmenu.stop.prevent
        @mouseenter="keepSubmenu"
        @mouseleave="scheduleCloseSubmenu"
      >
        <template v-for="category in NODE_CATEGORIES" :key="category.id">
          <div class="menu-section">{{ t(category.labelKey) }}</div>
          <button
            v-for="kind in category.kinds"
            :key="kind"
            type="button"
            role="menuitem"
            class="menu-item"
            @click.stop="pickNodeKind(kind)"
          >
            <span class="menu-kind-icon" :style="{ background: NODE_KIND_META[kind].dark }">
              <component :is="NODE_KIND_META[kind].icon" size="11" />
            </span>
            {{ t(`pipeline.node.kinds.${kind}`) }}
          </button>
        </template>
      </div>
    </div>
  </teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  RiAddLine,
  RiArrowRightSLine,
  RiClipboardLine,
  RiDeleteBinLine,
  RiEditLine,
  RiFileCopyLine,
  RiFullscreenLine,
  RiMouseLine,
  RiPauseLine,
  RiPlayLine,
  RiQuestionLine,
  RiScissorsLine
} from '@remixicon/vue'

import { clampMenuPosition } from '@/components/request-list/utils/contextMenuPosition'
import type { PipelineNodeKind } from '@/services/api/pipelineTypes'
import { NODE_CATEGORIES, NODE_KIND_META, isBoundaryKind } from './nodeCatalog'

const props = withDefaults(
  defineProps<{
    show: boolean
    x: number
    y: number
    target: 'node' | 'edge' | 'pane'
    nodeKind?: PipelineNodeKind | ''
    nodeEnabled?: boolean
    canPaste?: boolean
  }>(),
  { nodeKind: '', nodeEnabled: true, canPaste: false }
)

/** 边界锚点（钩子输入/输出）：每图至多一个，禁用剪切/副本/删除。 */
const isBoundary = computed(() => !!props.nodeKind && isBoundaryKind(props.nodeKind))

type MenuAction =
  | 'edit'
  | 'toggle'
  | 'copy'
  | 'cut'
  | 'duplicate'
  | 'delete-node'
  | 'help'
  | 'delete-edge'
  | 'paste'
  | 'select-all'
  | 'fit-view'

const emit = defineEmits<{
  close: []
  action: [action: MenuAction]
  'add-node': [kind: PipelineNodeKind]
}>()

const { t } = useI18n()
const menuRef = ref<HTMLElement | null>(null)
const pos = ref({ left: props.x, top: props.y })
const submenuOpen = ref(false)
const submenuStyle = ref<Record<string, string>>({})
let closeTimer: ReturnType<typeof setTimeout> | null = null

function leaf(action: MenuAction): void {
  emit('action', action)
  emit('close')
}

function pickNodeKind(kind: PipelineNodeKind): void {
  emit('add-node', kind)
  emit('close')
}

function clearCloseTimer(): void {
  if (closeTimer) {
    clearTimeout(closeTimer)
    closeTimer = null
  }
}

function keepSubmenu(): void {
  clearCloseTimer()
}

function scheduleCloseSubmenu(): void {
  clearCloseTimer()
  closeTimer = setTimeout(() => {
    submenuOpen.value = false
  }, 160)
}

function openSubmenu(event: MouseEvent): void {
  clearCloseTimer()
  const anchor = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const width = 180
  const height =
    NODE_CATEGORIES.reduce((sum, category) => sum + category.kinds.length * 30 + 24, 0) + 20
  const left = anchor.right + width + 8 > window.innerWidth ? anchor.left - width : anchor.right + 2
  const top = Math.min(anchor.top - 4, window.innerHeight - height - 8)
  submenuStyle.value = {
    left: `${Math.max(8, left)}px`,
    top: `${Math.max(8, top)}px`
  }
  submenuOpen.value = true
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close')
}

watch(
  () => [props.show, props.x, props.y, props.target] as const,
  async ([visible]) => {
    if (!visible) {
      window.removeEventListener('keydown', onKeydown)
      submenuOpen.value = false
      clearCloseTimer()
      return
    }
    pos.value = { left: props.x, top: props.y }
    window.addEventListener('keydown', onKeydown)
    await nextTick()
    const element = menuRef.value
    if (!element) return
    const rect = element.getBoundingClientRect()
    pos.value = clampMenuPosition(
      props.x,
      props.y,
      { width: rect.width, height: rect.height },
      { width: window.innerWidth, height: window.innerHeight }
    )
  },
  { immediate: true }
)

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  clearCloseTimer()
})
</script>

<style scoped>
.menu-item {
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  padding: 7px 12px;
  border: none;
  background: transparent;
  color: rgb(var(--c-gray-700));
  font-size: 13px;
  line-height: 1.3;
  text-align: left;
  cursor: pointer;
  transition: background 0.12s ease;
}

.menu-item:hover {
  background: rgb(var(--c-gray-100));
}

.menu-item--danger {
  color: rgb(var(--c-red-700));
}

.menu-item--danger:hover {
  background: rgb(var(--c-red-50, 254 242 242));
}

.menu-item--disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.menu-item--disabled:hover {
  background: transparent;
}

.menu-item__grow {
  flex: 1;
}

.menu-divider {
  height: 1px;
  margin: 5px 0;
  background: rgb(var(--c-gray-200));
}

.menu-section {
  padding: 4px 12px 2px;
  font-size: 11px;
  font-weight: 600;
  color: rgb(var(--c-gray-500));
  user-select: none;
}

.menu-kind-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 4px;
  color: #fff;
  flex-shrink: 0;
}
</style>

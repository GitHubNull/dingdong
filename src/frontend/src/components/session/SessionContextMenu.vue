<!--
  重放器请求报文右键菜单（对标 sessionSwitcher ContextMenuProvider 的编辑器菜单）：
  切换角色▸ / 替换请求▸ / 从报文导入会话 / 从报文更新会话▸ / 采集字段。
  仅列启用会话；替换/切换中激活项锁定为「✓ 名称（当前激活）」，切换附「取消激活」；
  无启用会话时只保留导入/采集。点击遮罩或 Esc 关闭。
-->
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
        class="fixed min-w-[200px] rounded-lg border border-gray-200 bg-white py-1.5 shadow-xl"
        role="menu"
        :style="{ left: `${pos.left}px`, top: `${pos.top}px` }"
        @click.stop
        @contextmenu.stop.prevent
      >
        <template v-if="sessions.length">
          <div
            class="flex items-center justify-between gap-3 px-3 py-1.5 text-sm cursor-pointer text-gray-700 transition-colors hover:bg-gray-100"
            role="menuitem"
            aria-haspopup="menu"
            @click.stop="openPick('switch', $event)"
            @mouseenter="openPick('switch', $event)"
          >
            <span class="min-w-0 truncate">{{ t('session.menu.switch') }}</span>
            <span class="flex shrink-0 items-center gap-1">
              <span v-if="activeName" class="max-w-[80px] truncate text-[10px] text-emerald-600">
                {{ activeName }}
              </span>
              <DdChevronRight size="14" />
            </span>
          </div>

          <div class="my-1 h-px bg-gray-200"></div>

          <div
            class="flex items-center justify-between gap-3 px-3 py-1.5 text-sm cursor-pointer text-gray-700 transition-colors hover:bg-gray-100"
            role="menuitem"
            aria-haspopup="menu"
            @click.stop="openPick('replace', $event)"
            @mouseenter="openPick('replace', $event)"
          >
            <span class="min-w-0 truncate">{{ t('session.menu.replace') }}</span>
            <DdChevronRight size="14" class="shrink-0" />
          </div>

          <div class="my-1 h-px bg-gray-200"></div>
        </template>

        <button
          type="button"
          role="menuitem"
          class="flex w-full items-center px-3 py-1.5 text-left text-sm text-gray-700 transition-colors hover:bg-gray-100"
          @click.stop="onLeaf('import')"
        >
          {{ t('session.menu.importMessage') }}
        </button>

        <div
          v-if="sessions.length"
          class="flex items-center justify-between gap-3 px-3 py-1.5 text-sm cursor-pointer text-gray-700 transition-colors hover:bg-gray-100"
          role="menuitem"
          aria-haspopup="menu"
          @click.stop="openPick('update', $event)"
          @mouseenter="openPick('update', $event)"
        >
          <span class="min-w-0 truncate">{{ t('session.menu.updateMessage') }}</span>
          <DdChevronRight size="14" class="shrink-0" />
        </div>

        <button
          type="button"
          role="menuitem"
          class="flex w-full items-center px-3 py-1.5 text-left text-sm text-gray-700 transition-colors hover:bg-gray-100"
          @click.stop="onLeaf('collect')"
        >
          {{ t('session.menu.collect') }}
        </button>

        <div class="my-1 h-px bg-gray-200"></div>

        <ContextCodecSubmenu @pick="onCodecPick" />
        <button
          type="button"
          role="menuitem"
          class="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-gray-700 transition-colors hover:bg-gray-100"
          @click.stop="onPathFilter"
        >
          <DdSearch size="14" />
          {{ t('ui.httpViewer.pathFilter.title') }}
        </button>

        <SessionPickPanel
          v-if="pickMode && pickAnchor"
          :sessions="sessions"
          :anchor-el="pickAnchor"
          :lock-active="pickMode !== 'update'"
          :show-deactivate="pickMode === 'switch'"
          @pick="onPick"
          @deactivate="onDeactivate"
          @close="closePick"
        />
      </div>
    </div>
  </teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdChevronRight, DdSearch } from '@/components/ui/icon/ddCompatIcons'
import ContextCodecSubmenu from '@/components/request-list/ContextCodecSubmenu.vue'
import type { SessionMenuEntry } from '@/components/request-list/sessionSendMenuModel'
import SessionPickPanel from '@/components/request-list/SessionPickPanel.vue'
import { clampMenuPosition } from '@/components/request-list/utils/contextMenuPosition'

type PickMode = 'switch' | 'replace' | 'update'

const props = defineProps<{
  show: boolean
  x: number
  y: number
  sessions: SessionMenuEntry[]
}>()

const emit = defineEmits<{
  pick: [sessionId: string]
  switch: [sessionId: string]
  deactivate: []
  import: []
  update: [sessionId: string]
  collect: []
  codec: [payload: { kind: string; direction: 'encode' | 'decode' }]
  pathFilter: []
  close: []
}>()

const { t } = useI18n()
const menuRef = ref<HTMLElement | null>(null)
const menuPos = ref({ left: props.x, top: props.y })
const pickMode = ref<PickMode | null>(null)
const pickAnchor = ref<HTMLElement | null>(null)

const activeName = computed(
  () => props.sessions.find((item) => item.active)?.name ?? ''
)

const pos = computed(() => menuPos.value)

function openPick(mode: PickMode, event: MouseEvent): void {
  if (!props.sessions.length) return
  pickMode.value = mode
  pickAnchor.value = event.currentTarget as HTMLElement
}

function closePick(): void {
  pickMode.value = null
  pickAnchor.value = null
}

function onPick(sessionId: string): void {
  if (!sessionId) return
  if (pickMode.value === 'replace') emit('pick', sessionId)
  else if (pickMode.value === 'switch') emit('switch', sessionId)
  else if (pickMode.value === 'update') emit('update', sessionId)
  emit('close')
}

function onDeactivate(): void {
  emit('deactivate')
  emit('close')
}

function onCodecPick(payload: { kind: string; direction: 'encode' | 'decode' }): void {
  emit('codec', payload)
  emit('close')
}

function onPathFilter(): void {
  emit('pathFilter')
  emit('close')
}

function onLeaf(action: 'import' | 'collect'): void {
  if (action === 'import') emit('import')
  else emit('collect')
  emit('close')
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close')
}

watch(
  () => [props.show, props.x, props.y] as const,
  async ([visible]) => {
    if (visible) {
      menuPos.value = { left: props.x, top: props.y }
      closePick()
      window.addEventListener('keydown', onKeydown)
      await nextTick()
      const element = menuRef.value
      if (!element) return
      const rect = element.getBoundingClientRect()
      menuPos.value = clampMenuPosition(
        props.x,
        props.y,
        { width: rect.width, height: rect.height },
        { width: window.innerWidth, height: window.innerHeight }
      )
    } else {
      window.removeEventListener('keydown', onKeydown)
    }
  },
  { immediate: true }
)

onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

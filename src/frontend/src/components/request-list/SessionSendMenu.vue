<!--
  右键菜单「会话管理」二级入口（对标 sessionSwitcher ContextMenuProvider）：
  切换角色▸ / 替换请求▸ / 从报文导入会话 / 从报文更新会话▸ / 采集字段。
  仅列启用会话；替换/切换中激活项锁定，切换附「取消激活」；更新子菜单激活项带 ✓ 仍可选。
  面板 fixed 定位（useFlyoutPlacement），子级会话列表在右侧展开。
-->
<template>
  <div ref="triggerEl" class="relative" @mouseenter="openPanel" @mouseleave="scheduleClose">
    <div
      class="flex items-center justify-between gap-3 px-4 py-2 cursor-pointer text-sm text-gray-700 transition-colors hover:bg-gray-100"
      role="menuitem"
      aria-haspopup="menu"
      :aria-expanded="open"
      @click.stop="openPanel"
    >
      <div class="flex items-center gap-3">
        <DdIcon name="dd-session" size="14" />
        {{ t('session.menu.title') }}
      </div>
      <DdChevronRight size="14" />
    </div>

    <div
      v-if="open"
      class="fixed z-[10000] overflow-y-auto rounded-lg border border-gray-200 bg-white py-1.5 shadow-xl"
      role="menu"
      :style="style"
      @mouseenter="cancelClose"
      @mouseleave="scheduleClose"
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
        @click.stop="emit('parse-import')"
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
        @click.stop="emit('collect')"
      >
        {{ t('session.menu.collect') }}
      </button>

      <SessionPickPanel
        v-if="pickMode && pickAnchor && sessions.length"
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
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdChevronRight } from '@/components/ui/icon/ddCompatIcons'
import { DdIcon } from '@/components/ui/icon'
import type { SessionMenuEntry } from './sessionSendMenuModel'
import SessionPickPanel from './SessionPickPanel.vue'
import { useFlyoutPlacement } from './composables/useFlyoutPlacement'

type PickMode = 'switch' | 'replace' | 'update'

const CLOSE_DELAY_MS = 180

const props = defineProps<{ sessions: SessionMenuEntry[] }>()

const emit = defineEmits<{
  replace: [sessionId: string]
  switch: [sessionId: string]
  deactivate: []
  'parse-import': []
  'parse-update': [sessionId: string]
  collect: []
}>()

const { t } = useI18n()
const open = ref(false)
const triggerEl = ref<HTMLElement | null>(null)
const pickMode = ref<PickMode | null>(null)
const pickAnchor = ref<HTMLElement | null>(null)
const { style } = useFlyoutPlacement(triggerEl)

const activeName = computed(
  () => props.sessions.find((item) => item.active)?.name ?? ''
)

let closeTimer: number | undefined

function cancelClose() {
  if (closeTimer === undefined) return
  window.clearTimeout(closeTimer)
  closeTimer = undefined
}

function scheduleClose() {
  cancelClose()
  closeTimer = window.setTimeout(() => {
    open.value = false
    closePick()
    closeTimer = undefined
  }, CLOSE_DELAY_MS)
}

function openPanel() {
  cancelClose()
  open.value = true
}

function openPick(mode: PickMode, event: MouseEvent) {
  if (!props.sessions.length) return
  cancelClose()
  pickMode.value = mode
  pickAnchor.value = event.currentTarget as HTMLElement
}

function closePick() {
  pickMode.value = null
  pickAnchor.value = null
}

function onPick(sessionId: string) {
  if (!sessionId) return
  if (pickMode.value === 'replace') emit('replace', sessionId)
  else if (pickMode.value === 'switch') emit('switch', sessionId)
  else if (pickMode.value === 'update') emit('parse-update', sessionId)
  open.value = false
  closePick()
}

function onDeactivate() {
  emit('deactivate')
  open.value = false
  closePick()
}

onUnmounted(cancelClose)
</script>

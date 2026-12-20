<!--
  会话选择子面板：fixed 定位防溢出，按分组列出会话（无分组在前，组间「── 组名 ──」标签）。
  lockActive 时激活项高亮「✓ 名称（当前激活）」且不可点击；showDeactivate 时底部附「取消激活」。
-->
<template>
  <div
    class="fixed z-[10001] overflow-y-auto rounded-lg border border-gray-200 bg-white py-1.5 shadow-xl"
    role="menu"
    :style="style"
    @mouseenter="cancelClose"
    @mouseleave="scheduleClose"
  >
    <div
      v-if="!sessions.length"
      class="px-3 py-2 text-xs text-gray-400"
    >
      {{ t('session.menu.noSessions') }}
    </div>

    <template v-for="group in groups" :key="group.name">
      <div
        v-if="group.name"
        class="px-3 pb-0.5 pt-1 text-center text-[11px] font-medium text-gray-400"
      >
        ── {{ group.name }} ──
      </div>
      <button
        v-for="item in group.items"
        :key="item.id"
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm transition-colors"
        :class="
          isLocked(item)
            ? 'cursor-default bg-emerald-50 text-emerald-700'
            : 'text-gray-700 hover:bg-gray-100'
        "
        :title="item.name"
        @click.stop="onPick(item)"
      >
        <span class="min-w-0 flex-1 truncate">{{ item.name }}</span>
        <span v-if="isLocked(item)" class="shrink-0 text-[10px]">
          {{ t('session.menu.activeSuffix') }}
        </span>
        <DdCheck v-if="item.active" size="14" class="shrink-0 text-emerald-600" />
      </button>
    </template>

    <template v-if="showDeactivate && hasActive">
      <div class="my-1 h-px bg-gray-200"></div>
      <button
        type="button"
        role="menuitem"
        class="flex w-full items-center px-3 py-1.5 text-left text-sm text-gray-700 transition-colors hover:bg-gray-100"
        @click.stop="emit('deactivate')"
      >
        {{ t('session.menu.deactivate') }}
      </button>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdCheck } from '@/components/ui/icon/ddCompatIcons'
import type { SessionMenuEntry } from './sessionSendMenuModel'
import { groupSessions } from './sessionSendMenuModel'
import { useFlyoutPlacement } from './composables/useFlyoutPlacement'

const CLOSE_DELAY_MS = 180

const props = defineProps<{
  sessions: SessionMenuEntry[]
  anchorEl: HTMLElement | null
  /** 替换/切换角色模式：当前激活项高亮且不可重复点击 */
  lockActive?: boolean
  /** 切换角色模式：存在激活会话时底部提供「取消激活」 */
  showDeactivate?: boolean
}>()

const emit = defineEmits<{ pick: [id: string]; deactivate: []; close: [] }>()

const { t } = useI18n()
const { style } = useFlyoutPlacement(computed(() => props.anchorEl))
const groups = computed(() => groupSessions(props.sessions))
const hasActive = computed(() => props.sessions.some((item) => item.active))

let closeTimer: number | undefined

function cancelClose() {
  if (closeTimer === undefined) return
  window.clearTimeout(closeTimer)
  closeTimer = undefined
}

function scheduleClose() {
  cancelClose()
  closeTimer = window.setTimeout(() => {
    emit('close')
  }, CLOSE_DELAY_MS)
}

function isLocked(item: SessionMenuEntry): boolean {
  return Boolean(props.lockActive && item.active)
}

function onPick(item: SessionMenuEntry): void {
  if (isLocked(item)) return
  emit('pick', item.id)
}

onUnmounted(cancelClose)
</script>

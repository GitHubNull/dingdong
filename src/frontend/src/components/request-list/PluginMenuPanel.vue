<template>
  <div
    class="fixed z-[10000] overflow-y-auto rounded-lg border border-gray-200 bg-white py-1.5 shadow-xl"
    role="menu"
    :style="style"
    @mouseenter="cancelClose"
    @mouseleave="scheduleClose"
  >
    <div
      v-if="header"
      class="flex items-center gap-2 border-b border-gray-100 px-3 py-1.5 text-xs font-medium text-gray-500"
    >
      <component :is="iconOf(header.icon)" v-if="iconOf(header.icon)" size="13" />
      <DdIcon v-else name="dd-plugins" size="13" />
      <span class="min-w-0 truncate" :title="header.name">{{ header.name }}</span>
    </div>

    <template v-for="node in nodes" :key="node.key">
      <button
        v-if="node.kind === 'leaf'"
        type="button"
        role="menuitem"
        class="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-sm text-gray-700 transition-colors hover:bg-gray-100"
        :title="node.label"
        @click.stop="emit('send', node.target)"
      >
        <DdIcon name="dd-plugins" size="14" class="shrink-0 text-gray-400" />
        <span class="min-w-0 flex-1 truncate">{{ node.label }}</span>
        <span
          v-if="node.target.hint"
          class="shrink-0 text-[11px] tabular-nums text-gray-400"
        >
          {{ t('request.contextMenu.pluginScanable', node.target.hint) }}
        </span>
      </button>

      <div
        v-else
        class="relative"
        :data-menu-key="node.key"
        @mouseenter="openSubmenu(node, $event)"
        @mouseleave="scheduleClose"
      >
        <button
          type="button"
          role="menuitem"
          aria-haspopup="menu"
          :aria-expanded="openKey === node.key"
          class="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-sm text-gray-700 transition-colors"
          :class="openKey === node.key ? 'bg-gray-100' : 'hover:bg-gray-100'"
          :title="node.label"
          @click.stop="openSubmenu(node, $event)"
        >
          <component :is="iconOf(node.icon)" v-if="iconOf(node.icon)" size="14" class="shrink-0" />
          <DdIcon v-else name="dd-plugins" size="14" class="shrink-0 text-gray-400" />
          <span class="min-w-0 flex-1 truncate">{{ node.label }}</span>
          <DdChevronRight size="14" class="shrink-0 text-gray-400" />
        </button>

        <PluginMenuPanel
          v-if="openKey === node.key && openNode"
          :nodes="openNode.children"
          :anchor-el="openEl"
          @send="emit('send', $event)"
        />
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdChevronRight } from '@/components/ui/icon/ddCompatIcons'
import { DdIcon } from '@/components/ui/icon'
import type { PluginSendTarget } from '@/composables/pluginSendTargets'
import { pluginIconComponent } from '@/utils/pluginIcons'
import type { PluginMenuHeader, PluginMenuNode, PluginMenuSubmenu } from './pluginSendMenuModel'
import { useFlyoutPlacement } from './composables/useFlyoutPlacement'

defineOptions({ name: 'PluginMenuPanel' })

const props = defineProps<{
  nodes: PluginMenuNode[]
  header?: PluginMenuHeader | null
  anchorEl: HTMLElement | null
}>()
const emit = defineEmits<{ send: [target: PluginSendTarget] }>()

const CLOSE_DELAY_MS = 180
const { t } = useI18n()
const { style } = useFlyoutPlacement(computed(() => props.anchorEl))

const openKey = ref<string | null>(null)
const openEl = ref<HTMLElement | null>(null)
let closeTimer: number | undefined

const openNode = computed(() => {
  if (!openKey.value) return null
  const node = props.nodes.find((item) => item.key === openKey.value)
  return node && node.kind === 'submenu' ? node : null
})

function cancelClose() {
  if (closeTimer === undefined) return
  window.clearTimeout(closeTimer)
  closeTimer = undefined
}

function scheduleClose() {
  cancelClose()
  closeTimer = window.setTimeout(() => {
    openKey.value = null
    openEl.value = null
    closeTimer = undefined
  }, CLOSE_DELAY_MS)
}

function openSubmenu(node: PluginMenuSubmenu, event: MouseEvent) {
  cancelClose()
  openKey.value = node.key
  openEl.value = event.currentTarget as HTMLElement
}

function iconOf(icon?: string | null) {
  return pluginIconComponent(icon)
}

onUnmounted(cancelClose)
</script>

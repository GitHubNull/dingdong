<template>
  <div ref="triggerEl" class="relative" @mouseenter="openMenu" @mouseleave="scheduleClose">
    <div
      class="flex items-center justify-between gap-3 px-4 py-2 text-sm transition-colors"
      :class="
        hasNodes
          ? 'cursor-pointer text-gray-700 hover:bg-gray-100'
          : 'cursor-not-allowed text-gray-400'
      "
      :title="hasNodes ? '' : t('request.contextMenu.noPluginTargets')"
      role="menuitem"
      aria-haspopup="menu"
      :aria-expanded="open && hasNodes"
      @click.stop="handleClick"
    >
      <div class="flex items-center gap-3">
        <DdPlugins size="14" />
        {{ t('request.contextMenu.sendToPlugin') }}
      </div>
      <DdChevronRight size="14" />
    </div>

    <PluginMenuPanel
      v-if="open && hasNodes"
      :nodes="model.nodes"
      :header="model.header"
      :anchor-el="triggerEl"
      @send="emit('send', $event)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdChevronRight, DdPlugins } from '@/components/ui/icon/ddCompatIcons'
import type { PluginSendTarget } from '@/composables/pluginSendTargets'
import PluginMenuPanel from './PluginMenuPanel.vue'
import type { PluginSendMenuModel } from './pluginSendMenuModel'

const props = defineProps<{ model: PluginSendMenuModel }>()
const emit = defineEmits<{ send: [target: PluginSendTarget] }>()

const CLOSE_DELAY_MS = 180
const { t } = useI18n()
const open = ref(false)
const triggerEl = ref<HTMLElement | null>(null)
const hasNodes = computed(() => props.model.nodes.length > 0)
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
    closeTimer = undefined
  }, CLOSE_DELAY_MS)
}

function openMenu() {
  cancelClose()
  if (hasNodes.value) open.value = true
}

function handleClick() {
  if (hasNodes.value) openMenu()
}

onUnmounted(cancelClose)
</script>

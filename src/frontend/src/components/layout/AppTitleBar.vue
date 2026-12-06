<template>
  <div
    v-if="isTauri"
    class="app-titlebar flex h-8 shrink-0 select-none items-center border-b border-gray-200 bg-white"
    :class="isMac ? 'pl-[78px]' : 'pl-2'"
  >
    <div
      class="flex min-w-0 flex-1 items-center gap-1.5 self-stretch"
      data-tauri-drag-region
      @dblclick="toggleMaximize"
    >
      <img :src="appIconUrl" alt="" class="h-4 w-4" data-tauri-drag-region />
      <span class="text-sm font-semibold text-gray-800" data-tauri-drag-region>叮咚</span>
      <span
        v-if="contextName"
        class="truncate text-xs text-gray-400"
        data-tauri-drag-region
      >
        - {{ contextName }}
      </span>
    </div>
    <div class="flex h-full items-stretch">
      <button
        type="button"
        class="titlebar-btn"
        :title="t('layout.titlebar.minimize')"
        :aria-label="t('layout.titlebar.minimize')"
        @click="minimize"
      >
        <RiSubtractLine size="16" />
      </button>
      <button
        type="button"
        class="titlebar-btn"
        :title="isMaximized ? t('layout.titlebar.restore') : t('layout.titlebar.maximize')"
        :aria-label="isMaximized ? t('layout.titlebar.restore') : t('layout.titlebar.maximize')"
        @click="toggleMaximize"
      >
        <RiCheckboxMultipleBlankLine v-if="isMaximized" size="14" />
        <RiCheckboxBlankLine v-else size="14" />
      </button>
      <button
        type="button"
        class="titlebar-btn titlebar-btn-close"
        :title="t('layout.titlebar.close')"
        :aria-label="t('layout.titlebar.close')"
        @click="closeWindow"
      >
        <RiCloseLine size="16" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  RiCheckboxBlankLine,
  RiCheckboxMultipleBlankLine,
  RiCloseLine,
  RiSubtractLine
} from '@remixicon/vue'
import { getCurrentWindow } from '@tauri-apps/api/window'

import appIconUrl from '@/assets/images/app-icon.png'
import { navigationStore } from '@/stores/navigation'
import { pluginsStore } from '@/stores/plugins'

const { t } = useI18n()
const { plugins } = pluginsStore

const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
const isMac = navigator.userAgent.includes('Mac')
const isMaximized = ref(false)

const contextName = computed(() => {
  const pluginId = navigationStore.activePluginTab.value
  if (pluginId) {
    return plugins.value.find((plugin) => plugin.id === pluginId)?.name ?? pluginId
  }
  return t(`layout.nav.${navigationStore.currentMenu.value}`)
})

let unlistenResize: (() => void) | null = null

if (isTauri) {
  const win = getCurrentWindow()
  void win.isMaximized().then((value) => {
    isMaximized.value = value
  })
  void win
    .listen('tauri://resize', () => {
      void win.isMaximized().then((value) => {
        isMaximized.value = value
      })
    })
    .then((unlisten) => {
      unlistenResize = unlisten
    })
}

onUnmounted(() => {
  unlistenResize?.()
})

function minimize(): void {
  void getCurrentWindow().minimize()
}

function toggleMaximize(): void {
  void getCurrentWindow()
    .toggleMaximize()
    .then(() => getCurrentWindow().isMaximized())
    .then((value) => {
      isMaximized.value = value
    })
}

function closeWindow(): void {
  void getCurrentWindow().close()
}
</script>

<style scoped>
.titlebar-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  color: rgb(var(--c-gray-500));
}

.titlebar-btn:hover {
  background-color: rgb(var(--c-gray-100));
  color: rgb(var(--c-gray-700));
}

.titlebar-btn-close:hover {
  background-color: rgb(var(--c-red-600));
  color: rgb(var(--c-on-accent));
}
</style>

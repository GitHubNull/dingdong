<template>
  <div class="plugin-ui-frame">
    <iframe
      v-if="srcdoc"
      ref="frameRef"
      class="plugin-iframe"
      sandbox="allow-scripts"
      referrerpolicy="no-referrer"
      :srcdoc="srcdoc"
      :title="t('plugins.uiFrame.title')"
    ></iframe>
    <GEmpty v-else :description="t('plugins.uiFrame.loading')" size="small" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { onBeforeUnmount, ref, watch } from 'vue'

import { apiService } from '@/services/api'
import { attachPluginBridge, buildPluginSrcdoc } from '@/services/pluginBridge'
import { GEmpty } from '@/components/ui/display'

const { t } = useI18n()

const props = defineProps<{ pluginId: string }>()

const frameRef = ref<HTMLIFrameElement>()
const srcdoc = ref('')
let detach: (() => void) | null = null

async function load() {
  detach?.()
  detach = null
  const bundle = await apiService.getPluginUi(props.pluginId)
  srcdoc.value = buildPluginSrcdoc(bundle)
}

watch(
  () => props.pluginId,
  () => {
    void load().catch(() => {
      srcdoc.value = ''
    })
  },
  { immediate: true }
)

watch(frameRef, (frame) => {
  if (!frame) return
  detach?.()
  detach = attachPluginBridge(frame, props.pluginId, (message) => {
    console.debug(`[plugin:${props.pluginId}]`, message)
  })
})

onBeforeUnmount(() => {
  detach?.()
  detach = null
})
</script>

<style scoped>
.plugin-ui-frame {
  @apply h-full w-full;
}

.plugin-iframe {
  @apply h-full w-full border-0 bg-white;
}
</style>

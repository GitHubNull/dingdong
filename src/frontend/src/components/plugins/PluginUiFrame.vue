<template>
  <div class="plugin-ui-frame">
    <iframe
      v-if="frameSrc || srcdoc"
      ref="frameRef"
      class="plugin-iframe"
      sandbox="allow-scripts"
      referrerpolicy="no-referrer"
      :src="frameSrc || undefined"
      :srcdoc="frameSrc ? undefined : srcdoc"
      :title="t('plugins.uiFrame.title')"
    ></iframe>
    <GEmpty v-else :description="t('plugins.uiFrame.loading')" size="small" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { onBeforeUnmount, ref, watch } from 'vue'

import { apiService } from '@/services/api'
import { attachPluginBridge, buildPluginSrcdoc, type PluginDialogContext } from '@/services/pluginBridge'
import GEmpty from 'dingdong-ui/components/display/GEmpty.vue'

const { t } = useI18n()

const props = defineProps<{
  pluginId: string
  /** 弹窗模式下经桥握手下发给插件 UI 的上下文；工作区不传。 */
  bridgeContext?: PluginDialogContext | null
}>()

const emit = defineEmits<{ bridgeClose: [] }>()

const frameRef = ref<HTMLIFrameElement>()
const frameSrc = ref('')
const srcdoc = ref('')
let detach: (() => void) | null = null

async function load() {
  detach?.()
  detach = null
  const bundle = await apiService.getPluginUi(props.pluginId)
  if (bundle.mode === 'static' && bundle.entryUrl) {
    srcdoc.value = ''
    frameSrc.value = bundle.entryUrl
    return
  }
  frameSrc.value = ''
  srcdoc.value = buildPluginSrcdoc(bundle)
}

watch(
  () => props.pluginId,
  () => {
    void load().catch(() => {
      frameSrc.value = ''
      srcdoc.value = ''
    })
  },
  { immediate: true }
)

watch(frameRef, (frame) => {
  if (!frame) return
  detach?.()
  detach = attachPluginBridge(
    frame,
    props.pluginId,
    (message) => {
      console.debug(`[plugin:${props.pluginId}]`, message)
    },
    props.bridgeContext ?? null,
    () => emit('bridgeClose')
  )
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

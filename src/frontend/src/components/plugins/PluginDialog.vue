<template>
  <GModal
    v-if="state.current"
    :model-value="state.current.open"
    :title="state.current.directive.title || defaultTitle"
    :width="modalWidth"
    :height="modalHeight"
    size="xlarge"
    :destroy-on-close="true"
    draggable
    body-class="g-modal__body--flush"
    @update:model-value="onModelUpdate"
  >
    <PluginUiFrame
      :key="state.current.seq"
      :plugin-id="state.current.pluginId"
      :bridge-context="bridgeContext"
      @bridge-close="closePluginDialog"
    />
  </GModal>
</template>

<script setup lang="ts">
import { computed } from 'vue'

import { closePluginDialog, usePluginDialog } from '@/stores/pluginDialog'
import GModal from 'dingdong-ui/components/feedback/GModal.vue'
import PluginUiFrame from './PluginUiFrame.vue'

const state = usePluginDialog()

const defaultTitle = computed(() =>
  state.current ? `${state.current.pluginName} · ${state.current.actionTitle}` : ''
)

// GModal 给了任一维度就会丢掉 size 类，单边指定时补齐 xlarge 的另一维
const modalWidth = computed(() =>
  state.current?.directive.width ?? (state.current?.directive.height ? '88rem' : undefined)
)
const modalHeight = computed(() =>
  state.current?.directive.height ?? (state.current?.directive.width ? '85vh' : undefined)
)

const bridgeContext = computed(() =>
  state.current
    ? {
        pluginId: state.current.pluginId,
        actionId: state.current.actionId,
        requestIds: [...state.current.requestIds]
      }
    : null
)

function onModelUpdate(open: boolean): void {
  if (!open) closePluginDialog()
}
</script>

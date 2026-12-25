<template>
  <div class="plugin-toolbar">
    <GButton size="sm" variant="primary" :title="t('plugins.toolbar.addTitle')" @click="emit('add')">
      {{ t('plugins.toolbar.add') }}
    </GButton>
    <GButton
      size="sm"
      variant="secondary"
      :disabled="!selectedId"
      :title="t('plugins.toolbar.reloadTitle')"
      @click="emit('reload', selectedId)"
    >
      {{ t('plugins.toolbar.reload') }}
    </GButton>
    <GButton
      size="sm"
      variant="danger"
      :disabled="!selectedId"
      @click="confirmVisible = true"
    >
      {{ t('plugins.toolbar.remove') }}
    </GButton>
    <span class="toolbar-hint">{{ t('plugins.toolbar.hint') }}</span>
    <GConfirm
      v-model="confirmVisible"
      :title="t('plugins.toolbar.removeTitle')"
      :content="t('plugins.toolbar.removeContent')"
      :confirm-text="t('plugins.toolbar.removeConfirm')"
      confirm-button-type="danger"
      @confirm="handleRemove"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref } from 'vue'

import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GConfirm from 'dingdong-ui/components/feedback/GConfirm.vue'

const { t } = useI18n()

const props = defineProps<{ selectedId: string }>()

const emit = defineEmits<{
  add: []
  reload: [id: string]
  remove: [id: string]
}>()

const confirmVisible = ref(false)

function handleRemove() {
  emit('remove', props.selectedId)
}
</script>

<style scoped>
.plugin-toolbar {
  @apply flex items-center gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2;
}

.toolbar-hint {
  @apply ml-2 text-xs text-gray-400;
}
</style>

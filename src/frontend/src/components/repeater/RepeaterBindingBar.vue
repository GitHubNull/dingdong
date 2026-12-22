<!-- 重放器绑定条：显示手动加密图绑定，支持更换加密图与二次确认解除绑定 -->
<template>
  <div class="repeater-binding-bar" role="status">
    <div class="repeater-binding-bar__main">
      <DdLock size="14" class="repeater-binding-bar__icon" />
      <span class="repeater-binding-bar__text">{{ barText }}</span>
    </div>
    <div class="repeater-binding-bar__actions">
      <GButton variant="toolbar" size="xs" @click="emit('change')">
        {{ t('repeater.binding.change') }}
      </GButton>
      <GButton variant="toolbar" size="xs" @click="confirmOpen = true">
        {{ t('repeater.binding.unbind') }}
      </GButton>
    </div>
    <GConfirm
      :model-value="confirmOpen"
      :title="t('repeater.binding.unbindTitle')"
      :content="t('repeater.binding.unbindConfirm')"
      type="warning"
      confirm-button-type="danger"
      :confirm-text="t('repeater.binding.unbindConfirmText')"
      :cancel-text="t('common.cancel')"
      @confirm="onConfirmUnbind"
      @update:model-value="confirmOpen = $event"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdLock } from '@/components/ui/icon/ddCompatIcons'
import GButton from 'dingdong-ui/components/basic/GButton.vue'
import GConfirm from 'dingdong-ui/components/feedback/GConfirm.vue'
import type { ManualPipelineBinding } from '@/services/api'

const props = defineProps<{ binding: ManualPipelineBinding }>()
const emit = defineEmits<{
  change: []
  unbind: []
}>()

const { t } = useI18n()
const confirmOpen = ref(false)

const barText = computed(() =>
  props.binding.encryptGraphName
    ? t('repeater.binding.bar', { name: props.binding.encryptGraphName })
    : t('repeater.binding.barNoName', { id: props.binding.encryptGraphId })
)

function onConfirmUnbind(): void {
  confirmOpen.value = false
  emit('unbind')
}
</script>

<style scoped>
.repeater-binding-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  padding: 5px 10px;
  border-bottom: 1px solid rgb(var(--c-purple-200, 221 214 254));
  background: rgb(var(--c-purple-50, 245 243 255));
  font-size: 12px;
  color: rgb(var(--c-gray-800));
  flex-shrink: 0;
}

.repeater-binding-bar__main {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.repeater-binding-bar__icon {
  color: rgb(var(--c-purple-600, 124 58 237));
  flex: none;
}

.repeater-binding-bar__text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.repeater-binding-bar__actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: none;
}
</style>

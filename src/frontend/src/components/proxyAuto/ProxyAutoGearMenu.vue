<template>
  <GDropdown placement="bottom-end">
    <template #trigger>
      <button
        type="button"
        class="gear-btn"
        :title="t('proxyAuto.gear.menu')"
        :aria-label="t('proxyAuto.gear.menu')"
      >
        <DdSettings size="16" />
      </button>
    </template>
    <GDropdownItem @click="emit('restore')">
      {{ t('proxyAuto.gear.restore') }}
    </GDropdownItem>
    <GDropdownItem @click="emit('load')">
      {{ t('proxyAuto.gear.load') }}
    </GDropdownItem>
    <GDropdownItem @click="emit('save')">
      {{ t('proxyAuto.gear.save') }}
    </GDropdownItem>
  </GDropdown>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import GDropdown from 'dingdong-ui/components/feedback/GDropdown.vue'
import GDropdownItem from 'dingdong-ui/components/feedback/GDropdownItem.vue'
import { DdSettings } from '@/components/ui/icon/ddCompatIcons'
const emit = defineEmits<{
  restore: []
  load: []
  save: []
}>()

const { t } = useI18n()
</script>

<style scoped>
.gear-btn {
  @apply inline-flex items-center justify-center w-7 h-7 rounded border border-gray-300
         bg-white text-gray-600 hover:bg-gray-100;
}
</style>

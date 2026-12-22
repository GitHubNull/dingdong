<template>
  <GTooltip placement="top" :delay="200">
    <button
      type="button"
      class="sidebar-toggle__btn"
      :aria-label="label"
      :aria-expanded="!collapsed"
      @click.stop="emit('toggle')"
    >
      <component :is="chevron" size="14" />
    </button>
    <template #content>
      <PipelineShortcutHint :label="t('pipeline.sidebar.toggle')" :keys="shortcut" />
    </template>
  </GTooltip>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdChevronLeft, DdChevronRight } from '@/components/ui/icon/ddCompatIcons'
import GTooltip from 'dingdong-ui/components/feedback/GTooltip.vue'
import PipelineShortcutHint from './PipelineShortcutHint.vue'

const props = defineProps<{
  side: 'left' | 'right'
  collapsed: boolean
  shortcut?: string
}>()
const emit = defineEmits<{ toggle: [] }>()
const { t } = useI18n()

const label = computed(() => {
  const action = props.collapsed ? 'expand' : 'collapse'
  const target = props.side === 'left' ? 'Left' : 'Right'
  return t(`pipeline.sidebar.${action}${target}`)
})

const chevron = computed(() => {
  if (props.side === 'left') return props.collapsed ? DdChevronRight : DdChevronLeft
  return props.collapsed ? DdChevronLeft : DdChevronRight
})
</script>

<style scoped>
.sidebar-toggle__btn {
  @apply flex items-center justify-center rounded border;
  width: 16px;
  height: 56px;
  padding: 0;
  border-color: rgb(var(--c-gray-300));
  background: rgb(var(--c-white));
  color: rgb(var(--c-gray-500));
  box-shadow: 0 1px 3px rgb(0 0 0 / 16%);
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.15s ease, background 0.12s ease, color 0.12s ease;
}
.sidebar-toggle__btn:hover,
.sidebar-toggle__btn:focus-visible {
  opacity: 1;
  background: rgb(var(--c-gray-100));
  color: rgb(var(--c-gray-800));
}
.sidebar-toggle__btn:focus-visible {
  outline: 2px solid rgb(var(--c-blue-500));
  outline-offset: 1px;
}
</style>

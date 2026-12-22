<template>
  <div class="g-panel">
    <div 
      v-if="header || $slots.header || collapsible"
      class="g-panel__header"
      @click="collapsible && toggleCollapse()"
    >
      <div class="g-panel__title">
        <slot name="header">
          {{ header }}
        </slot>
      </div>
      <div class="g-panel__actions">
        <slot name="actions" />
        <button
          v-if="collapsible"
          class="g-panel__toggle"
          :title="collapsed ? t('ui.panel.expand') : t('ui.panel.collapse')"
          :aria-label="collapsed ? t('ui.panel.expand') : t('ui.panel.collapse')"
          @click.stop="toggleCollapse"
        >
          <DdArrowDown size="14" :class="{ 'g-panel__toggle-icon--collapsed': collapsed }" />
        </button>
      </div>
    </div>
    <div 
      v-show="!collapsed"
      class="g-panel__content"
    >
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref } from 'vue'
import { DdArrowDown } from '@/components/ui/icon/ddCompatIcons'
interface Props {
  header?: string
  collapsible?: boolean
  defaultCollapsed?: boolean
}

const { t } = useI18n()

const props = withDefaults(defineProps<Props>(), {
  collapsible: false,
  defaultCollapsed: false
})

const emit = defineEmits<{
  'toggle': [collapsed: boolean]
}>()

const collapsed = ref(props.defaultCollapsed)

const toggleCollapse = () => {
  collapsed.value = !collapsed.value
  emit('toggle', collapsed.value)
}
</script>

<style scoped>
.g-panel {
  border: 1px solid rgb(var(--c-gray-200));
  border-radius: 0.5rem;
  background-color: rgb(var(--c-white));
  overflow: hidden;
}

.g-panel__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.75rem 1rem;
  background-color: rgb(var(--c-gray-50));
  border-bottom: 1px solid rgb(var(--c-gray-200));
  cursor: pointer;
}

.g-panel__header:hover {
  background-color: rgb(var(--c-gray-100));
}

.g-panel__title {
  font-weight: 500;
  color: rgb(var(--c-gray-700));
}

.g-panel__actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.g-panel__toggle {
  background: none;
  border: none;
  color: rgb(var(--c-gray-500));
  cursor: pointer;
  padding: 0.25rem;
  border-radius: 0.25rem;
  display: flex;
  align-items: center;
  justify-content: center;
}

.g-panel__toggle:hover {
  color: rgb(var(--c-gray-700));
  background-color: rgb(var(--c-gray-200));
}

.g-panel__toggle-icon--collapsed {
  transform: rotate(-90deg);
}

.g-panel__content {
  padding: 1rem;
}

.chevron-down::before {
  content: '▼';
  font-size: 0.75rem;
}

.chevron-right::before {
  content: '▶';
  font-size: 0.75rem;
}
</style>
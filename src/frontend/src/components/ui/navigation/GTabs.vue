<template>
  <div class="g-tabs">
    <div class="g-tabs__nav">
      <button
        v-for="tab in tabs"
        :key="tab.name"
        :class="[
          'g-tabs__nav-item',
          {
            'g-tabs__nav-item--active': activeTab === tab.name,
            'g-tabs__nav-item--compact': compact
          }
        ]"
        @click="setActiveTab(tab.name)"
      >
        <component
          :is="tab.icon"
          v-if="isIconComponent(tab.icon)"
          size="16"
          class="g-tabs__nav-icon"
        />
        {{ tab.label }}
      </button>
      <div v-if="$slots.actions" class="g-tabs__nav-actions">
        <slot name="actions" />
      </div>
    </div>
    <div class="g-tabs__content">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { Component } from 'vue'

interface Tab {
  name: string
  label: string
  /**
   * 图标：接收可渲染的组件对象（如 ddCompatIcons 的 dd-* 兼容组件或 ddIconComponent 包装组件）。
   * 兼容旧的 'fas fa-*' 字符串（将被忽略，不渲染图标，不产生报错）。
   */
  icon?: Component | string
}

// 判断 icon 是否为可渲染的组件对象（函数或对象），字符串输入直接忽略
const isIconComponent = (icon: Tab['icon']): icon is Component => {
  return typeof icon === 'function' || (typeof icon === 'object' && icon !== null)
}

interface Props {
  tabs: Tab[]
  modelValue?: string
  /** 紧凑模式：减小标签内边距，用于顶部主标签栏 */
  compact?: boolean
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'tab-change': [tabName: string]
}>()

const activeTab = computed({
  get: () => props.modelValue || (props.tabs[0]?.name || ''),
  set: (value) => emit('update:modelValue', value)
})

const setActiveTab = (tabName: string) => {
  activeTab.value = tabName
  emit('tab-change', tabName)
}
</script>

<style scoped>
.g-tabs {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.g-tabs__nav {
  display: flex;
  border-bottom: 1px solid rgb(var(--c-gray-200));
  background-color: rgb(var(--c-gray-50));
}

.g-tabs__nav-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  background: none;
  border: none;
  color: rgb(var(--c-gray-500));
  cursor: pointer;
  font-size: 0.875rem;
  font-weight: 500;
  transition: all 0.2s ease-in-out;
  border-bottom: 2px solid transparent;
}

.g-tabs__nav-item:hover {
  color: rgb(var(--c-gray-700));
  background-color: rgb(var(--c-gray-100));
}

.g-tabs__nav-item--compact {
  padding: 0.375rem 0.75rem;
  gap: 0.375rem;
}

.g-tabs__nav-item--active {
  color: rgb(var(--c-blue-500));
  border-bottom-color: rgb(var(--c-blue-500));
  background-color: rgb(var(--c-white));
}

.g-tabs__nav-icon {
  flex-shrink: 0;
}

.g-tabs__nav-actions {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  margin-left: auto;
  padding: 0 0.75rem 0 0.5rem;
  flex-shrink: 0;
  align-self: center;
}

.g-tabs__content {
  flex: 1;
  overflow: auto;
}
</style>
<!-- 流水线图过滤搜索框：搜索图标 + 输入 + 清除 ×（侧栏全局/分组内与图管理弹窗共用）。 -->
<template>
  <GSearchInput
    ref="searchRef"
    class="graph-search"
    :class="{ 'graph-search--sm': size === 'sm' }"
    :model-value="modelValue"
    :placeholder="placeholder"
    :aria-label="placeholder"
    :size="size === 'sm' ? 'sm' : 'md'"
    :show-settings="false"
    :debounce="0"
    @update:model-value="emit('update:modelValue', $event)"
    @keydown="onKeydown"
  />
</template>

<script setup lang="ts">
import { ref } from 'vue'
import GSearchInput from 'dingdong-ui/components/form/GSearchInput.vue'

withDefaults(
  defineProps<{
    modelValue: string
    placeholder: string
    size?: 'xs' | 'sm'
  }>(),
  { size: 'xs' }
)
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const searchRef = ref<InstanceType<typeof GSearchInput> | null>(null)

// 保留原实现的 Esc 拦截：清空由 GSearchInput 内置处理，阻止继续冒泡到画布快捷键
function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') event.stopPropagation()
}

defineExpose({ focus: () => searchRef.value?.focus() })
</script>

<style scoped>
.graph-search {
  display: flex;
  flex-direction: row;
  align-items: center;
  width: 100%;
  height: 24px;
  padding: 0 3px 0 6px;
  border-radius: 5px;
  background: rgb(var(--c-gray-100));
  color: rgb(var(--c-gray-500));
  transition: box-shadow 0.12s ease, background 0.12s ease;
}

.graph-search--sm {
  height: 28px;
  padding: 0 4px 0 8px;
}

.graph-search:focus-within {
  background: rgb(var(--c-white));
  box-shadow: 0 0 0 1px rgb(var(--c-blue-500));
}

.graph-search :deep(.g-search-input__container) {
  flex: 1;
  min-width: 0;
  height: 100%;
}

.graph-search :deep(.g-search-input__container > .relative) {
  height: 100%;
}

.graph-search :deep(.g-search-input__search-icon) {
  left: 0;
  width: 12px;
  height: 12px;
  color: rgb(var(--c-gray-500));
}

.graph-search--sm :deep(.g-search-input__search-icon) {
  width: 13px;
  height: 13px;
}

.graph-search :deep(input) {
  height: 100%;
  padding: 0 20px 0 16px;
  border: none;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  color: rgb(var(--c-gray-800));
  font-size: 11px;
}

.graph-search--sm :deep(input) {
  padding-left: 18px;
  font-size: 12px;
}

.graph-search :deep(input:focus) {
  border: none;
  outline: none;
  box-shadow: none;
}

.graph-search :deep(input::placeholder) {
  color: rgb(var(--c-gray-400));
}

.graph-search :deep(.g-search-input__action) {
  right: 2px;
  width: 17px;
  height: 17px;
  color: rgb(var(--c-gray-500));
}

.graph-search :deep(.g-search-input__action:hover) {
  background: rgb(var(--c-gray-200));
  color: rgb(var(--c-gray-700));
}
</style>

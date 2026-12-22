<!-- 流水线图过滤搜索框：搜索图标 + 输入 + 清除 ×（侧栏全局/分组内与图管理弹窗共用）。 -->
<template>
  <div class="graph-search" :class="{ 'graph-search--sm': size === 'sm' }">
    <DdSearch class="graph-search__icon" :size="size === 'sm' ? '12' : '13'" />
    <input
      ref="inputRef"
      :value="modelValue"
      type="text"
      class="graph-search__input"
      :placeholder="placeholder"
      :aria-label="placeholder"
      @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
      @keydown.esc.stop="clear"
    />
    <button
      v-if="modelValue"
      type="button"
      class="graph-search__clear"
      :aria-label="t('pipeline.graph.clearSearch')"
      @click="clear"
    >
      <DdClose size="12" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DdClose, DdSearch } from '@/components/ui/icon/ddCompatIcons'
withDefaults(
  defineProps<{
    modelValue: string
    placeholder: string
    size?: 'xs' | 'sm'
  }>(),
  { size: 'xs' }
)
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const { t } = useI18n()
const inputRef = ref<HTMLInputElement | null>(null)

function clear(): void {
  emit('update:modelValue', '')
  inputRef.value?.focus()
}

defineExpose({ focus: () => inputRef.value?.focus() })
</script>

<style scoped>
.graph-search {
  display: flex;
  align-items: center;
  gap: 4px;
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

.graph-search__icon {
  flex: none;
}

.graph-search__input {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: none;
  outline: none;
  background: transparent;
  box-shadow: none;
  color: rgb(var(--c-gray-800));
  font-size: 11px;
}

.graph-search--sm .graph-search__input {
  font-size: 12px;
}

.graph-search__input::placeholder {
  color: rgb(var(--c-gray-400));
}

.graph-search__clear {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 17px;
  height: 17px;
  padding: 0;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: rgb(var(--c-gray-500));
  cursor: pointer;
  flex: none;
}

.graph-search__clear:hover {
  background: rgb(var(--c-gray-200));
  color: rgb(var(--c-gray-700));
}
</style>

<!--
  请求列表表格头部操作组
  序号列开关 + 多选开关 + 清空历史 / 重置序号 / 调试元数据 / 表格概览
-->
<template>
  <div class="flex items-center gap-2">
    <GButton
      variant="toolbar"
      size="xs"
      icon-only
      :class="{ 'active': modelValue }"
      @click="emit('update:modelValue', !modelValue)"
      :title="modelValue ? '隐藏序号列' : '显示序号列'"
      aria-label="序号列"
    >
      <template #icon>
        <RiHashtag size="14" />
      </template>
    </GButton>

    <GButton
      variant="toolbar"
      size="xs"
      icon-only
      :class="{ 'active': multiSelect }"
      @click="emit('toggle-multi-select')"
      :title="multiSelect ? '关闭多选' : '开启多选'"
      aria-label="多选"
    >
      <template #icon>
        <RiCheckboxMultipleFill v-if="multiSelect" size="14" />
        <RiCheckboxMultipleBlankLine v-else size="14" />
      </template>
    </GButton>

    <GButton
      variant="toolbar"
      size="xs"
      icon-only
      @click="emit('clear-history')"
      title="清空所有历史记录"
      aria-label="清空所有历史记录"
    >
      <template #icon>
        <RiEraserLine size="14" />
      </template>
    </GButton>

    <GButton
      variant="toolbar"
      size="xs"
      icon-only
      @click="emit('reset-sequence')"
      title="重置数据序号"
      aria-label="重置数据序号"
    >
      <template #icon>
        <RiRefreshLine size="14" />
      </template>
    </GButton>

    <GButton
      variant="toolbar"
      size="xs"
      icon-only
      @click="emit('debug-metadata')"
      title="调试元数据"
      aria-label="调试元数据"
    >
      <template #icon>
        <RiInformationLine size="14" />
      </template>
    </GButton>

    <GButton
      variant="toolbar"
      size="xs"
      icon-only
      @click="emit('open-overview')"
      title="弹窗查看表格"
      aria-label="弹窗查看表格"
    >
      <template #icon>
        <RiTableLine size="14" />
      </template>
    </GButton>
  </div>
</template>

<script setup lang="ts">
import {
  RiHashtag,
  RiEraserLine,
  RiRefreshLine,
  RiInformationLine,
  RiTableLine,
  RiCheckboxMultipleBlankLine,
  RiCheckboxMultipleFill
} from '@remixicon/vue'
import GButton from '../ui/basic/GButton.vue'

interface Props {
  /** 是否显示表格序号列 */
  modelValue: boolean
  /** 是否开启多选模式 */
  multiSelect: boolean
}

defineProps<Props>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'toggle-multi-select': []
  'clear-history': []
  'reset-sequence': []
  'debug-metadata': []
  'open-overview': []
}>()
</script>
